import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {execFile,spawn} from 'node:child_process';
import net from 'node:net';
import {once} from 'node:events';
import {setTimeout as delay} from 'node:timers/promises';
import {promisify} from 'node:util';
import {createAuthorityFixture} from './helpers/authority-fixture.mjs';
import {createConfigurationSaves} from '../src/api/configuration-saves.mjs';

const scratchRoot=process.env.DATA_EDITOR_TEST_ARTIFACT_ROOT?path.resolve(process.env.DATA_EDITOR_TEST_ARTIFACT_ROOT):undefined;
const fixture=t=>createAuthorityFixture(t,{installed:false,scratchRoot});
async function httpFixture(t,options={}) {
  const {beforeStart,...fixtureOptions}=options;
  const f=await createAuthorityFixture(t,{scratchRoot,...fixtureOptions});
  await beforeStart?.(f);
  const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
  const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
  const child=spawn(process.execPath,[path.join(f.tool,'server.mjs'),'--project',f.root,'--registry-home',path.join(f.directory,'registry'),'--port',String(port)],{cwd:f.tool,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let output='';child.stdout.on('data',bytes=>output+=bytes);child.stderr.on('data',bytes=>output+=bytes);
  const exited=once(child,'exit');
  f.onCleanup(async()=>{if(child.exitCode===null)child.kill();await exited;});
  const base='http://127.0.0.1:'+port;
  for(let i=0;i<180;i++){
    try{const response=await fetch(base+'/api/projects');if(response.ok)return {...f,base,registry:await response.json()};}catch{}
    if(child.exitCode!==null)break;await delay(40);
  }
  assert.fail('HTTP startup failed: '+output);
}
test('HTTP rejects a late old skill artifact without modifying runtime evidence',async t=>{
  const f=await httpFixture(t);
  const before=await readFile(path.join(f.root,f.context.runtimeDir,'entry-actions',f.old+'.started.json'));
  const response=await fetch(f.base+'/api/entry-actions/publish-exact-artifact',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({projectId:f.registry.activeProjectId,artifactId:'project-skill-'+f.old,content:'{}',humanNotes:null})});
  assert.equal(response.status,409);assert.equal((await response.json()).code,'AUTOMATION_RUN_NOT_CURRENT');
  assert.deepEqual(await readFile(path.join(f.root,f.context.runtimeDir,'entry-actions',f.old+'.started.json')),before);
});
test('old run writes, observer, followup and standalone recovery refuse before any effect',async t=>{
  const f=await fixture(t),actions=await f.load('src/entry-actions.mjs');
  const before=await readFile(actions.entryActionStartedPath(f.context,f.old));
  await assert.rejects(()=>actions.advanceEntryActionPhase(f.context,f.old,'committing'),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  await assert.rejects(()=>actions.publishEntryActionResultIdempotently(f.context,f.old,{}),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  const recovery=await f.load('src/project-command-recovery.mjs');
  await assert.rejects(()=>recovery.recoverProjectCommandRun(f.context,f.old,null,{observer:true}),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  const followup=await f.load('src/project-skill-followup.mjs');
  await assert.rejects(()=>followup.resumeProjectSkillFollowup({projectContext:f.context,parentRunId:f.old,startChild:()=>assert.fail('spawned')}),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  const result=await promisify(execFile)(process.execPath,[path.join(f.tool,'scripts/entry-action-recover.mjs'),'recover','--project',f.root,'--run-id',f.old],{windowsHide:true}).catch(error=>error);
  assert.equal(result.code,2);assert.match(result.stderr+result.stdout,/AUTOMATION_RUN_NOT_CURRENT/);
  assert.deepEqual(await readFile(actions.entryActionStartedPath(f.context,f.old)),before);
  await assert.rejects(()=>f.mod.withHistoricalScopeEffect(()=>assert.fail('spawned'),f.context),{code:'AUTOMATION_RUN_NOT_CURRENT'});
});
test('fresh admission excludes old run relationships and a restarted process cannot inherit it',async t=>{
  const f=await fixture(t),owner=await f.load('src/current-automation-runs.mjs');
  await assert.rejects(()=>owner.acceptCurrentAutomationRun(f.context,f.old),{code:'AUTOMATION_RUN_REUSED'});
  await assert.rejects(()=>owner.acceptCurrentAutomationRun(f.context,'new-child',[f.old]),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  await owner.acceptCurrentAutomationRun(f.context,'new-parent');
  await owner.acceptCurrentAutomationRun(f.context,'new-child',['new-parent']);
  await owner.assertCurrentAutomationRuns(f.context,['new-child']);
  const restart=await import(new URL('file:///'+path.join(f.tool,'src/current-automation-runs.mjs').replaceAll('\\','/')+'?restart'));
  await assert.rejects(()=>restart.assertCurrentAutomationRuns(f.context,['new-child']),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  const runtime=await f.load('src/publication-window-runtime.mjs');
  await assert.rejects(()=>runtime.withPublicationOperation(f.context,{mode:'new',runId:'failed-admission'},()=>assert.fail('effect')), {code:'HISTORY_AUTHORITY_MISSING'});
  assert.equal(await owner.isCurrentAutomationRun(f.context,'failed-admission'),false);
  await assert.rejects(()=>f.mod.withHistoricalFileRun(f.sourceFile,[f.old],()=>assert.fail('physical commit')),{code:'AUTOMATION_RUN_NOT_CURRENT'});
  await assert.rejects(()=>runtime.assertPublicationFileCommit(f.sourceFile,f.old),{code:'AUTOMATION_RUN_NOT_CURRENT'});
});
test('a new candidate cannot turn an old completed journal into a new success',async t=>{
  const idempotencyKey='candidate_create_'+'a'.repeat(64);
  const f=await createAuthorityFixture(t,{scratchRoot,seed:async(project,{load,digest})=>{
    const key='c'.repeat(64), artifactKey='d'.repeat(64);
    const {createCandidateCreateGroupJournalEntry}=await load('src/entry-action-group-commit.mjs');
    const entry=createCandidateCreateGroupJournalEntry({
      prepared:{operation:'candidate_create',idempotencyKey,candidateId:'old-candidate',rowId:'old-row',semanticDigest:'e'.repeat(64),createContractDigest:'f'.repeat(64),
        binding:{runId:project.old,sourcePath:'data/items.json',canonicalFileKey:key,ruleDigest:'b'.repeat(64)},
        manifest:{kind:'candidate-create',candidateId:'old-candidate'},evidence:[],sourceAfterContent:'[]',
        textArtifact:{id:'old-artifact',path:'docs/old.md',afterContent:'old',afterDigest:digest('old')}},
      lease:{canonicalFileKey:key,runId:project.old,ownerToken:'old-owner',ownerHash:'a'.repeat(64),fencingToken:1,jobInstanceId:'old-job'},
      documentText:'[]',sourceIdentity:{canonicalFileKey:key},artifactIdentity:{canonicalFileKey:artifactKey}});
    await writeFile(path.join(project.runtimeRoot,'entry-action-group-journal',idempotencyKey+'.json'),JSON.stringify({...entry,stage:'result_published'}));
  }});
  const candidate=await f.load('src/entry-action-candidate-create-service.mjs');
  await assert.rejects(()=>candidate.commitPreparedCandidateCreate({projectContext:f.context,prepared:{idempotencyKey},lease:{runId:'fresh-candidate'},verifyOwnership:()=>{},verifyAuthority:()=>{},publishResultIdempotently:()=>assert.fail('published')}),{code:'AUTOMATION_RUN_NOT_CURRENT'});
});
test('old identical artifacts cannot be accepted; current publication is digest-bound and idempotent',async t=>{
  const f=await fixture(t),owner=await f.load('src/current-automation-runs.mjs');
  const directory=path.join(f.root,f.context.runtimeDir,'entry-action-artifacts');await mkdir(directory,{recursive:true});
  await writeFile(path.join(directory,'old.json'),'old');
  await assert.rejects(()=>owner.withCurrentArtifactPublication(f.context,'old','old',()=>assert.fail('published')),{code:'AUTOMATION_ARTIFACT_NOT_CURRENT'});
  let count=0;
  await owner.withCurrentArtifactPublication(f.context,'fresh','new',async()=>{count++;});
  await owner.withCurrentArtifactPublication(f.context,'fresh','new',async()=>{count++;});
  await owner.assertCurrentArtifact(f.context,'fresh','new');assert.equal(count,2);
  await assert.rejects(()=>owner.assertCurrentArtifact(f.context,'fresh','different'),{code:'AUTOMATION_ARTIFACT_NOT_CURRENT'});
  await assert.rejects(()=>owner.withCurrentArtifactPublication(f.context,'fresh','different',()=>assert.fail('published')),{code:'EXACT_ARTIFACT_IDEMPOTENCY_CONFLICT'});
});
test('terminal reservations, unknown writer identity and PID reuse are classified without authority',async t=>{
  const f=await fixture(t),owner=await f.load('src/current-automation-runs.mjs');
  const {readServiceProcessIdentity}=await f.load('src/service-process-identity.mjs');
  const identity=await readServiceProcessIdentity();assert.ok(identity);
  await owner.acceptCurrentAutomationRun(f.context,'terminal-current');
  const file=path.join(f.root,'.data-editor/publication-admission/state.json');
  const state=JSON.parse(await readFile(file,'utf8'));
  const run={runId:'terminal-current',terminal:true};
  state.accepted[run.runId]={settled:false,owner:identity};await writeFile(file,JSON.stringify(state));
  assert.equal((await owner.currentAutomationActivity(f.context,[run])).runs[0].foreignWriter,true);
  state.accepted[run.runId].owner={pid:identity.pid};await writeFile(file,JSON.stringify(state));
  assert.equal((await owner.currentAutomationActivity(f.context,[run])).runs.length,1);
  state.accepted[run.runId].owner={...identity,creationTime:identity.creationTime+'0'};await writeFile(file,JSON.stringify(state));
  assert.equal((await owner.currentAutomationActivity(f.context,[run])).runs.length,0);
  state.accepted[run.runId]={settled:true,owner:identity};
  state.continuations={current:{runId:run.runId,owner:identity}};await writeFile(file,JSON.stringify(state));
  assert.equal((await owner.currentAutomationActivity(f.context,[run])).runs[0].foreignWriter,true);
  state.continuations={};await writeFile(file,JSON.stringify(state));
  assert.equal((await owner.currentAutomationActivity(f.context,[run])).runs[0].foreignWriter,undefined);
});
test('ordinary library saves reject custom runtime data and retain configuration alias and version checks',async t=>{
  const f=await fixture(t),admission=await f.load('src/ordinary-editing-admission.mjs');
  const context={...f.context,runtimeDir:'runtime',dataSources:[{id:'data',kind:'relative',path:'.'}]};
  await assert.rejects(()=>admission.withOrdinaryDocumentSave(context,{sourceFile:path.join(f.root,'runtime/old.json'),journalFile:path.join(f.root,'runtime/commit-journal/save_123456.json')},()=>assert.fail('wrote runtime')),{code:'DOCUMENT_SAVE_WRITESET_INVALID'});
  await assert.rejects(()=>admission.ordinaryConfigurationTarget({...context,sharedViewConfigPath:'runtime/old.json'},{kind:'view-config'}),{code:'CONFIG_WRITESET_INVALID'});
  const views=await f.load('src/view-config.mjs');
  const first=await views.loadViewConfigSnapshot(f.context);
  await views.saveViewConfig(f.context,{},{expectedVersion:first.version});
  await assert.rejects(()=>views.saveViewConfig(f.context,{},{expectedVersion:first.version}),{code:'CONFIG_VERSION_CHANGED'});
});
for(const authority of ['missing','empty','valid','corrupt'])test('portable HTTP editing with old tasks and '+authority+' authority',async t=>{
  const f=await httpFixture(t,{installed:authority==='valid',empty:authority==='empty',
    beforeStart:async f=>{
      if(authority==='corrupt'){await mkdir(f.authority,{recursive:true});await writeFile(path.join(f.authority,'catalog.v2.json'),'{invalid');}
      const {canonicalFileIdentity}=await f.load('src/canonical-file-identity.mjs');
      const identity=await canonicalFileIdentity(f.context,'data/items.json');
      await writeFile(path.join(f.actions,f.old+'.json'),JSON.stringify({runId:f.old,entry:{sourcePath:'data/items.json',canonicalFileKey:identity.canonicalFileKey},action:{id:'old-action',execution:{kind:'project-skill'}}}));
      await writeFile(path.join(f.root,'data/items.csv'),'id,count\none,1\n');
    }});
  const projectId=f.registry.activeProjectId;
  async function request(route,options){
    const response=await fetch(f.base+route,options),body=await response.json();
    if(!response.ok)throw Object.assign(new Error(JSON.stringify(body)),{code:body.code,status:response.status});
    return body;
  }
  const post=(route,body)=>request(route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  const oldBytes=await readFile(path.join(f.actions,f.old+'.started.json'));
  for(const [file,root] of [['data/items.json',[{id:'one',count:2}]],['data/items.csv',[{id:'one',count:'2'}]]]){
    const metadata=await request('/api/document-metadata?'+new URLSearchParams({projectId,path:file}));
    const saved=await post('/api/save',{projectId,path:file,root,documentEtag:metadata.documentEtag,idempotencyKey:'portable_'+authority+'_'+path.extname(file).slice(1)});
    assert.equal(saved.ok,true);
    await assert.rejects(()=>post('/api/save',{projectId,path:file,root,documentEtag:metadata.documentEtag,idempotencyKey:'stale_'+authority+'_'+path.extname(file).slice(1)}),{status:409});
    assert.equal((await request('/api/document-metadata?'+new URLSearchParams({projectId,path:file}))).documentEtag,saved.documentEtag);
  }
  const saves=createConfigurationSaves(request);
  for(const [kind,value] of [['view-config',{}],['shared-views',{collections:{}}],['view-profile',{sidebarWidth:260}]]){
    const descriptor={kind,projectId,...(kind==='view-profile'?{name:'PortableUser'}:{})};
    await saves.load(descriptor);
    assert.equal((await saves.save(descriptor,value)).ok,true);
  }
  const names=JSON.parse(await readFile(path.join(f.directory,'registry/user-profiles.json'),'utf8'));
  assert.ok(names.names.includes('PortableUser'));
  if(authority==='missing')await delay(10200); // More than two former recovery periods.
  assert.deepEqual(await readFile(path.join(f.actions,f.old+'.started.json')),oldBytes);
  const fresh=await request('/api/health');assert.equal(fresh.ok,true);
});
