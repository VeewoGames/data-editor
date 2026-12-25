import {forwardRef,useState,useLayoutEffect,useRef,useImperativeHandle,useMemo} from 'react';
import {createPortal} from 'react-dom';
import type {InlineReferences} from './useInlineTemplateDefinitions';

export type Choice = {id:string;type:string;label:string;name:string;description?:string;keyword?:boolean;search:string};
export type Picker = {
  range:Range; query:string; choices:Choice[]; mode?:string; target?:HTMLElement;
  fixed?:boolean; title?:string; action?:boolean;
};
type Props = {
  popup:Picker; groups:InlineReferences;
  choose:(item:Choice)=>void; switchMode:()=>void; unlink:()=>void; replace:()=>void;
};
export type PickerHandle = {key:(key:string)=>boolean};
const height = 48, visible = 8;

export const ReferencePicker = forwardRef<PickerHandle, Props>(function ReferencePicker(
  {popup,groups,choose,switchMode,unlink,replace},ref
) {
  const [type,setType] = useState('');
  const [top,setTop] = useState(0);
  const [selected,setSelected] = useState(-1);
  const list = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const [filter,setFilter] = useState('');
  const query = popup.target && !popup.fixed ? filter : popup.query;
  // Search only until the next screen is filled. The cursor belongs to this query/version.
  const page = useMemo(() => {
    const term = popup.fixed ? '' : query.toLowerCase();
    if (!term && !type) return {matches:popup.choices,position:popup.choices.length};
    return {matches:[] as Choice[],position:0};
  }, [popup,type,query]);
  const [,redraw] = useState(0);
  useLayoutEffect(()=>{
    setTop(0);
    setSelected(-1);
    if (list.current) list.current.scrollTop = 0;
  },[page]);
  useLayoutEffect(()=>{
    let timer:number|undefined;
    function find() {
      const start = performance.now(), term = query.toLowerCase();
      const initial = page.matches.length;
      while (page.position < popup.choices.length && page.matches.length < top + 2*visible + 1) {
        const item = popup.choices[page.position++];
        if ((!type || item.type === type) && item.search.includes(term)) page.matches.push(item);
        if (page.position % 1024 === 0 && performance.now() - start >= 4) {
          timer = window.setTimeout(find, 0);
          break;
        }
      }
      if (initial !== page.matches.length || timer === undefined || page.position === popup.choices.length) {
        redraw(n=>n+1);
      }
    }
    find();
    return ()=>window.clearTimeout(timer);
  },[page,top,popup,type,query]);

  useLayoutEffect(()=>{
    const element = box.current!;
    const place = () => {
      const rect = popup.target?.getBoundingClientRect() ?? popup.range.getBoundingClientRect();
      const left = Math.min(rect.left,window.innerWidth-element.offsetWidth-8);
      const below = rect.bottom + 5;
      element.style.left = Math.max(8,left)+'px';
      element.style.top = (below + element.offsetHeight <= window.innerHeight-8
        ? below : Math.max(8,rect.top-5-element.offsetHeight))+'px';
    };
    const observer = new ResizeObserver(place);
    observer.observe(element);
    place();
    window.addEventListener('resize',place);
    window.addEventListener('scroll',place,true);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('resize',place);
      window.removeEventListener('scroll',place,true);
    };
  },[popup]);

  useImperativeHandle(ref,()=>({key(key) {
    if (popup.action) return false;
    if (key === 'Enter') {
      if (page.matches[selected]) choose(page.matches[selected]);
      return true;
    }
    if (key !== 'ArrowDown' && key !== 'ArrowUp') return false;
    if (!page.matches.length) return true;
    const next = Math.max(0,Math.min(page.matches.length-1,selected+(key==='ArrowDown'?1:-1)));
    setSelected(next);
    const el = list.current!;
    if (next*height < el.scrollTop) el.scrollTop = next*height;
    if ((next+1)*height > el.scrollTop + el.clientHeight) el.scrollTop = (next+1)*height - el.clientHeight;
    setTop(Math.floor(el.scrollTop/height));
    return true;
  }}));
  const first = Math.max(0,top-2);
  const token=popup.target?.dataset;
  const group=groups.find(item=>token?.templateKeyword ? item.keyword : item.type===token?.templateLinkType);
  return createPortal(<div ref={box} className="inline-reference-picker"
    onMouseDown={event=>{event.stopPropagation();if(!(event.target instanceof HTMLInputElement))event.preventDefault();}}
    onClick={event=>event.stopPropagation()} onPointerDown={event=>event.stopPropagation()}>
    {popup.action ? <>
      <div className="inline-reference-info">{popup.title}</div>
      {group?.target && token?.referenceState==='valid' && <button type="button" onClick={()=>{
        const detail={config:group.target,id:token.templateKeyword??token.templateLink};
        window.dispatchEvent(new CustomEvent('open-inline-reference',{detail}));
      }}>查看目标</button>}
      <button type="button" onClick={replace}>换目标</button>
      {popup.mode && <button type="button" onClick={switchMode}>{popup.mode==='alt'?'切换为主词':'切换为次词'}</button>}
      <button type="button" onClick={unlink}>解除引用</button>
    </> : <>
      {popup.target && !popup.fixed
        ? <input aria-label="换目标" placeholder="搜索名称或 ID" value={filter} onChange={event=>setFilter(event.target.value)}/>
        : <div className="inline-reference-info">{popup.fixed ? '选择同名目标 · ' + query : '@' + (query || ' 搜索名称或 ID')}</div>}
      {!popup.fixed && <div className="inline-reference-types">
        <button type="button" aria-pressed={!type} onClick={()=>setType('')}>全部</button>
        {groups.map(group=><button type="button" key={group.type} aria-pressed={type===group.type}
          onClick={()=>setType(group.type)}>{group.label}</button>)}
      </div>}
      <div role="listbox" ref={list} style={{maxHeight:'min(50vh, '+visible*height+'px)',overflowY:'auto'}}
        onScroll={event=>setTop(Math.floor(event.currentTarget.scrollTop/height))}>
        {!page.matches.length && <div className="inline-reference-info">
          {page.position < popup.choices.length ? '核对中' : '没有匹配的可用目标'}</div>}
        <div style={{height:page.matches.length*height,position:'relative'}}>
          {page.matches.slice(first,first+visible+4).map((item,i)=>
            <button key={item.type+':'+item.id} type="button" role="option" aria-selected={first+i===selected}
              style={{height,top:(first+i)*height}} onClick={()=>choose(item)}
              title={[item.label,item.name,item.id,item.description].filter(Boolean).join(' · ')}>
              <span>{item.name} · {item.label} {item.description}</span>
              <small>{item.id}</small>
            </button>)}
        </div>
      </div>
    </>}
  </div>,document.body);
});
