import type { House,Pt,Room } from '../../house/model';
import { benchRight,builtEntry,entryRoom,entryStyle,entryUnit,oakEnd,type EntryDesign } from '../../house/entryUnit';
import { inside,openingCentre } from '../../house/geometry';
import type { Placed } from '../../house/nav';
import { fits,move,outlineOf,shownPieces,spaceOf,waysOf,type Space } from '../../arrange/space';
import { addPiece,editPiece } from '../../plan/pieces';
import { floorsFrom } from '../find';
import type { Entrance } from './doors';

/** A wardrobe with a bench, where the active layout has it. `near` is the end by the door, for somebody who looks at its front. */
export interface Wardrobe {id:string;level:number;room?:Room;piece:Placed;near:'left'|'right'}
export type BenchPlace='door'|'after'|'far';

const across=(p:Pick<Placed,'x'|'y'|'a'>,[x,y]:Pt)=>(x-p.x)*Math.cos(p.a*Math.PI/180)+(y-p.y)*Math.sin(p.a*Math.PI/180);
const doorAt=(e:Entrance)=>openingCentre(e.wall,e.opening);
const nearEnd=(p:Pick<Placed,'x'|'y'|'a'>,door:Pt|undefined):Wardrobe['near']=>door&&across(p,door)>0?'right':'left';
/** The wardrobes of the house, those near the visitor first. */
export function wardrobesOf(h:House,level:number,entrances:readonly Entrance[]):Wardrobe[]{
  return floorsFrom(h,level).flatMap(i=>shownPieces(h,i).filter(p=>p.k==='entryCloset').map((piece):Wardrobe=>{
    const doors=entrances.filter(e=>e.level===i).map(doorAt).sort((a,b)=>Math.hypot(a[0]-piece.x,a[1]-piece.y)-Math.hypot(b[0]-piece.x,b[1]-piece.y));
    return {id:piece.id,level:i,piece,room:h.floors[i].rooms.find(r=>inside(r.poly,piece.x,piece.y)),near:nearEnd(piece,doors[0])};
  }));
}

/** Where the bench stands: by the door, a cupboard further in, or at the other end. */
export function benchAt(w:Wardrobe,design:EntryDesign):BenchPlace{
  if((benchRight(w.piece.style)?'right':'left')!==w.near)return 'far';
  return design.entryBench==='after'&&entryRoom(w.piece.w,design.entryStorage).after?'after':'door';
}
const styleFor=(w:Wardrobe,place:BenchPlace,oak=oakEnd(w.piece.style))=>entryStyle((w.near==='right')!==(place==='far'),oak);
/** The unit with its bench in another place, to draw it before it is chosen. */
export const unitFor=(h:House,w:Wardrobe,design:EntryDesign,place=benchAt(w,design))=>
  entryUnit({...w.piece,style:styleFor(w,place)},h.floors[w.level].clear,{...design,entryBench:place==='after'?'after':'door'});

function withEntry(h:House,change:EntryDesign):House{
  const design:Record<string,unknown>={...h.design,...change};
  for(const [k,v] of Object.entries(change))if(v===undefined)delete design[k];
  return {...h,design};
}
export const moveBench=(h:House,w:Wardrobe,place:BenchPlace):House=>
  editPiece(withEntry(h,{entryBench:place==='after'?'after':undefined}),h.floors[w.level].id,w.id,{style:styleFor(w,place)});
export const setOak=(h:House,w:Wardrobe,oak:boolean):House=>editPiece(h,h.floors[w.level].id,w.id,{style:entryStyle(benchRight(w.piece.style),oak)});

/** Does the wardrobe have room for this depth, without closing a door or a way through the room? */
export function depthFits(h:House,w:Wardrobe,cm:number):boolean{
  const {design,floors}=h,now=design.entryDepth??Math.round(w.piece.d*100);
  if(cm<=now||!w.room)return true;
  const space=spaceOf(h,w.level,w.room,p=>p.id===w.id);
  return fits(space,[outlineOf(builtEntry(w.piece,floors[w.level].clear,{...design,entryDepth:cm as EntryDesign['entryDepth']}),-.008)],{clear:true});
}
/** Another depth. The back stays at the wall, and the place on the plan grows where it has to. */
export function setDepth(h:House,cm:NonNullable<EntryDesign['entryDepth']>):House{
  const d=cm/100;
  return h.floors.reduce((house,f)=>f.pieces.filter(p=>p.k==='entryCloset'&&p.d<d-.001).reduce((next,p)=>{
    const a=p.a*Math.PI/180,by=(d-p.d)/2;
    return editPiece(next,f.id,p.id,{d,x:p.x+Math.sin(a)*by,y:p.y-Math.cos(a)*by});
  },house),withEntry(h,{entryDepth:cm}));
}
export const isPlain=(w:Wardrobe,d:EntryDesign)=>!d.entryDepth&&!d.entryStorage&&!d.entryBench&&w.piece.style===styleFor(w,'door',false);
export const asPlanned=(h:House,w:Wardrobe):House=>
  editPiece(withEntry(h,{entryDepth:undefined,entryStorage:undefined,entryBench:undefined}),h.floors[w.level].id,w.id,{style:styleFor(w,'door',false)});

export interface WardrobeSize {width:number;depth:number;oak?:number;/** Square metres less than a full run of 60 cm. */freed:number}
export function sizesOf(h:House,w:Wardrobe):WardrobeSize{
  const u=entryUnit(w.piece,h.floors[w.level].clear,h.design),k=w.piece.scale??1,cm=(m:number)=>Math.round(m*k*100);
  return {width:cm(u.bench.right-u.bench.left),depth:cm(u.depth),...(u.oak?{oak:cm(u.oak.w)}:{}),freed:Math.max(0,(w.piece.w*.6-(u.right-u.left)*u.depth)*k*k)};
}

// ---- A house without a wardrobe ------------------------------------------------------------

const widths=[2.8,2.4,2.1,1.8,1.5],depths=[.6,.45,.35],reach=4.5;
/** A wardrobe at the best free wall near a front door: in the same room, clear of its openings and of the ways through it. */
export function addWardrobe(h:House,e:Entrance):{house:House;id:string}|undefined{
  const {room,level}=e;
  if(!room)return;
  const space=spaceOf(h,level,room),door=doorAt(e),ways=waysOf(space);
  let best:{x:number;y:number;a:number;w:number;d:number;score:number}|undefined;
  for(const w of widths)for(const d of depths)for(const edge of space.edges)for(let t=w/2+.01;t<=edge.l-w/2+1e-6;t+=.1){
    if(edge.gaps.some(g=>g.hi>t-w/2-.04&&g.lo<t+w/2+.04))continue;
    const [x,y]=move(move(edge.a,edge.u,t),edge.n,d/2+.005),away=Math.hypot(x-door[0],y-door[1])-w/2;
    // In a corner nothing is left beside it.
    const corner=Math.min(t,edge.l-t)-w/2<.12?.35:0,score=w*.7+d*1.6+corner-Math.max(0,away)*.8,place={x,y,a:edge.angle,w,d};
    if(away<=reach&&!(best&&score<=best.score)&&stands(space,place)&&ways.open([outlineOf(place)]))best={...place,score};
  }
  if(!best)return;
  const {score:_,...place}=best;
  return addPiece(h,h.floors[level].id,{...place,k:'entryCloset',style:entryStyle(nearEnd(place,door)==='right',false)});
}
/** Free floor for the wardrobe itself, and for somebody who opens it. */
function stands(s:Space,p:{x:number;y:number;a:number;w:number;d:number}){
  const a=p.a*Math.PI/180,[x,y]=move([p.x,p.y],[Math.sin(a),-Math.cos(a)],p.d/2+.36);
  return fits(s,[outlineOf(p,-.004)],{clear:true})&&fits(s,[outlineOf({...p,x,y,w:p.w-.2,d:.7})]);
}
