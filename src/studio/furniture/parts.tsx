import type { ReactNode,RefObject } from 'react';
import { Focus,Minus,Plus } from 'lucide-react';
import type { Floor,House,Pt } from '../../house/model';
import type { Rect } from '../../house/geometry';
import type { State } from '../../tour/state';
import type { Tour } from '../../tour/tour';
import type { Eye } from './camera';

/** What both editors, for furniture and for windows, are given to work with. */
export interface DeskControl {
  /** Answers whether the key meant something here. */
  key(e:KeyboardEvent):boolean;
  /** Finish what is still going on, before something else begins. */
  rest():void;
}
export interface DeskProps {
  house:House;
  floor:Floor;
  index:number;
  tour:Tour;
  state:State;
  eye:Eye;
  /** In the picture, or on the plan. */
  three:boolean;
  /** The part of the floor in view, and how to look at another one. Nothing means the whole floor. */
  frame:Rect;
  show(points?:readonly Pt[]):void;
  /** Change the house. Answers whether that made a difference. */
  change(edit:(h:House)=>House,note:string,gesture?:string):boolean;
  note:{text:string;bad:boolean};
  say(text:string,bad?:boolean):void;
  /** The house as it was when the editor was opened. */
  opened:House;
  tabs:ReactNode;
  control:RefObject<DeskControl|null>;
}

export const cm=(m:number)=>Math.round(m*100);
export const sizeOf=(w:number,d:number)=>`${cm(w)} × ${cm(d)} cm`;

export function Choice<T extends string|number>({label,value,options,select,className=''}:{
  label:string;value:T;options:readonly {id:T;name:string;icon?:ReactNode;title?:string;disabled?:boolean}[];select:(id:T)=>void;className?:string;
}){
  return <div className={`seg ${className}`} role="group" aria-label={label}>{options.map(o=>
    <button key={o.id} type="button" aria-pressed={o.id===value} disabled={o.disabled} title={o.title} onClick={()=>select(o.id)}>{o.icon}{o.name}</button>)}</div>;
}
export function ZoomTools({zoom,whole,label='Show the whole floor'}:{zoom:(by:1|-1)=>void;whole:()=>void;label?:string}){
  return <div className="mapZoom" role="group" aria-label="Zoom">
    <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={()=>zoom(1)}><Plus/></button>
    <button type="button" aria-label={label} title={` (0)`} onClick={whole}><Focus/></button>
    <button type="button" aria-label="Zoom out" title="Zoom out (−)" onClick={()=>zoom(-1)}><Minus/></button>
  </div>;
}
/** One line below the picture: what goes on, what is wrong, or what one can do. */
export const Status=({text,bad}:{text:ReactNode;bad:boolean})=><div role="status" className={`editStatus${bad?' conflict':''}`}>{text}</div>;
