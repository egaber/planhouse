import type { GlassStyle,Piece,Pt } from '../house/model';
import type { Rect } from '../house/geometry';
import { rect } from '../house/geometry';

// What the building kit works with: pieces of furniture, and walls seen along their own axis.
export type { Pt } from '../house/model';
export { rect,type Rect } from '../house/geometry';
export const inside=(r:Rect,x:number,y:number)=>x>=r.x&&x<=r.X&&y>=r.y&&y<=r.Y;

export type DoorKind='entrance'|'interior'|'glazed';
export interface Gap {
  at:number;w:number;h:number;sill?:number;id?:string;pass:boolean;
  leaf?:DoorKind;
  /** Side of the wall that the leaf opens to, and the jamb it hangs on. */
  swingSide?:1|-1;hinge?:'lo'|'hi';
  /** Two leaves meeting in the middle. */
  pair?:boolean;
  slider?:{lo:number;hi:number;right?:boolean};
  glass?:GlassStyle;
}
export interface Wall {
  axis:'x'|'y';line:number;lo:number;hi:number;t:number;gaps:Gap[];height?:number;
  guard?:'glass';
}
export const sillOf=(g:Gap)=>g.sill??0;
export function doorSpan(g:Gap){
  return {lo:g.at+.028,hi:g.at+g.w-.028};
}
export interface Part {bounds:Rect;bottom:number;top:number;type:'wall'|'glass';glass?:GlassStyle}
export function wallRect(w:Wall,lo:number,hi:number,t=w.t):Rect{
  const c=w.line;
  return w.axis==='x'?rect(lo,c-t/2,hi,c+t/2):rect(c-t/2,lo,c+t/2,hi);
}
export function wallParts(w:Wall,clear:number):Part[]{
  const p:Part[]=[],top=w.height??clear;
  if(w.guard==='glass')return [{bounds:wallRect(w,w.lo,w.hi),bottom:0,top,type:'glass'}];
  function add(lo:number,hi:number,b:number,h:number,thickness=0,glass?:GlassStyle){
    if(hi-lo>.0001&&h-b>.0001)p.push({bounds:wallRect(w,lo,hi,thickness||w.t),bottom:b,top:h,
      type:thickness?'glass':'wall',...(glass?{glass}:{})});
  }
  let mark=w.lo;
  for(const g of w.gaps){
    const b=sillOf(g),e=g.at+g.w;
    add(mark,g.at,0,top);add(g.at,e,0,b);add(g.at,e,Math.min(top,b+g.h),top);
    if(g.slider){
      add(g.at,g.slider.lo,b,b+g.h,.014,g.glass);add(g.slider.hi,e,b,b+g.h,.014,g.glass);
    }else if(g.id&&!g.leaf)add(g.at,e,b,b+g.h,.032,g.glass);
    mark=e;
  }
  add(mark,w.hi,0,top);
  return p;
}

export const interiorHeight=2.40;
export const wardrobeHeight=(ceiling:number)=>ceiling-.015;
export const wallTvCenter=1.14;
export const screenHeight=(width:number)=>width*9/16;
/** A piece where the active layout puts it. Its size and child offsets stay as designed; `scale` is applied at the pivot. */
export type Item=Piece&{scale?:number;gone?:boolean};
export const item=(k:Piece['k'],x:number,y:number,w:number,d:number,a=0,style=0):Item=>({id:'',k,x,y,w,d,a,style});
export const installed=(i:Pick<Piece,'k'>)=>i.k==='gypsum'||i.k==='downlight'||i.k==='pendant'||i.k==='speaker'||i.k==='outlet';
// Leave a walk-in at the end of a short shower screen beside a wall.
export function showerScreen(d:number,style:number){
  const gap=style===1||style===2?Math.min(.70,d*.56):0;
  return {length:d-gap,center:(style===1?-gap:gap)/2};
}
export function placedPoint(i:Pick<Item,'x'|'y'|'a'|'scale'>,x:number,y:number):Pt{
  const a=i.a*Math.PI/180,scale=i.scale??1,c=Math.cos(a)*scale,s=Math.sin(a)*scale;
  return [i.x+c*x-s*y,i.y+s*x+c*y];
}
export function placedRect(i:Item,r:Rect):Rect{
  const pts=[placedPoint(i,r.x,r.y),placedPoint(i,r.x,r.Y),placedPoint(i,r.X,r.y),placedPoint(i,r.X,r.Y)];
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  return rect(Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys));
}
export function footprint(i:Item):Rect{
  const a=i.a*Math.PI/180,w=Math.abs(i.w*Math.cos(a))+Math.abs(i.d*Math.sin(a)),d=Math.abs(i.d*Math.cos(a))+Math.abs(i.w*Math.sin(a));
  const half=(i.scale??1)/2;
  return rect(i.x-w*half,i.y-d*half,i.x+w*half,i.y+d*half);
}
