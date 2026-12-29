import type { House,Piece,Pt,Room } from '../house/model';
import { inside } from '../house/geometry';
import type { Placed } from '../house/nav';
import { chairsAt,chairSize,placesAt,round } from '../kit/diningFit';
import { placedPoint } from '../kit/plan';
import { onFloor } from '../plan/floors';
import { shownPieces } from './space';
import { asPlanned,movedFrom,putPieces,remember } from './moves';
import { apart,clearances,fits,nearestFit,outlineOf,seatsAround,slide,spaceOf,type Clearance,type Place,type Shape,type Space } from './space';

export type Places=4|6|8;
/** Sizes that go with a number of places, across and front to back. Eight need a long table. */
const roundSize:Readonly<Record<4|6,number>>={4:1.2,6:1.45};
const longSize:Readonly<Record<Places,readonly [number,number]>>={4:[1.4,.85],6:[1.8,.95],8:[2.2,1]};

export const tableSpace=(h:House,level:number,room:Room,id:string):Space=>spaceOf(h,level,room,p=>p.id===id);
/** A table with its chairs, as it would stand at a place. A round top counts as an octagon. */
const tableShape=(p:Placed):Shape=>({x,y,a})=>{
  const q={...p,x,y,a};
  return [round(p)?topOf(q):outlineOf(q),...seatsAround(q).map(s=>outlineOf(s))];
};
const topOf=(p:Placed):Pt[]=>Array.from({length:8},(_,i)=>{const a=(i+.5)*Math.PI/4,r=p.w/2/Math.cos(Math.PI/8);return placedPoint(p,Math.cos(a)*r,Math.sin(a)*r);});
/** Lamps from the plan that hang over a table. They go where it goes. */
export function lampsOver(h:House,level:number,p:Placed):Placed[]{
  const top=outlineOf(p,.12);
  return shownPieces(h,level).filter(q=>q.k==='pendant'&&inside(top,q.x,q.y));
}
/** The new places of a table and its lamps. */
export function withLamps(h:House,level:number,p:Placed,to:Place):Map<string,Place>{
  const out=new Map<string,Place>([[p.id,to]]),turn=(to.a-p.a)*Math.PI/180,c=Math.cos(turn),s=Math.sin(turn);
  for(const q of lampsOver(h,level,p)){const x=q.x-p.x,y=q.y-p.y;out.set(q.id,{x:to.x+c*x-s*y,y:to.y+s*x+c*y,a:q.a+to.a-p.a});}
  return out;
}
/** Move a table with its lamps. The plan keeps where they were. */
export function putTable(h:House,level:number,p:Placed,to:Place):House{
  const places=withLamps(h,level,p,to),next=putPieces(h,level,places);
  if(next===h||h.layouts.active!=='original')return next;
  return remember(next,p.id,h.floors[level].pieces.filter(q=>places.has(q.id)));
}
const groupIds=(h:House,level:number,p:Placed)=>[p.id,...lampsOver(h,level,p).map(q=>q.id)];
export const tableMoved=(h:House,level:number,p:Placed)=>movedFrom(h,level,p.id,groupIds(h,level,p));
export const tableBack=(h:House,level:number,p:Placed)=>asPlanned(h,level,p.id,groupIds(h,level,p));

/** The top for a number of places. */
export function topFor(seats:Places,ring:boolean):{w:number;d:number;seats:Places}{
  if(ring&&seats!==8)return {w:roundSize[seats],d:roundSize[seats],seats};
  const [w,d]=longSize[seats];
  return {w,d,seats};
}
/** Another top, where the table stands or at the nearest place with room for its chairs. */
export function resizeTable(h:House,level:number,s:Space,p:Placed,top:{w:number;d:number;seats:Places}):House|undefined{
  const next={...p,...top},to=nearestFit(s,tableShape(next),{x:p.x,y:p.y,a:p.a},1.8);
  if(!to)return;
  const moved=putTable(h,level,p,to),kept=h.layouts.active==='original'?remember(moved,p.id,h.floors[level].pieces.filter(q=>q.id===p.id)):moved;
  return onFloor(kept,h.floors[level].id,f=>({...f,pieces:f.pieces.map(q=>q.id===p.id?{...q,...top}:q)}));
}
export const seatsOf=(p:Pick<Piece,'w'|'d'|'seats'>)=>placesAt(p);

/** The direction of the longest wall, which a table is square to. */
function lineOf(s:Pick<Space,'edges'>):number{
  const e=[...s.edges].sort((a,b)=>b.l-a.l)[0];
  return e?((e.angle%90)+90)%90:0;
}
/** Whether the chairs of a round table stand square to the room, or turned by half the angle between them. */
export function turnOf(s:Pick<Space,'edges'>,p:Placed):'square'|'turned'|undefined{
  const n=round(p)?360/placesAt(p):90,off=(((p.a-lineOf(s))%n)+n)%n;
  if(!round(p))return;
  return Math.min(off,n-off)<2?'square':Math.abs(off-n/2)<2?'turned':undefined;
}
/** A long table lies along the longest wall of the room, or across it. */
export function lieOf(s:Pick<Space,'edges'>,p:Placed):'along'|'across'|undefined{
  const e=[...s.edges].sort((a,b)=>b.l-a.l)[0];
  if(!e||round(p))return;
  const off=apart(p.a,e.angle)%180;
  return off<2||off>178?'along':Math.abs(off-90)<2?'across':undefined;
}
/** Turn a table to a new angle, and aside if its chairs would run into something. */
export const turnTable=(s:Space,p:Placed,a:number):Place|undefined=>nearestFit(s,tableShape(p),{x:p.x,y:p.y,a},1.4);
export const turned=(s:Pick<Space,'edges'>,p:Placed,to:'square'|'turned'):number=>lineOf(s)+(to==='turned'?180/placesAt(p):0);
export const laid=(s:Pick<Space,'edges'>,to:'along'|'across'):number=>{const e=[...s.edges].sort((a,b)=>b.l-a.l)[0];return ((e?.angle??0)+(to==='across'?90:0)+360)%180;};
export const slideTable=(s:Space,p:Placed,to:Pt):Place=>slide(s,tableShape(p),p,to);
export const tableFits=(s:Space,p:Placed)=>fits(s,tableShape(p)(p));

/** A chair needs this much from the edge of the table to be pulled out and sat on. */
const chairRoom=.75;
interface TableGap extends Clearance {/** Somebody sits on this side. */seat:boolean}
export function tableGaps(s:Space,p:Placed):TableGap[]{
  // Around a round table the tape follows the walls, however the chairs stand.
  const chairs=chairsAt(p),ring=round(p);
  return clearances(s,ring?{...p,a:lineOf(s)}:p).map(c=>({...c,seat:ring||chairs.some(q=>c.side==='back'?q.y>p.d/2:c.side==='front'?q.y<-p.d/2:c.side==='right'?q.x>p.w/2:q.x<-p.w/2)}));
}
export function tableHint(s:Space,p:Placed,gaps:readonly TableGap[]):string{
  if(s.doors.some(d=>tableShape(p)(p).some(q=>q.some(c=>inside(d.zone,...c)))))return 'The table stands in the way of a door.';
  const tight=gaps.filter(g=>g.seat).sort((a,b)=>a.distance-b.distance)[0];
  return tight&&tight.distance<chairRoom-.005?`Only ${Math.round(tight.distance*100)} cm to the ${tight.name}. A chair needs about ${Math.round(chairRoom*100)} cm to be pulled out.`:'';
}
export { chairSize,round };
