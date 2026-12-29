import type { House,Pt,Room } from '../house/model';
import type { Placed } from '../house/nav';
import { Eye,framing } from '../studio/furniture/camera';
import { sees } from '../studio/sees';
import type { State } from '../tour/state';
import type { Tour } from '../tour/tour';
import { viewOf,type Aim } from './sight';
import { outlineOf } from './space';

/** Go to a place in a room from where something is well seen. False if there is none. */
export function seeFrom(tour:Tour,h:House,level:number,room:Room,aim:Aim){
  const stop=viewOf(h,tour.model.walk,level,room,aim);
  if(stop)tour.look(stop);
  return !!stop;
}
/** Show a place when its tool opens, unless the visitor looks at it already. A view from above stays one. */
export function arrive(tour:Tour,state:State,level:number,at:Pt,show:()=>void){
  if(state.mode!=='cutaway'){if(!sees(tour.model.walk,state,level,at))show();}
  else if(state.level!==level)tour.level(level);
}
/** Look down on some furniture. */
export function seeAbove(tour:Tour,level:number,pieces:readonly Placed[]){
  if(tour.state.level!==level)tour.level(level);
  new Eye(tour).down(framing(pieces.flatMap(p=>outlineOf(p))));
}