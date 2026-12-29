import { edgesOf,type Edge } from '../house/furnish';
import { boundsOf,inside,mid,unit,wallQuad,type Rect } from '../house/geometry';
import type { House,PieceKind,Pt,Room } from '../house/model';
import { layoutOf,placed,slideOf,type Placed } from '../house/nav';
import { levelPlan,outsideAt,type LevelPlan } from '../house/shell';
import { Ways } from '../house/ways';
import { chairsAt,chairSize,round } from '../kit/diningFit';
import { islandSeats } from '../kit/kitchenFit';
import { placedPoint } from '../kit/plan';
import { flat,pieceName } from '../plan/catalog';

/** Where a piece stands: its centre, and degrees anticlockwise. */
export interface Place {x:number;y:number;a:number}
export type Sized=Place&{w:number;d:number;scale?:number};
export type Outline=readonly Pt[];
/** Something that cannot be walked or moved through. */
export interface Solid {name:string;poly:Outline;b:Rect;/** The piece it belongs to. */id?:string}
/** `zone` is the floor in front of a doorway, with the sweep of its leaf. */
export interface Door {at:Pt;zone:Outline}
/** A room with everything in it that stays where it is. */
export interface Space {
  level:number;
  room:Room;
  plan:LevelPlan;
  edges:readonly Edge[];
  doors:readonly Door[];
  solids:readonly Solid[];
  /** Floor that should stay free: before the doors, and behind the chairs at a table. */
  keep:readonly Solid[];
  /** Where people go: doors, counters, stairs. One point of each group has to be within reach. */
  goals:readonly (readonly Pt[])[];
}

/** Corners of a piece, anticlockwise. */
export function outlineOf(p:Sized,extra=0):Pt[]{
  const a=p.a*Math.PI/180,k=p.scale??1,c=Math.cos(a)*k,s=Math.sin(a)*k,u=p.w/2+extra,v=p.d/2+extra;
  return [[p.x-c*u+s*v,p.y-s*u-c*v],[p.x+c*u+s*v,p.y+s*u-c*v],[p.x+c*u-s*v,p.y+s*u+c*v],[p.x-c*u-s*v,p.y-s*u+c*v]];
}
/** The way a piece looks, and the way to its right hand side as seen from its front. */
export const frontOf=(a:number):Pt=>[Math.sin(a*Math.PI/180),-Math.cos(a*Math.PI/180)];
export const rightOf=(a:number):Pt=>[Math.cos(a*Math.PI/180),Math.sin(a*Math.PI/180)];
/** The turn with which something at `from` looks at a point. */
export const facing=(from:Pt,to:Pt)=>Math.atan2(to[0]-from[0],from[1]-to[1])*180/Math.PI;
export const move=(p:Pt,u:Pt,by:number):Pt=>[p[0]+u[0]*by,p[1]+u[1]*by];
/** Difference of two turns, from 0 to 180. */
export const apart=(a:number,b:number)=>Math.abs(((a-b)%360+540)%360-180);

/** The chairs of a table or the stools of an island, where they stand on the floor. */
export function seatsAround(p:Placed,pulls?:readonly number[]):Sized[]{
  const own=p.k==='dining'?chairsAt(p).map(c=>({...c,...chairSize})):p.k==='island'?islandSeats(p,pulls):[];
  return own.map(s=>{const [x,y]=placedPoint(p,s.x,s.y);return {x,y,a:p.a+s.a,w:s.w,d:s.d,scale:p.scale};});
}
/** Lies flat or hangs on a wall or the ceiling. */
export const airy=(k:PieceKind)=>flat(k)||k==='art'||k==='wallTv';
export const solidOf=(name:string,poly:Outline,id?:string):Solid=>({name,poly,b:boundsOf(poly),...(id?{id}:{})});
/** What a floor holds as the active layout has it. */
export function shownPieces(h:House,level:number):Placed[]{
  const edits=layoutOf(h);
  return h.floors[level].pieces.map(p=>placed(p,edits[p.id])).filter(p=>!p.gone);
}

/** The room with its walls, doors, stairs and furniture, apart from the pieces that are about to move. */
export function spaceOf(h:House,level:number,room:Room,without:(p:Placed)=>boolean=()=>false):Space{
  const plan=levelPlan(h,level),edges=edgesOf(room,plan.walls),doors=doorsOf(edges),solids:Solid[]=[],keep=doors.map(d=>solidOf('door',d.zone)),goals:Pt[][]=doors.map(d=>[d.at]),b=boundsOf(room.poly);
  const add=(name:string,poly:Outline,id?:string)=>{const s=solidOf(name,poly,id);if(s.b.X>b.x&&s.b.x<b.X&&s.b.Y>b.y&&s.b.y<b.Y)solids.push(s);};
  // The outline of the room knows its outer walls, but not a wall or a column that stands free in it.
  for(const {wall:w} of plan.walls)if([w.a,w.b,mid(w.a,w.b)].some(p=>inside(room.poly,...p)))add('wall',wallQuad(w));
  for(const s of plan.up){
    for(const t of s.treads)add('stairs',t.poly);
    goals.push([move(mid(...s.foot),unit(s.path[1],s.path[0]),.45)]);
  }
  for(const s of plan.down){
    for(const poly of s.holes)add('stairs',poly);
    goals.push([move(mid(...s.head),unit(s.path.at(-2)!,s.path.at(-1)!),.45)]);
  }
  for(const p of shownPieces(h,level)){
    if(airy(p.k)||without(p))continue;
    const name=plainly[p.k]??pieceName(p).toLowerCase(),seats=seatsAround(p,h.design.stools?.[p.id]);
    add(name,outlineOf(p),p.id);
    for(const s of seats){
      const [x,y]=placedPoint(s,0,s.d/2+.12);
      add(p.k==='island'?'stool':'chair',outlineOf(s),p.id);keep.push(solidOf('chair',outlineOf({...s,x,y,d:.24}),p.id));
    }
    if(!inside(room.poly,p.x,p.y))continue;
    const before=(x:number,off=.45)=>placedPoint(p,x,-p.d/2-off/(p.scale??1));
    if(p.k==='kitchen')for(const k of [-.35,0,.35])goals.push([before(p.w*k)]);
    else if(p.k==='dining')goals.push([[0,1],[0,-1],[1,0],[-1,0]].map(([i,j])=>placedPoint(p,i*(p.w/2+.75),j*(p.d/2+.75))));
    else if(p.k==='island')goals.push([placedPoint(p,0,p.d/2+.45)]);
    else if(fronts.has(p.k))goals.push([before(0)]);
  }
  return {level,room,plan,edges,doors,solids,keep,goals:goals.filter(g=>g.some(p=>inside(room.poly,...p)))};
}
/** Shorter names than those of the catalogue. */
const plainly:Partial<Record<PieceKind,string>>={kitchen:'counter',island:'island',entryCloset:'wardrobe',media:'television'};
const fronts=new Set<PieceKind>(['fridge','closet','entryCloset','desk','shelf','vanity','toilet','shower','bath','washer','lift','bed']);
/** The passable part of every doorway, with the sweep of its leaf. */
function doorsOf(edges:readonly Edge[]):Door[]{
  return edges.flatMap(e=>e.gaps.filter(g=>g.o.kind!=='window').map(({lo,hi,o,wall:w}):Door=>{
    let a=lo,b=hi;
    if(o.kind==='sliding'){
      // Only one leaf moves. Furniture may stand before the others.
      const s=slideOf(o),[p,q]=[s.lo,s.hi].map(t=>(w.wall.a[0]+w.frame.c*t-e.a[0])*e.u[0]+(w.wall.a[1]+w.frame.s*t-e.a[1])*e.u[1]).sort((x,y)=>x-y);
      a=Math.max(lo,p);b=Math.min(hi,q);
    }
    const out=outsideAt(w,o),here=-w.frame.s*e.n[0]+w.frame.c*e.n[1]>0?1:-1,turns=o.kind==='door'||o.kind==='double'||o.kind==='entrance';
    const leaf=o.kind==='double'?o.w/2:o.w-(o.leaf?.half??0)/100,opens=turns&&(o.side??(out?-out:1))===here;
    const deep=o.kind==='entrance'?1.1:opens?Math.max(.9,leaf+.06):turns?.85:o.kind==='sliding'?.8:b-a>1.6?.6:.8,on=(t:number,v:number)=>move(move(e.a,e.u,t),e.n,v);
    return {at:on((a+b)/2,.45),zone:[on(a,0),on(b,0),on(b,deep),on(a,deep)]};
  }));
}

// ---- Do things fit? --------------------------------------------------------------------------

/** Do two convex outlines overlap, or come closer to each other than `gap`? */
export function touch(p:Outline,q:Outline,gap=0){
  for(const [a,b] of [[p,q],[q,p]])for(let i=0;i<a.length;i++){
    const [x,y]=a[i],[X,Y]=a[(i+1)%a.length],l=Math.hypot(X-x,Y-y)||1,nx=(Y-y)/l,ny=(x-X)/l;
    let least=Infinity;
    for(const c of b)least=Math.min(least,(c[0]-x)*nx+(c[1]-y)*ny);
    if(least>=gap-1e-6)return false;
  }
  return true;
}
const near=(a:Rect,b:Rect,gap=0)=>a.x<b.X+gap&&b.x<a.X+gap&&a.y<b.Y+gap&&b.y<a.Y+gap;
const meets=(p:Outline,b:Rect,list:readonly Solid[],gap=0)=>list.some(q=>near(b,q.b,gap)&&touch(p,q.poly,gap));
/** Does a line run through a convex outline, deeper than `eps`? */
function cuts(p:Outline,[x,y]:Pt,[X,Y]:Pt,eps:number){
  let lo=0,hi=1;
  for(let i=0;i<p.length;i++){
    const [a,b]=p[i],[c,d]=p[(i+1)%p.length],l=Math.hypot(c-a,d-b)||1,nx=(b-d)/l,ny=(c-a)/l;
    const start=(x-a)*nx+(y-b)*ny-eps,slope=(X-x)*nx+(Y-y)*ny;
    if(Math.abs(slope)<1e-12){if(start<=0)return false;continue;}
    const t=-start/slope;
    if(slope>0)lo=Math.max(lo,t);else hi=Math.min(hi,t);
    if(lo>=hi)return false;
  }
  return true;
}
const centre=(p:Outline):Pt=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];
/** Does a convex outline lie within a room of any form? */
export const within=(room:Outline,p:Outline,eps=.006)=>inside(room,...centre(p))&&!room.some((a,i)=>cuts(p,a,room[(i+1)%room.length],eps));
export interface Care {/** Metres to leave between things. */gap?:number;/** Keep off the floor before doors and behind chairs. */clear?:boolean;/** More things in the way. */also?:readonly Solid[]}
/** Numbers of the solids that some outlines run into, with -1 for the walls of the room. */
export function blockers(s:Space,shapes:readonly Outline[]):number[]{
  const found=new Set<number>();
  for(const p of shapes){
    const b=boundsOf(p);
    if(!within(s.room.poly,p))found.add(-1);
    s.solids.forEach((q,i)=>{if(near(b,q.b)&&touch(p,q.poly))found.add(i);});
  }
  return [...found];
}
export function fits(s:Space,shapes:readonly Outline[],{gap=0,clear=false,also=[]}:Care={}){
  return shapes.every(p=>{
    const b=boundsOf(p);
    return !meets(p,b,s.solids,gap)&&!meets(p,b,also,gap)&&!(clear&&meets(p,b,s.keep))&&within(s.room.poly,p);
  });
}
/** What a moving group covers when it stands at a place. */
export type Shape=(p:Place)=>readonly Outline[];
const fine=(v:number)=>Math.round(v*1000)/1000;
/** Move towards a point in short steps, along whatever is in the way. Something that is stuck may only get out. */
export function slide(s:Space,shape:Shape,from:Place,to:Pt):Place{
  const stuck=new Set(blockers(s,shape(from))),free=(x:number,y:number)=>stuck.size?blockers(s,shape({...from,x,y})).every(k=>stuck.has(k)):fits(s,shape({...from,x,y}));
  const [X,Y]=[fine(to[0]),fine(to[1])],dx=X-from.x,dy=Y-from.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.02));
  if(free(X,Y))return {...from,x:X,y:Y};
  let {x,y}=from;
  for(let k=1;k<=n;k++){
    const u=fine(from.x+dx*k/n),v=fine(from.y+dy*k/n);
    if(free(u,v)){x=u;y=v;}
    else if(free(u,y))x=u;
    else if(free(x,v))y=v;
  }
  return {...from,x,y};
}
/** The nearest place where a group fits, clear of the doorways and with the ways through the room open. */
export function nearestFit(s:Space,shape:Shape,from:Place,reach=2.6):Place|undefined{
  if(fits(s,shape(from)))return from;
  let ways:Ways|undefined;
  for(let r=.05;r<=reach+1e-9;r+=.05)for(let k=0,n=Math.max(8,Math.round(r*40));k<n;k++){
    const a=k/n*2*Math.PI,p={...from,x:fine(from.x+r*Math.cos(a)),y:fine(from.y+r*Math.sin(a))},shapes=shape(p);
    if(fits(s,shapes,{clear:true})&&(ways??=waysOf(s)).open(shapes))return p;
  }
}

/** The ways through a room: from door to door, to the counter and to the stairs. */
export const waysOf=(s:Space)=>new Ways(s.room.poly,s.solids.map(q=>q.poly),s.goals);
// ---- How much room is left? ------------------------------------------------------------------

export type Side='back'|'left'|'right'|'front';
/** The free distance from one side of a piece to the next thing. */
export interface Clearance {side:Side;dir:Pt;distance:number;name:string;from:Pt;to:Pt}
/** What lies ahead of a side `half` wide on either hand of `o`. */
export function ahead(s:Pick<Space,'edges'|'solids'>,o:Pt,dir:Pt,half:number){
  const side:Pt=[-dir[1],dir[0]],local=(p:Pt):Pt=>[(p[0]-o[0])*side[0]+(p[1]-o[1])*side[1],(p[0]-o[0])*dir[0]+(p[1]-o[1])*dir[1]];
  let best:{distance:number;u:number;name:string}|undefined;
  const take=([u,v]:Pt,[U,V]:Pt,name:(u:number)=>string)=>{
    if(Math.max(u,U)<=.004-half||Math.min(u,U)>=half-.004)return;
    const at=(q:number)=>v+(V-v)*(q-u)/(U-u),a=Math.max(-half,Math.min(half,u)),b=Math.max(-half,Math.min(half,U));
    const p=Math.abs(U-u)<1e-9?Math.min(v,V):at(a),q=Math.abs(U-u)<1e-9?p:at(b),low=Math.min(p,q);
    if(low<-.03||best&&low>=best.distance-1e-6)return;
    // Beside a parallel face the measure stands in the middle.
    const m=Math.abs(p-q)<.004?Math.max(Math.min(a,b),Math.min(Math.max(a,b),0)):p<q?a:b;
    best={distance:Math.max(0,low),u:m,name:name(m)};
  };
  for(const e of s.edges){
    const a=local(e.a),b=local(e.b);
    take(a,b,u=>{
      const t=Math.abs(b[0]-a[0])<1e-9?0:(u-a[0])/(b[0]-a[0])*e.l,g=e.gaps.find(q=>t>=q.lo&&t<=q.hi);
      return !g?'wall':g.o.kind==='window'?'window':g.o.kind==='sliding'?'garden door':g.o.kind==='opening'?'opening':'door';
    });
  }
  const far:Pt=move(o,dir,9),band=boundsOf([move(o,side,half),move(o,side,-half),move(far,side,half),move(far,side,-half)]);
  for(const q of s.solids){
    if(!near(q.b,band))continue;
    const p=q.poly.map(local);
    if(p.some(([,v])=>v>.004))p.forEach((a,i)=>take(a,p[(i+1)%p.length],()=>q.name));
  }
  return best&&{...best,to:move(move(o,side,best.u),dir,best.distance),from:move(o,side,best.u)};
}
const sides:readonly [Side,number,number][]=[['back',0,1],['left',-1,0],['right',1,0],['front',0,-1]];
/** From each edge of a table or an island to what is next to it. */
export function clearances(s:Pick<Space,'edges'|'solids'>,p:Sized&{k?:PieceKind},most=6):Clearance[]{
  const k=p.scale??1,ring=p.k==='dining'&&round(p);
  return sides.flatMap(([side,i,j]):Clearance[]=>{
    const o=placedPoint(p,i*p.w/2,j*p.d/2),dir=unit([p.x,p.y],o),found=ahead(s,o,dir,ring?.3*k:(i?p.d:p.w)/2*k);
    return found&&found.distance<=most?[{side,dir,distance:found.distance,name:found.name,from:found.from,to:found.to}]:[];
  });
}
