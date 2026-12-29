import { memo,useEffect,useRef,type ReactNode,type RefObject,type PointerEvent as Press } from 'react';
import type { CarSpot,Floor,Pt } from '../../house/model';
import type { Rect } from '../../house/geometry';
import type { Shown } from '../../plan/PieceMark';
import { PlanDrawing } from '../../plan/PlanDrawing';
import { North,ScaleBar } from '../../plan/PlanParts';
import { useView } from '../../plan/useView';
import { ZoomTools } from './parts';
import { stillness,type Hold } from './useModel';
import '../../plan/plan.css';

export interface PlanHold<T> extends Hold<T> {/** What lies at a point. `reach` is the size of a fingertip in metres, and `px` that of a pixel. */at(p:Pt,reach:number,px:number):T|undefined}
const Drawing=memo(PlanDrawing);
const calm=()=>window.innerWidth<720?34:58;

/** The floor plan as a place to move things on. A drag that starts on nothing slides the sheet. */
export function PlanStage<T>({floor,below,cars,pieces,frame,whole,label,bearing,hold,stop,children}:{
  floor:Floor;below?:Floor;cars?:readonly CarSpot[];pieces:readonly Shown[];
  /** The part of the sheet to show. */
  frame:Rect;whole:()=>void;label:string;bearing:number;hold:PlanHold<T>;
  /** Puts back what is being dragged. */
  stop:RefObject<()=>boolean>;
  /** What is drawn on top, for the size of a pixel in metres. */
  children:(px:number)=>ReactNode;
}){
  const view=useView(frame,calm()),held=useRef<{id:number;x:number;y:number;what?:T;free:boolean;moved:boolean;done:boolean}|null>(null),{px,surface}=view;
  const large=useRef(false),reach=()=>(large.current?20:9)*px;
  const cancel=()=>{
    const h=held.current;
    if(!h||h.done||h.what===undefined)return false;
    h.done=true;hold.drop(true);
    return true;
  };
  useEffect(()=>{stop.current=cancel;});
  useEffect(()=>{view.fit();},[frame]);
  useEffect(()=>{
    surface.current?.focus({preventScroll:true});
    const blur=()=>stop.current();
    window.addEventListener('blur',blur);
    return ()=>{window.removeEventListener('blur',blur);blur();stop.current=()=>false;};
  },[surface,stop]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.target instanceof HTMLElement&&e.target.closest('input,select,textarea'))return;
      if(e.key==='+'||e.key==='=')view.zoom(1.3,undefined,true);else if(e.key==='-')view.zoom(1/1.3,undefined,true);else return;
      e.preventDefault();
    };
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });

  function down(e:Press<SVGSVGElement>){
    large.current=e.pointerType==='touch';
    if(view.touch.down(e)){cancel();held.current=null;return;}
    if(e.button>1||held.current)return;
    const at=view.toPlan(e.clientX,e.clientY),what=e.button?undefined:hold.at(at,reach(),px);
    e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.focus({preventScroll:true});
    held.current={id:e.pointerId,x:e.clientX,y:e.clientY,what,free:what!==undefined&&hold.grab(what,{at}),moved:false,done:false};
  }
  function move(e:Press<SVGSVGElement>){
    if(view.touch.move(e))return;
    const h=held.current;
    if(!h){if(e.pointerType!=='touch')hold.hover(hold.at(view.toPlan(e.clientX,e.clientY),reach(),px));return;}
    if(h.id!==e.pointerId||h.done||!h.moved&&Math.hypot(e.clientX-h.x,e.clientY-h.y)<stillness(e))return;
    if(!h.moved&&h.what!==undefined&&!h.free)hold.refuse?.();
    h.moved=true;
    if(h.what===undefined){view.pan(e.clientX-h.x,e.clientY-h.y);h.x=e.clientX;h.y=e.clientY;}
    else if(h.free)hold.drag({at:view.toPlan(e.clientX,e.clientY)},e.altKey);
  }
  function up(e:Press<SVGSVGElement>){
    if(view.touch.up(e)){held.current=null;return;}
    const h=held.current;
    if(h?.id!==e.pointerId)return;
    held.current=null;
    if(h.done||h.what===undefined)return;
    hold.drop(e.type!=='pointerup'||!h.moved);
    if(e.type==='pointerup'&&!h.moved)hold.tap?.(h.what);
  }
  return <>
    <svg ref={view.hold} className="pv-plan editPlan" tabIndex={0} role="application" aria-label={label} viewBox={view.viewBox}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={()=>{if(!held.current)hold.hover(undefined);}}>
      {view.ready&&<><Drawing floor={floor} below={below} pieces={pieces} cars={cars}/><g transform="scale(1 -1)">{children(px)}</g></>}
    </svg>
    <North bearing={bearing}/><ScaleBar k={view.view.k}/>
    <ZoomTools zoom={by=>view.zoom(by>0?1.4:1/1.4,undefined,true)} whole={whole}/>
  </>;
}
