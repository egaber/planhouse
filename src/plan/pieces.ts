import { newId,type CarSpot,type House,type Piece,type Pt } from '../house/model';
import { boundsOf,clamp,mm,rotate,type Rect } from '../house/geometry';
import { settle as sideBySide } from '../kit/kitchenFit';
import { carSize,kinds,mounts } from './catalog';
import { floorOf,onFloor,planBounds } from './floors';
import type { Made } from './walls';

/** Degrees from -180 up to 180. */
export const turnAngle=(a:number)=>{const t=((a+180)%360+360)%360-180;return Math.round((t===-180?180:t)*100)/100;};
/** A point in a piece's own metres, from its centre, on the floor. */
export const placeOf=(p:Pick<Piece,'x'|'y'|'a'>,x:number,y:number):Pt=>rotate([p.x+x,p.y+y],p.a,[p.x,p.y]);
export const cornersOf=(p:Pick<Piece,'x'|'y'|'a'|'w'|'d'>):Pt[]=>
  [placeOf(p,-p.w/2,-p.d/2),placeOf(p,p.w/2,-p.d/2),placeOf(p,p.w/2,p.d/2),placeOf(p,-p.w/2,p.d/2)];

export function addPiece(h:House,level:string,piece:Omit<Piece,'id'>):Made{
  const p:Piece={...piece,id:newId('p'),x:mm(piece.x),y:mm(piece.y),a:turnAngle(piece.a)};
  return {id:p.id,house:onFloor(h,level,f=>({...f,pieces:[...f.pieces,p]}))};
}
export type PieceChange=Partial<Omit<Piece,'id'|'k'>>;
function fitted(p:Piece,change:PieceChange):Piece{
  const {w,d}=kinds[p.k],next:Piece={...p,...change},range=mounts[p.k];
  // Sizes read from a drawing may lie outside of the usual ones; only a new size has to keep to them.
  if(change.w!==undefined)next.w=mm(clamp(change.w,Math.min(w[0],p.w),Math.max(w[1],p.w)));
  if(change.d!==undefined)next.d=mm(clamp(change.d,Math.min(d[0],p.d),Math.max(d[1],p.d)));
  if(change.mount!==undefined&&range)next.mount=Math.round(clamp(change.mount,range.min,range.max));
  if(next.parts&&next.w!==p.w)next.parts=sideBySide(next.parts,next.w)??next.parts.map(q=>({...q,at:mm(Math.min(q.at,next.w))}));
  next.x=mm(next.x);next.y=mm(next.y);next.a=turnAngle(next.a);
  return (Object.keys({...p,...next}) as (keyof Piece)[]).every(k=>p[k]===next[k])?p:next;
}
export const editPiece=(h:House,level:string,id:string,change:PieceChange)=>onFloor(h,level,f=>{
  const old=f.pieces.find(p=>p.id===id),next=old&&fitted(old,change);
  return !next||next===old?f:{...f,pieces:f.pieces.map(p=>p.id===id?next:p)};
});
/** What stands in a kitchen run. The unit that is `held` goes where it is wanted, as far as the run allows, and the others make room. Undefined if they do not all fit. */
export function placeUnits(h:House,level:string,id:string,parts:NonNullable<Piece['parts']>,held?:number):House|undefined{
  const run=floorOf(h,level)?.pieces.find(p=>p.id===id),fit=run&&sideBySide(parts,run.w,[],held);
  return fit&&editPiece(h,level,id,{parts:fit});
}
/** Whatever else the document keeps about a piece goes with it. */
export function removePieces(h:House,level:string,ids:readonly string[]):House{
  const out=onFloor(h,level,f=>f.pieces.some(p=>ids.includes(p.id))?{...f,pieces:f.pieces.filter(p=>!ids.includes(p.id))}:f);
  if(out===h)return h;
  const strip=<T,>(book:Readonly<Record<string,T>>)=>ids.some(id=>id in book)?Object.fromEntries(Object.entries(book).filter(([k])=>!ids.includes(k))):book;
  const A=strip(h.layouts.A),B=strip(h.layouts.B),stools=h.design.stools&&strip(h.design.stools);
  return {...out,layouts:A===h.layouts.A&&B===h.layouts.B?h.layouts:{...h.layouts,A,B},design:stools===h.design.stools?h.design:{...h.design,stools}};
}

/** Furniture that was deleted, as it last stood, and the house it stood in. */
export interface Lost {piece:Piece;from:House}
export function lostPieces(past:readonly House[],h:House,level:string):Lost[]{
  const seen=new Set(h.floors.flatMap(f=>f.pieces.map(p=>p.id))),out:Lost[]=[];
  for(const from of [...past].reverse()){
    // Before that, another level went by this id.
    if(from.ground!==h.ground||from.floors.length!==h.floors.length)break;
    for(const piece of floorOf(from,level)?.pieces??[])if(!seen.has(piece.id)){seen.add(piece.id);out.push({piece,from});}
  }
  return out;
}
/** Put a deleted piece back where it stood, with what the layouts and the design said about it. */
export function bringBack(h:House,level:string,{piece,from}:Lost):House{
  const out=onFloor(h,level,f=>f.pieces.some(p=>p.id===piece.id)?f:{...f,pieces:[...f.pieces,piece]});
  if(out===h)return h;
  const again=<T,>(now:Readonly<Record<string,T>>,then:Readonly<Record<string,T>>)=>piece.id in then?{...now,[piece.id]:then[piece.id]}:now;
  const A=again(h.layouts.A,from.layouts.A),B=again(h.layouts.B,from.layouts.B),stools=from.design.stools&&again(h.design.stools??{},from.design.stools);
  return {...out,layouts:{...h.layouts,A,B},design:stools&&piece.id in stools?{...h.design,stools}:h.design};
}

export const editCar=(h:House,id:string,change:Partial<Omit<CarSpot,'id'>>):House=>{
  const old=h.site.cars.find(c=>c.id===id),next=old&&{...old,...change};
  if(!old||!next)return h;
  next.x=mm(next.x);next.y=mm(next.y);next.a=turnAngle(next.a);
  return next.x===old.x&&next.y===old.y&&next.a===old.a&&next.model===old.model?h:{...h,site:{...h.site,cars:h.site.cars.map(c=>c.id===id?next:c)}};
};
export function addCar(h:House,car:Omit<CarSpot,'id'>):Made{
  const c:CarSpot={...car,id:newId('c'),x:mm(car.x),y:mm(car.y),a:turnAngle(car.a)};
  return {id:c.id,house:{...h,site:{...h.site,cars:[...h.site.cars,c]}}};
}
/** Everything that is drawn on any level, so that the sheet stays where it is when the level changes. */
export function houseBounds({floors,site}:House):Rect{
  const all=floors.length?floors.map(planBounds):[planBounds({walls:[],rooms:[],pieces:[]})];
  return boundsOf([...all.flatMap((b):Pt[]=>[[b.x,b.y],[b.X,b.Y]]),...site.cars.flatMap(c=>cornersOf({...c,...carSize(c.model)}))]);
}
export const removeCars=(h:House,ids:readonly string[]):House=>h.site.cars.some(c=>ids.includes(c.id))?{...h,site:{...h.site,cars:h.site.cars.filter(c=>!ids.includes(c.id))}}:h;
