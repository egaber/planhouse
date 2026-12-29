import { useCallback,useLayoutEffect,useRef,useState } from 'react';
import type { Pt } from '../house/model';
import { clamp,type Rect } from '../house/geometry';

/** The middle of what is shown, in metres, and pixels per metre. */
export interface View {x:number;y:number;k:number}
const limits=[5,1100] as const;
const calm=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
export const byTouch=()=>window.matchMedia('(pointer:coarse)').matches;
/** A hint for the hand in use: on a touch screen one taps, and what needs a key or a wheel is left out. */
export const advice=(text:string,keys='')=>byTouch()?text.replace(/\bClick\b/g,'Tap').replace(/\bclick\b/g,'tap'):keys?`${text} ${keys}`:text;

/** Pan and zoom of a drawing with a wheel, a touchpad, two fingers or buttons. `over` and `under` are the pixels at the top and at the bottom that tools cover. */
export function useView(bounds:Rect,margin=48,over=0,under=0){
  const surface=useRef<SVGSVGElement>(null),[el,setEl]=useState<SVGSVGElement|null>(null),frame=useRef(0),[size,setSize]=useState({w:0,h:0}),[view,setView]=useState<View>({x:0,y:0,k:0});
  const now=useRef({view,size,bounds,margin,over,under});
  now.current={view,size,bounds,margin,over,under};
  /** The drawing itself. It may appear later than the rest, for instance with the first level of a house. */
  const hold=useCallback((node:SVGSVGElement|null)=>{surface.current=node;setEl(node);},[]);
  /** What was last brought into view, until the reader moves on from it. */
  const fitted=useRef<{r?:Rect;most?:number}|null>({});
  const put=useCallback((v:View)=>{cancelAnimationFrame(frame.current);now.current.view=v;setView(v);},[]);
  /** Glide there, unless the reader prefers no motion. */
  const glide=useCallback((to:View)=>{
    const from=now.current.view,start=performance.now();
    if(!from.k||calm()){put(to);return;}
    cancelAnimationFrame(frame.current);
    const step=(t:number)=>{
      const p=clamp((t-start)/220,0,1),e=1-(1-p)**3,k=from.k*(to.k/from.k)**e,s=Math.abs(to.k-from.k)<1e-6?e:(1/from.k-1/k)/(1/from.k-1/to.k);
      const v={k,x:from.x+(to.x-from.x)*s,y:from.y+(to.y-from.y)*s};
      now.current.view=v;setView(v);
      if(p<1)frame.current=requestAnimationFrame(step);
    };
    frame.current=requestAnimationFrame(step);
  },[put]);
  const framing=useCallback((r:Rect,most:number=limits[1],around=now.current.margin):View=>{
    const {size:{w,h},over:top,under:foot}=now.current,k=clamp(Math.min((w-2*around)/Math.max(.5,r.X-r.x),(h-2*around-top-foot)/Math.max(.5,r.Y-r.y)),limits[0],most);
    return {x:(r.x+r.X)/2,y:(r.y+r.Y)/2+(top-foot)/2/k,k};
  },[]);
  const fit=useCallback((r?:Rect,most?:number)=>{fitted.current={r,most};glide(framing(r??now.current.bounds,most));},[glide,framing]);
  const zoom=useCallback((factor:number,at?:Pt,smooth=false)=>{
    fitted.current=null;
    const {x,y,k}=now.current.view,next=clamp(k*factor,...limits),[px,py]=at??[x,y],s=k/next;
    (smooth?glide:put)({x:px+(x-px)*s,y:py+(y-py)*s,k:next});
  },[glide,put]);
  const pan=useCallback((dx:number,dy:number)=>{fitted.current=null;const {x,y,k}=now.current.view;put({x:x-dx/k,y:y+dy/k,k});},[put]);
  const toPlan=useCallback((cx:number,cy:number):Pt=>{
    const r=surface.current!.getBoundingClientRect(),{x,y,k}=now.current.view;
    return [x+(cx-r.left-r.width/2)/k,y-(cy-r.top-r.height/2)/k];
  },[]);

  const ready=size.w>0;
  useLayoutEffect(()=>{
    if(!el)return;
    const measure=()=>{
      const r=el.getBoundingClientRect();
      if(!r.width||!r.height)return;
      now.current.size={w:r.width,h:r.height};
      setSize(now.current.size);
      const {current:f}=fitted;
      if(f)put(framing(f.r??now.current.bounds,f.most));
    };
    const watch=new ResizeObserver(measure);
    measure();watch.observe(el);
    const wheel=(e:WheelEvent)=>{
      e.preventDefault();
      const unit=e.deltaMode===1?16:e.deltaMode===2?400:1,dx=e.deltaX*unit,dy=e.deltaY*unit;
      // Sideways, or with Shift, the sheet slides. Everything else zooms at the pointer.
      if(!e.ctrlKey&&(e.shiftKey||Math.abs(dx)>Math.abs(dy)))pan(-(dx||dy),e.shiftKey?0:-dy);
      else zoom(Math.exp(-clamp(dy,-240,240)*(e.ctrlKey?.009:.0016)),toPlan(e.clientX,e.clientY));
    };
    // A fast swipe must not scroll the page underneath.
    const claim=(e:TouchEvent)=>{if(e.cancelable)e.preventDefault();};
    // Only somebody who works with the keyboard needs to see where the focus is.
    const keys=(e:KeyboardEvent)=>{if(e.key==='Tab')el.dataset.keys='';},mouse=()=>{delete el.dataset.keys;};
    el.addEventListener('wheel',wheel,{passive:false});el.addEventListener('touchstart',claim,{passive:false});
    window.addEventListener('keydown',keys,true);window.addEventListener('pointerdown',mouse,true);
    return ()=>{
      watch.disconnect();cancelAnimationFrame(frame.current);
      el.removeEventListener('wheel',wheel);el.removeEventListener('touchstart',claim);
      window.removeEventListener('keydown',keys,true);window.removeEventListener('pointerdown',mouse,true);
    };
  },[el,framing,pan,put,toPlan,zoom]);

  // Two fingers: the point of the plan between them stays between them.
  const fingers=useRef(new Map<number,Pt>()),pinch=useRef<{at:Pt;apart:number;k:number}|null>(null);
  const pair=()=>{const [a,b]=[...fingers.current.values()];return {mid:[(a[0]+b[0])/2,(a[1]+b[1])/2] as Pt,apart:Math.max(12,Math.hypot(a[0]-b[0],a[1]-b[1]))};};
  /** Each answers true while two fingers hold the sheet, so that no other gesture may use them. */
  const touch={
    down(e:{pointerId:number;pointerType:string;clientX:number;clientY:number}){
      if(e.pointerType!=='touch')return false;
      fingers.current.set(e.pointerId,[e.clientX,e.clientY]);
      if(fingers.current.size!==2)return fingers.current.size>2;
      const {mid,apart}=pair();
      pinch.current={at:toPlan(...mid),apart,k:now.current.view.k};
      return true;
    },
    move(e:{pointerId:number;clientX:number;clientY:number}){
      if(!fingers.current.has(e.pointerId))return false;
      fingers.current.set(e.pointerId,[e.clientX,e.clientY]);
      const p=pinch.current;
      if(!p||fingers.current.size<2)return !!p;
      fitted.current=null;
      const {mid,apart}=pair(),k=clamp(p.k*apart/p.apart,...limits),r=surface.current!.getBoundingClientRect();
      put({k,x:p.at[0]-(mid[0]-r.left-r.width/2)/k,y:p.at[1]+(mid[1]-r.top-r.height/2)/k});
      return true;
    },
    up(e:{pointerId:number}){
      const held=!!pinch.current;
      fingers.current.delete(e.pointerId);
      if(!fingers.current.size)pinch.current=null;
      return held;
    },
  };
  const {x,y,k}=view,w=size.w/(k||1),h=size.h/(k||1);
  return {surface,hold,view,size,ready:ready&&k>0,viewBox:`${x-w/2} ${-y-h/2} ${w||1} ${h||1}`,px:1/(k||1),fit,zoom,pan,put,toPlan,touch,
    /** Where a point of the plan lies in the surface, in pixels. */
    toScreen:([a,b]:Pt):Pt=>[(a-x)*k+size.w/2,(y-b)*k+size.h/2],
    shown:{x:x-w/2,y:y-h/2,X:x+w/2,Y:y+h/2} as Rect};
}
export type Viewing=ReturnType<typeof useView>;
