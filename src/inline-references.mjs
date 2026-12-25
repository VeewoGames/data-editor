import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import {readTextFile, MAX_PREVIEW_BYTES} from './file-service.mjs';
import {canonicalFileIdentity} from './canonical-file-identity.mjs';
import {commandError} from './project-command-snapshot.mjs';

function reject(reason) {
  throw commandError('INLINE_REFERENCE_INVALID', reason);
}

export async function referenceRules(context) {
  let raw;
  try {
    raw = await readFile(path.join(context.projectRoot,'.data-editor','inline-template-config.json'),'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  const config = JSON.parse(raw);
  if (!Array.isArray(config?.templates)) reject('正文模板声明无效');
  const rules = config.templates.filter(rule => rule.references);
  for (const rule of rules) {
    if (config.version !== 1 || !Array.isArray(rule.references) || !rule.references.length ||
        !rule.key || !rule.collection || !rule.field || !rule.file ||
        ['__proto__','constructor','prototype'].includes(rule.field) ||
        (rule.excludedFields!==undefined && !Array.isArray(rule.excludedFields)) ||
        !rule.presentation?.languages?.length) reject('正文引用声明无效');
    const types = new Set();
    for (const ref of rule.references) {
      if (!/^[a-z][a-z0-9_]{0,63}$/.test(ref.type) || types.has(ref.type) ||
          !ref.label || !ref.file || !ref.name || !ref.key || !ref.collection) reject('引用类型声明无效');
      types.add(ref.type);
    }
    if (rule.references.filter(item=>item.keyword).length > 1) reject('关键词表声明重复');
  }
  return rules;
}

function rows(root,collection) {
  const records = collection === '$' ? root : root?.[collection];
  if (!Array.isArray(records)) reject('引用集合无效');
  return records;
}

function catalog(ref,root) {
  const items = [];
  const byId = new Map();
  for (const row of rows(root,ref.collection)) {
    if (row.draft === true || row.enabled === false || row.retired===true) continue;
    const id = row[ref.key], name = row[ref.name];
    if (typeof id !== 'string' || !/^[a-z][a-z0-9_]{0,63}$/.test(id) ||
        typeof name !== 'string' || !name.trim() || byId.has(id)) reject('目标键重复或名称无效 ' + id);
    const item = {id,name};
    if (ref.description && typeof row[ref.description]==='string') item.description=row[ref.description].slice(0,100);
    items.push(item);
    byId.set(id,name);
  }
  const version=createHash('sha256').update(JSON.stringify([...byId])).digest('hex');
  return {items,byId,version};
}

export async function referenceOptions(context,rule,documents=new Map()) {
  return Promise.all(rule.references.map(async ref=>{
    // Save the in-flight read before yielding: types can share a file but use different fields.
    if (!documents.has(ref.file)) documents.set(ref.file,readTextFile(context,ref.file).then(JSON.parse));
    const root = await documents.get(ref.file);
    const {items,version}=catalog(ref,root);
    const target={targetFile:ref.file,targetCollection:ref.collection,targetKey:ref.key,mode:'single',titleFields:[ref.name]};
    return {type:ref.type,label:ref.label,keyword:ref.keyword===true,items,version,target};
  }));
}

// Serialize reference validation and target changes in the ordinary document lock order.
export async function withReferenceCommit(coordinator,context,file,rules,operation) {
  const files = new Set([file]);
  for (const rule of rules) {
    files.add(rule.file);
    for (const ref of rule.references) files.add(ref.file);
  }
  if (files.size===1) return coordinator.withCommit({projectContext:context,sourcePath:file},operation);
  const identities = await Promise.all([...files].map(name=>canonicalFileIdentity(context,name)));
  if(identities.slice(1).some(entry=>entry.canonicalFileKey===identities[0].canonicalFileKey))
    reject('请使用配置中的规范文件路径');
  return coordinator.withIdentities(identities,()=>operation(identities[0]));
}

export function mergeReferenceEdits(root,rules,edits) {
  if (!Array.isArray(edits) || !edits.length || edits.length>5000) reject('正文变更数量无效');
  const indexes = new Map();
  for (const edit of edits) {
    const rule=rules.find(r=>r.collection===edit.collection && r.field===edit.field);
    if (!rule || typeof edit.id!=='string' || !edit.id) reject('未声明可增量保存的正文');
    if (!indexes.has(rule)) {
      const index = new Map();
      for (const row of rows(root,rule.collection)) {
        const key=row[rule.key];
        if (index.has(key) || !key) reject('记录身份缺失或重复');
        index.set(key,row);
      }
      indexes.set(rule,index);
    }
    const row=indexes.get(rule).get(edit.id);
    if (!row) reject('记录已不存在 ' + edit.id);
    row[rule.field]=edit.value;
  }
  return root;
}

// Incremental edits only change declared text properties. Reuse the original numeric
// tokens in all other fields, including decimals a reader distinguishes from integers.
export function referencePatchText(text,rules,edits) {
  if (!JSON.rawJSON) return mixedReferenceText(text,mergeReferenceEdits(JSON.parse(text),rules,edits),rules);
  const root=JSON.parse(text,(_,value,context)=>typeof value==='number' ? JSON.rawJSON(context.source) : value);
  return referenceDocumentText(mergeReferenceEdits(root,rules,edits));
}

export function referenceDocumentText(root) {
  return boundedText(space=>JSON.stringify(root,null,space)+'\n');
}

// A mixed edit can also reorder rows. Match by the declared identity before
// recovering unchanged numeric literals. Only tokens from the original JSON
// number grammar may be emitted without quotes.
export function mixedReferenceText(text,root,rules) {
  const tokens=/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
  const previous=JSON.parse(text);
  const literals=JSON.parse(text.replace(tokens,s=>s[0]==='"'?s:JSON.stringify(s)));
  const keys=new Map(rules.map(rule=>[rule.collection,rule.key]));
  const values=[];
  function visit(value,old,raw,key) {
    if (typeof value==='number') {
      values.push(Object.is(value,old)?raw:JSON.stringify(value));
    } else if (Array.isArray(value)) {
      const index=key && Array.isArray(old) ? new Map(old.map((row,i)=>[row[key],i])) : null;
      value.forEach((row,i)=>{
        const j=index ? index.get(row?.[key]) : i;
        visit(row,old?.[j],raw?.[j]);
      });
    } else if (value && typeof value==='object') {
      for (const k of Object.keys(value)) visit(value[k],old?.[k],raw?.[k],value===root?keys.get(k):undefined);
    }
  }
  visit(root,previous,literals,keys.get('$'));
  return boundedText(space=>{
    let i=0;
    return JSON.stringify(root,null,space).replace(tokens,s=>s[0]==='"'?s:values[i++])+'\n';
  });
}

function boundedText(format) {
  const pretty=format(2);
  if (Buffer.byteLength(pretty)<=MAX_PREVIEW_BYTES) return pretty;
  const compact=format(0);
  if (Buffer.byteLength(compact)>MAX_PREVIEW_BYTES) reject('正文文件超过 20 MB，已取消保存');
  return compact;
}

export async function checkReferences(context,rules,file,root,previous,version,versions) {
  const documents=new Map([[file,root]]);
  let pending=false;
  async function load(name) {
    if (!documents.has(name)) documents.set(name,JSON.parse(await readTextFile(context,name)));
    return documents.get(name);
  }
  for (const rule of rules) {
    const source=rule.file===file;
    const target=rule.references.find(ref=>ref.file===file);
    if (!source && !target) continue;
    if (source && version!==1) reject('请更新编辑器后再保存正文');
    if (source && rule.formatVersion && root.format_version!==rule.formatVersion) reject('正文版本不匹配');
    if (!source) {
      const old=catalog(target,previous).byId, current=catalog(target,root).byId;
      if ([...old.keys()].every(id=>current.has(id))) continue;
    }
    const targets=new Map();
    for (const ref of rule.references) {
      const loaded=catalog(ref,await load(ref.file));
      if(source){
        const expected=versions?.[rule.field]?.[ref.type];
        const current=ref.file===file ? catalog(ref,previous).version : loaded.version;
        if(expected!==current) throw commandError('INLINE_REFERENCE_STALE','候选已变化，请重新核对引用');
      }
      targets.set(ref.keyword?'':ref.type,loaded.byId);
    }
    const records=rows(await load(rule.file),rule.collection);
    if (records.length>5000) reject('正文表超过 5000 行');
    const languages=rule.presentation.languages.map(lang=>lang.key);
    const oldRows=source?new Map(rows(previous,rule.collection).map(row=>[row[rule.key],row])):null;
    const keys=new Set();
    for (const row of records) {
      const id=row[rule.key], value=row[rule.field];
      if(rule.excludedFields?.some(field=>Object.hasOwn(row,field))) reject('正文来源重复 '+id);
      if (!id || keys.has(id)) reject('正文记录身份缺失或重复');
      keys.add(id);
      if (!value || typeof value[languages[0]]!=='string' ||
          Object.keys(value).some(k=>!languages.includes(k)||typeof value[k]!=='string')) reject('正文语言字段无效 '+id);
      const text=value[languages[0]];
      const old=oldRows?.get(id)?.[rule.field]?.[languages[0]];
      const tags=/<kw id="([a-z][a-z0-9_]{0,63})" mode="(?:default|alt)">([^<>]+)<\/kw>|<link type="([a-z][a-z0-9_]{0,63})" id="([a-z][a-z0-9_]{0,63})">([^<>]+)<\/link>/g;
      const plain=text.replace(tags,(tag,keyword,label,type,key,objectName)=>{
        const name=targets.get(type??'')?.get(key??keyword);
        if (!name) reject('引用目标失效 '+id+' / '+(key??keyword));
        const escaped=name.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
        if (source && (label??objectName)!==escaped && !old?.includes(tag)) reject('引用目标名称已变化，请重新核对 '+id);
        return '';
      });
      if (/[<>]/.test(plain)) reject('引用标记损坏 '+id);
      if(source && (!text.trim() || /[@{}\[\]\\]/.test(plain.replace(/\\[\\@{}\[\]]/g,'')))) pending=true;
    }
  }
  return pending;
}
