import type { Design,House,Opening,PieceKind,Pt,Room } from '../../house/model';
import { areaOf,dist,inside,toSegment,unit,wallQuad } from '../../house/geometry';
import { overlap } from '../../house/furnish';
import { pieceHeights,slideOf,wallBlocks,type Block,type Outside,type Placed } from '../../house/nav';
import { inTrap } from '../../house/regions';
import { levelPlan,outsideAt,sidesAt,standsOn,type LevelPlan } from '../../house/shell';
import { soffit } from '../../house/stairs';
import { islandSeats } from '../../kit/kitchenFit';
import { flat,mounted,pieceName } from '../../plan/catalog';
import { cornerFills,cross,dot,go,less } from '../../plan/joints';
import { swings } from '../../plan/openings';
import { placesAt } from '../../plan/PieceMark';

/** What stands in the way of a piece of furniture, and how much room there is around it. */

/** A rectangle on the floor at any angle: its middle, direction and half sizes. */
export interface Box {x:number;y:number;c:number;s:number;u:number;v:number}
type Span=readonly [number,number];
const rad=Math.PI/180;
function part(p:Placed,x=0,y=0,a=0,w=p.w,d=p.d):Box{
  const k=p.scale??1,c=Math.cos(p.a*rad),s=Math.sin(p.a*rad),q=(p.a+a)*rad;
  return {x:p.x+k*(c*x-s*y),y:p.y+k*(s*x+c*y),c:Math.cos(q),s:Math.sin(q),u:w*k/2,v:d*k/2};
}
/** A piece with the chairs that belong to it. */
export function partsOf(p:Placed,pulls?:readonly number[]):Box[]{
  const seats=p.k==='dining'?placesAt(p).map(q=>({...q,w:.44,d:.46})):p.k==='island'?islandSeats(p,pulls):p.k==='desk'?[{x:0,y:-p.d*.56,a:180,w:.46,d:.45}]:[];
  return [part(p),...seats.map(q=>part(p,q.x,q.y,q.a,q.w,q.d))];
}
export const cornersOf=(b:Box):Pt[]=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[b.x+b.c*b.u*i-b.s*b.v*j,b.y+b.s*b.u*i+b.c*b.v*j]);
const hung:Partial<Record<PieceKind,Span>>={art:[.95,2],wallTv:[.7,1.6],cinema:[1.9,9]};
/** From where to where a piece reaches above the floor. Cupboards go up to the ceiling. */
export function heightsOf(p:Placed):Span{
  const tall=(p.k==='media'||p.k==='washer')&&p.style===1;
  return hung[p.k]??[0,(tall?9:pieceHeights[p.k]??9)*(p.scale??1)];
}
const meet=(a:Span,b:Span)=>Math.min(a[1],b[1])-Math.max(a[0],b[0])>.03;

/** The part of a convex outline on the left of a line. */
function cut(p:readonly Pt[],o:Pt,u:Pt):Pt[]{
  const out:Pt[]=[];
  p.forEach((a,i)=>{
    const b=p[(i+1)%p.length],s=cross(u,less(a,o)),t=cross(u,less(b,o));
    if(s>=0)out.push(a);
    if(s>=0!==t>=0){const k=s/(s-t);out.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]);}
  });
  return out;
}
/** What two convex outlines have in common; the second one runs anticlockwise. */
const common=(p:readonly Pt[],q:readonly Pt[])=>q.reduce<Pt[]>((rest,a,i)=>cut(rest,a,unit(a,q[(i+1)%q.length])),[...p]);

/** A passage that has to stay free: along `u` from `lo` to `hi`, and `deep` metres out along `n`. */
interface Way {o:Pt;u:Pt;n:Pt;lo:number;hi:number;deep:number}
interface Leaf {hinge:Pt;along:Pt;out:Pt;r:number}
interface Door {
  id:string;
  at:Pt;
  /** The ways to it on the left and on the right of its wall, and what it is called there. */
  sides:readonly {way:Way;name:string}[];
  leaves:readonly Leaf[];
  /** The side its leaves open to. */
  swing:0|1;
}
export interface Space {
  plan:LevelPlan;
  walls:readonly Block[];
  /** Outlines of everything built, for the distances to it. */
  faces:readonly (readonly Pt[])[];
  doors:readonly Door[];
  /** Steps of the stairs up from here, with the height of their underside. */
  steps:readonly {poly:readonly Pt[];under:number}[];
  /** The foot of the stairs up from here, and the head of those from below. */
  landings:readonly Way[];
  /** Openings in this floor. */
  holes:readonly (readonly Pt[])[];
}
const reach=.55;
function doorName(o:Opening,to:Room|undefined,ground:boolean){
  if(o.kind==='entrance')return 'the front door';
  return `the ${o.kind==='sliding'?'sliding door':o.kind==='opening'?'passage':'door'}${to?` to ${to.name}`:ground?' to the garden':''}`;
}
function doorsOf(plan:LevelPlan):Door[]{
  const ground=plan.z===0;
  return plan.walls.flatMap(p=>p.wall.openings.filter(o=>o.kind!=='window').map((o):Door=>{
    const {left,right}=sidesAt(p,o),{wall:w,frame:f}=p,u:Pt=[f.c,f.s],n:Pt=[-f.s,f.c],off:Pt=[f.s,-f.c],last=o.hinge==='b';
    const half=o.kind==='entrance'?(o.leaf?.half??0)/100:0,slide=o.kind==='sliding'?slideOf(o):undefined;
    const lo=slide?slide.lo:o.at+(last?half:0),hi=slide?slide.hi:o.at+o.w-(last?0:half),way=(q:Pt):Way=>({o:w.a,u,n:q,lo,hi,deep:w.t/2+reach});
    const side=o.side??-(outsideAt(p,o)??-1),out=side===1?n:off,hinge=(at:number)=>go(go(w.a,u,at),out,w.t/2),back:Pt=[-f.c,-f.s];
    const leaves:Leaf[]=!swings(o.kind)?[]:o.kind==='double'?[{hinge:hinge(o.at),along:u,out,r:o.w/2},{hinge:hinge(o.at+o.w),along:back,out,r:o.w/2}]:[last?{hinge:hinge(o.at+o.w),along:back,out,r:hi-lo}:{hinge:hinge(o.at),along:u,out,r:hi-lo}];
    return {id:o.id,at:go(w.a,u,o.at+o.w/2),sides:[{way:way(n),name:doorName(o,right,ground)},{way:way(off),name:doorName(o,left,ground)}],leaves,swing:side===1?0:1};
  }));
}
const known=new WeakMap<LevelPlan,Space>();
export function spaceOf(h:House,index:number):Space{
  const plan=levelPlan(h,index),old=known.get(plan);
  if(old)return old;
  const edge=([a,b]:readonly [Pt,Pt],n:Pt):Way=>({o:a,u:unit(a,b),n,lo:0,hi:dist(a,b),deep:reach});
  const space:Space={plan,walls:plan.walls.flatMap(w=>wallBlocks(w.wall,0,plan.floor.clear,w.frame)),faces:[...plan.walls.map(w=>wallQuad(w.wall)),...cornerFills(plan.floor.walls)],doors:doorsOf(plan),
    steps:plan.up.flatMap(s=>s.treads.map(t=>({poly:t.poly,under:soffit(s,t)}))),
    landings:[...plan.up.map(s=>{const [x,y]=s.treads[0].v;return edge(s.foot,[-x,-y]);}),...plan.down.map(s=>edge(s.head,s.treads.at(-1)!.v))],
    holes:[...plan.down.flatMap(s=>s.holes),...plan.floor.rooms.filter(r=>r.use==='void').map(r=>r.poly)]};
  known.set(plan,space);
  return space;
}

/** The stretch of a passage that a box stands in. */
function covers(w:Way,b:Box):Span|undefined{
  const local=cornersOf(b).map((p):Pt=>{const d=less(p,w.o);return [dot(d,w.u),dot(d,w.n)];}),q=cut(cut(local,[0,.004],[1,0]),[0,w.deep],[-1,0]);
  if(q.length<3)return;
  const xs=q.map(p=>p[0]),lo=Math.max(w.lo,Math.min(...xs)),hi=Math.min(w.hi,Math.max(...xs));
  return hi-lo>.02?[lo,hi]:undefined;
}
/** The widest gap that is left in a passage. */
function freeWidth(w:Way,boxes:readonly Box[]){
  let mark=w.lo,most=0;
  for(const [lo,hi] of boxes.map(b=>covers(w,b)).filter(c=>c!==undefined).sort((a,b)=>a[0]-b[0])){most=Math.max(most,lo-mark);mark=Math.max(mark,hi);}
  return Math.max(most,w.hi-mark);
}
/** Nobody gets through less than 60 cm, or four fifths of a narrower door. */
const blocked=(w:Way,own:readonly Box[],all:readonly Box[])=>own.some(b=>covers(w,b))&&freeWidth(w,all)<Math.min(.6,(w.hi-w.lo)*.8);
/** Does a box stand where a leaf swings? */
function swept({hinge,along,out,r}:Leaf,b:Box){
  const q=cut(cut(cornersOf(b).map((p):Pt=>{const d=less(p,hinge);return [dot(d,along),dot(d,out)];}),[0,.01],[1,0]),[.01,0],[0,-1]);
  return q.length>2&&q.some((a,i)=>toSegment([0,0],a,q[(i+1)%q.length]).distance<r-.01);
}

export interface Clash {
  kind:'wall'|'piece'|'door'|'swing'|'stairs'|'edge';
  /** As it goes on after the name of the piece: "blocks the door to Study". */
  text:string;
  /** The other piece, or the door. */
  id?:string;
}
export interface Around {/** Stools that are pulled out, by the id of their island. */stools?:Design['stools'];/** The garden, for the ground floor. */outside?:Outside}
/** "Coffee table" within a sentence. */
export const low=(name:string)=>/^[A-Z]{2}/.test(name)?name:name.charAt(0).toLowerCase()+name.slice(1);
/** Everything a piece gets in the way of. Nothing of it is forbidden: the owner may have a reason. */
export function clashesOf(s:Space,pieces:readonly Placed[],p:Placed,{stools,outside}:Around={}):Clash[]{
  if(p.gone||mounted(p.k))return [];
  const {plan}=s,ground=plan.z===0,rug=p.k==='rug',own=partsOf(p,stools?.[p.id]),out:Clash[]=[],heights:Span=rug?[0,.1]:heightsOf(p);
  if([...s.walls,...ground?outside?.blocks??[]:[]].some(b=>meet(heights,[b.low,b.high])&&own.some(q=>overlap(q,b,-.03))))out.push({kind:'wall',text:'goes into the wall'});
  // Rugs lie under everything else.
  const others=rug?[]:pieces.filter(q=>q.id!==p.id&&!q.gone&&!flat(q.k)).map(q=>({q,parts:partsOf(q,stools?.[q.id]),heights:heightsOf(q)}));
  for(const {q,parts,heights:other} of others)if(meet(heights,other)&&own.some(a=>parts.some(b=>overlap(a,b,-.02))))out.push({kind:'piece',text:`overlaps the ${low(pieceName(q))}`,id:q.id});
  // A picture may well hang on the wall beside a flight.
  const steps=p.k!=='art'&&p.k!=='wallTv'&&s.steps.some(t=>heights[1]>t.under+.02&&own.some(b=>areaOf(common(cornersOf(b),t.poly))>.003));
  if(!rug&&heights[0]<1.9){
    const all=[...own,...others.filter(o=>o.heights[0]<1.9).flatMap(o=>o.parts)],size=Math.hypot(own[0].u,own[0].v)+1;
    for(const d of s.doors){
      if(dist(d.at,[p.x,p.y])>size+3)continue;
      const shut=d.sides.find(q=>blocked(q.way,own,all));
      if(shut)out.push({kind:'door',text:`blocks ${shut.name}`,id:d.id});
      else if(d.leaves.some(l=>own.some(b=>swept(l,b))))out.push({kind:'swing',text:`is in the way of ${d.sides[d.swing].name} when it opens`,id:d.id});
    }
    if(!steps&&s.landings.some(w=>blocked(w,own,all)))out.push({kind:'stairs',text:'blocks the stairs'});
  }
  if(steps)out.push({kind:'stairs',text:`${heights[0]?'hangs over':rug?'lies on':'stands on'} the stairs`});
  if(heights[0]===0){
    const over=(q:Pt)=>s.holes.some(h=>inside(h,...q)),firm=(q:Pt)=>standsOn(plan,...q)||ground&&!over(q)&&(!outside||outside.ground.some(t=>inTrap(t,...q)));
    const loose=cornersOf({...own[0],u:Math.max(.01,own[0].u-.05),v:Math.max(.01,own[0].v-.05)}).filter(q=>!firm(q));
    if(loose.length)out.push({kind:'edge',text:ground&&!loose.some(over)?'has no firm ground under it':'reaches past the edge of the floor'});
  }
  return out;
}
const joined=(list:readonly string[])=>list.length>1?`${list.slice(0,-1).join(', ')} and ${list.at(-1)}`:list[0];
/** "The sofa overlaps the rug and the lamp, and blocks the door to Study." */
export function sentence(name:string,clashes:readonly Clash[]){
  // One verb is enough for all that follows it.
  const said=new Map<string,string[]>();
  for(const {text} of clashes){const [,verb,rest]=/^(\S+) (.*)$/.exec(text)!;said.set(verb,[...said.get(verb)??[],rest]);}
  const parts=[...said].map(([verb,rest])=>`${verb} ${joined(rest)}`);
  return parts.length?`The ${low(name)} ${[...said.values()].some(r=>r.length>1)&&parts.length>1?`${parts.slice(0,-1).join(', ')}, and ${parts.at(-1)}`:joined(parts)}.`:'';
}
/** The passage and the sweep of a door, to show what is in the way. */
export function doorArea(s:Space,id:string):Pt[][]{
  const d=s.doors.find(q=>q.id===id);
  if(!d)return [];
  const [{way:w}]=d.sides,at=(x:number,y:number):Pt=>go(go(w.o,w.u,x),w.n,y);
  return [[at(w.lo,-w.deep),at(w.hi,-w.deep),at(w.hi,w.deep),at(w.lo,w.deep)],...d.leaves.map(l=>[l.hinge,...Array.from({length:9},(_,i)=>{const a=i*Math.PI/16;return go(go(l.hinge,l.along,l.r*Math.cos(a)),l.out,l.r*Math.sin(a));})])];
}

/** The free way from one side of a piece to what is next to it. */
export interface Gap {a:Pt;b:Pt;gap:number;to:'wall'|'piece'}
/** How far a piece could be pushed to each of its four sides, up to `most` metres. Sides that touch something are left out. */
export function gapsAround(s:Space,pieces:readonly Placed[],p:Placed,most=8):Gap[]{
  const b=part(p),at:Pt=[b.x,b.y],across:Pt=[b.c,b.s],back:Pt=[-b.s,b.c],heights=heightsOf(p),minus=([x,y]:Pt):Pt=>[-x,-y];
  const near=flat(p.k)?[]:pieces.filter(q=>q.id!==p.id&&!q.gone&&!flat(q.k)&&meet(heights,heightsOf(q))).flatMap(q=>partsOf(q).map(cornersOf));
  return ([[across,b.u,b.v],[minus(across),b.u,b.v],[back,b.v,b.u],[minus(back),b.v,b.u]] as const).flatMap(([n,half,wide])=>{
    const m:Pt=[-n[1],n[0]],w=Math.max(.01,wide-.01);
    let best:Gap={a:at,b:at,gap:most,to:'wall'};
    const look=(poly:readonly Pt[],to:Gap['to'])=>{
      const strip=cut(cut(cut(poly.map((q):Pt=>{const d=less(q,at);return [dot(d,m),dot(d,n)];}),[-w,0],[0,-1]),[w,0],[0,1]),[0,half-.02],[1,0]);
      if(strip.length<3)return;
      const y=Math.min(...strip.map(q=>q[1]));
      if(y-half>=best.gap)return;
      // Measure as near to the middle of the side as possible.
      const xs=strip.filter(q=>q[1]<y+.003).map(q=>q[0]),x=Math.min(Math.max(...xs),Math.max(Math.min(...xs),0)),from=go(go(at,m,x),n,half);
      best={a:from,b:go(from,n,y-half),gap:Math.max(0,y-half),to};
    };
    for(const q of s.faces)look(q,'wall');
    for(const q of near)look(q,'piece');
    return best.gap>.008&&best.gap<most?[best]:[];
  });
}
const within=(b:Box,q:Pt,least:number)=>{const d=less(q,[b.x,b.y]);return Math.abs(dot(d,[b.c,b.s]))<=Math.max(b.u,least)&&Math.abs(dot(d,[-b.s,b.c]))<=Math.max(b.v,least);};
/** The piece at a point of the plan. The smallest one wins, and rugs come last, so that a table can be taken off its rug. */
export const pieceUnder=(pieces:readonly Placed[],at:Pt,least=0):Placed|undefined=>
  pieces.filter(p=>!p.gone&&!mounted(p.k)&&partsOf(p).some(b=>within(b,at,least))).sort((a,b)=>Number(flat(a.k))-Number(flat(b.k))||a.w*a.d-b.w*b.d)[0];
