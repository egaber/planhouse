import { newId,type Flight,type House,type Piece,type Pt,type Wall } from '../house/model';
import { boundsOf,clamp,lengthOf,mid,rotate,wallQuad } from '../house/geometry';
import { editArea,isOpen,removeAreas } from './areas';
import { floorOf,onFloor,withWalls } from './floors';
import { dirOf,dot,furthest,go,less,reshape,round,type Axis } from './joints';
import { findOpening,freeSpans,moveOpening,removeOpenings,spotFor } from './openings';
import { addCar,cornersOf,editCar,removeCars,removePieces,turnAngle } from './pieces';
import { moveWalls,removeWalls } from './walls';

/** Everything the editor does to a house: each function takes one and returns a new one. */
export * from './areas';
export * from './flights';
export * from './floors';
export * from './levels';
export * from './openings';
export * from './pieces';
export * from './sheet';
export * from './walls';

export type Kind='wall'|'opening'|'room'|'flight'|'piece'|'car';
export interface Picked {kind:Kind;id:string}
export const samePick=(a:Picked,b:Picked)=>a.kind===b.kind&&a.id===b.id;
const idsOf=(picks:readonly Picked[],kind:Kind)=>picks.filter(p=>p.kind===kind).map(p=>p.id);

/** Picks that are still there, for instance after an undo. */
export function present(h:House,level:string,picks:readonly Picked[]):Picked[]{
  const f=floorOf(h,level);
  return f?picks.filter(({kind,id})=>kind==='opening'?findOpening(f,id):kind==='car'?h.site.cars.some(c=>c.id===id):
    (kind==='wall'?f.walls:kind==='room'?f.rooms:kind==='flight'?f.flights:f.pieces).some(q=>q.id===id)):[];
}
export function removeAll(h:House,level:string,picks:readonly Picked[]):House{
  let next=removeCars(removePieces(h,level,idsOf(picks,'piece')),idsOf(picks,'car'));
  next=removeAreas(removeOpenings(next,level,idsOf(picks,'opening')),level,idsOf(picks,'room'));
  const flights=idsOf(picks,'flight'),walls=idsOf(picks,'wall');
  if(flights.length)next=onFloor(next,level,f=>({...f,flights:f.flights.filter(s=>!flights.includes(s.id))}));
  return walls.length?removeWalls(next,level,walls):next;
}
/** Move everything by the same distance. An opening slides along its wall, unless the wall moves too. */
export function moveAll(h:House,level:string,picks:readonly Picked[],d:Pt):House{
  if(!d[0]&&!d[1])return h;
  const walls=idsOf(picks,'wall'),pieces=idsOf(picks,'piece'),flights=idsOf(picks,'flight'),by=(p:Pt)=>round(go(p,d));
  let next=walls.length?moveWalls(h,level,walls,d):h;
  if(pieces.length||flights.length)next=onFloor(next,level,f=>({...f,
    // From where they stood: those with their back to a wall have already gone along with it.
    pieces:pieces.length?f.pieces.map(p=>{const old=pieces.includes(p.id)&&floorOf(h,level)!.pieces.find(q=>q.id===p.id);if(!old)return p;const [x,y]=by([old.x,old.y]);return {...old,x,y};}):f.pieces,
    flights:flights.length?f.flights.map(s=>flights.includes(s.id)?{...s,path:s.path.map(by)}:s):f.flights}));
  for(const id of idsOf(picks,'car')){const c=h.site.cars.find(q=>q.id===id);if(c)next=editCar(next,id,{x:c.x+d[0],y:c.y+d[1]});}
  const f=floorOf(h,level)!;
  for(const r of f.rooms)if(picks.some(p=>p.kind==='room'&&p.id===r.id)&&isOpen(f,r))next=editArea(next,level,r.id,r.poly.map(p=>go(p,d)));
  for(const id of idsOf(picks,'opening')){
    const found=findOpening(f,id);
    if(found&&!walls.includes(found.wall.id))next=moveOpening(next,level,id,found.wall.id,found.opening.at+dot(d,dirOf(found.wall)));
  }
  return next;
}
/** Points around everything picked. */
export function outlineOf(h:House,level:string,picks:readonly Picked[]):Pt[]{
  const f=floorOf(h,level);
  if(!f)return [];
  return picks.flatMap(({kind,id}):readonly Pt[]=>{
    if(kind==='wall'){const w=f.walls.find(q=>q.id===id);return w?wallQuad(w):[];}
    if(kind==='opening'){const o=findOpening(f,id);return o?wallQuad(o.wall,0,o.opening.at,o.opening.at+o.opening.w):[];}
    if(kind==='room')return f.rooms.find(r=>r.id===id)?.poly??[];
    if(kind==='flight')return f.flights.find(s=>s.id===id)?.path??[];
    if(kind==='car'){const c=h.site.cars.find(q=>q.id===id);return c?cornersOf({...c,w:1.9,d:4.6}):[];}
    const p=f.pieces.find(q=>q.id===id);
    return p?cornersOf(p):[];
  });
}
/** Turn everything about its common middle. */
export function turnAll(h:House,level:string,picks:readonly Picked[],deg:number):House{
  const points=outlineOf(h,level,picks);
  if(!points.length||!deg)return h;
  const b=boundsOf(points),single=picks.length===1&&picks[0].kind==='piece'?floorOf(h,level)!.pieces.find(p=>p.id===picks[0].id):undefined;
  const about:Pt=single?[single.x,single.y]:mid([b.x,b.y],[b.X,b.Y]),turn=(p:Pt)=>round(rotate(p,deg,about));
  const pieces=idsOf(picks,'piece'),flights=idsOf(picks,'flight'),walls=idsOf(picks,'wall');
  let next=onFloor(h,level,f=>{
    const g=walls.length?withWalls(f,furthest(k=>reshape(f.walls,new Map(f.walls.filter(w=>walls.includes(w.id)).map(w=>[w.id,{a:round(rotate(w.a,deg*k,about)),b:round(rotate(w.b,deg*k,about))}]))))):f;
    return pieces.length||flights.length?{...g,
      pieces:g.pieces.map(p=>{if(!pieces.includes(p.id))return p;const [x,y]=turn([p.x,p.y]);return {...p,x,y,a:turnAngle(p.a+deg)};}),
      flights:g.flights.map(s=>flights.includes(s.id)?{...s,path:s.path.map(turn)}:s)}:g;
  });
  for(const id of idsOf(picks,'car')){const c=h.site.cars.find(q=>q.id===id);if(c){const [x,y]=turn([c.x,c.y]);next=editCar(next,id,{x,y,a:c.a+deg});}}
  return next;
}
/** A second one of everything, a little further on. An opening goes to the next free place of its wall. */
export function copyAll(h:House,level:string,picks:readonly Picked[],d:Pt):{house:House;picks:Picked[]}{
  const made:Picked[]=[],by=(p:Pt)=>round(go(p,d)),note=(kind:Kind,id:string)=>{made.push({kind,id});return id;};
  let next=onFloor(h,level,f=>{
    const pieces:Piece[]=f.pieces.filter(p=>picks.some(q=>q.kind==='piece'&&q.id===p.id)).map(p=>{const [x,y]=by([p.x,p.y]);return {...p,id:note('piece',newId('p')),x,y};});
    const flights:Flight[]=f.flights.filter(s=>picks.some(q=>q.kind==='flight'&&q.id===s.id)).map(s=>({...s,id:note('flight',newId('s')),path:s.path.map(by)}));
    const walls:Wall[]=f.walls.filter(w=>picks.some(q=>q.kind==='wall'&&q.id===w.id)).map(w=>({...w,id:note('wall',newId('w')),a:by(w.a),b:by(w.b),openings:w.openings.map(o=>({...o,id:newId('o')}))}));
    let g=pieces.length||flights.length?{...f,pieces:[...f.pieces,...pieces],flights:[...f.flights,...flights]}:f;
    for(const {id} of picks.filter(q=>q.kind==='opening')){
      const found=findOpening(g,id);
      if(!found||walls.some(w=>w.id===found.wall.id))continue;
      const {wall,opening:o}=found,room=freeSpans(g.walls,wall),after=spotFor(room.filter(([,b])=>b-o.w>=o.at+o.w-.001),o.w,o.at+o.w+.3),at=after??spotFor(room,o.w,Math.max(0,o.at-o.w-.3));
      if(at!==undefined)g={...g,walls:g.walls.map(w=>w.id===wall.id?{...w,openings:[...w.openings,{...o,id:note('opening',newId('o')),at}]}:w)};
    }
    return walls.length?withWalls(g,[...g.walls,...walls]):g;
  });
  for(const c of h.site.cars)if(picks.some(p=>p.kind==='car'&&p.id===c.id)){const car=addCar(next,{...c,x:c.x+d[0],y:c.y+d[1]});next=car.house;note('car',car.id);}
  return {house:next,picks:made};
}
/** Where a point lies along a wall. */
export const stationOf=(w:Axis,p:Pt)=>clamp(dot(less(p,w.a),dirOf(w)),0,lengthOf(w));
