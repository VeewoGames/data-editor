// @purpose Rebuild real table columns on draft commit while editing in the middle of a reference field.
// @expect The active editable node, selection, undo history and text after the caret survive.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {build} from 'vite';
import {chromium} from '@playwright/test';
import {referenceDirectory,bindReferenceText,readableReferenceText} from '../src/detail/inline-references.mjs';

const groups = [
  {type:'keyword',keyword:true,label:'关键词',items:[{id:'echo',name:'回声'},{id:'pulse',name:'脉冲'}]},
  {type:'object',label:'对象',items:[{id:'echo',name:'雾灯'},...Array.from({length:40},(_,i)=>({id:'light_'+i,name:'灯光'}))]},
];
const first = '<kw id="echo" mode="default">回声</kw>';
const second = '<kw id="pulse" mode="alt">脉冲</kw>';
const link = '<link type="object" id="echo">雾灯</link>';
test('reference indexes isolate versions, type, duplicate IDs, escapes and snapshots',()=>{
  const index = referenceDirectory(groups);
  assert.equal(referenceDirectory(groups),index);
  assert.equal(bindReferenceText('{回声}[脉冲]@对象{雾灯}',index),first+second+link);
  assert.equal(bindReferenceText('\\{回声}、@对象{灯光}、@其他{脉冲}、<tag>',index),'\\{回声}、@对象{灯光}、@其他{脉冲}、&lt;tag&gt;');
  const next = [{...groups[1],items:[{id:'echo',name:'新名'},{id:'new',name:'雾灯'},{id:'bad',name:'重'},{id:'bad',name:'复'}]}];
  assert.equal(readableReferenceText(link,next),'新名');
  assert.equal(bindReferenceText('@对象{重}',referenceDirectory(next)),'@对象{重}');
});

const entry='virtual:reference-editor';
const columns=fileURLToPath(new URL('../src/table/table-columns.tsx',import.meta.url)).replaceAll('\\','/');
const field=fileURLToPath(new URL('../src/detail/InlineTemplateField.tsx',import.meta.url)).replaceAll('\\','/');
const dom=fileURLToPath(new URL('../src/detail/inline-template-dom.mjs',import.meta.url)).replaceAll('\\','/');
const bundle=await build({configFile:false,logLevel:'silent',plugins:[{name:'reference-editor',
  resolveId(id){if(id===entry)return '\0'+entry;},
  load(id){if(id==='\0'+entry)return `
    import React from 'react'; import {createRoot} from 'react-dom/client';
    import {flexRender,getCoreRowModel,useReactTable} from '@tanstack/react-table';
    import {buildTableColumns,TableColumnsRuntimeProvider} from ${JSON.stringify(columns)};
    import {InlineTemplateField} from ${JSON.stringify(field)};
    import {serializeTemplateNodes} from ${JSON.stringify(dom)};
    const root=createRoot(document.querySelector('#root'));
    let references=${JSON.stringify(groups)},value={zh:'',en:'unchanged'},table=false,active=false;
    window.changes=[];window.dump=()=>serializeTemplateNodes(document.querySelector('[role="textbox"]'));
    window.update=opts=>{references=opts.references??references;table=opts.table??table;render();};
    function TableFixture(){
      const columns=buildTableColumns([{fieldName:'text',isTextTemplate:true,wrapped:true,width:300}]);
      const table=useReactTable({columns,data:[{text:value}],autoResetAll:false,getCoreRowModel:getCoreRowModel()});
      const cell=table.getRowModel().rows[0].getVisibleCells()[0];
      const runtime={
        inlineContext:{projectId:'isolated',sourcePath:'fixtures',templates:[
          {field:'text',languages:[{key:'zh',label:'中文'}],tableLanguage:'zh',references}]},
        textEditable:true,activeTextCellId:active,onActivateTextCell:id=>{active=id;render();},
        onDeactivateTextCell:()=>{active=null;render();},
        onEditCell:(_index,_row,_field,next)=>{value=next;window.changes.push(next.zh);render();}
      };
      const h=React.createElement;
      return h(TableColumnsRuntimeProvider,{value:runtime,headerState:{}},
        h('table',{style:{tableLayout:'fixed',width:300}},h('tbody',null,
          h('tr',null,h('td',null,flexRender(cell.column.columnDef.cell,cell.getContext()))),
          h('tr',{id:'next-row'},h('td',null,'下一行')))));
    }
    function render(){root.render(table?React.createElement(TableFixture):React.createElement(InlineTemplateField,{
      projectId:'isolated',sourcePath:'fixtures',rowId:'row',field:'text',value,table,
      definition:{field:'text',languages:[{key:'zh',label:'中文'},{key:'en',label:'English'}],tableLanguage:'zh',references},
      onChange:next=>{value=next;window.changes.push(next.zh);render();}
    }));}render();`;
  }}],build:{write:false,rollupOptions:{input:entry,output:{format:'iife'}}}});
const css=await readFile(new URL('../src/styles.css',import.meta.url),'utf8');
let browser;
test.before(async()=>{browser=await chromium.launch({headless:true,...(process.platform==='win32'?{channel:'chrome'}:{})});});
test.after(async()=>{await browser?.close();});
async function mount(t,table=false) {
  const page=await browser.newPage();
  t.after(()=>page.close());
  page.setDefaultTimeout(2600);
  await page.setContent('<div id="root" style="width:460px"></div><button id="outside">outside</button>');
  await page.addStyleTag({content:css});
  await page.addScriptTag({content:bundle.output.find(item=>item.type==='chunk').code});
  const editor=page.locator('[data-reference-editor]');
  await editor.waitFor();
  if(table){await page.evaluate(()=>window.update({table:true}));await page.locator('[data-cell-role="content"]').click();}
  await editor.focus();
  return {page,editor,insert:text=>page.keyboard.insertText(text),key:key=>page.keyboard.press(key),dump:()=>page.evaluate(()=>window.dump())};
}
// @purpose A save receipt used to add a second line under the editable text.
// @expect Pending, failed and successful saves keep the next row fixed. Escape still restores the last saved text.
test('autosave never shifts the next row or changes the cell height',async t=>{
  const {page,editor,insert,key}=await mount(t,true);
  const geometry=()=>editor.evaluate(el=>[
    el.closest('tr').getBoundingClientRect().height,
    document.getElementById('next-row').getBoundingClientRect().top,
    el.closest('.table-text-cell-editor').getBoundingClientRect().height,
  ]);
  const receipt=detail=>page.evaluate(async detail=>{
    window.dispatchEvent(new CustomEvent('inline-reference-receipt',{detail}));
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
  },detail);
  const before=await geometry();
  await insert('甲');
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const pending=await geometry();
  await page.waitForFunction(()=>window.changes.at(-1)==='甲');
  const flushed=await geometry();
  await receipt('保存失败');
  const failed=await geometry();
  await receipt('已保存');
  const saved=await geometry();
  t.diagnostic(JSON.stringify({before,pending,flushed,failed,saved}));
  for(const sample of [pending,flushed,failed,saved])assert.deepEqual(sample,before);
  assert.equal(await page.locator('.inline-reference-notice').count(),0);
  await insert('乙');
  await page.waitForFunction(()=>window.changes.at(-1)==='甲乙');
  assert.deepEqual(await geometry(),before);
  await receipt('草稿已保存');
  assert.deepEqual(await geometry(),before);
  await insert('丙');
  await key('Escape');
  await page.waitForFunction(()=>window.changes.at(-1)==='甲乙');
  assert.equal(await page.locator('tbody tr').first().innerText(),'甲乙');
});
test('table draft commits preserve the native caret and selection across column rebuilds',async t=>{
  const {page,editor,insert,key,dump}=await mount(t,true);
  const committed=text=>page.waitForFunction(expected=>window.changes.at(-1)===expected,text);
  await insert('甲乙丙丁');
  await committed('甲乙丙丁');
  const original=await editor.elementHandle();
  await editor.evaluate(el=>getSelection().collapse(el.firstChild,2));
  await insert('中');
  await committed('甲乙中丙丁');
  assert.equal(await original.evaluate(el=>el===document.activeElement),true);
  await insert('文');
  assert.equal(await dump(),'甲乙中文丙丁');
  await committed('甲乙中文丙丁');
  await key('Backspace');
  await key('Shift+ArrowLeft');
  await committed('甲乙中丙丁');
  assert.equal(await page.evaluate(()=>getSelection().toString()),'中');
  await insert('{回声}');
  await committed('甲乙'+first+'丙丁');
  await insert('后');
  assert.equal(await dump(),'甲乙'+first+'后丙丁');
});
for(const table of [false,true])test('direct binding, autosave, duplicate paging, atomic undo '+(table?'table':'detail'),async t=>{
  const {page,editor,insert,key,dump}=await mount(t,table);
  for (const c of '{回声}[脉冲]@对象{雾灯}') await insert(c);
  assert.equal(await dump(),first+second+link);
  await page.waitForFunction(expected=>window.changes.at(-1)===expected,first+second+link);
  await key('Backspace');assert.equal(await dump(),first+second);
  await key('Control+z');assert.equal(await dump(),first+second+link);
  await insert('@对象{灯光}');
  await page.getByRole('option').first().waitFor();
  assert((await page.getByRole('option').count())<=20);
  await key('Enter');assert.equal(await dump(),first+second+link+'@对象{灯光}');
  for(let i=0;i<40;i++)await key('ArrowDown');
  await key('Enter');
  assert.equal(await dump(),first+second+link+'<link type="object" id="light_39">灯光</link>');
  await page.locator('#outside').click();
  assert.match(await page.evaluate(()=>window.changes.at(-1)),/light_39/);
});

test('a large directory isolates searches, cancels stale pages and releases detached pickers',async t=>{
  const {page,editor,key,insert,dump}=await mount(t);
  await page.evaluate(()=>window.update({references:[{type:'item',label:'对象',
    items:Array.from({length:100000},(_,i)=>({id:'item_'+i,name:'物品'+i}))}]}));
  await page.locator('[data-reference-ready=true]').waitFor();
  await insert('@absent');
  await page.getByText('没有匹配的可用目标').waitFor();
  await key('Control+a');
  await insert('@item_99999');
  await page.getByRole('option').first().waitFor();
  await key('ArrowDown');
  await key('Enter');
  assert.equal(await dump(),'<link type="item" id="item_99999">物品99999</link>');
  await insert('@');
  for(let i=0;i<25;i++) await key('ArrowDown');
  await page.evaluate(()=>window.update({references:[{type:'item',label:'对象',items:[{id:'item_99999',name:'改名'}]}]}));
  await page.getByRole('listbox').waitFor({state:'detached'});
  assert.equal(await editor.locator('[data-template-link]').innerText(),'改名');
  for(let i=0;i<15;i++){
    await key('Backspace');await insert('@');await key('Escape');
    assert.equal(await page.locator('.inline-reference-picker').count(),0);
  }
});

test('Chromium IME composition waits for commit and both themes distinguish three reference types',async t=>{
  const {page,editor,insert,dump}=await mount(t);
  const cdp=await page.context().newCDPSession(page);
  await cdp.send('Input.imeSetComposition',{text:'{回声}',selectionStart:4,selectionEnd:4});
  assert.equal(await editor.locator('[data-reference-source]').count(),0);
  await cdp.send('Input.insertText',{text:'{回声}'});
  await editor.locator('[data-template-keyword=echo]').waitFor();
  await insert('[脉冲]@对象{雾灯}');
  assert.equal(await dump(),first+second+link);
  for(const theme of ['light','dark']){
    await page.evaluate(theme=>document.documentElement.dataset.theme=theme,theme);
    const colors=await editor.locator('[data-reference-state=valid]').evaluateAll(nodes=>nodes.map(node=>getComputedStyle(node).backgroundColor));
    assert.equal(new Set(colors).size,3);
    assert(!colors.includes('rgba(0, 0, 0, 0)'));
  }
});

test('caret query, Esc, relink, toggle, unlink, refresh, paste',async t=>{
  const {page,editor,insert,key,dump}=await mount(t);
  await insert('@');await key('Escape');assert.equal(await dump(),'@');
  await key('Backspace');await insert('@回声');await key('ArrowDown');await key('Enter');
  assert.equal(await dump(),first);
  await editor.locator('[data-template-keyword]').click();
  await page.getByText('切换为次词').click();
  assert.equal(await dump(),first.replace('default','alt'));
  await editor.locator('[data-template-keyword]').click();await page.getByText('换目标').click();
  await page.getByRole('option').filter({hasText:'雾灯'}).click();
  assert.equal(await dump(),link);
  await page.evaluate(()=>window.update({references:[{type:'object',label:'对象',items:[]}]}));
  await editor.locator('[data-reference-state="invalid"]').waitFor();
  await editor.locator('[data-template-link]').click();await page.getByText('解除引用').click();
  assert.equal(await dump(),'雾灯');
  await page.evaluate(references=>window.update({references}),groups);
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await editor.evaluate(element=>{const data=new DataTransfer();data.setData('text/plain','  {回声}[脉冲]@对象{雾灯} <x>');element.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}));});
  assert.equal(await dump(),'雾灯  '+first+second+link+' &lt;x&gt;');
});
