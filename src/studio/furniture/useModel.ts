import { useEffect,useLayoutEffect,useRef } from 'react';
import type { Pt } from '../../house/model';
import type { Annotator } from '../../kit/measure';
import type { Tour } from '../../tour/tour';

/** Where the pointer is on the plan, and its height where it moves up and down a wall. */
export interface Where {at:Pt;z?:number}
/** What the pointer took hold of, and how it is followed from there. */
export interface Catch<T> {what:T;follow:(x:number,y:number)=>Where|undefined}
/** What an editor does with things that are pointed at, in the picture as on the plan. */
export interface Hold<T> {
  /** Choose it, and take hold of it. False if it may be chosen but not moved. */
  grab(what:T,from:Where):boolean;
  drag(to:Where,free:boolean):void;
  /** `cancel` puts it back. */
  drop(cancel:boolean):void;
  tap?(what:T):void;
  /** Somebody tries to move what may not be moved. */
  refuse?():void;
  hover(what:T|undefined):void;
}
export interface ModelHold<T> extends Hold<T> {
  under(e:PointerEvent):T|undefined;
  seize(e:PointerEvent):Catch<T>|undefined;
  marks(m:Annotator):void;
}
export const stillness=(e:{pointerType:string})=>e.pointerType==='touch'?9:3.5;

/**
 * Lets an editor use the pointer in the picture while `on`. A drag that starts on nothing turns the
 * view as usual. Returns a function that puts back what is being dragged, and tells whether there was anything.
 */
export function useModel<T>(tour:Tour,on:boolean,hold:ModelHold<T>){
  const now=useRef(hold),stop=useRef<()=>boolean>(()=>false);
  useLayoutEffect(()=>{now.current=hold;if(on)tour.redrawMarks();});
  useEffect(()=>{
    if(!on)return;
    const {canvas}=tour;
    let held:{first:PointerEvent;caught:Catch<T>;free:boolean;moved:boolean;done:boolean}|undefined,passing=false,frame=0;
    const release=tour.take({
      down(e){
        if(passing)return false;
        if(held){
          if(e.pointerType!=='touch'||held.moved)return true;
          // A second finger before anything has moved: this is a pinch. Give the first one back to the view.
          const {first,done}=held;
          held=undefined;
          if(!done)now.current.drop(true);
          tour.orbit.enabled=tour.state.mode!=='walk';
          passing=true;canvas.dispatchEvent(new PointerEvent('pointerdown',first));passing=false;
          return false;
        }
        const caught=e.isPrimary?now.current.seize(e):undefined,from=caught?.follow(e.clientX,e.clientY);
        if(!caught)return false;
        canvas.focus({preventScroll:true});
        held={first:e,caught,free:!!from&&now.current.grab(caught.what,from),moved:false,done:false};
        canvas.style.cursor=held.free?'grabbing':'';
        return true;
      },
      move(e){
        if(held){
          const {first}=held;
          if(e.pointerId!==first.pointerId||held.done)return true;
          if(!held.moved&&Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)<stillness(e))return true;
          if(!held.moved&&!held.free)now.current.refuse?.();
          held.moved=true;
          const to=held.free?held.caught.follow(e.clientX,e.clientY):undefined;
          if(to)now.current.drag(to,e.altKey);
          return true;
        }
        cancelAnimationFrame(frame);
        // One look for every frame is enough, and none while the view is being turned.
        if(e.pointerType!=='touch'&&!e.buttons)frame=requestAnimationFrame(()=>{
          const what=e.target===canvas?now.current.under(e):undefined;
          canvas.style.cursor=what?'grab':'';
          now.current.hover(what);
        });
        return false;
      },
      up(e){
        if(!held||e.pointerId!==held.first.pointerId)return;
        const {moved,done,caught}=held;
        held=undefined;canvas.style.cursor='';
        if(done)return;
        now.current.drop(e.type!=='pointerup'||!moved);
        if(e.type==='pointerup'&&!moved)now.current.tap?.(caught.what);
      },
      marks:m=>now.current.marks(m),
    });
    const cancel=stop.current=()=>{
      if(!held||held.done)return false;
      held.done=true;canvas.style.cursor='';
      now.current.drop(true);
      return true;
    };
    window.addEventListener('blur',cancel);
    return ()=>{cancel();stop.current=()=>false;cancelAnimationFrame(frame);window.removeEventListener('blur',cancel);now.current.hover(undefined);release();};
  },[tour,on]);
  return stop;
}
