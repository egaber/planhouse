import type { House,PieceKind,Room,RoomUse } from '../house/model';
import { inside } from '../house/geometry';
import { roomAt } from '../house/rooms';
import type { Stop } from '../house/views';

type Stops=readonly (readonly Stop[])[];
/** The room a viewpoint belongs to. */
export const roomOf=(stop:Pick<Stop,'id'>)=>stop.id.split('/')[0];
/** Floors in the order of interest: the one in view first, then its neighbours. */
export const floorsFrom=(h:House,level:number)=>h.floors.map((_,i)=>i).sort((a,b)=>Math.abs(a-level)-Math.abs(b-level)||b-a);

/** The viewpoint of the nearest room that passes the test. The room the visitor stands in comes first. */
export function stopWhere(h:House,stops:Stops,level:number,test:(r:Room,level:number)=>boolean,here?:string|null):Stop|undefined{
  for(const i of floorsFrom(h,level)){
    const rooms=h.floors[i].rooms.filter(r=>test(r,i)).map(r=>r.id),list=(stops[i]??[]).filter(s=>rooms.includes(roomOf(s)));
    const first=list.find(s=>roomOf(s)===here)??list[0];
    if(first)return first;
  }
}
export const stopFor=(h:House,stops:Stops,level:number,uses:readonly RoomUse[],here?:string|null)=>{
  for(const use of uses){const s=stopWhere(h,stops,level,r=>r.use===use,here);if(s)return s;}
};
/** The viewpoint of the room with a kind of furniture. */
export const stopWith=(h:House,stops:Stops,level:number,kinds:readonly PieceKind[],here?:string|null)=>
  stopWhere(h,stops,level,(r,i)=>h.floors[i].pieces.some(p=>kinds.includes(p.k)&&inside(r.poly,p.x,p.y)),here);
/** Every piece of a kind with its room and floor, the nearest first. */
export const piecesOf=(h:House,level:number,kinds:readonly PieceKind[])=>
  floorsFrom(h,level).flatMap(i=>h.floors[i].pieces.filter(p=>kinds.includes(p.k)).map(piece=>({piece,level:i,floor:h.floors[i],room:roomAt(h.floors[i],piece.x,piece.y)})));