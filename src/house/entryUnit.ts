import type { Design,Piece } from './model';
import { rect,type Rect } from './geometry';

/**
 * The wardrobe by the front door as it is built: the bench with its niche, the tall cupboards beside it
 * and open oak shelves at the far end. Everything in the piece's own metres: x runs to the right for
 * somebody who looks at its front, and the back is at y = +d/2.
 */
export const entryDepths=[30,35,40,45,50,55,60] as const;
export const entryBay=.60;
export type EntryDesign=Pick<Design,'entryDepth'|'entryStorage'|'entryBench'>;
/** `style` 1 puts the bench at the right end, 2 ends the run with oak shelves, 3 does both. */
export const benchRight=(style:number)=>style%2===1;
export const oakEnd=(style:number)=>style===2||style===3;
export const entryStyle=(right:boolean,oak:boolean)=>(right?1:0)+(oak?2:0);

const side=.022,oakWide=.48,leaf=.50,leastBay=.30;
const wardrobeHeight=(ceiling:number)=>ceiling-.015;
const openingFor=(w:number)=>Math.min(1.24,Math.max(.63,w*.445));
/** Is a run long enough for a cupboard on either side of the bench? */
const roomAfter=(w:number)=>w-openingFor(w)-2*side-entryBay>leastBay-.001;

interface Part {r:Rect;low:number;high:number;finish:'lacquer'|'brushedOak'|'inset';storage?:boolean}
export interface Tower {r:Rect;doors:number}
export function benchLayout(w:number,d:number,ceil:number,reverse=false,design:EntryDesign={}){
  const {entryStorage:storage='all',entryBench='door'}=design;
  const h=wardrobeHeight(ceil),seatTop=.45,soffit=Math.min(2.16,h-.47),opening=openingFor(w);
  const inset=entryBench==='after'?entryBay:0;
  // Swap the first tall bay with the niche. Without a tall bay, leave that floor clear.
  const gap=storage==='bench'?inset:0;
  const width=storage==='all'?w:opening+2*side+(storage==='bench-plus'?entryBay:0);
  const left=reverse?w/2-gap-width:-w/2+gap,right=left+width;
  const a=reverse?w/2-inset-opening-side:-w/2+inset+side,z=a+opening,end=reverse?z:a;
  const seat=rect(a,-d/2+.002,z,d/2-.022);
  const towers:Tower[]=[];
  for(const [x,X] of [[left,a-side],[z+side,right]])if(X-x>.05)towers.push({r:rect(x,-d/2+.025,X,d/2),doors:Math.max(1,Math.round((X-x)/leaf))});
  const parts:Part[]=[
    {r:rect(left+.012,-d/2+.044,right-.012,d/2-.01),low:0,high:.066,finish:'inset'},
    {r:rect(a,-d/2+.024,z,d/2),low:.066,high:seatTop-.034,finish:'lacquer',storage:true},
    {r:seat,low:seatTop-.034,high:seatTop,finish:'brushedOak'},
    {r:rect(a,d/2-.027,z,d/2),low:seatTop,high:soffit,finish:'brushedOak'},
    {r:rect(a,-d/2+.024,z,d/2),low:soffit,high:h,finish:'lacquer',storage:true},
    {r:rect(a-side,-d/2,a,d/2),low:.065,high:h,finish:'lacquer'},
    {r:rect(z,-d/2,z+side,d/2),low:.065,high:h,finish:'lacquer'},
  ];
  for(const {r} of towers)parts.push({r,low:.066,high:h,finish:'lacquer',storage:true});
  return {h,seatTop,soffit,opening,seat,towers,parts,end,reverse,left,right};
}
/** Shelf boards of the oak end, as many as the ceiling allows. `lit` is the open bay with a light, if there is one. */
export function cubbyLayout(d:number,ceil:number){
  const h=wardrobeHeight(ceil),front=-d/2,t=.024;
  // Keep display pieces near the front even in a deep wardrobe.
  const back=front+Math.min(d,.36)-.018;
  const tops=[...[.066+t,.45,.925,1.49,2.16,2.61].filter(z=>z<=h-.30),h],lit=tops.indexOf(1.49)+1;
  return {h,front,back,t,tops,lit,light:tops[lit||tops.length-1]-t-.009};
}

export interface EntryUnit {
  bench:ReturnType<typeof benchLayout>;
  /** What moves the bench and its cupboards from the middle of the piece, along the wall and towards it. */
  x:number;y:number;
  depth:number;
  oak?:{x:number;w:number};
  /** The stretch of wall that is taken. */
  left:number;right:number;
  /** Middle of the seat. */
  seat:number;
}
/** Which of the choices fit on a wall of this length. */
export function entryRoom(w:number,storage:NonNullable<Design['entryStorage']>='all',after=false){
  const oak=(moved:boolean)=>storage==='all'?w-oakWide>openingFor(w-oakWide)+2*side+leastBay-.001&&(!moved||roomAfter(w-oakWide))
    :openingFor(w)+2*side+(storage==='bench-plus'?entryBay:0)+(moved&&storage==='bench'?entryBay:0)+oakWide<=w+.001;
  return {after:storage!=='all'||roomAfter(w),oak:oak(after)};
}
export function entryUnit(p:Pick<Piece,'w'|'d'|'style'>,clear:number,design:EntryDesign={}):EntryUnit{
  const {entryStorage:storage='all',entryDepth}=design,right=benchRight(p.style),after=design.entryBench==='after'&&entryRoom(p.w,storage).after;
  const depth=entryDepth?entryDepth/100:p.d,oak=oakEnd(p.style)&&entryRoom(p.w,storage,after).oak,w=oak&&storage==='all'?p.w-oakWide:p.w;
  const bench=benchLayout(w,depth,clear,right,{entryStorage:storage,entryBench:after?'after':'door'}),x=(p.w-w)/2*(right?1:-1);
  const left=x+bench.left,end=x+bench.right,shelf=oak?{x:right?left-oakWide/2:end+oakWide/2,w:oakWide}:undefined;
  return {bench,x,y:(p.d-depth)/2,depth,...(shelf?{oak:shelf}:{}),left:shelf&&right?left-oakWide:left,right:shelf&&!right?end+oakWide:end,seat:x+(bench.seat.x+bench.seat.X)/2};
}
/** The part of its place that the wardrobe takes up. */
export function builtEntry<P extends Pick<Piece,'x'|'y'|'w'|'d'|'a'|'style'>&{scale?:number}>(p:P,clear:number,design:EntryDesign):P{
  const u=entryUnit(p,clear,design),a=p.a*Math.PI/180,k=p.scale??1,x=(u.left+u.right)/2*k,y=u.y*k;
  return {...p,x:p.x+Math.cos(a)*x-Math.sin(a)*y,y:p.y+Math.sin(a)*x+Math.cos(a)*y,w:u.right-u.left,d:u.depth};
}
