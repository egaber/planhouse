import { outdoorUses,wetUses,type Floor,type House,type Opening,type PieceKind,type Pt,type Room,type RoomUse,type Wall } from '../house/model';
import { areaOf,boundsOf,corners,dist,frameOf,inside,lengthOf,offsetPolygon,rect,signedArea,toWorld,unit,wallQuad,type Rect } from '../house/geometry';
import { layoutOf } from '../house/nav';
import { roofPlan } from '../house/roof';
import { enclosedAreas,roomAt } from '../house/rooms';
import { levelPlan,openEdges,walled } from '../house/shell';
import { openSides,stairOf } from '../house/stairs';
import { along,area,around,beyond,clearFloors,clearRun,cover,grown,holds,joints,minus,rims,sum,touches,type Region,type Rim } from './areas';
import { groundsOf,type Grounds } from './grounds';

/** Between indoors and outdoors, inside the house, around a light well, or with open air on both sides. */
export type Place='outer'|'inner'|'well'|'free';
export interface Run {
  place:Place;
  /** Of the safe room. */
  safe:boolean;
  /** On a boundary with no ground left, against the neighbour. */
  party:boolean;
  t:number;
  run:number;
  /** Only for walls that end below the ceiling. */
  h?:number;
  /** Extra area up to a sloping ceiling. */
  lift:number;
  /** Area of its openings. */
  holes:number;
}
interface Hole {w:number;sill:number;top:number}
/** A wall as seen from inside a room. */
export interface Face {use:RoomUse;run:number;h:number;lift:number;holes:readonly Hole[];/** Width of what one walks through. */doors:number}
/** `glazed` is a glass door on hinges, `passage` an opening without a door. */
export type GapKind='window'|'glazed'|'sliding'|'door'|'double'|'entrance'|'passage';
export interface Gap {kind:GapKind;/** Leads outdoors. */out:boolean;w:number;h:number;sill:number;id:string;/** The rooms it belongs to. */uses:readonly RoomUse[]}

export interface Level {
  floor:Floor;
  /** Storeys above the ground floor, negative below it. */
  k:number;
  rise:number;
  clear:number;
  /** The rafters are its ceiling. */
  vaulted:boolean;
  /** Clear floor by use, without the wells of stairs. */
  net:Readonly<Partial<Record<RoomUse,number>>>;
  /** Rooms and walls by their outline, without what is open to below. */
  gross:number;
  runs:readonly Run[];
  faces:readonly Face[];
  /** Walls of light wells as seen from inside the well. */
  wells:readonly Face[];
  gaps:readonly Gap[];
  /** Length of the outer face of the house, without the sides built against a neighbour. */
  rim:number;
  /** Rooms with a level ceiling. */
  ceiling:number;
  /** The slab above this storey and its edges. */
  slab:number;
  slabEdge:number;
  /** Flat roof with nothing above it, and the parapet around it. */
  roof:number;
  parapet:number;
  /** Floor that hangs over the storey below. */
  overhang:number;
  /** Rests on the ground, with everything around it that is dug out. */
  base:number;
  baseEdge:number;
  /** Outline against the soil. */
  soil:number;
  glass:number;
}
export interface FlightSize {level:number;w:number;risers:number;step:number;treads:number;/** Area of the steps in plan and along the slope. */plan:number;slant:number;landing:number}
export interface Takeoff {
  levels:readonly Level[];
  /** Index of the ground floor. */
  ground:number;
  gross:number;
  footprint:number;
  roof:{/** Area of the slopes with their eaves. */pitched:number;eave:number;/** Triangles of outer wall below a gable. */gables:number;/** Percent. */pitch:number};
  stairs:{flights:readonly FlightSize[];/** Along the flights and around their wells. */rail:number};
  /** Balustrades of terraces and balconies. */
  balustrade:number;
  /** Basement below the yard instead of below the house. */
  buried:number;
  /** Area dug for the basement when it is wider by a working space, one entry for every storey from the top. */
  pit:(workspace:number)=>number[];
  /** Outer edges of the basement and how far each one is from the boundary. */
  banks:readonly {length:number;room:number}[];
  fittings:Fittings;
  /** What a finished plan shows and this one does not yet. */
  missing:readonly Missing[];
  grounds:Grounds;
}
export type Missing='entrance'|'stairs'|'fixtures'|'cabinets';
export interface Fittings {
  count:(...kinds:PieceKind[])=>number;
  width:(...kinds:PieceKind[])=>number;
  /** On every storey, from the lowest up. */
  kitchens:readonly number[];
  sinks:number;
  lifts:number;
}

const indoor=(r?:Pick<Room,'use'>)=>!!r&&!outdoorUses.includes(r.use);
/** Paved like a yard rather than furnished: no tiles, no air conditioning. */
export const roughUses:readonly RoomUse[]=['garage','tech'];
const floorless:readonly RoomUse[]=['void','lift'];
/** Clear floor of the rooms that pass a test. */
export const netOf=(l:Pick<Level,'net'>,test:(u:RoomUse)=>boolean)=>(Object.entries(l.net) as [RoomUse,number][]).reduce((sum,[u,v])=>sum+(test(u)?v:0),0);
export const wet=(u:RoomUse)=>wetUses.includes(u);
export const dry=(u:RoomUse)=>!wetUses.includes(u)&&!outdoorUses.includes(u)&&!roughUses.includes(u)&&!floorless.includes(u);

interface Part {wall:Wall;lo:number;hi:number;left?:Room;right?:Room}
interface Storey {floor:Floor;parts:Part[];built:Wall[];seen:ReturnType<typeof touches>;/** Indoors, with its walls. */inside:Region;/** Everything that stands on this floor. */whole:Region;voids:readonly (readonly Pt[])[]}
/** Walls that nobody has made rooms of yet still enclose something. All outlines run anticlockwise. */
function withRooms(f:Floor):Floor{
  if(!f.rooms.length&&f.walls.length)return {...f,rooms:enclosedAreas(f.walls).map((poly,i)=>({id:`${f.id}-room-${i}`,name:'',use:'room',poly}))};
  return f.rooms.some(r=>signedArea(r.poly)<0)?{...f,rooms:f.rooms.map(r=>signedArea(r.poly)<0?{...r,poly:[...r.poly].reverse()}:r)}:f;
}
function storeyOf(floor:Floor,below:boolean):Storey{
  const built=floor.walls.filter(w=>w.kind!=='garden'&&lengthOf(w)>.02),seen=touches(floor.rooms,built);
  const parts=built.flatMap(wall=>{
    const length=lengthOf(wall),[left,right]=([1,-1] as const).map(side=>along(seen.filter(t=>t.wall===wall&&t.side===side),length));
    const cuts=[...new Set([...left,...right].flatMap(s=>[s.lo,s.hi]))].sort((a,b)=>a-b);
    return cuts.slice(1).flatMap((hi,i):Part[]=>{
      const lo=cuts[i],m=(lo+hi)/2,at=(side:typeof left)=>side.find(s=>m>=s.lo&&m<=s.hi)?.room;
      return hi-lo>.002?[{wall,lo,hi,left:at(left),right:at(right)}]:[];
    });
  });
  const inner=parts.filter(p=>indoor(p.left)||indoor(p.right)),joined=joints(built);
  // Rooms reach a little into the walls around them, so that no hairline is left between the two.
  const quads=built.map(w=>wallQuad(w)),walledAt=(a:Pt,b:Pt)=>[.1,.3,.5,.7,.9].some(t=>{
    const u=unit(a,b),x=a[0]+(b[0]-a[0])*t+u[1]*.012,y=a[1]+(b[1]-a[1])*t-u[0]*.012;
    return quads.some(q=>inside(q,x,y));
  });
  const rooms=(test:(r:Room)=>boolean)=>floor.rooms.filter(test).map(({poly:p})=>offsetPolygon(p,i=>walledAt(p[i],p[(i+1)%p.length])?.004:0));
  const reached=(w:Wall,end:0|1)=>inner.some(p=>p.wall===w&&(end?p.hi>lengthOf(w)-.01:p.lo<.01));
  return {floor,built,parts,seen,voids:floor.rooms.filter(r=>r.use==='void').map(r=>r.poly),
    inside:cover([...rooms(indoor),...inner.map(p=>wallQuad(p.wall,0,p.lo,p.hi)),...joined.filter(c=>c.ends.every(([w,k])=>reached(w,k))).flatMap(c=>c.polys)]),
    whole:cover([...rooms(r=>below||r.use!=='well'),...quads,...joined.flatMap(c=>c.polys)])};
}

/** Height of a sloping ceiling above the level it starts from. */
type Slope=(x:number,y:number)=>number;
const flat:Slope=()=>0;
function overWall(w:Pick<Wall,'a'|'b'|'h'>,lo:number,hi:number,slope:Slope){
  if(slope===flat||w.h!==undefined)return 0;
  const f=frameOf(w),n=2*Math.ceil((hi-lo)/.4),step=(hi-lo)/n;
  let total=0;
  for(let i=0;i<n;i++)total+=slope(...toWorld(f,f.lo+lo+(i+.5)*step,0))*step;
  return total;
}
const shared=(o:Opening,lo:number,hi:number)=>Math.max(0,Math.min(hi,o.at+o.w)-Math.max(lo,o.at));
const topOf=(o:Opening,h:number)=>Math.min(o.sill+o.h,h);
function facesOf({floor,seen}:Storey,slope:Slope,test:(r:Room)=>boolean):Face[]{
  return seen.filter(t=>test(t.room)&&t.wall.kind!=='glass').map(({room,wall,side,lo,hi})=>{
    const h=wall.h??floor.clear,openings=side?wall.openings.filter(o=>shared(o,lo,hi)>.001&&topOf(o,h)>o.sill):[];
    return {use:room.use,run:hi-lo,h,lift:side?overWall(wall,lo,hi,slope):0,holes:openings.map(o=>({w:shared(o,lo,hi),sill:o.sill,top:topOf(o,h)})),
      doors:sum(openings.filter(o=>o.sill<.1),o=>shared(o,lo,hi))};
  });
}
function runsOf({floor,parts,built}:Storey,below:boolean,slope:Slope,party:(at:Pt)=>boolean):Run[]{
  const clear=new Map(built.map(w=>[w,clearRun(w,built)]));
  return parts.filter(p=>p.wall.kind!=='glass').flatMap(({wall:w,lo:from,hi:to,left,right}):Run[]=>{
    const [first,last]=clear.get(w)!,lo=Math.max(first,from),hi=Math.min(last,to),f=frameOf(w),l=indoor(left),r=indoor(right),h=w.h??floor.clear;
    if(hi-lo<.005)return [];
    const outside=toWorld(f,f.lo+(lo+hi)/2,(l?-1:1)*w.t/2);
    return [{place:l&&r?'inner':l||r?'outer':below||left?.use==='well'||right?.use==='well'?'well':'free',safe:left?.use==='safe'||right?.use==='safe',
      party:l!==r&&party(outside),t:w.t,run:hi-lo,h:w.h,lift:overWall(w,lo,hi,slope),holes:sum(w.openings,o=>shared(o,lo,hi)*Math.max(0,topOf(o,h)-o.sill))}];
  });
}
function gapsOf({floor,parts}:Storey):Gap[]{
  return parts.flatMap(({wall:w,lo,hi,left,right})=>w.openings.filter(o=>o.at+o.w/2>=lo&&o.at+o.w/2<hi).flatMap((o):Gap[]=>{
    const rooms=[left,right].filter(indoor),out=rooms.length===1,h=topOf(o,w.h??floor.clear)-o.sill;
    if(!rooms.length||h<=0||w.kind==='glass')return [];
    const kind:GapKind=o.kind==='opening'?'passage':o.kind==='entrance'||o.kind==='sliding'?o.kind:
      o.kind==='window'?o.sill<.1?'glazed':'window':out?'glazed':o.kind;
    return [{kind,out,w:o.w,h,sill:o.sill,id:o.id,uses:rooms.map(r=>r!.use)}];
  }));
}

interface Lid {slope:Slope;vaulted:boolean;pitched:number;eave:number;gables:number}
const bare:Lid={slope:flat,vaulted:false,pitched:0,eave:0,gables:0};
/** The tiled roof over the highest storey, the same one that the 3D model builds. */
function lidOf(house:House):Lid{
  const plan=roofPlan(house);
  if(!plan)return bare;
  const {parts,pitch,eaves,base,vaulted}=plan,slope:Slope=(x,y)=>Math.max(0,plan.height(x,y)-base);
  // All slopes have the same pitch, so their outline at the eaves is enough to know their area.
  const edges=parts.flatMap(({sides,rings})=>rings.map(ring=>{const own=ring.map(i=>sides[i]);return {own,line:offsetPolygon(own.map(s=>s.a),eaves)};}));
  return {slope:vaulted?slope:flat,vaulted,pitched:sum(edges,e=>signedArea(e.line))*Math.hypot(1,pitch),
    eave:sum(edges,({own,line})=>own.reduce((n,s,k)=>n+(s.gable?0:dist(line[k],line[(k+1)%line.length])),0)),
    // The rafters rest on walls that go up to them. Below a flat ceiling only the triangles outside are left.
    gables:vaulted?0:sum(parts,p=>sum(p.sides.filter(s=>s.gable),s=>overWall(s,0,s.l,slope)))};
}

const known=new WeakMap<readonly Floor[],{of:readonly unknown[];takeoff:Takeoff}>();
/** Everything that can be measured on the plan. The costs that the owner edits are no part of it, so typing a price measures nothing again. */
export function takeoff(house:House):Takeoff{
  const of=[house.ground,house.roof,house.site,house.layouts,house.design.pergola],last=known.get(house.floors);
  if(last?.of.every((v,i)=>v===of[i]))return last.takeoff;
  const takeoff=measureHouse({...house,floors:house.floors.map(withRooms)});
  known.set(house.floors,{of,takeoff});
  return takeoff;
}

function measureHouse(house:House):Takeoff{
  const {floors,ground,site}=house,top=floors.length-1,storeys=floors.map((f,i)=>storeyOf(f,i<ground)),home=storeys[ground];
  const outline=home?rims(home.inside):[],box=outline.length?boundsOf(outline.map(e=>e.a)):rect(0,0,0,0);
  const plot=rect(box.x-site.left,box.y-site.front,box.X+site.right,box.Y+site.rear);
  const lid=lidOf(house);
  const flights=floors.map((f,i)=>i<top?f.flights.filter(s=>s.path.length>1).map(s=>stairOf(s,f.rise)):[]);
  // What stays open in the slab below a floor: stairs, double height and the lift.
  const shaft=(i:number)=>floors[i-1]?.rooms.some(r=>r.use==='lift')?floors[i].rooms.filter(r=>r.use==='lift').map(r=>r.poly):[];
  const open=floors.map((_,i)=>i?[...flights[i-1].flatMap(s=>s.holes),...storeys[i].voids,...shaft(i)]:[]);

  const levels=storeys.map((s,i):Level=>{
    const {floor}=s,k=i-ground,above=storeys[i+1],vaulted=i===top&&lid.vaulted,slope=i===top?lid.slope:flat;
    const net:Partial<Record<RoomUse,number>>={};
    for(const [r,v] of clearFloors(floor.rooms,s.built,open[i]))net[r.use]=(net[r.use]??0)+v;
    // Above the ground the next floor may reach out over this one. Below, it rests on the soil there.
    const slab=vaulted?[]:minus(k<0?s.inside:[...s.inside,...above?.whole??[]],cover(open[i+1]??[]));
    const roof=k<0||i===top&&lid.pitched?[]:above?beyond(s.inside,above.whole):s.inside;
    const lower=storeys.slice(0,i).flatMap(q=>q.whole),foot=k<0?s.whole:s.inside,base=k>0?[]:i?beyond(foot,lower):foot;
    return {
      floor,k,rise:floor.rise,clear:floor.clear,vaulted,net,gross:area(s.inside)-sum(s.voids,areaOf),
      runs:runsOf(s,k<0,slope,p=>onBoundary(p,plot,site)),faces:facesOf(s,slope,r=>indoor(r)&&r.use!=='lift'),wells:k<0?facesOf(s,flat,r=>r.use==='well'):[],gaps:gapsOf(s),
      rim:sum(rims(s.inside).filter(e=>!onBoundary(middle(e),plot,site)),e=>e.length),
      ceiling:vaulted?0:sum([...clearFloors(floor.rooms,s.built,open[i+1]??[])],([r,v])=>indoor(r)&&r.use!=='lift'?v:0),
      slab:area(slab),slabEdge:around(slab),
      roof:area(roof),parapet:sum(rims(roof).filter(e=>!above||!holds(above.whole,middle(e,.4))),e=>e.length),
      overhang:k>0?area(beyond(s.whole,storeys[i-1].inside)):0,
      base:area(base),baseEdge:around(base),soil:k<0?around(s.whole):0,
      glass:sum(s.built.filter(w=>w.kind==='glass'),lengthOf),
    };
  });

  const sizes=flights.flatMap((list,level)=>list.map((s):FlightSize=>{
    const steps=s.treads.filter(t=>t.turn!=='landing'),size=(t:typeof steps[number])=>areaOf(t.poly);
    return {level,w:s.w,risers:Math.round(s.total/s.step),step:s.step,treads:steps.length,plan:sum(steps,size),
      slant:sum(steps,t=>{const going=size(t)/s.w;return size(t)*Math.hypot(going,s.step)/(going||1);}),landing:sum(s.treads.filter(t=>t.turn==='landing'),size)};
  }));
  const plans=floors.map((_,i)=>levelPlan(house,i)),length3=(line:readonly (readonly number[])[])=>line.slice(1).reduce((n,p,j)=>n+Math.hypot(...p.map((v,c)=>v-line[j][c])),0);
  const edges=plans.flatMap((p,i)=>openEdges(p).filter(e=>e.well||i>ground));

  // The basement, from the storey below the ground down. Digging for a lower one goes through all of those above it.
  const cellars=storeys.slice(0,ground).map((_,i)=>storeys.slice(0,i+1).flatMap(s=>s.whole)).reverse();
  const far=1e3,beside=cover([rect(-far,-far,plot.x+.3,far),rect(plot.X-.3,-far,far,far),rect(-far,-far,far,plot.y+.3),rect(-far,plot.Y-.3,far,far)].map(corners));
  const banks=(cellars[0]?rims(cellars[0]):[]).map(e=>{
    const [x,y]=middle(e),side=Math.abs(e.out[0])>=Math.abs(e.out[1]);
    return {length:e.length,room:side?e.out[0]>0?plot.X-x:x-plot.x:e.out[1]>0?plot.Y-y:y-plot.y};
  });
  const footprint=home?area(home.inside):0,terraces=storeys[ground]?.floor.rooms.filter(r=>r.use==='terrace')??[];
  const wells=cellars.length?storeys[ground-1].floor.rooms.filter(r=>r.use==='well'):[];
  return {
    levels,ground,gross:sum(levels,l=>l.gross),footprint,
    roof:{pitched:lid.pitched,eave:lid.eave,gables:lid.gables,pitch:house.roof.pitch},
    stairs:{flights:sizes,rail:sum(flights.flatMap((list,i)=>list.flatMap(s=>openSides(s,(x,y,z)=>walled(plans[i],x,y,z+.5)))),r=>length3(r.line))
      +sum(edges.filter(e=>e.well),e=>dist(e.a,e.b))},
    balustrade:sum(edges.filter(e=>!e.well),e=>dist(e.a,e.b))+sum(levels.slice(Math.max(0,ground)),l=>l.glass),
    buried:cellars.length?area(beyond(storeys[ground-1].inside,home?.whole??[])):0,
    pit:workspace=>cellars.map(c=>area([...minus(grown(c,workspace),beside),...c])),
    banks,fittings:fittingsOf(house),missing:missingIn(house,levels),
    grounds:groundsOf(house,box,{footprint,terrace:area(minus(cover(terraces.map(r=>r.poly)),cover(wells.map(r=>r.poly)))),wells:area(cover(wells.map(r=>r.poly))),
      wellCount:wells.length,walls:sum(home?.floor.walls.filter(w=>w.kind==='garden')??[],lengthOf)}),
  };
}
const middle=({a,b,out}:Rim,off=0):Pt=>[(a[0]+b[0])/2+out[0]*off,(a[1]+b[1])/2+out[1]*off];
/** Built to the edge of the plot, against the house next door. */
export const attached=.1;
function onBoundary([x,y]:Pt,p:Rect,{left,right,front,rear}:House['site']){
  return left<attached&&x-p.x<.25||right<attached&&p.X-x<.25||front<attached&&y-p.y<.25||rear<attached&&p.Y-y<.25;
}

/** Furniture and fixtures as the chosen layout has them. */
function piecesOf(house:House){
  const edits=layoutOf(house);
  return house.floors.flatMap((floor,level)=>floor.pieces.filter(p=>!edits[p.id]?.gone).map(p=>({p,level,floor,scale:(edits[p.id]?.scale??100)/100})));
}
function missingIn(house:House,levels:readonly Level[]):Missing[]{
  const pieces=piecesOf(house),lacks=(uses:readonly RoomUse[],...kinds:PieceKind[])=>{
    const placed=pieces.filter(({p})=>kinds.includes(p.k)).map(({p,floor})=>roomAt(floor,p.x,p.y));
    return !placed.length||house.floors.some(f=>f.rooms.some(r=>uses.includes(r.use)&&!placed.includes(r)));
  };
  const built=levels.filter(l=>l.gross>0);
  return [
    ...built.some(l=>l.gaps.some(g=>g.kind==='entrance'))?[]:['entrance' as const],
    ...built.slice(0,-1).every(l=>l.floor.flights.length)?[]:['stairs' as const],
    ...lacks(['bath','wc'],'toilet','vanity','shower','bath')?['fixtures' as const]:[],
    ...lacks(['kitchen'],'kitchen')?['cabinets' as const]:[],
  ];
}
function fittingsOf(house:House):Fittings{
  const {floors}=house,pieces=piecesOf(house);
  const have=(kinds:readonly PieceKind[])=>pieces.filter(({p})=>kinds.includes(p.k));
  // Cabinets in the same room are one kitchen. A kitchen without any is still going to have its pipes.
  const runs=have(['kitchen']),used=floors.map((floor,level)=>new Set(runs.filter(q=>q.level===level).map(({p})=>roomAt(floor,p.x,p.y)?.id)).size);
  return {
    count:(...kinds:PieceKind[])=>have(kinds).length,
    width:(...kinds:PieceKind[])=>sum(have(kinds),({p,scale})=>p.w*scale),
    kitchens:runs.length?used:floors.map(f=>f.rooms.filter(r=>r.use==='kitchen').length),
    sinks:runs.length&&Math.max(sum(used,v=>v),sum(runs,({p})=>p.parts?.filter(q=>q.k==='sink').length??0)),
    // The same lift is drawn on every floor it stops at.
    lifts:Math.max(0,...floors.map((f,i)=>Math.max(f.rooms.filter(r=>r.use==='lift').length,have(['lift']).filter(q=>q.level===i).length))),
  };
}
