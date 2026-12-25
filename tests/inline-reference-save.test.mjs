// @purpose One request with multiple reference types sharing a document should read and parse it once.
// @expect The types keep independent projections and a later request reads the latest names.
import test from 'node:test';
import {mkdtemp,mkdir,writeFile,rm} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {referenceOptions} from '../src/inline-references.mjs';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {referencePatchText,mixedReferenceText,checkReferences,referenceDocumentText} from '../src/inline-references.mjs';
import {referenceDirectory,reconsiderReferences} from '../src/detail/inline-references.mjs';
import {MAX_PREVIEW_BYTES} from '../src/file-service.mjs';

const rule={file:'data/test.json',collection:'records',key:'id',field:'body',formatVersion:2,
  presentation:{languages:[{key:'zh'}]},references:[{file:'data/test.json',type:'object',collection:'records',name:'title',key:'id'}]};
const text='{"format_version":2,"records":[{"id":"a","title":"甲","body":{"zh":"文1.0"},"n":1.0},{"id":"b","title":"乙","body":{"zh":"文"},"n":2.30000000000000001}]}';
const patch={id:'a',collection:'records',field:'body',value:{zh:'文3.0'}};
test('同一请求内多种引用共享目标文件，保留独立名称映射',async t=>{
  const projectRoot=await mkdtemp(path.join(os.tmpdir(),'editor-options-'));
  t.after(()=>rm(projectRoot,{recursive:true,force:true}));
  await mkdir(path.join(projectRoot,'data'));
  const file=path.join(projectRoot,'data','test.json');
  const write=title=>writeFile(file,JSON.stringify({records:[{id:'a',title,other:'乙'}]}));
  await write('甲');
  const documents=new Map();
  const combined={references:[rule.references[0],{...rule.references[0],type:'other',name:'other'}]};
  const items=await referenceOptions({projectRoot},combined,documents);
  assert.deepEqual(items.map(r=>r.items[0].name),['甲','乙']);
  assert.equal(documents.size,1);
  await write('丙');
  assert.equal((await referenceOptions({projectRoot},combined))[0].items[0].name,'丙');
});
test('增量只更新已声明身份和正文，混合编辑、换行序保留未变的数值原文',()=>{
  const json=referencePatchText(text,[rule],[patch]);
  assert.match(json,/"n": 1\.0/);
  assert.match(json,/2\.30000000000000001/);
  const data=JSON.parse(json);
  assert.deepEqual(data.records[0].body,patch.value);
  assert.deepEqual(data.records[1],JSON.parse(text).records[1]);
  data.records.reverse();
  data.records[1].n=3.2;
  const mixed=mixedReferenceText(text,data,[rule]);
  assert.match(mixed,/2\.30000000000000001/);
  assert.deepEqual(JSON.parse(mixed),data);
  for(const invalid of [{field:'n'},{collection:'x'},{id:'gone'}]){
    assert.throws(()=>referencePatchText(text,[rule],[{...patch,...invalid}]));
  }
});
test('显式正文表在写前按 UTF8 字节数切紧凑格式，超限拒绝',()=>{
  const doc={records:Array.from({length:5000},()=>({body:{zh:'x'.repeat(4160)}}))};
  const result=referenceDocumentText(doc);
  assert.ok(Buffer.byteLength(result)<=MAX_PREVIEW_BYTES);
  assert.equal(JSON.parse(result).records.length,5000);
  assert.equal(result.trim(),JSON.stringify(doc));
  doc.records[0].body.zh='汉'.repeat(100000);
  assert.throws(()=>referenceDocumentText(doc),/20 MB/);
});
test('旧客户端、目标版本过期、丢失、篡改和草稿回执',async()=>{
  const old=JSON.parse(text);
  const targets={body:{object:createHash('sha256').update(JSON.stringify([['a','甲'],['b','乙']])).digest('hex')}};
  const check=(zh,version=1,versions=targets)=>{
    const doc=structuredClone(old);
    doc.records[0].body.zh=zh;
    return checkReferences({},[rule],rule.file,doc,old,version,versions);
  };
  assert.equal(await check('<link type="object" id="a">甲</link>'),false);
  assert.equal(await check('@'),true);
  assert.equal(await check('\\@'),false);
  await assert.rejects(check('文',0),{code:'INLINE_REFERENCE_INVALID'});
  await assert.rejects(check('文',1,{}),{code:'INLINE_REFERENCE_STALE'});
  for(const bad of ['<link>','<link type="object" id="z">甲</link>','<link type="object" id="a">乙</link>'])
    await assert.rejects(check(bad),{code:'INLINE_REFERENCE_INVALID'});
});
test('唯一名变为重名时只收回新增的绑定，旧 ID 仍然有效',()=>{
  const group={type:'object',label:'对象',items:[{id:'a',name:'甲'}]};
  const before=referenceDirectory([group]);
  const after=referenceDirectory([{...group,items:[...group.items,{id:'b',name:'甲'}]}]);
  const tag='<link type="object" id="a">甲</link>';
  assert.equal(reconsiderReferences(tag+tag,tag,before,after),tag+'@对象{甲}');
  assert.equal(reconsiderReferences(tag,'',after,after),tag);
});
