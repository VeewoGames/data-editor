// @purpose Opening a large JSON table must not duplicate document reads or monopolize the UI.
// @expect Only persisted, version-matched content may seed fingerprints, and cancelled work cannot publish.
import test from "node:test";
import assert from "node:assert/strict";
import {prepareSavedRoot, createFingerprintReader} from "../src/model/document-open.mjs";
import {createHash} from "node:crypto";

const file = {path:"data/a.json",size:2500000,modifiedAt:"date",dataSourceId:"data"};
const controller = new AbortController();
const signal = controller.signal;
test("completed lookup reads feed background fingerprints without leaking into a migration probe",async()=>{
  let reads=0;
  const reader=createFingerprintReader(async()=>({root:{id:++reads},documentEtag:'"disk"'}),()=>null);
  const other={...file,path:"data/c.json"};
  const lookup={root:{id:"lookup"},documentEtag:'"lookup"'};
  reader.offer(file,lookup);
  reader.offer(other,lookup);
  assert.equal((await reader.read(other,signal)).documentEtag,'"disk"');
  const next=await reader.warm({files:{}},[file,other],signal);
  assert.equal(reads,1);
  assert.equal(next.value.files[file.path].fingerprint.documentEtag,'"lookup"');
  assert.equal(next.value.files[other.path].fingerprint.documentEtag,'"disk"');
});
test("large baselines yield, preserve metadata and never share nested edits", async()=>{
  const records = Array.from({length:5000},(_,i)=>({i,parts:[{value:i}]}));
  for (const root of [records,{records,metadata:{label:"ok"},more:[{x:3}]},Object.fromEntries(records.map(row=>[row.i,row]))]) {
    let yields=0;
    const baseline=await prepareSavedRoot(root,signal,async()=>{yields++;});
    assert.deepEqual(baseline,root);
    assert(yields>0);
    assert.notEqual((baseline.records??baseline)[0].parts,records[0].parts);
  }
  const abort=new AbortController();
  await assert.rejects(prepareSavedRoot(records,abort.signal,async()=>abort.abort()),{name:"AbortError"});
});
test("one read per workspace load, active saved root and changed metadata handled separately", async()=>{
  const active={root:{records:[{id:"persisted"}]},documentEtag:'"v1"'};
  const other={...file,path:"data/b.json"};
  const bad={...file,path:"data/broken.json"};
  const reads=[];
  const create=()=>createFingerprintReader(async (f)=>{
    reads.push(f.path);
    if(f===bad)throw Error("bad data");
    return {root:[{x:1}],documentEtag:'"b"'};
  },f=>f.path===file.path?active:null);
  const reader=create();
  await reader.read(other,signal);
  const first=await reader.warm({files:{}},[file,bad,other],signal);
  assert.deepEqual(reads,[other.path,bad.path]);
  assert.equal(first.errors.length,1);
  assert.equal(first.value.files[file.path].fingerprint.contentHash,createHash("sha256").update(JSON.stringify(active.root)).digest("hex"));
  assert.equal(first.value.files[other.path].fingerprint.schemaSignature,"json:array:x");
  const next=await create().warm(first.value,[file,other],signal);
  assert.equal(next.changed,false);
  assert.equal(reads.length,2);
  active.documentEtag='"v2"';active.root.records[0].id="different";
  const changed=await create().warm(first.value,[file,{...other,modifiedAt:"new"}],signal);
  assert.equal(reads.length,3);
  assert.notEqual(first.value.files[file.path].fingerprint.contentHash,changed.value.files[file.path].fingerprint.contentHash);
  await assert.rejects(create().warm(first.value,[file],AbortSignal.abort()),{name:"AbortError"});
});

test("a fresh migration probe ignores warm metadata and a failed reread evicts only that file", async()=>{
  const second={...file,path:"data/b.json"};
  const load=async f=>({root:{id:f.path},documentEtag:'"1"'});
  const seed=await createFingerprintReader(load,()=>null).warm({files:{}},[file,second],signal);
  const calls=[];
  const reader=createFingerprintReader(async f=>{
    calls.push(f.path);
    if(f.path===file.path)throw Error("unreadable");
    return load(f);
  },()=>null);
  await reader.read(second,signal);
  const next=await reader.warm(seed.value,[{...file,size:file.size+1},second],signal);
  assert.deepEqual(calls,[second.path,file.path]);
  assert.equal(next.value.files[file.path],undefined);
  assert.ok(seed.value.files[file.path]);
  assert.deepEqual(next.value.files[second.path],seed.value.files[second.path]);
});
