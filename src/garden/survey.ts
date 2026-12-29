import { areaOf,boundsOf,corners,dist,inside,mid,rect,signedArea,solidSpans,tidy,toSegment,toWorld,unit,wallQuad,type Rect } from '../house/geometry';
import type { House,Pt,Room } from '../house/model';
import { layAreas,loops,outline,type Area } from '../house/regions';
import { footOf,levelPlan,outdoor,outsideAt,roomBeside } from '../house/shell';

/** What a garden has to know about its house: where it stands, where one steps out, and what must stay open. */
export type DoorKind='entrance'|'door'|'glass'|'garage'|'window';
export interface Door {
  id:string;
  kind:DoorKind;
  /** Middle of the opening on the outer face of its wall, and the way out from there. */
  at:Pt;
  out:Pt;
  w:number;
  /** Can one walk through? */
  pass:boolean;
}
/** Where visitors arrive: the front door, or the edge of the porch before it. */
export interface Welcome {at:Pt;out:Pt;w:number;door:Door;porch:boolean}
/** An opening in the ground: a light well, or stairs that come up outside. */
export interface Pit {
  poly:Pt[];
  /** Edges towards the garden, and those of them that need a rail. */
  rims:[Pt,Pt][];
  guards:[Pt,Pt][];
  /** A door opens onto it, so it gets a grating to walk on. */
  grate:boolean;
  /** Where the walls below end, against the finished floor. */
  low:number;
}
export interface Edge {a:Pt;b:Pt;out:Pt}
export interface Survey {
  plot:Rect;
  house:Rect;
  /** Everything that the ground floor covers. */
  built:Pt[][];
  /** Its outer walls. */
  walls:Pt[][];
  /** The floors above it, under which nothing tall can grow. */
  over:Pt[][];
  /** Terraces that belong to the house, and their edges towards the garden. */
  terraces:Room[];
  steps:Edge[];
  /** Garden walls that the owner has drawn, without their gates. */
  fences:Pt[][];
  pits:Pit[];
  doors:Door[];
  welcome?:Welcome;
}

/** The outline of the ground floor, and the clear ground around it. */
export function plotOf(h:House):{house:Rect;plot:Rect}{
  const g=h.floors[h.ground],points=[...g?.walls.filter(w=>w.kind!=='garden').flatMap(w=>wallQuad(w))??[],...g?.rooms.flatMap(r=>r.poly)??[]];
  const house=points.length?boundsOf(points):rect(0,0,10,10),s=h.site;
  return {house,plot:rect(house.x-s.left,house.y-s.front,house.X+s.right,house.Y+s.rear)};
}
const go=([x,y]:Pt,[u,v]:Pt,d:number):Pt=>[x+u*d,y+v*d];
const within=(r:Rect,[x,y]:Pt,by=0)=>x>r.x+by&&x<r.X-by&&y>r.y+by&&y<r.Y-by;
const inAny=(polys:readonly (readonly Pt[])[],[x,y]:Pt)=>polys.some(p=>inside(p,x,y));

const known=new WeakMap<House['floors'],{key:string;survey:Survey}>();
export function surveyOf(h:House):Survey{
  const {left,right,front,rear}=h.site,key=[left,right,front,rear,h.ground].join(),last=known.get(h.floors);
  if(last?.key===key)return last.survey;
  const survey=read(h);
  known.set(h.floors,{key,survey});
  return survey;
}
function read(h:House):Survey{
  const {house,plot}=plotOf(h),g=h.floors[h.ground];
  if(!g)return {plot,house,built:[corners(house)],walls:[corners(house)],over:[],terraces:[],steps:[],fences:[],pits:[],doors:[]};
  const plan=levelPlan(h,h.ground),solid=plan.walls.filter(w=>w.wall.kind!=='garden');
  const walls=solid.map(w=>footOf(w,0)),built=[...walls,...g.rooms.map(r=>[...r.poly])],terraces=g.rooms.filter(r=>r.use==='terrace');
  const over=h.floors.slice(h.ground+1).flatMap((_,i)=>{const p=levelPlan(h,h.ground+1+i);return [...p.walls.map(w=>footOf(w,0)),...p.floor.rooms.map(r=>[...r.poly])];});
  const fences=g.walls.filter(w=>w.kind==='garden').flatMap(w=>solidSpans(w).map(([a,b])=>wallQuad(w,0,a,b)));

  const doors:Door[]=[],entrances:{door:Door;porch?:Room}[]=[];
  for(const w of solid)for(const o of w.wall.openings){
    const side=outsideAt(w,o);
    if(!side)continue;
    const u=w.frame.lo+o.at+o.w/2,room=roomBeside(side>0?w.left:w.right,u),indoors=roomBeside(side>0?w.right:w.left,u);
    const tall=o.sill<.06&&o.h>1.7;
    const door:Door={id:o.id,at:toWorld(w.frame,u,side*w.wall.t/2),out:[-side*w.frame.s,side*w.frame.c],w:o.w,pass:o.kind!=='window',
      kind:o.kind==='entrance'?'entrance':indoors?.use==='garage'&&o.w>2.05&&tall?'garage':o.kind==='sliding'||o.kind==='window'&&tall?'glass':o.kind==='window'?'window':'door'};
    if(o.kind==='entrance')entrances.push({door,porch:room});
    if(!room)doors.push(door);
  }
  const pits=pitsOf(h,built,walls,plot,doors),holes=pits.map(p=>p.poly);
  const open=(p:Pt)=>within(plot,p)&&!inAny(built,p)&&!inAny(holes,p);
  const free=doors.filter(d=>open(go(d.at,d.out,.3))||pits.some(p=>p.grate&&inside(p.poly,...go(d.at,d.out,.3))));
  const steps=terraces.flatMap(r=>openEdgesOf(r.poly,open));
  return {plot,house,built,walls,over,terraces,steps,fences,pits,doors:free,welcome:welcomeOf(entrances,free,steps,plot)};
}
/** The parts of an outline that one can step over into the open. */
function openEdgesOf(poly:readonly Pt[],open:(p:Pt)=>boolean):Edge[]{
  const out:Edge[]=[];
  poly.forEach((a,i)=>{
    const b=poly[(i+1)%poly.length],u=unit(a,b),n:Pt=[u[1],-u[0]],l=dist(a,b),count=Math.max(1,Math.round(l/.1));
    let start=-1;
    for(let k=0;k<=count;k++){
      const here=k<count&&open(go(go(a,u,(k+.5)*l/count),n,.16));
      if(here&&start<0)start=k;
      if(!here&&start>=0){if((k-start)*l/count>.7)out.push({a:go(a,u,start*l/count),b:go(a,u,k*l/count),out:n});start=-1;}
    }
  });
  return out;
}
function welcomeOf(entrances:readonly {door:Door;porch?:Room}[],doors:readonly Door[],steps:readonly Edge[],plot:Rect):Welcome|undefined{
  const street=(p:Pt)=>p[1]-plot.y,facing=(d:Pick<Door,'at'|'out'>)=>street(d.at)+(d.out[1]<-.7?0:d.out[1]>.7?30:8);
  const reached=entrances.flatMap(({door,porch}):Welcome[]=>{
    if(doors.includes(door))return [{...door,door,porch:false}];
    if(!porch)return [];
    // The way to a covered door ends at the edge of its porch.
    const edges=steps.filter(e=>porch.poly.some((a,i)=>toSegment(mid(e.a,e.b),a,porch.poly[(i+1)%porch.poly.length]).distance<.02));
    const best=edges.map(e=>{
      const l=dist(e.a,e.b),w=Math.min(l,2),u=unit(e.a,e.b),t=Math.max(w/2,Math.min(l-w/2,(door.at[0]-e.a[0])*u[0]+(door.at[1]-e.a[1])*u[1]));
      return {at:go(e.a,u,t),out:e.out,w,door,porch:true};
    }).sort((p,q)=>facing(p)+dist(p.at,door.at)-facing(q)-dist(q.at,door.at))[0];
    return best?[best]:[];
  });
  if(reached.length)return reached.sort((a,b)=>facing(a)-facing(b))[0];
  // Without a front door one comes in where it is nearest from the street.
  const other=doors.filter(d=>d.pass&&d.kind!=='garage').sort((a,b)=>facing(a)+(a.kind==='glass'?4:0)-facing(b)-(b.kind==='glass'?4:0))[0];
  return other&&{...other,door:other,porch:false};
}

function pitsOf(h:House,built:readonly Pt[][],walls:readonly Pt[][],plot:Rect,doors:readonly Door[]):Pit[]{
  const areas:Area<1>[]=[],{down,floor}=levelPlan(h,h.ground);
  for(let i=0;i<h.ground;i++){
    const p=levelPlan(h,i);
    areas.push(...p.floor.rooms.filter(r=>!outdoor(r)).map(r=>({poly:r.poly,tag:null})),...p.walls.filter(w=>w.wall.kind!=='garden').map(w=>({poly:footOf(w,0),tag:null})),
      ...p.floor.rooms.filter(r=>outdoor(r)).map(r=>({poly:r.poly,tag:1 as const})));
  }
  areas.push(...down.flatMap(s=>s.holes).map(poly=>({poly,tag:1 as const})));
  if(!areas.some(a=>a.tag))return [];
  const open=layAreas<1>([...areas,...built.map(poly=>({poly,tag:null}))]);
  const inner=floor.rooms.filter(r=>!outdoor(r)).map(r=>r.poly),under=h.floors[h.ground-1],low=levelPlan(h,h.ground-1).z+under.clear;
  return loops(outline(open)).filter(p=>signedArea(p)>0&&areaOf(p)>.12).map((loop):Pit=>{
    const poly=tidy(loop,.01),heads=down.map(s=>s.head).filter(([a,b])=>toSegment(mid(a,b),...nearest(poly,mid(a,b))).distance<.25);
    const grate=!down.some(s=>s.treads.some(t=>inside(poly,...mid(t.poly[0],t.poly[2]))))&&doors.some(d=>d.pass&&inside(poly,...go(d.at,d.out,.3)));
    // The house, the wall of the plot and the head of the stairs need no rail.
    const rims=along(poly,(q,beyond)=>within(plot,beyond)&&!inAny(built,beyond));
    const guards=grate?[]:along(poly,(q,beyond)=>within(plot,beyond,.21)&&!inAny(walls,beyond)&&!inAny(inner,beyond)&&!heads.some(([s,t])=>toSegment(q,s,t).distance<.12));
    return {poly,rims,guards,grate,low};
  });
}
/** The stretches of an outline where a test holds for a point on it and one just outside. */
function along(poly:readonly Pt[],ok:(on:Pt,beyond:Pt)=>boolean):[Pt,Pt][]{
  return poly.flatMap((a,i)=>{
    const b=poly[(i+1)%poly.length],u=unit(a,b),n:Pt=[u[1],-u[0]],l=dist(a,b),count=Math.max(1,Math.round(l/.1)),out:[Pt,Pt][]=[];
    let start=-1;
    for(let k=0;k<=count;k++){
      const q=go(a,u,(k+.5)*l/count),here=k<count&&ok(q,go(q,n,.1));
      if(here&&start<0)start=k;
      if(!here&&start>=0){if((k-start)*l/count>.15)out.push([go(a,u,start*l/count),go(a,u,k*l/count)]);start=-1;}
    }
    return out;
  });
}
function nearest(poly:readonly Pt[],q:Pt):[Pt,Pt]{
  return poly.map((a,i):[Pt,Pt]=>[a,poly[(i+1)%poly.length]]).sort((s,t)=>toSegment(q,...s).distance-toSegment(q,...t).distance)[0];
}
