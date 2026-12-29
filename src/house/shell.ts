import { elevations,outdoorUses,wetUses,type Floor,type House,type Opening,type Pt,type Room,type Wall } from './model';
import { boundsOf,frameOf,inside,lengthOf,signedArea,toLocal,toWorld,toSegment,wallQuad,type Frame } from './geometry';
import { components,inTrap,layAreas,loops,outline,totalArea,type Area,type Edge,type Trap } from './regions';
import { joinWalls,type Ends,type Knot } from './joints';
import { onTread,soffit,stairOf,type Stair } from './stairs';

/** What the owner's document means for building one floor: which side of a wall is indoors, slabs, wells and roofs. */
/** `well` is the bare concrete of a light well below the ground. Like paving, it does not follow the flooring indoors. */
export type Finish='oakFloor'|'limestone'|'concrete'|'pavers'|'roofPaving'|'well';
/** A stretch of a wall, along its own axis, and the room on that side of it. */
export interface Stretch {lo:number;hi:number;room?:Room}
export interface WallPlan {
  wall:Wall;
  frame:Frame;
  left:Stretch[];
  right:Stretch[];
  ends:Ends;
}
export interface LevelPlan {
  index:number;
  floor:Floor;
  z:number;
  walls:WallPlan[];
  /** Where three or more walls meet. */
  knots:Knot[];
  /** What one walks on, with wells and voids left out. */
  ground:Trap<Finish>[];
  /** The bare ceiling, open over stairs and voids. `sky` has no floor above it. */
  lid:Trap<'floor'|'sky'>[];
  /** Edges of `ground`; `well` around an opening in the floor. */
  edges:(Edge&{well:boolean})[];
  /** Flights that start on this floor, and those that arrive here. */
  up:Stair[];
  down:Stair[];
}

export const outdoor=(r?:Room)=>!r||outdoorUses.includes(r.use);
export function finishOf(r:Room,index:number,ground:number):Finish{
  if(r.use==='terrace')return index>ground?'roofPaving':'pavers';
  if(r.use==='well')return index<ground?'well':'pavers';
  if(r.use==='garage'||r.use==='tech'||r.use==='storage'&&index<ground)return 'concrete';
  return wetUses.includes(r.use)?'limestone':'oakFloor';
}

/** The parts of a line that run through a polygon, in lengths along the line. */
export function within(poly:readonly Pt[],f:Frame,v:number,lo:number,hi:number):[number,number][]{
  const cuts:number[]=[];
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=toLocal(f,...poly[j]),[c,d]=toLocal(f,...poly[i]);
    if(b>v===d>v)continue;
    cuts.push(a+(c-a)*(v-b)/(d-b));
  }
  cuts.sort((p,q)=>p-q);
  const out:[number,number][]=[];
  for(let i=1;i<cuts.length;i+=2){
    const a=Math.max(lo,cuts[i-1]),b=Math.min(hi,cuts[i]);
    if(b-a>.004)out.push([a,b]);
  }
  return out;
}
function sideOf(w:Wall,f:Frame,rooms:readonly Room[],sign:1|-1):Stretch[]{
  const found:Stretch[]=[];
  // A finger's width off the face, so that a room just touching it counts.
  for(const room of rooms)for(const [lo,hi] of within(room.poly,f,sign*(w.t/2+.02),f.lo,f.hi))found.push({lo,hi,room});
  found.sort((a,b)=>a.lo-b.lo);
  const out:Stretch[]=[];
  let mark=f.lo;
  for(const s of found){
    if(s.hi<=mark+.002)continue;
    const lo=Math.max(mark,s.lo);
    // The end of a partition that meets this wall is no outdoors of its own.
    if(lo-mark>.42)out.push({lo:mark,hi:lo});
    else if(out.length&&lo>mark)out[out.length-1].hi=lo;
    out.push({...s,lo:out.length||lo-mark>.42?lo:mark});
    mark=s.hi;
  }
  if(f.hi-mark>.42||!out.length)out.push({lo:mark,hi:f.hi});
  else out[out.length-1].hi=f.hi;
  return out;
}
export const roomBeside=(side:readonly Stretch[],u:number)=>side.find(s=>u>=s.lo&&u<=s.hi)?.room;

/** What a floor is built of, apart from its furniture. */
export const shellOf=(f?:Floor):readonly unknown[]=>[f?.id,f?.walls,f?.rooms,f?.flights,f?.rise,f?.clear];
interface Known {on:readonly unknown[];plan:LevelPlan}
const plans=new WeakMap<Floor,Known>(),shells=new WeakMap<readonly Wall[],Known>();
export function levelPlan(h:House,index:number):LevelPlan{
  const floor=h.floors[index],z=elevations(h)[index],on=[...shellOf(floor),...shellOf(h.floors[index-1]),...shellOf(h.floors[index+1]),index,h.ground,z],same=(k?:Known)=>k?.on.every((v,i)=>v===on[i])?k.plan:undefined;
  let plan=same(plans.get(floor));
  if(!plan){
    // Furniture that has moved leaves the walls as they are.
    const like=same(shells.get(floor.walls));
    plan=like?{...like,floor}:build(h,index,z);
    plans.set(floor,{on,plan});shells.set(floor.walls,{on,plan});
  }
  return plan;
}
export const levelPlans=(h:House)=>h.floors.map((_,i)=>levelPlan(h,i));

/** Everything that a floor covers: rooms, and the walls between them. */
function cover<T>(f:Floor,tag:(r:Room)=>T|null,wall:(w:WallPlan)=>T|null,plans:readonly WallPlan[]):Area<T>[]{
  return [
    ...plans.filter(p=>p.wall.kind!=='garden').map(p=>({poly:footOf(p),tag:wall(p)})),
    ...f.rooms.map(r=>({poly:r.poly,tag:tag(r)})),
  ];
}
/** The ground a wall stands on, with its corners closed. */
export function footOf({wall:w,frame:f,ends:{left,right}}:Pick<WallPlan,'wall'|'frame'|'ends'>,extra=.002):Pt[]{
  const h=w.t/2+extra;
  return [toWorld(f,f.lo+right[0],-h),toWorld(f,f.lo+right[1],-h),toWorld(f,f.lo+left[1],h),toWorld(f,f.lo+left[0],h)];
}
export function wallPlans(f:Pick<Floor,'walls'|'rooms'>):WallPlan[]{
  const solid=f.walls.filter(w=>lengthOf(w)>.02),{ends}=joinWalls(solid);
  return solid.map((wall,i)=>{
    const frame=frameOf(wall);
    return {wall,frame,left:sideOf(wall,frame,f.rooms,1),right:sideOf(wall,frame,f.rooms,-1),ends:ends[i]};
  });
}
/** Close the hairline gaps that are left where walls of different thickness meet. */
function sealed<T>(traps:Trap<T>[]):Trap<T>[]{
  const holes=loops(outline(traps)).filter(p=>{const a=signedArea(p);return a<0&&a>-.03;});
  return holes.length?[...traps,...holes.flatMap(p=>{
    const r=boundsOf(p),x=(r.x+r.X)/2,y=(r.y+r.Y)/2,reach=Math.max(r.X-r.x,r.Y-r.y)/2+.02,side=[[1,0],[-1,0],[0,1],[0,-1]].map(([i,j])=>traps.find(t=>inTrap(t,x+i*reach,y+j*reach))).find(t=>t);
    return side?layAreas<T>([{poly:[...p].reverse(),tag:side.tag}]):[];
  })]:traps;
}
function build(h:House,index:number,z:number):LevelPlan{
  const floor=h.floors[index],below=h.floors[index-1],above=h.floors[index+1],walls=wallPlans(floor);
  const up=above?floor.flights.filter(f=>f.path.length>1).map(f=>stairOf(f,floor.rise)):[];
  const down=below?below.flights.filter(f=>f.path.length>1).map(f=>stairOf(f,below.rise)):[];
  const wells=down.flatMap(s=>s.holes);
  const under=(p:WallPlan):Finish=>{
    const rooms=[...p.left,...p.right].flatMap(s=>s.room?[s.room]:[]);
    const dry=rooms.find(r=>finishOf(r,index,h.ground)==='oakFloor')??rooms[0];
    return dry?finishOf(dry,index,h.ground):'oakFloor';
  };
  const ground=sealed(layAreas<Finish>([
    ...cover<Finish>(floor,r=>r.use==='void'?null:finishOf(r,index,h.ground),under,walls),
    ...wells.map(poly=>({poly,tag:null})),
    // Partitions beside a well keep their footing.
    ...walls.filter(p=>p.wall.kind==='wall').map(p=>({poly:footOf(p,0),tag:under(p)})),
  ]));
  type Layer='roofed'|'open'|'upper'|'well';
  const layers:(Area<Layer>&{tag:Layer})[]=[
    ...cover<Layer>(floor,r=>outdoor(r)?'open':'roofed',p=>{
      // A rail inside the house has the roof above it like the rooms on both sides.
      const sides=[...p.left,...p.right],dry=sides.filter(s=>!outdoor(s.room)).length;
      return dry&&(dry===sides.length||(p.wall.h??floor.clear)>=floor.clear-.05)?'roofed':'open';
    },walls),
    ...above?cover<Layer>(above,()=>'upper',()=>'upper',wallPlans(above)):[],
    ...[...up.flatMap(s=>s.holes),...above?.rooms.filter(r=>r.use==='void').map(r=>r.poly)??[]].map(poly=>({poly,tag:'well' as const})),
  ].map(a=>({...a,tag:a.tag as Layer}));
  const lid=sealed(layAreas<Layer|'floor'|'sky'>(layers,at=>{
    let roofed=false,upper=false;
    for(const k of at){
      const {tag}=layers[k];
      if(tag==='well')return null;
      if(tag==='upper')upper=true;else roofed=tag==='roofed';
    }
    return roofed?upper?'floor':'sky':null;
  }) as Trap<'floor'|'sky'>[]);
  // A crack along the edge of a terrace is no roof of its own.
  if(above)for(const part of components(lid.filter(t=>t.tag==='sky')))
    if(totalArea(part)<.6||totalArea(part)/outline(part).reduce((s,e)=>s+Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1]),0)<.11)for(const t of part)t.tag='floor';
  return {index,floor,z,walls,knots:joinWalls(walls.map(w=>w.wall)).knots,ground,lid,edges:edgesOf(ground,floor,wells),up,down};
}
function edgesOf(ground:Trap<Finish>[],floor:Floor,wells:readonly Pt[][]){
  const voids=[...wells,...floor.rooms.filter(r=>r.use==='void').map(r=>r.poly)];
  return outline(ground).map(e=>{
    const x=(e.a[0]+e.b[0])/2+e.out[0]*.03,y=(e.a[1]+e.b[1])/2+e.out[1]*.03;
    return {...e,well:voids.some(p=>inside(p,x,y))};
  });
}

export interface Guard {a:Pt;b:Pt;/** Towards the drop. */out:Pt;well:boolean}
/** Edges of a floor where one could fall: no wall or rail stands there yet, and no stairs arrive. */
export function openEdges(p:LevelPlan):Guard[]{
  const guards:Guard[]=[],heads=p.down.map(s=>s.head);
  const quads=p.walls.map(w=>wallQuad(w.wall,.07));
  // Steps that rise from here close the end of a well below them. A rail there would stand across the flight.
  const stepped=(x:number,y:number)=>p.up.some(s=>s.treads.some(t=>soffit(s,t)<1.5&&onTread(t,x,y)));
  for(const e of p.edges){
    const length=Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1]),n=Math.max(1,Math.round(length/.1));
    let start=-1;
    const at=(k:number):Pt=>[e.a[0]+(e.b[0]-e.a[0])*k/n,e.a[1]+(e.b[1]-e.a[1])*k/n];
    const close=(k:number)=>{
      if(start>=0&&(k-start)*length/n>.24)guards.push({a:at(start),b:at(k),out:e.out,well:e.well});
      start=-1;
    };
    for(let k=0;k<n;k++){
      const m=at(k+.5),held=quads.some(q=>inside(q,...m))||heads.some(([a,b])=>toSegment(m,a,b).distance<.09)||e.well&&stepped(m[0]-e.out[0]*.06,m[1]-e.out[1]*.06);
      if(held)close(k);else if(start<0)start=k;
    }
    close(n);
  }
  return guards;
}

/** Is there a solid wall at this point of the floor, at breast height? */
export function walled(p:LevelPlan,x:number,y:number,height=1){
  return p.walls.some(({wall:w,frame:f})=>{
    if((w.h??p.floor.clear)<height)return false;
    const [u,v]=toLocal(f,x,y);
    return Math.abs(v)<w.t/2+.07&&u>f.lo-.02&&u<f.hi+.02&&!w.openings.some(o=>o.sill<height&&o.sill+o.h>height&&u>f.lo+o.at&&u<f.lo+o.at+o.w);
  });
}
export const standsOn=(p:LevelPlan,x:number,y:number)=>p.ground.some(t=>inTrap(t,x,y));

/** An opening from both sides: what lies left and right of the wall there. */
export function sidesAt({frame:f,left,right}:WallPlan,o:Pick<Opening,'at'|'w'>){
  const u=f.lo+o.at+o.w/2;
  return {left:roomBeside(left,u),right:roomBeside(right,u)};
}
/** The side of an exterior wall that faces the open air, seen along a→b: 1 is left. Undefined between two rooms. */
export function outsideAt(p:WallPlan,o:Pick<Opening,'at'|'w'>):1|-1|undefined{
  const {left,right}=sidesAt(p,o);
  return outdoor(left)===outdoor(right)?undefined:outdoor(left)?1:-1;
}
export const pointBy=(p:WallPlan,o:Pick<Opening,'at'|'w'>,off:number):Pt=>toWorld(p.frame,p.frame.lo+o.at+o.w/2,off);
