import { memo,useEffect,useLayoutEffect,useMemo,useRef,useState,type ComponentProps,type KeyboardEvent as Key,type PointerEvent as Press,type ReactNode } from 'react';
import { ArrowUpRight,Minus,Plus } from 'lucide-react';
import { rotate,type Rect } from '../house/geometry';
import type { Floor,Pt,Room } from '../house/model';
import type { Placed } from '../house/nav';
import { PlanDrawing } from '../plan/PlanDrawing';
import { Slider } from '../studio/controls';
import '../plan/plan.css';
import './arrange.css';

/** Which kitchen, living room or table, when the house has several. */
export function Which({label,list,value,choose}:{label:string;list:readonly {id:string;name:string}[];value:string;choose:(id:string)=>void}){
  return list.length<2?null:<label className="arrWhich"><span>{label}</span>
    <select dir="auto" value={value} onChange={e=>choose(e.currentTarget.value)}>{list.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select>
  </label>;
}
/** The place that a tool is about: the one that was chosen, or the one that the visitor walks into. */
export function useSpot<T extends {id:string;room:Room}>(list:readonly T[],roomId:string|null){
  const [id,choose]=useState(list[0]?.id),spot=list.find(s=>s.id===id)??list[0];
  useEffect(()=>{
    const here=list.find(s=>s.room.id===roomId);
    if(here&&spot?.room.id!==roomId)choose(here.id);
  },[roomId]);
  return [spot,choose] as const;
}
export function Tabs<T extends string>({label,tabs,value,choose}:{label:string;tabs:readonly (readonly [T,string])[];value:T;choose:(tab:T)=>void}){
  return <div className="seg arrTabs" role="group" aria-label={label}>
    {tabs.map(([key,text])=><button key={key} aria-pressed={value===key} onClick={()=>choose(key)}>{text}</button>)}
  </div>;
}
/** Says what is missing, and offers to bring it in. */
export function Missing({icon,title,children}:{icon:ReactNode;title:string;children:ReactNode}){
  return <div className="arrMissing">{icon}<p>{title}</p>{children}</div>;
}

export interface Option<T> {key:T;text:string;icon?:ReactNode;/** Why it cannot be chosen now. */no?:string}
/** One out of a few. A choice for which there is no room says so. */
export function Choice<T extends string|number>({label,options,value,select,view,tiles,look,say}:{
  label:string;options:readonly Option<T>[];value:T|undefined;select:(key:T)=>void;view?:()=>void;/** Larger buttons with a small picture. */tiles?:boolean;/** Points at a choice, or away from it. */look?:(key:T|undefined)=>void;
  /** Tells somebody without a mouse why a choice is not open. */
  say?:(text:string)=>void;
}){
  return <div className="wallChoice arrChoice">
    {view?<button className="wallJump eyebrow" aria-label={`View ${label.toLowerCase()}`} onClick={view}>{label}<ArrowUpRight/></button>:<span className="eyebrow">{label}</span>}
    <div className={tiles?'arrTiles':'seg'} role="group" aria-label={label} onPointerLeave={()=>look?.(undefined)}>
      {options.map(({key,text,icon,no})=><button key={key} aria-pressed={value===key} aria-disabled={no?true:undefined} title={no??text} onClick={()=>{if(no)say?.(no);else select(key);}}
        onPointerEnter={e=>{if(e.pointerType==='mouse')look?.(no?undefined:key);}} onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))look?.(no?undefined:key);}} onBlur={()=>look?.(undefined)}>{icon}{text}</button>)}
    </div>
  </div>;
}
/** Always there, also when all is well: buttons below it must not move away under a finger. */
export const Advice=({hint,fine}:{hint:string;fine:string})=><p className="arrHint" role="status" data-tight={!!hint}>{hint||fine}</p>;
/** A small number that goes up and down by one. */
export function Count({label,value,least,most,note,set}:{label:string;value:number;least:number;most:number;note?:string;set:(n:number)=>void}){
  return <div className="arrCount" role="group" aria-label={label}>
    <span>{label}{note&&<small>{note}</small>}</span>
    <button aria-label={`Fewer ${label.toLowerCase()}`} disabled={value<=least} onClick={()=>set(value-1)}><Minus/></button>
    <output aria-live="polite">{value}</output>
    <button aria-label={`More ${label.toLowerCase()}`} disabled={value>=most} onClick={()=>set(value+1)}><Plus/></button>
  </div>;
}
/** A slider that is tried out while it moves, and counts when it is let go. */
export function Trial({value,preview,commit,...rest}:Omit<ComponentProps<typeof Slider>,'update'|'done'>&{preview:(n:number|undefined)=>void;commit:(n:number)=>void}){
  const [draft,setDraft]=useState<number>();
  return <Slider {...rest} value={draft??value} update={n=>{setDraft(n);preview(n);}} done={n=>{
    setDraft(undefined);
    if(n===value)preview(undefined);else commit(n);
  }}/>;
}

/** Works through a list of questions between the frames. What somebody asks for in the meantime is answered at once. */
export function useAnswers<K extends string,V>(keys:readonly K[],answer:(k:K)=>V,on:readonly unknown[]){
  const book=useMemo(()=>new Map<K,V>(),on),[,tell]=useState(0),now=useRef(answer);
  now.current=answer;
  useEffect(()=>{
    let timer=0;
    const next=()=>{
      const k=keys.find(q=>!book.has(q));
      if(k===undefined)return;
      book.set(k,now.current(k));tell(n=>n+1);
      timer=window.setTimeout(next,0);
    };
    timer=window.setTimeout(next,20);
    return ()=>window.clearTimeout(timer);
  },[book]);
  return {
    /** The answer, if it is known by now. */
    known:(k:K)=>book.get(k),has:(k:K)=>book.has(k),
    ask(k:K){if(!book.has(k))book.set(k,now.current(k));return book.get(k)!;},
  };
}

// ---- A room to scale -------------------------------------------------------------------------

/** How a drawing shows the plan. */
export interface Sheet {/** Metres in a pixel. */px:number;/** From the plan to the drawing. */on(p:Pt):Pt;/** Transform for what is drawn in metres of the plan. */plan:string}
/** Follows the pointer from the place where it took hold of something. */
export interface Grip {move(to:Pt):void;/** `keep` is false if it was called off. */end(keep:boolean):void}
/** The size of a pixel in the metres of a drawing that fits into its box. */
export function useScale(w:number,h:number){
  const svg=useRef<SVGSVGElement>(null),[px,setPx]=useState(.02);
  useLayoutEffect(()=>{
    const el=svg.current!,read=()=>{const r=el.getBoundingClientRect();if(r.width&&r.height)setPx(Math.max(w/r.width,h/r.height));},ro=new ResizeObserver(read);
    ro.observe(el);read();
    return ()=>ro.disconnect();
  },[w,h]);
  return [svg,px] as const;
}
const Plan=memo(PlanDrawing);
/** A part of a floor, drawn to scale and turned as it is easiest to read. */
export function RoomMap({floor,pieces,frame,turn=0,label,className='',grab,arrow,children}:{
  floor:Floor;/** Furniture that belongs to the background. */pieces:readonly Placed[];/** The part to show, in the plan after it is turned. */frame:Rect;turn?:number;label:string;className?:string;
  grab?:(at:Pt,reach:number)=>Grip|undefined;/** Moves with the arrow keys, by steps in the plan as it is shown. */arrow?:(dx:number,dy:number,e:Key)=>void;children:(s:Sheet)=>ReactNode;
}){
  const w=frame.X-frame.x,h=frame.Y-frame.y,[svg,px]=useScale(w,h),held=useRef<{id:number;grip:Grip}|null>(null),page=useRef<{id:number;y:number;at:Element}|null>(null);
  useEffect(()=>()=>{held.current?.grip.end(false);},[]);
  const on=(p:Pt):Pt=>{const [x,y]=rotate(p,-turn);return [x,-y];};
  const under=(e:Press):Pt=>{const m=svg.current!.getScreenCTM()!.inverse();return rotate([m.a*e.clientX+m.c*e.clientY+m.e,-(m.b*e.clientX+m.d*e.clientY+m.f)],turn);};
  const end=(e:Press,keep:boolean)=>{const q=held.current;if(q?.id!==e.pointerId)return;held.current=null;q.grip.end(keep);};
  return <svg ref={svg} className={`arrMap ${className}`} viewBox={`${frame.x} ${-frame.Y} ${w} ${h}`} style={{aspectRatio:`${w}/${h}`}} role={arrow?'group':'img'} aria-label={label} tabIndex={arrow?0:undefined}
    onKeyDown={arrow&&(e=>{
      const to=({ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,1],ArrowDown:[0,-1]} as Partial<Record<string,Pt>>)[e.key];
      if(e.key==='Escape'&&held.current){held.current.grip.end(false);held.current=null;e.stopPropagation();return;}
      if(!to)return;
      e.preventDefault();e.stopPropagation();
      arrow(...rotate(to,turn),e);
    })}
    onPointerDown={grab&&(e=>{
      if(e.button||held.current)return;
      const grip=grab(under(e),(e.pointerType==='touch'?20:9)*px),panel=e.currentTarget.closest('.kitchenPanel');
      if(grip)held.current={id:e.pointerId,grip};
      // A finger beside the furniture scrolls the panel as it does elsewhere.
      else if(e.pointerType==='touch'&&panel)page.current={id:e.pointerId,y:e.clientY,at:panel};
      else return;
      e.currentTarget.setPointerCapture(e.pointerId);
    })}
    onPointerMove={grab&&(e=>{
      const q=page.current;
      if(held.current?.id===e.pointerId)held.current.grip.move(under(e));
      else if(q?.id===e.pointerId){q.at.scrollTop-=e.clientY-q.y;q.y=e.clientY;}
    })} onPointerUp={e=>{page.current=null;end(e,true);}} onPointerCancel={e=>{page.current=null;end(e,false);}}>
    <g transform={`scale(1 -1) rotate(${-turn}) scale(1 -1)`}><Plan floor={floor} pieces={pieces} labels={false}/></g>
    {children({px,on,plan:`scale(1 -1) rotate(${-turn})`})}
  </svg>;
}
/** A distance with its number, beside the line where it is too short to carry it. */
export function Span({a,b,px,text,tight}:{a:Pt;b:Pt;px:number;text:string;tight?:boolean}){
  const dx=b[0]-a[0],dy=b[1]-a[1],l=Math.hypot(dx,dy)||1,n:Pt=[-dy/l,dx/l],t=3.5*px,flat=Math.abs(dx)>Math.abs(dy),wide=text.length*6.6*px+6*px,off=l<(flat?wide:17*px)?(flat?11*px:wide/2+5*px):0;
  const x=(a[0]+b[0])/2+Math.abs(n[0])*off,y=(a[1]+b[1])/2-Math.abs(n[1])*off,tick=([u,v]:Pt)=>`M${u-n[0]*t} ${v-n[1]*t}L${u+n[0]*t} ${v+n[1]*t}`;
  return <g className="arrSpan" data-tight={tight}>
    <path d={`M${a[0]} ${a[1]}L${b[0]} ${b[1]}${tick(a)}${tick(b)}`}/>
    <text x={x} y={y} dy=".35em" fontSize={11.5*px} strokeWidth={3.5*px}>{text}</text>
  </g>;
}
