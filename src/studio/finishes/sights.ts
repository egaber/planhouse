import type { House,Opening,Pt,Room } from '../../house/model';
import { areaOf,boundsOf,inside,toWorld } from '../../house/geometry';
import { layoutOf,placed,type Placed,type Walk } from '../../house/nav';
import { kitchenScope,seats,surfaceOf,type Place } from '../../house/scopes';
import { outdoor,outsideAt,sidesAt,type LevelPlan,type WallPlan } from '../../house/shell';
import { stairWalls } from '../../house/stairWalls';
import type { Stop } from '../../house/views';
import type { Category } from '../../kit/designLibrary';
import { stopWith } from '../find';

/** Something to look at: its middle on the plan, its height above the floor and its width in metres. */
export interface Aim {
  level:number;at:Pt;height:number;width:number;
  /** From its front towards somebody who looks at it. Without one it can be seen from all around. */
  front?:Pt;
  /** The room to stand in. Left out: the open air. */
  room?:Room;
  /** What stands this near to it does not hide it. */
  clear?:number;
}
const eye=1.5;
/** The best free place to look at something from, with nothing tall in between. */
export function sightOf(walk:Walk,{level,at,height,width,front,room,clear=.45}:Aim):Pick<Stop,'level'|'pos'|'look'|'pitch'|'fov'|'kind'>|undefined{
  const plan=walk.plans[level],ideal=Math.min(5.5,Math.max(1.7,width*1.05+.9)),indoors=plan.floor.rooms.filter(r=>!outdoor(r));
  const within=(x:number,y:number)=>room?inside(room.poly,x,y):!indoors.some(r=>inside(r.poly,x,y));
  const start=front?Math.atan2(front[1],front[0]):0,turns=front?[0,.2,-.2,.4,-.4,.6,-.6,.8,-.8,1,-1]:Array.from({length:24},(_,i)=>i*Math.PI/12);
  /** `over` is how high something may be that one looks over. */
  function find(over:number){
    let best:{pos:Pt;d:number;score:number}|undefined;
    for(const turn of turns)for(let d=1;d<=Math.max(3,ideal*1.7);d+=.25){
      const score=-1.3*Math.abs(d-ideal)/ideal-(front?.45*Math.abs(turn):0);
      if(best&&score<=best.score)continue;
      const c=Math.cos(start+turn),s=Math.sin(start+turn),pos:Pt=[at[0]+c*d,at[1]+s*d];
      if(!within(...pos)||!walk.standing(level,...pos))continue;
      let free=true;
      for(let l=d-.15;free&&l>clear;l-=.18){const x=at[0]+c*l,y=at[1]+s*l;free=within(x,y)&&walk.clearAt(x,y,plan.z+over);}
      if(free)best={pos,d,score};
    }
    return best;
  }
  // Rather not through the leaves of a plant.
  const best=find(1.1)??find(1.25);
  if(!best)return;
  const {pos,d}=best,degrees=(a:number)=>a*180/Math.PI;
  return {level,pos,look:at,pitch:Math.max(-.5,Math.min(.25,Math.atan2(height-eye,d))),fov:Math.max(62,Math.min(92,degrees(2*Math.atan((width/2+.45)/d)))),kind:room?'room':'outside'};
}

const facing=(a:number):Pt=>[Math.sin(a*Math.PI/180),-Math.cos(a*Math.PI/180)];
const roomOf=(p:LevelPlan,[x,y]:Pt)=>p.floor.rooms.find(r=>inside(r.poly,x,y));
/** A piece of furniture from its front. */
function pieceAim(p:LevelPlan,i:Placed,height:number,more=0):Aim{
  const front=facing(i.a),k=i.scale??1,at:Pt=[i.x+front[0]*i.d*k/2,i.y+front[1]*i.d*k/2];
  return {level:p.index,at,height,width:i.w*k+more,front,room:roomOf(p,[i.x,i.y])};
}
/** An opening from one side of its wall. */
function openingAim(p:LevelPlan,w:WallPlan,o:Opening,side:1|-1,room:Room|undefined,more=0):Aim{
  const {frame:f}=w;
  return {level:p.index,at:toWorld(f,f.lo+o.at+o.w/2,side*(w.wall.t/2+.03)),height:o.sill+o.h*.5,width:o.w+more,front:[-f.s*side,f.c*side],room,clear:.1};
}
const placedOn=(h:House,p:LevelPlan)=>{const edits=layoutOf(h);return p.floor.pieces.map(q=>placed(q,edits[q.id])).filter(q=>!q.gone);};
const size=(r?:Room)=>r&&!outdoor(r)?areaOf(r.poly)*(r.use==='bath'||r.use==='wc'||r.use==='closet'||r.use==='storage'?.2:r.use==='living'?1.5:1):0;

/** What to look at to see a finish of Styles, the best first. */
export function aimsFor(h:House,walk:Walk,key:Category,{id,level,room}:Place):Aim[]{
  const p=walk.plans[level];
  if(!p)return [];
  const openings=p.walls.flatMap(w=>w.wall.openings.map(o=>({w,o}))).filter(({w,o})=>surfaceOf(w,o)===key);
  switch(key){
    case 'kitchen':case 'counter':{
      const kinds=key==='counter'?['kitchen','island']:['kitchen','island','fridge'];
      return placedOn(h,p).filter(i=>kinds.includes(i.k)&&kitchenScope(p.floor,i)===id).sort((a,b)=>kinds.indexOf(a.k)-kinds.indexOf(b.k)||b.w-a.w).map(i=>pieceAim(p,i,1.15,.4));
    }
    case 'seating':return placedOn(h,p).filter(i=>(seats as readonly string[]).includes(i.k)).sort((a,b)=>b.w-a.w).map(i=>pieceAim(p,i,.5,1));
    case 'entry':return openings.filter(({o})=>o.id===id).flatMap(({w,o})=>{
      const {left,right}=sidesAt(w,o),out=outsideAt(w,o)??1,indoor=out===1?right:left;
      return [...level===h.ground?[openingAim(p,w,o,out,undefined,1)]:[],openingAim(p,w,o,out===1?-1:1,indoor,1)];
    });
    case 'doors':case 'window':case 'glazing':return openings.flatMap(({w,o})=>{
      const {left,right}=sidesAt(w,o);
      return ([[1,left],[-1,right]] as const).flatMap(([side,r])=>r&&!outdoor(r)?[{aim:openingAim(p,w,o,side,r,key==='doors'?1:.2),worth:size(r)*(key==='doors'?1:o.w*o.h)}]:[]);
    }).sort((a,b)=>b.worth-a.worth).slice(0,8).map(q=>q.aim);
    case 'stairs':{
      const s=p.up.find(q=>q.id===id);
      if(!s)return [];
      const b=boundsOf(s.treads.flatMap(t=>t.poly)),at:Pt=[(b.x+b.X)/2,(b.y+b.Y)/2],w=b.X-b.x,d=b.Y-b.y;
      return [{level,at,height:s.total*.45,width:Math.max(w,d)*.8+.6,room,clear:Math.max(w,d)/2+.2}];
    }
    case 'exterior':return level===h.ground?facadeAims(p):[];
    default:return [];
  }
}
/** The outside walls of a floor, the longest first. */
export function facadeAims(p:LevelPlan):Aim[]{
  return p.walls.filter(w=>w.wall.kind==='wall').flatMap(w=>([[1,w.left],[-1,w.right]] as const).flatMap(([side,list])=>list.filter(s=>!s.room&&s.hi-s.lo>2).map((s):Aim=>{
    const {frame:f}=w,u=(s.lo+s.hi)/2;
    return {level:p.index,at:toWorld(f,u,side*(w.wall.t/2+.03)),height:1.5,width:Math.min(7,s.hi-s.lo),front:[-f.s*side,f.c*side],clear:.1};
  }))).sort((a,b)=>b.width-a.width);
}
/** The walls beside the stairs of a floor, the longest first. */
export function stairWallAims(p:LevelPlan):Aim[]{
  return stairWalls(p).flatMap((s,k)=>([[1,s.left],[-1,s.right]] as const).flatMap(([side,spans])=>spans.map(([lo,hi]):Aim=>{
    const {frame:f,wall,left,right}=p.walls[k],u=(lo+hi)/2;
    // The flight itself stands between the wall and the visitor.
    return {level:p.index,at:toWorld(f,u,side*(wall.t/2+.03)),height:1.5,width:Math.min(4,hi-lo),front:[-f.s*side,f.c*side],room:(side===1?left:right).find(q=>u>=q.lo&&u<=q.hi)?.room,clear:1.5};
  }))).sort((a,b)=>b.width-a.width);
}

export interface TvWall {piece:Placed;level:number;room?:Room;aim:Aim}
/** The walls with a television above a fireplace, those nearest to the visitor first. */
export function tvWalls(h:House,walk:Walk,level:number,here?:string|null):TvWall[]{
  return walk.plans.flatMap(p=>placedOn(h,p).filter(i=>i.k==='media'&&i.style===1).map((piece):TvWall=>({piece,level:p.index,room:roomOf(p,[piece.x,piece.y]),aim:pieceAim(p,piece,1.35,.5)})))
    .sort((a,b)=>Number(b.room?.id===here)-Number(a.room?.id===here)||Math.abs(a.level-level)-Math.abs(b.level-level)||b.piece.w-a.piece.w);
}

type Stops=readonly (readonly Stop[])[];
/** What a viewpoint is called where the place has the name of a floor. */
const titles:Partial<Record<Category,string>>={exterior:'Facade',window:'Window',glazing:'Glazing',doors:'Room door',seating:'Seating'};
/** The first of these that can be seen from somewhere, as a viewpoint. */
export function viewOf(walk:Walk,aims:readonly Aim[],id:string,name:string):Stop|undefined{
  for(const aim of aims){
    const sight=sightOf(walk,aim);
    if(sight)return {...sight,id,name};
  }
}
/** Where to go to see a finish of Styles. A room of the floor will do where nothing better is found. */
export function viewFor(h:House,walk:Walk,stops:Stops,key:Category,place:Place,here:string|null):Stop|undefined{
  const list=stops[place.level]??[],inRoom=(id:string|null|undefined)=>list.find(s=>s.id.split('/')[0]===id);
  return viewOf(walk,aimsFor(h,walk,key,place),`${key}:${place.id}`,titles[key]??place.name)??inRoom(place.room?.id)??inRoom(here)??list[0];
}
/** The room with the television, also where it only hangs on the wall. */
export const tvStop=(h:House,stops:Stops,level:number,here:string|null)=>stopWith(h,stops,level,['media','cinema','wallTv'],here);
