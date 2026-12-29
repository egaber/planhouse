import { newId,type Floor,type House,type Pt,type Room,type RoomUse,type Wall } from '../house/model';
import { boundsOf,dist,mid,normalOf,signedArea,unit } from '../house/geometry';
import { enclosedAreas,nameFor,setUse,shared } from '../house/rooms';
import { onFloor } from './floors';
import { cross,dirOf,dot,go,less,offLine,round } from './joints';
import { moveWalls,type Made } from './walls';

const change=(h:House,level:string,id:string,edit:(r:Room)=>Room)=>onFloor(h,level,f=>{
  const old=f.rooms.find(r=>r.id===id),next=old&&edit(old);
  return !next||next===old?f:{...f,rooms:f.rooms.map(r=>r.id===id?next:r)};
});
/** An empty name goes back to what the room is for. */
export const renameRoom=(h:House,level:string,id:string,name:string)=>change(h,level,id,r=>{
  const text=name.trim().slice(0,60)||nameFor(r.use);
  return text===r.name?r:{...r,name:text};
});
export const changeUse=(h:House,level:string,id:string,use:RoomUse)=>change(h,level,id,r=>r.use===use?r:setUse(r,use));

/** A floor area without walls around it, like an open terrace, or a hole in the floor. */
export function addArea(h:House,level:string,poly:readonly Pt[],use:RoomUse):Made|undefined{
  const p=poly.map(round);
  if(Math.abs(signedArea(p))<.2)return;
  const room:Room={id:newId('r'),name:nameFor(use),use,poly:signedArea(p)<0?p.reverse():p};
  return {id:room.id,house:onFloor(h,level,f=>({...f,rooms:[...f.rooms,room]}))};
}
const known=new WeakMap<readonly Wall[],Pt[][]>();
/** Areas that keep their own outline, because no walls enclose them. */
export function isOpen(f:Pick<Floor,'walls'>,r:Room){
  let closed=known.get(f.walls);
  if(!closed)known.set(f.walls,closed=enclosedAreas(f.walls));
  return !closed.some(p=>shared(r.poly,p)>.5&&shared(p,r.poly)>.5);
}
export const editArea=(h:House,level:string,id:string,poly:readonly Pt[])=>change(h,level,id,r=>{
  const p=poly.map(round);
  return signedArea(p)<.2?r:{...r,poly:p};
});
export const removeAreas=(h:House,level:string,ids:readonly string[])=>onFloor(h,level,f=>
  f.rooms.some(r=>ids.includes(r.id)&&isOpen(f,r))?{...f,rooms:f.rooms.filter(r=>!ids.includes(r.id)||!isOpen(f,r))}:f);

export interface Span {/** Direction of its longest side. */u:Pt;/** Size along it and across. */w:number;d:number;/** Four square corners. */square:boolean;/** Corner where both sizes start. */from:Pt}
/** Clear size of a room, measured along its longest side. */
export function spanOf(poly:readonly Pt[]):Span{
  let u:Pt=[1,0],best=0;
  poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length],l=dist(a,b);if(l>best+.01){best=l;u=unit(a,b);}});
  // Read it the way the sheet is read.
  if(Math.abs(u[0])<Math.abs(u[1]))u=[u[1],-u[0]];
  if(u[0]<0)u=[-u[0],-u[1]];
  const v:Pt=[-u[1],u[0]],b=boundsOf(poly.map(p=>[dot(p,u),dot(p,v)]));
  return {u,w:b.X-b.x,d:b.Y-b.y,from:[b.x*u[0]+b.y*v[0],b.x*u[1]+b.y*v[1]],
    square:poly.length===4&&poly.every((a,i)=>Math.abs(dot(unit(a,poly[(i+1)%4]),unit(poly[(i+1)%4],poly[(i+2)%4])))<.01)};
}
/** The wall behind an edge of a room. */
export function wallBehind(walls:readonly Wall[],a:Pt,b:Pt):Wall|undefined{
  const m=mid(a,b),u=unit(a,b),out:Pt=[u[1],-u[0]];
  return walls.find(w=>{
    const off=offLine(m,w),k=dot(less(m,w.a),dirOf(w));
    return Math.abs(cross(u,dirOf(w)))<.03&&Math.abs(Math.abs(off)-w.t/2)<.03&&k>-.01&&k<dist(w.a,w.b)+.01&&dot(normalOf(w),out)*off<0;
  });
}
/** Make a room wider (0) or deeper (1) by moving the wall on its far side, or on its near side. */
export function sizeRoom(h:House,level:string,id:string,axis:0|1,size:number,near=false):House{
  const f=h.floors.find(q=>q.id===level),r=f?.rooms.find(q=>q.id===id);
  if(!f||!r||size<.3)return h;
  const s=spanOf(r.poly),u:Pt=axis?[-s.u[1],s.u[0]]:s.u,sign=near?-1:1,reach=Math.max(...r.poly.map(p=>dot(p,u)*sign));
  const edges=r.poly.map((a,i):[Pt,Pt]=>[a,r.poly[(i+1)%r.poly.length]]).filter(([a,b])=>[a,b].every(p=>dot(p,u)*sign>reach-.02));
  const by=(size-(axis?s.d:s.w))*sign,to=go([0,0],u,by);
  if(Math.abs(by)<.0005||!edges.length)return h;
  if(isOpen(f,r))return editArea(h,level,id,r.poly.map(p=>dot(p,u)*sign>reach-.02?go(p,to):p));
  const walls=edges.map(([a,b])=>wallBehind(f.walls,a,b)?.id).filter(w=>w!==undefined);
  return walls.length?moveWalls(h,level,walls,to):h;
}
