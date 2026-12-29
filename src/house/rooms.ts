import { newId,type Floor,type Pt,type Room,type RoomUse,type Wall,type Flight,roomUses } from './model';
import { areaOf,boundsOf,corners,heartOf,inside,rect,signedArea,tidy,wallQuad } from './geometry';
import { components,layAreas,loops,outline } from './regions';

/** Wall ends that were drawn a little short still close a room. */
const reach=.03;

/** The clear floor areas enclosed by walls, anticlockwise. Doors and windows close a room too. */
export function enclosedAreas(walls:readonly Wall[],least=.35):Pt[][]{
  if(!walls.length)return [];
  // An end that stands free in a room stays as long as it is.
  const grown=walls.map(w=>wallQuad({a:extend(w.b,w.a),b:extend(w.a,w.b),t:w.t+.004})),met=(i:number,from:Pt,to:Pt)=>{
    const p=extend(from,to),l=Math.hypot(to[0]-from[0],to[1]-from[1])||1,nx=-(to[1]-from[1])/l*walls[i].t*.49,ny=(to[0]-from[0])/l*walls[i].t*.49;
    return grown.some((g,j)=>j!==i&&[0,1,-1].some(k=>inside(g,p[0]+nx*k,p[1]+ny*k)))?p:to;
  };
  const quads=walls.map((w,i)=>wallQuad({a:met(i,w.b,w.a),b:met(i,w.a,w.b),t:w.t})),b=boundsOf(quads.flat());
  const free=layAreas([{poly:corners(rect(b.x-1,b.y-1,b.X+1,b.Y+1)),tag:1},...quads.map(poly=>({poly,tag:null}))]);
  return components(free).flatMap(part=>{
    if(part.some(t=>t.x0<b.x-.9||t.x1<b.x-.9))return [];
    const ring=loops(outline(part)).filter(p=>signedArea(p)>0).sort((p,q)=>areaOf(q)-areaOf(p))[0];
    const poly=ring&&tidy(ring);
    return poly&&areaOf(poly)>least&&heartOf(poly).room>.14?[poly]:[];
  });
}
function extend(from:Pt,to:Pt):Pt{
  const l=Math.hypot(to[0]-from[0],to[1]-from[1])||1;
  return [to[0]+(to[0]-from[0])/l*reach,to[1]+(to[1]-from[1])/l*reach];
}
/** How much of `a` lies in `b`, from 0 to 1. */
export function shared(a:readonly Pt[],b:readonly Pt[]){
  const r=boundsOf(a),q=boundsOf(b),n=12;
  if(r.X<=q.x||q.X<=r.x||r.Y<=q.y||q.Y<=r.y)return 0;
  let all=0,both=0;
  for(let i=0;i<n;i++)for(let j=0;j<n;j++){
    const x=r.x+(r.X-r.x)*(i+.5)/n,y=r.y+(r.Y-r.y)*(j+.5)/n;
    if(!inside(a,x,y))continue;
    all++;
    if(inside(b,x,y))both++;
  }
  return all?both/all:0;
}
const defaultNames=new Set<string>([...Object.values(roomUses),'Main bedroom','Family room']);
/** Not a name that somebody has thought of, but one of ours, with or without a number. */
const isDefault=(name:string)=>defaultNames.has(name.replace(/ \d+$/,''));
export const nameFor=(use:RoomUse)=>roomUses[use];

/** Rooms after the walls have changed. A room that is still there keeps its name and use. */
export function refreshRooms(before:readonly Room[],walls:readonly Wall[]):Room[]{
  const polys=enclosedAreas(walls),pairs=polys.flatMap((poly,i)=>before.map((room,j)=>({i,j,score:shared(poly,room.poly)*shared(room.poly,poly)}))).filter(p=>p.score>.02).sort((p,q)=>q.score-p.score);
  const takenBy=new Map<number,number>(),used=new Set<number>();
  for(const {i,j} of pairs)if(!takenBy.has(i)&&!used.has(j)){takenBy.set(i,j);used.add(j);}
  return polys.map((poly,i)=>{
    const old=before[takenBy.get(i)??-1];
    if(old)return same(old.poly,poly)?old:{...old,poly};
    // Part of a room that a new wall has cut off.
    const host=before.find(r=>shared(poly,r.poly)>.6);
    return {id:newId('r'),name:nameFor(host?.use==='terrace'?'terrace':'room'),use:host?.use==='terrace'?'terrace':'room',poly};
  });
}
function same(a:readonly Pt[],b:readonly Pt[]){
  return a.length===b.length&&a.every(([x,y],i)=>Math.abs(x-b[i][0])<1e-4&&Math.abs(y-b[i][1])<1e-4);
}
/** Change what a room is for. A name the owner typed stays. */
export function setUse(room:Room,use:RoomUse):Room{
  return {...room,use,name:isDefault(room.name)?nameFor(use):room.name};
}
export const roomAt=(f:Pick<Floor,'rooms'>,x:number,y:number)=>f.rooms.find(r=>inside(r.poly,x,y));
export const roomArea=(r:Room)=>areaOf(r.poly);
/** Does a flight of stairs start or end in this area? */
export const holdsStairs=(poly:readonly Pt[],flights:readonly Flight[])=>flights.some(f=>f.path.some(([x,y])=>inside(poly,x,y)));
/** Total clear floor area, without the open air. */
export const floorArea=(f:Floor)=>f.rooms.reduce((s,r)=>s+(r.use==='terrace'||r.use==='well'||r.use==='void'?0:areaOf(r.poly)),0);
