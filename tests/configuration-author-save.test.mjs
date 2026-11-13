import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {readFile,mkdir,symlink} from 'node:fs/promises';
import {createAuthorityFixture,assertFixtureLedgerUnchanged} from './helpers/authority-fixture.mjs';
const scratchRoot=process.env.DATA_EDITOR_TEST_ARTIFACT_ROOT;

test('ordinary configuration writers work without authority and retain independent historical evidence',async t=>{
 const f=await createAuthorityFixture(t,{installed:false,scratchRoot});
 const profiles=await f.load('src/view-profile.mjs'),views=await f.load('src/view-config.mjs'),shared=await f.load('src/shared-views.mjs');
 await profiles.saveViewProfile(f.context,'User',{sidebarWidth:250});
 await views.saveViewConfig(f.context,{});await shared.saveSharedViews(f.context,{collections:{}});
 assert.equal((await profiles.loadViewProfile(f.context,'User')).sidebarWidth,250);
 await assertFixtureLedgerUnchanged(f);
});
test('external profiles retain current target ownership and reject physical aliases',async t=>{
 const f=await createAuthorityFixture(t,{installed:false,scratchRoot}),profiles=await f.load('src/view-profile.mjs');
 const external=path.join(f.directory,'profiles');
 await profiles.saveViewProfile({...f.context,userViewProfilesDir:external},'User',{sidebarWidth:250});
 const alias=path.join(f.directory,'alias');await symlink(external,alias,'junction');
 await assert.rejects(()=>profiles.saveViewProfile({...f.context,userViewProfilesDir:alias},'User',{}),{code:'CONFIG_ALIAS_REJECTED'});
 await assertFixtureLedgerUnchanged(f);
});
test('configuration target owner excludes business, runtime and reserved authority destinations',async t=>{
 const f=await createAuthorityFixture(t,{installed:false,scratchRoot}),admission=await f.load('src/ordinary-editing-admission.mjs');
 for(const relative of ['data/items.json','.data-editor/runtime/old.json','.data-editor/publication-admission/state.json']){
  await assert.rejects(()=>admission.ordinaryConfigurationTarget({...f.context,sharedViewConfigPath:relative},{kind:'view-config'}),{code:'CONFIG_WRITESET_INVALID'});
 }
 await assert.rejects(()=>admission.ordinaryConfigurationTarget({...f.context,userViewProfilesDir:f.authority},{kind:'view-profile',name:'User'}),{code:'EDIT_RESERVED_TARGET'});
 await assertFixtureLedgerUnchanged(f);
});
test('root data sources retain exact ordinary configuration namespaces',async t=>{
 const f=await createAuthorityFixture(t,{installed:false,scratchRoot});
 for(const source of [{id:'data',kind:'relative',path:'.'},{id:'data',kind:'absolute',path:f.root}]){
  const context={...f.context,dataSources:[source]};
  await (await f.load('src/view-profile.mjs')).saveViewProfile(context,'RootUser',{});
  await (await f.load('src/view-config.mjs')).saveViewConfig(context,{});
  await (await f.load('src/shared-views.mjs')).saveSharedViews(context,{collections:{}});
 }
 await assertFixtureLedgerUnchanged(f);
});
test('ordinary configuration keeps version and preimage conflicts without rewriting historical logs',async t=>{
 const f=await createAuthorityFixture(t,{installed:false,scratchRoot}),profiles=await f.load('src/view-profile.mjs');
 const before=await profiles.loadViewProfileSnapshot(f.context,'User');
 await profiles.saveViewProfile(f.context,'User',{sidebarWidth:250},{expectedVersion:before.version});
 await assert.rejects(()=>profiles.saveViewProfile(f.context,'User',{sidebarWidth:300},{expectedVersion:before.version}),{code:'CONFIG_VERSION_CHANGED'});
 await assert.rejects(()=>profiles.saveViewProfile(f.context,'User',{}, {expected:{}}),{code:'CONFIG_PREIMAGE_CHANGED'});
 assert.equal((await profiles.loadViewProfile(f.context,'User')).sidebarWidth,250);
 await assertFixtureLedgerUnchanged(f);
});
