import { useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react';
import { Armchair,Box,Check,Grid2X2,PanelsTopLeft,Redo2,Undo2 } from 'lucide-react';
import type { House,Pt } from '../house/model';
import { corners,type Rect } from '../house/geometry';
import { planBounds } from '../plan/floors';
import { noHistory,record,redo,undo,type History } from '../plan/history';
import type { State } from '../tour/state';
import type { Tour } from '../tour/tour';
import { Eye,framing } from './furniture/camera';
import { FurnitureDesk } from './furniture/FurnitureDesk';
import { Choice,type DeskControl,type DeskProps } from './furniture/parts';
import { WindowDesk } from './furniture/WindowDesk';
import './furniture/furniture.css';

export interface FurnitureEditorProps {
  /** Start with windows and glazed doors instead of furniture. */
  windows:boolean;
  house:House;state:State;tour:Tour;
  edit(change:(h:House)=>House,note:string,gesture?:string):void;
  message(text:string):void;
  close():void;
}
const wholeFloor=(h:House,i:number):Rect=>framing(corners(planBounds(h.floors[i])),.7);

/** Move furniture and windows about, in the picture of the house or on its plan. */
export default function FurnitureEditor({windows,house,state,tour,edit,close}:FurnitureEditorProps){
  const [tab,setTab]=useState<'furniture'|'windows'>(windows?'windows':'furniture'),[three,setThree]=useState(true),[opened]=useState(house),eye=useMemo(()=>new Eye(tour),[tour]);
  const [history,setHistory]=useState<History<House>>(noHistory),[note,setNote]=useState({text:'',bad:false}),past=useRef(history),known=useRef(house),control=useRef<DeskControl>(null);
  const index=Math.min(state.level,house.floors.length-1),floor=house.floors[index];
  const [frame,setFrame]=useState<Rect>(()=>{
    const room=state.mode==='walk'?floor?.rooms.find(r=>r.id===state.roomId):undefined;
    return room?framing(room.poly):floor?wholeFloor(house,index):{x:0,y:0,X:8,Y:6};
  });

  const say=useCallback((text:string,bad=false)=>setNote({text,bad}),[]);
  const keep=(h:History<House>)=>{past.current=h;setHistory(h);};
  const change=useCallback((make:(h:House)=>House,what:string,gesture?:string)=>{
    let done=false;
    edit(h=>{
      const next=make(h);
      if(next===h)return h;
      // Looking at one layout after the other is a single step, however long it takes.
      const {last}=past.current;
      keep(record(past.current,h,what,gesture,gesture==='layout'&&last?.key===gesture?last.at:undefined));
      known.current=next;done=true;
      return next;
    },what,gesture);
    if(done)say('');
    return done;
  },[edit,say]);
  // A house that was changed somewhere else, for instance in another window, is a new beginning.
  useEffect(()=>{if(house!==known.current){known.current=house;keep(noHistory);}},[house]);
  function travel(way:typeof undo){
    control.current?.rest();
    const step=way(past.current,known.current);
    if(!step)return;
    keep(step.history);known.current=step.state;
    edit(()=>step.state,`${way===undo?'Undo':'Redo'} in the editor: ${step.note}`);
    say(`${way===undo?'Undone':'Done again'}: ${step.note}.`);
  }

  useLayoutEffect(()=>{
    const back=tour.bookmark();
    tour.mode('cutaway');tour.picker.warm();
    return ()=>{eye.leave();tour.pause(false);back();};
  },[tour,eye]);
  useEffect(()=>{tour.pause(!three);if(three)tour.canvas.focus({preventScroll:true});},[tour,three]);

  const show=useCallback((points?:readonly Pt[])=>setFrame(points?framing(points):wholeFloor(known.current,index)),[index]);
  function go(i:number){control.current?.rest();say('');tour.level(i);setFrame(wholeFloor(house,i));}
  function done(){
    control.current?.rest();close();
    requestAnimationFrame(()=>tour.canvas.focus({preventScroll:true}));
  }
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{
      if(e.defaultPrevented||document.querySelector('dialog[open]'))return;
      const el=e.target instanceof HTMLElement?e.target.closest<HTMLInputElement>('input,select,textarea'):null,slider=el?.type==='range',command=e.ctrlKey||e.metaKey;
      if(command&&!e.altKey&&(e.code==='KeyZ'||e.code==='KeyY')){
        // A number that is being typed counts first.
        if(el&&!slider)el.blur();
        travel(e.code==='KeyY'||e.shiftKey?redo:undo);
      }else if(command||e.altKey&&!e.key.startsWith('Arrow')||el&&(e.key!=='Escape'||el.tagName==='INPUT'&&!slider)&&!(slider&&e.code==='KeyR'))return;
      else if(control.current?.key(e)){/* The desk has dealt with it. */}
      else if(e.key==='Escape'&&!e.repeat)done();
      else return;
      // The view would otherwise walk or zoom with the same key.
      e.preventDefault();e.stopPropagation();
    };
    window.addEventListener('keydown',key,true);
    return ()=>window.removeEventListener('keydown',key,true);
  });

  const header=<header className="editHeader">
    <div className="editTitle"><Grid2X2/><h2>Edit house</h2></div>
    {house.floors.length>1&&<select aria-label="Floor" value={index} onChange={e=>go(Number(e.currentTarget.value))}>{house.floors.map((f,i)=><option key={f.id} value={i}>{f.name}</option>).reverse()}</select>}
    <Choice className="editView" label="View" value={three?'model':'plan'} select={v=>{control.current?.rest();setThree(v==='model');}} options={[{id:'model',name:'3D edit',icon:<Box/>},{id:'plan',name:'Plan',icon:<Grid2X2/>}]}/>
    <button type="button" className="iconButton" aria-label="Undo" title={history.past.length?`Undo: ${history.past.at(-1)!.note} (Ctrl+Z)`:'Nothing to undo'} disabled={!history.past.length} onClick={()=>travel(undo)}><Undo2/></button>
    <button type="button" className="iconButton" aria-label="Redo" title={history.future.length?`Redo: ${history.future.at(-1)!.note} (Ctrl+Y)`:'Nothing to redo'} disabled={!history.future.length} onClick={()=>travel(redo)}><Redo2/></button>
    <button type="button" className="primary finishEditing" title="Back to where you were (Esc)" onClick={done}><Check/>Done</button>
  </header>;
  if(!floor)return <>{header}<section className="editSurface" data-view="plan"><p className="editEmpty">This house has no floors yet. Add one in the plan editor first.</p></section></>;
  const desk:DeskProps={house,floor,index,tour,state,eye,three,frame,show,change,note,say,opened,control,
    tabs:<Choice className="elementType" label="What to edit" value={tab} select={t=>{control.current?.rest();say('');setTab(t);}} options={[{id:'furniture',name:'Furniture',icon:<Armchair/>},{id:'windows',name:'Windows',icon:<PanelsTopLeft/>}]}/>};
  return <>{header}{tab==='windows'?<WindowDesk key={floor.id} {...desk}/>:<FurnitureDesk key={floor.id} {...desk}/>}</>;
}
