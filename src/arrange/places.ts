import type { House,PieceKind,Room,RoomUse } from '../house/model';
import { areaOf,inside } from '../house/geometry';
import { furnishFloor } from '../house/furnish';
import type { Placed } from '../house/nav';
import { outdoor } from '../house/shell';
import { onFloor } from '../plan/floors';
import { airy,shownPieces } from './space';

/** A kitchen, a living corner or a table, and the room it is in. */
export interface Spot {id:string;name:string;level:number;room:Room;pieces:Placed[]}
/** Rooms with some kind of furniture. The one the visitor is in comes first, then those on the same floor. */
export function spotsWith(h:House,kinds:readonly PieceKind[],{level,room}:{level:number;room:string|null}):Spot[]{
  const list=h.floors.flatMap((f,i)=>{
    const pieces=shownPieces(h,i).filter(p=>kinds.includes(p.k));
    return f.rooms.filter(r=>!outdoor(r)).map((r):Spot=>({id:r.id,name:r.name,level:i,room:r,pieces:pieces.filter(p=>inside(r.poly,p.x,p.y))})).filter(s=>s.pieces.length);
  });
  return named(h,order(h,list,{level,room}));
}
function order(h:House,list:readonly Spot[],{level,room}:{level:number;room:string|null}){
  const rank=(s:Spot)=>(s.id===room||s.room.id===room?0:s.level===level?1:2+Math.abs(s.level-h.ground))*1000-areaOf(s.room.poly);
  return [...list].sort((a,b)=>rank(a)-rank(b));
}
/** Names that tell the places apart. */
function named(h:House,list:readonly Spot[]):Spot[]{
  const again=(names:readonly string[],n:string)=>names.filter(q=>q===n).length>1,first=list.map(s=>s.name),longer=list.map(s=>again(first,s.name)?`${s.name} · ${h.floors[s.level].name}`:s.name),used=new Map<string,number>();
  return list.map((s,i)=>{
    if(!again(longer,longer[i]))return {...s,name:longer[i]};
    const n=(used.get(longer[i])??0)+1;
    used.set(longer[i],n);
    return {...s,name:`${longer[i]} ${n}`};
  });
}
/** Every dining table on its own. */
export function tablesOf(h:House,here:{level:number;room:string|null}):Spot[]{
  return named(h,order(h,h.floors.flatMap((f,i)=>shownPieces(h,i).filter(p=>p.k==='dining').flatMap((p):Spot[]=>{
    const room=f.rooms.find(r=>inside(r.poly,p.x,p.y));
    return room?[{id:p.id,name:room.name,level:i,room,pieces:[p]}]:[];
  })),here));
}

const usual:Partial<Record<RoomUse,number>>={living:3,dining:3,kitchen:2.5,cinema:1.5,hall:1,room:1,office:.6,gym:.3};
/** What automatic furnishing would add to a room if it were used for something. */
function brought(h:House,level:number,room:Room,use:RoomUse,kinds:readonly PieceKind[]){
  // A kitchen in a living room leaves space for the seats and the table.
  const floor=h.floors[level],open=use==='kitchen'&&room.use==='living',as=open?floor:{...floor,rooms:floor.rooms.map(r=>r.id===room.id?{...r,use}:r)};
  return furnishFloor(as,h.floors[level-1],open?undefined:kinds).slice(floor.pieces.length).filter(p=>kinds.includes(p.k)&&inside(room.poly,p.x,p.y));
}
/** Rooms that could take something the house does not have yet, the most fitting first. `main` is the piece that matters. */
export function roomsFor(h:House,use:RoomUse,main:PieceKind,kinds:readonly PieceKind[]=[main]):{level:number;room:Room}[]{
  const rooms=h.floors.flatMap((f,level)=>f.rooms.filter(r=>usual[r.use]&&areaOf(r.poly)>5).map(room=>({level,room,rank:(room.use===use?10:0)+usual[room.use]!+Math.min(2,areaOf(room.poly)/25)-Math.abs(level-h.ground)*2})));
  const out:{level:number;room:Room}[]=[];
  for(const {level,room} of rooms.sort((a,b)=>b.rank-a.rank)){
    if(brought(h,level,room,use,kinds).some(p=>p.k===main))out.push({level,room});
    if(out.length===3)break;
  }
  return out;
}
/** Put some kinds of furniture into a room. Everything that is there stays where it is. */
export function furnishRoom(h:House,level:number,room:Room,use:RoomUse,kinds:readonly PieceKind[]):House{
  const more=brought(h,level,room,use,kinds);
  return more.length?onFloor(h,h.floors[level].id,f=>({...f,pieces:[...f.pieces,...more]})):h;
}
/** Things that stand on the floor of a room. */
export const standing=(h:House,level:number,room:Room)=>shownPieces(h,level).filter(p=>!airy(p.k)&&inside(room.poly,p.x,p.y));
