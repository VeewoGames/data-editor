import {useLayoutEffect, useRef, useState} from 'react';
import type {ActiveTextEditorRegistrar} from '../editing';
import {useReferenceIndex, type InlineReferences} from './useInlineTemplateDefinitions';
import {referenceNodes, serializeReferenceNodes} from './inline-template-dom.mjs';
import {referenceSource, referenceInputs, bindReferenceText, encodeReferenceText, referenceParts} from './inline-references.mjs';
import {ReferencePicker, type Picker, type PickerHandle} from './ReferencePicker';

type Props = {
  identity:string; scope:string; source:string; references:InlineReferences; register?:ActiveTextEditorRegistrar;
  label:string; table?:boolean; wrapped?:boolean; onDeactivate?:()=>void; onChange:(source:string)=>void;
};

export function ReferenceDisplay({source,references,wrapped}:{source:string;references:InlineReferences;wrapped?:boolean}) {
  const ref = useRef<HTMLSpanElement>(null);
  const {directory,ready} = useReferenceIndex(references);
  useLayoutEffect(()=>{ref.current?.replaceChildren(referenceNodes(source,directory));},[source,directory,ready]);
  return <span ref={ref} className="inline-template-surface inline-template-display"
    style={{display:'block',minWidth:0,maxWidth:'100%',overflow:wrapped?'visible':'hidden',
      whiteSpace:wrapped?'normal':'nowrap',textOverflow:'ellipsis'}}/>;
}

function select(range:Range) {
  const selection = window.getSelection()!;
  selection.removeAllRanges();
  selection.addRange(range);
}

function selectionIn(element:HTMLElement) {
  const selection = window.getSelection();
  const range = selection?.rangeCount ? selection.getRangeAt(0) : null;
  return range && element.contains(range.commonAncestorContainer) ? range : null;
}

export function ReferenceEditor({identity,scope,source,references,register,label,table,wrapped,onDeactivate,onChange}:Props) {
  const {directory,ready} = useReferenceIndex(references);
  const ref = useRef<HTMLDivElement>(null);
  const picker = useRef<PickerHandle>(null);
  const [popup,setPopup] = useState<Picker|null>(null);
  const [message,setMessage] = useState('');
  const awaiting = useRef(false);
  const composing = useRef(false);
  const cancelled = useRef<Range|null>(null);
  const replacing = useRef(false);
  const initial = useRef(source);
  const last = useRef(source);
  const dirty = useRef(false);
  const waitingForIndex = useRef(false);
  const timer = useRef<number>();
  const notify = (value:boolean)=>{
    if (dirty.current === value) return;
    dirty.current = value;
    window.dispatchEvent(new CustomEvent('inline-reference-draft',{detail:{identity,dirty:value}}));
  };
  function flush() {
    if (!ref.current || composing.current || !dirty.current) return;
    clearTimeout(timer.current);
    const value = serializeReferenceNodes(ref.current);
    if (last.current !== value) {
      last.current = value;
      onChange(value);
    }
    notify(false);
  }
  const current = useRef(flush);
  current.current = flush;
  const handle = useRef({identityKey:identity,flushDraft:()=>current.current()});
  function changed() {
    awaiting.current=true;
    notify(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(()=>current.current(),180);
  }

  useLayoutEffect(()=>{
    const receive=(event:Event)=>{
      if(!awaiting.current || dirty.current) return;
      const detail=(event as CustomEvent).detail;
      // The toolbar owns save feedback. A receipt only advances the Escape
      // baseline here, without inserting a line into the editable cell.
      if(detail!=='保存失败') {
        awaiting.current=false;
        initial.current=last.current;
      }
    };
    window.addEventListener('inline-reference-receipt',receive);
    return ()=>window.removeEventListener('inline-reference-receipt',receive);
  },[identity]);

  // Native insertHTML records both the selected range and the replacement for Ctrl+Z.
  // Build HTML only from DOM text/dataset, never from clipboard or authored HTML.
  function replace(range:Range, value:string) {
    const root = ref.current!;
    if (!root.contains(range.commonAncestorContainer)) return;
    const buffer = document.createElement('div');
    buffer.append(referenceNodes(value,directory));
    replacing.current = true;
    try {
      root.focus();
      select(range);
      document.execCommand(value ? 'insertHTML' : 'delete', false, buffer.innerHTML);
      // Chromium ends insertHTML inside the last non-editable span.
      const anchor = window.getSelection()?.anchorNode;
      const inserted = anchor?.parentElement?.closest('[data-reference-state]');
      if (inserted && root.contains(inserted)) {
        const after = document.createRange();
        after.setStartAfter(inserted);
        after.collapse(true);
        select(after);
      }
    } finally {
      replacing.current = false;
    }
    setPopup(null);
    setMessage('');
    changed();
  }
  function inspectDraft(target:HTMLElement) {
    const input = referenceInputs(target.textContent ?? '',directory).next().value;
    if (!input || !ready) return;
    const range = document.createRange();
    range.selectNode(target);
    setPopup({range,query:input.name,choices:input.choices.length ? input.choices : directory.all,
      mode:input.mode,fixed:!!input.choices.length,target});
  }

  function inspect(inserted?:string|null) {
    const caret = selectionIn(ref.current!);
    setPopup(null);
    setMessage('');
    if (!caret?.collapsed) return;
    if (!ready) { waitingForIndex.current=true; return; }
    const node = caret.startContainer;
    if (!(node instanceof Text)) return;
    const before = node.data.slice(0,caret.startOffset);
    const range = caret.cloneRange();
    if (inserted && inserted.length>1 && before.endsWith(inserted) &&
        [...referenceInputs(inserted,directory)].filter(input=>input.complete).length>1) {
      range.setStart(node,before.length-inserted.length);
      replace(range,bindReferenceText(inserted,directory));
      return;
    }
    const draft = node.parentElement?.closest<HTMLElement>('[data-reference-state]:not([data-reference-source])');
    if (draft) {
      const input = referenceInputs(node.data,directory).next().value;
      if (!input) {
        delete draft.dataset.referenceState;
        draft.removeAttribute('title');
      } else {
        draft.dataset.referenceState = input.state;
        draft.title = input.title;
        if (input.complete && input.end === node.length && input.start===0) {
          range.selectNode(draft);
          if (input.choices.length===1) replace(range,referenceSource(input.choices[0],input.mode));
          else if (input.choices.length>1) inspectDraft(draft);
          else setMessage(input.title);
          return;
        }
      }
    }
    const tail = before.at(-1);
    if (tail === '}' || tail === ']') {
      for (const input of referenceInputs(before,directory)) {
        if (!input.complete || input.end !== before.length) continue;
        range.setStart(node,input.start);
        if (input.choices.length === 1) replace(range,referenceSource(input.choices[0],input.mode));
        else {
          replace(range,encodeReferenceText(input.raw));
          const drafts = ref.current!.querySelectorAll<HTMLElement>('[data-reference-state]:not([data-reference-source])');
          const found = [...drafts].find(item=>item.textContent===input.raw && selectionIn(ref.current!)?.comparePoint(item,0)===0)
            ?? [...drafts].reverse().find(item=>item.textContent===input.raw);
          if (found && input.choices.length) inspectDraft(found);
          else setMessage(input.title);
        }
        return;
      }
    }
    const at = before.lastIndexOf('@');
    if (cancelled.current?.startContainer===node && cancelled.current.startOffset===at) return;
    cancelled.current=null;
    if (at >= 0 && !/[\s{}\[\]\\]/.test(before.slice(at+1)) && (before.slice(0,at).match(/\\+$/)?.[0].length ?? 0)%2===0) {
      range.setStart(node,at);
      setPopup({range,query:before.slice(at+1),choices:directory.all});
    }
  }

  useLayoutEffect(()=>{
    const root = ref.current!;
    root.replaceChildren(referenceNodes(source,directory));
    if (table) {
      root.focus();
      const range = document.createRange();
      range.selectNodeContents(root);
      range.collapse(false);
      select(range);
    }
    return ()=>{
      current.current();
      clearTimeout(timer.current);
      register?.(null,handle.current);
    };
  },[identity]);
  useLayoutEffect(()=>{
    if (source===last.current || dirty.current) return;
    ref.current!.replaceChildren(referenceNodes(source,directory));
    initial.current = last.current = source;
  },[source]);

  useLayoutEffect(()=>{
    setPopup(null);
    const root = ref.current!;
    // Refresh only chips, keeping native text nodes (and their selection) intact.
    for (const chip of root.querySelectorAll<HTMLElement>('[data-reference-source]')) {
      const part = referenceParts(chip.dataset.referenceSource!,directory).next().value;
      if (!part) continue;
      chip.textContent = part.text;
      chip.title = part.title ?? '';
      chip.dataset.referenceState = part.state;
    }
    if (ready && waitingForIndex.current && !composing.current && document.activeElement===root) {
      waitingForIndex.current=false;
      inspect();
    }
  },[directory,ready]);

  function copy(event:React.ClipboardEvent,cut=false) {
    const range = selectionIn(ref.current!);
    if (!range || range.collapsed) return;
    event.preventDefault();
    event.stopPropagation();
    const fragment = range.cloneContents();
    event.clipboardData.setData('application/x-inline-template',JSON.stringify({scope,source:serializeReferenceNodes(fragment)}));
    event.clipboardData.setData('text/plain',range.toString());
    if (cut) replace(range,'');
  }
  function paste(event:React.ClipboardEvent) {
    event.preventDefault();
    event.stopPropagation();
    const range = selectionIn(ref.current!);
    if (!range) return;
    const data = event.clipboardData;
    const plain = data.getData('text/plain').replace(/\r\n?/g,'\n');
    const raw = data.getData('application/x-inline-template');
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed.scope===scope && typeof parsed.source==='string') {
          replace(range,parsed.source);
          return;
        }
      } catch { /* Foreign clipboard data has no trusted identity. */ }
      replace(range,encodeReferenceText(plain));
      setMessage('关联未携带，请重新绑定');
      return;
    }
    replace(range,bindReferenceText(plain,directory));
    const ambiguous = [...ref.current!.querySelectorAll<HTMLElement>('[data-reference-state="pending"]')].find(
      node=>referenceInputs(node.textContent,directory).next().value?.choices.length>1);
    if (ambiguous) inspectDraft(ambiguous);
  }

  function key(event:React.KeyboardEvent) {
    if (composing.current || event.nativeEvent.isComposing || event.keyCode===229) {
      event.stopPropagation();
      return;
    }
    if (popup) {
      if (event.key==='Escape' || picker.current?.key(event.key)) {
        event.preventDefault();
        event.stopPropagation();
        if (event.key==='Escape') { cancelled.current=popup.range; ref.current?.focus(); setPopup(null); }
        return;
      }
      if (event.target!==ref.current) return;
      if (['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) setPopup(null);
    }
    if (event.key==='Enter' || (table && event.key==='Escape')) {
      event.preventDefault();
      event.stopPropagation();
      if (table) {
        if (event.key==='Escape') {
          ref.current!.replaceChildren(referenceNodes(initial.current,directory));
          changed();
        }
        ref.current!.blur();
      } else {
        document.execCommand('insertLineBreak');
      }
    }
  }
  const body = <div ref={ref} contentEditable suppressContentEditableWarning role="textbox" aria-label={label}
    aria-multiline="true" aria-expanded={!!popup} data-reference-editor="" data-reference-ready={String(ready)}
    className={'inline-template-surface '+(table?'inline-template-table-input':'detail-input detail-textarea')}
    style={table?{whiteSpace:'pre-wrap',border:0,outline:0,padding:0,width:'100%',minWidth:0,
      font:'inherit',lineHeight:'inherit',background:'transparent',userSelect:'text',cursor:'text'}:{whiteSpace:'pre-wrap',minHeight:74}}
    onFocus={()=>register?.(handle.current)}
    onCompositionStart={()=>{composing.current=true;setPopup(null);}}
    onCompositionEnd={()=>{composing.current=false;changed();queueMicrotask(()=>{if(ref.current)inspect();});}}
    onInput={event=>{
      if (replacing.current) return;
      changed();
      const input = event.nativeEvent as InputEvent;
      if (input.isComposing || composing.current) return;
      if (input.inputType?.startsWith('history')) {setPopup(null);return;}
      inspect(input.data);
    }}
    onCopy={event=>copy(event)} onCut={event=>copy(event,true)} onPaste={paste}
    onClick={event=>{
      setPopup(null);
      const target = (event.target as HTMLElement).closest<HTMLElement>('[data-reference-state]');
      if (!target || !ready) return;
      if (!target.dataset.referenceSource) {inspectDraft(target);return;}
      const range = document.createRange();
      range.selectNode(target);
      setPopup({range,query:'',choices:directory.all,mode:target.dataset.templateKeywordMode,
        target,title:target.title,action:true});
    }}/>;

  return <div className="inline-reference-field" onKeyDown={key} onBlur={event=>{
    if (event.relatedTarget instanceof Element && (event.relatedTarget.closest('.inline-reference-picker') || event.relatedTarget===ref.current)) return;
    setPopup(null);
    composing.current=false;
    flush();
    register?.(null,handle.current);
    onDeactivate?.();
  }}>
    {body}
    {(!ready || message) && <span className="inline-reference-notice" role="status">{!ready?'核对中':message}</span>}
    {popup && <ReferencePicker ref={picker} popup={popup} groups={references}
      choose={choice=>replace(popup.range,referenceSource(choice,popup.mode))}
      replace={()=>setPopup({...popup,action:false})}
      unlink={()=>{
        const part = referenceParts(popup.target!.dataset.referenceSource!,directory).next().value;
        if (part) replace(popup.range,encodeReferenceText(part.name ?? part.text));
      }}
      switchMode={()=>{
        const part = referenceParts(popup.target!.dataset.referenceSource!,directory).next().value;
        replace(popup.range,referenceSource({...part,keyword:true},popup.mode==='alt'?'default':'alt'));
      }}/>}
  </div>;
}
