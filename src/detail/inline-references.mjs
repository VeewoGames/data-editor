// One directory per immutable definition snapshot. Do not share IDs across projects or versions.
const directories = new WeakMap();
const keyPattern = /^[a-z][a-z0-9_]{0,63}$/;
export const encodeReferenceText = text => text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const decode = text => text.replace(/&(amp|lt|gt|quot);/g, (_, key) => ({amp:'&',lt:'<',gt:'>',quot:'"'})[key]);

export function referenceDirectory(references) {
  let directory = directories.get(references);
  if (directory) return directory;
  const byType = new Map(), byLabel = new Map(), all = [];
  let keyword;
  for (const group of references) {
    const bucket = {...group, byId:new Map(), byName:new Map(), choices:[]};
    byType.set(group.type, bucket);
    if (group.keyword) keyword = bucket;
    else byLabel.set(group.label, bucket);
  }
  const listeners = new Set();
  directory = {byType, byLabel, keyword, all, ready:false, subscribe(listener) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }};
  directories.set(references, directory);

  // Count IDs first, so duplicate IDs are never eligible, even on different pages.
  function* prepare() {
    for (const group of byType.values()) {
      const {items, byId, byName, choices, type, label, keyword} = group;
      for (const item of items) {
        if (keyPattern.test(item.id)) byId.set(item.id, byId.has(item.id) ? null : item);
        yield;
      }
      for (const item of items) {
        if (byId.get(item.id) === item && item.name) {
          const choice = {...item, type, label, keyword, search:(item.name + '\n' + item.id).toLowerCase()};
          all.push(choice);
          choices.push(choice);
          let matches = byName.get(item.name);
          if (!matches) byName.set(item.name, matches = []);
          matches.push(choice);
        }
        yield;
      }
    }
    directory.ready = true;
    for (const notify of listeners) notify();
    listeners.clear();
  }
  const work = prepare();
  function batch() {
    const start = performance.now();
    do {
      for (let i = 0; i < 512; i++) if (work.next().done) return;
    } while (performance.now() - start < 5);
    setTimeout(batch, 0);
  }
  batch();
  return directory;
}

export function referenceSource(item, mode = 'default') {
  const body = encodeReferenceText(item.name).replaceAll('"','&quot;');
  return item.keyword ? '<kw id="' + item.id + '" mode="' + mode + '">' + body + '</kw>'
    : '<link type="' + item.type + '" id="' + item.id + '">' + body + '</link>';
}

// A snapshot is for reading only. Never resolve a saved tag by its display name.
export function* referenceParts(source, directory) {
  const tags = /<kw id="([a-z][a-z0-9_]{0,63})" mode="(default|alt)">([^<>]+)<\/kw>|<link type="([a-z][a-z0-9_]{0,63})" id="([a-z][a-z0-9_]{0,63})">([^<>]+)<\/link>|<[^>]*(?:>|$)/g;
  let offset = 0;
  for (const match of source.matchAll(tags)) {
    if (match.index > offset) yield {text:decode(source.slice(offset, match.index))};
    const [raw, kw, mode, keywordText, type, link, linkText] = match;
    const id = kw || link;
    if (!id) yield {raw,text:raw,state:'invalid',title:'引用标记损坏'};
    else {
      const group = kw ? directory.keyword : directory.byType.get(type);
      const target = directory.ready && group && !!kw === !!group.keyword ? group.byId.get(id) : undefined;
      const snapshot = decode(keywordText || linkText);
      const name = target?.name || snapshot;
      const text = kw ? (mode === 'alt' ? '[' + name + ']' : '{' + name + '}') : name;
      const state = !directory.ready ? 'checking' : target ? 'valid' : 'invalid';
      const reason = !directory.ready ? '核对中' : !group || !!kw !== !!group.keyword ? '类别不存在'
        : target === null ? 'ID 重复' : !target ? '目标缺失或已停用'
        : snapshot !== name ? '名称已更新，原文为「' + snapshot + '」' : '有效';
      const title = [group?.label || type || '关键词', id, reason, target?.description].filter(Boolean).join(' · ');
      yield {raw, text, name, id, type:group?.type ?? type, mode, state, title};
    }
    offset = match.index + raw.length;
  }
  if (offset < source.length) yield {text:decode(source.slice(offset))};
}

export function readableReferenceText(source, references) {
  const directory = referenceDirectory(references);
  let text = '';
  for (const part of referenceParts(String(source ?? ''), directory)) text += part.text;
  return text;
}

// A newly ambiguous name must go back to the author. Keep previously persisted
// occurrences and explicit selections made against an already ambiguous name.
export function reconsiderReferences(source,saved,previous,next) {
  const counts=new Map();
  for(const part of referenceParts(saved,previous)) {
    if(part.id) counts.set(part.raw,(counts.get(part.raw)??0)+1);
  }
  let output='';
  for(const part of referenceParts(source,previous)) {
    if(!part.id) {output+=part.raw??encodeReferenceText(part.text);continue;}
    const count=counts.get(part.raw)??0;
    const group=previous.byType.get(part.type);
    const updated=next.byType.get(part.type);
    if(count) counts.set(part.raw,count-1);
    if(!count && group?.byName.get(part.name)?.length===1 &&
       (updated?.byName.get(part.name)?.length>1 || updated?.byId.get(part.id)?.name!==part.name)) {
      output+=encodeReferenceText(part.mode?part.text:'@'+group.label+'{'+part.name+'}');
    } else output+=part.raw;
  }
  return output;
}

// The first alternative consumes escaped delimiters before matching a token.
// Inactive drafts are shown as pending, even if an edit later makes a name unique.
export function* referenceInputs(text, directory) {
  const syntax = /\\[\\@{}\[\]]|(?:@([^\s@{}\[\]\\]+))?(\{)([^{}\[\]\\\n]*)(\})?|\[([^{}\[\]\\\n]*)(\])?/g;
  for (const match of text.matchAll(syntax)) {
    const [raw, label, brace, primary, right, secondary, square] = match;
    if (raw.startsWith('\\')) continue;
    const group = label ? directory.byLabel.get(label) : directory.keyword;
    const name = brace ? primary : secondary;
    const mode = brace ? 'default' : 'alt';
    const complete = !!(right || square);
    const choices = directory.ready && complete ? group?.byName.get(name) ?? [] : [];
    const state = !directory.ready ? 'checking' : complete && !choices.length ? 'invalid' : 'pending';
    const title = !directory.ready ? '核对中' : !complete ? '待绑定，标记未闭合' : !group ? '没有这个引用类别'
      : !choices.length ? '没有匹配的可用目标' : '待绑定，点击选择目标';
    yield {raw, start:match.index, end:match.index + raw.length, label, name, mode, choices, complete, state, title};
  }
}

export function bindReferenceText(text, directory) {
  let source = '', offset = 0;
  for (const input of referenceInputs(text, directory)) {
    if (input.choices.length !== 1) continue;
    source += encodeReferenceText(text.slice(offset,input.start)) + referenceSource(input.choices[0],input.mode);
    offset = input.end;
  }
  return source + encodeReferenceText(text.slice(offset));
}
