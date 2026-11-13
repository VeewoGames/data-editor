import path from 'node:path';
import {readFile, readdir, stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createProjectContext} from './project-context.mjs';
import {configurationIdentity, physicalConfigurationPath} from './configuration-version.mjs';
import {readServiceProcessIdentity} from './service-process-identity.mjs';

// Durable records are evidence, never execution permits after a restart.
const accepted = new Set(), admitting = new Set();
const fail = code => {throw Object.assign(new Error(code === 'AUTOMATION_RUN_NOT_CURRENT'
  ? '这是历史自动化任务，当前服务不会恢复或继续写入。' : code), {code, status:409});};
const valid = id => typeof id === 'string' && /^[A-Za-z0-9:_-]{1,160}$/.test(id)
  && !['__proto__','constructor','prototype'].includes(id);
async function binding(input) {
  const context = createProjectContext(input);
  const root = configurationIdentity(await physicalConfigurationPath(context.projectRoot));
  return {context, key:id => JSON.stringify([root,id])};
}
export async function isCurrentAutomationRun(input, id) {
  return valid(id) && accepted.has((await binding(input)).key(id));
}
export async function assertCurrentAutomationRuns(input, ids) {
  const {key} = await binding(input);
  if (!ids.length || ids.some(id => !valid(id) || !accepted.has(key(id)))) fail('AUTOMATION_RUN_NOT_CURRENT');
}
function references(value, id) {
  if (!value || typeof value !== 'object') return false;
  return Object.entries(value).some(([key,item]) =>
    (['runId','parentRunId','childRunId','originalRunId','replayedFromRunId'].includes(key) && item === id)
    || (['runIds','relatedRunIds'].includes(key) && Array.isArray(item) && item.includes(id))
    || references(item,id));
}
async function storedRun(directory,id) {
  const entries = await readdir(directory,{withFileTypes:true}).catch(error => {if(error.code==='ENOENT')return [];throw error;});
  for (const entry of entries) {
    if (entry.isSymbolicLink()) fail('AUTOMATION_RUNTIME_ALIAS_REJECTED');
    const file = path.join(directory,entry.name);
    if (entry.name === id || entry.name.startsWith(id+'.')) return true;
    if (entry.isDirectory()) {if(await storedRun(file,id))return true;}
    else if (entry.isFile() && entry.name.endsWith('.json')) {
      if(references(JSON.parse(await readFile(file,'utf8')),id))return true;
    }
  }
  return false;
}
export async function acceptCurrentAutomationRun(input,id,parents=[]) {
  if(!valid(id))fail('AUTOMATION_RUN_ID_INVALID');
  const {context,key} = await binding(input), identity = key(id);
  if(parents.length)await assertCurrentAutomationRuns(input,parents);
  if(accepted.has(identity)||admitting.has(identity))fail('AUTOMATION_RUN_REUSED');
  admitting.add(identity);
  try {
    for(const name of ['entry-actions','entry-action-group-journal','entry-action-commit-journal','entry-action-fencing','pending-entry-actions']) {
      if(await storedRun(path.resolve(context.projectRoot,context.runtimeDir,name),id))fail('AUTOMATION_RUN_REUSED');
    }
    if(await storedRun(path.join(context.projectRoot,'.data-editor/publication-admission'),id))fail('AUTOMATION_RUN_REUSED');
    accepted.add(identity);
  } finally {admitting.delete(identity);}
}
export async function revokeCurrentAutomationRun(input,id) {accepted.delete((await binding(input)).key(id));}
export async function assertCurrentAutomationFileRun(file,ids) {
  const target=configurationIdentity(await physicalConfigurationPath(file));
  for(const identity of accepted){const [root]=JSON.parse(identity);if(target.startsWith(root+'/'))return assertCurrentAutomationRuns({projectRoot:root},ids);}
  fail('AUTOMATION_RUN_NOT_CURRENT');
}
const artifacts=new Map(), publishing=new Map();
const digest=value=>createHash('sha256').update(value).digest('hex');
export async function withCurrentArtifactPublication(input,id,content,operation) {
  const {context,key}=await binding(input), identity=key(id), expected=digest(content);
  const previous=publishing.get(identity)??Promise.resolve();
  const work=previous.catch(()=>{}).then(async()=>{
    const known=artifacts.get(identity);
    if(known && known!==expected)fail('EXACT_ARTIFACT_IDEMPOTENCY_CONFLICT');
    if(!known)for(const suffix of ['.json','.receipt.json']){
      const exists=await stat(path.resolve(context.projectRoot,context.runtimeDir,'entry-action-artifacts',id+suffix)).then(()=>true,error=>{if(error.code==='ENOENT')return false;throw error;});
      if(exists)fail('AUTOMATION_ARTIFACT_NOT_CURRENT');
    }
    const result=await operation();artifacts.set(identity,expected);return result;
  });
  publishing.set(identity,work);
  try{return await work;}finally{if(publishing.get(identity)===work)publishing.delete(identity);}
}
export async function assertCurrentArtifact(input,id,content) {
  if(artifacts.get((await binding(input)).key(id))!==digest(content))fail('AUTOMATION_ARTIFACT_NOT_CURRENT');
}

const optionalJson = file => readFile(file,'utf8').then(JSON.parse,error=>{if(error.code==='ENOENT')return null;throw error;});
// Invoked inside the document commit lock, independently of historical proof.
export async function currentAutomationActivity(input,runs) {
  if(!runs.length)return {runs:[],historicalRuns:[]};
  const {context} = await binding(input), result=[];
  const state = await optionalJson(path.join(context.projectRoot,'.data-editor/publication-admission/state.json'));
  const processes=new Map();
  async function writerAlive(owner){
    if(!owner||!/^\d+$/.test(String(owner.pid))||typeof owner.creationTime!=='string')return null;
    const pid=Number(owner.pid);
    if(!processes.has(pid))processes.set(pid,readServiceProcessIdentity(pid));
    const actual=await processes.get(pid);
    return actual===false?false:actual?actual.creationTime===owner.creationTime:null;
  }
  for(const run of runs) {
    const current=await isCurrentAutomationRun(input,run.runId);
    const handoff = await optionalJson(path.resolve(context.projectRoot,context.runtimeDir,'entry-actions',run.runId+'.json'));
    const reservation=state?.accepted?.[run.runId];
    const unsettled=reservation?.settled===false;
    const continuations=Object.values(state?.continuations??{}).filter(item=>item.runId===run.runId);
    if(unsettled||continuations.length){
      const owners=[...(unsettled?[reservation.owner]:[]),...continuations.map(item=>item.owner)];
      for(const owner of owners)if(await writerAlive(owner)!==false){result.push({...run,foreignWriter:true});break;}
      continue;
    }
    if(current){result.push(run);continue;}
    if(run.terminal&&reservation?.settled===true)continue;
    const owner=handoff?.projectCommand?.writer;
    if(owner) {if(await writerAlive(owner)!==false)result.push({...run,foreignWriter:true});}
    else {
      const started=await optionalJson(path.resolve(context.projectRoot,context.runtimeDir,'entry-actions',run.runId+'.started.json'));
      if(started?.ownerPid){try{process.kill(started.ownerPid,0);result.push({...run,foreignWriter:true});}catch(error){if(error.code!=='ESRCH')result.push({...run,foreignWriter:true});}}
    }
  }
  const active=new Set(result.map(run=>run.runId));
  return {runs:result,historicalRuns:runs.filter(run=>!active.has(run.runId)).map(run=>({...run,historicalDisposition:{blocking:false,businessOutcome:'unchanged',reason:'not_current_execution'}}))};
}
