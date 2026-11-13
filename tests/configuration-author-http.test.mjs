import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import net from 'node:net';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {setTimeout as delay} from 'node:timers/promises';
import {createAuthorityFixture,assertFixtureLedgerUnchanged} from './helpers/authority-fixture.mjs';
import {createConfigurationSaves} from '../src/api/configuration-saves.mjs';
test('ordinary HTTP configuration uses permits and CAS while historical closure remains separate',async t=>{
 const f=await createAuthorityFixture(t,{scratchRoot:process.env.DATA_EDITOR_TEST_ARTIFACT_ROOT});
 const socket=net.createServer();socket.listen(0,'127.0.0.1');await once(socket,'listening');
 const port=socket.address().port;await new Promise(resolve=>socket.close(resolve));
 const child=spawn(process.execPath,[path.join(f.tool,'server.mjs'),'--project',f.root,'--registry-home',path.join(f.directory,'registry'),'--port',String(port)],{cwd:f.tool,windowsHide:true,stdio:['ignore','pipe','pipe']});
 let output='';child.stdout.on('data',bytes=>output+=bytes);child.stderr.on('data',bytes=>output+=bytes);
 const exited=once(child,'exit');f.onCleanup(Object.assign(async()=>{if(child.exitCode===null)child.kill();await exited;},{fixtureDeletionBarrier:true}));
 const base='http://127.0.0.1:'+port;
 async function request(route,options){const response=await fetch(base+route,options),body=await response.json();if(!response.ok)throw Object.assign(new Error(body.error),{code:body.code,status:response.status});return body;}
 let registry;for(let i=0;i<180;i++){try{registry=await request('/api/projects');break;}catch{}if(child.exitCode!==null)break;await delay(40);}
 assert.ok(registry,output);const projectId=registry.activeProjectId,saves=createConfigurationSaves(request);
 for(const [kind,value] of [['view-config',{}],['shared-views',{collections:{}}],['view-profile',{sidebarWidth:250}]]){
  const descriptor={kind,projectId,...(kind==='view-profile'?{name:'HttpUser'}:{})};
  await saves.load(descriptor);assert.equal((await saves.save(descriptor,value)).ok,true);
 }
 const descriptor={kind:'view-profile',projectId,name:'HttpUser'};
 await assert.rejects(()=>saves.save(descriptor,{sidebarWidth:300},{}),{code:'CONFIG_PREIMAGE_CHANGED'});
 await assert.rejects(()=>f.mod.assertHistoricalRunAllowed(f.context,[f.old]),{code:'HISTORY_RUN_CLOSED'});
 await assertFixtureLedgerUnchanged(f);
});
