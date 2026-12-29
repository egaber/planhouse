import { inside,toLocal } from '../house/geometry';
import type { House,Pt,Room } from '../house/model';
import type { Placed,Walk } from '../house/nav';
import { levelPlan,outsideAt,type LevelPlan } from '../house/shell';
import type { Stop } from '../house/views';
import { airy,frontOf,outlineOf,shownPieces,touch } from './space';

/** Things that hide what is behind them. */
const tall=(p:Placed)=>!airy(p.k)&&(p.k==='closet'||p.k==='entryCloset'||p.k==='fridge'||p.k==='shelf'||p.k==='media'||p.k==='lift'||p.k==='plant');
export interface Aim {
  id:string;
  name:string;
  /** What to look at, and how high it is. */
  at:Pt;
  height?:number;
  /** How far away to stand at best, and from which side: an angle as pieces have it. */
  far:number;
  from?:number;
  /** Degrees to either side that are still a good view. */
  spread?:number;
  fov?:number;
  /** More that should be in the picture. */
  also?:readonly Pt[];
}
/** Does a door swing open for somebody at this place? Then its leaf stands in the picture. */
const swung=(plan:LevelPlan,pos:Pt)=>plan.walls.some(w=>w.wall.openings.some(o=>{
  if(o.kind!=='door'&&o.kind!=='double'&&o.kind!=='entrance')return false;
  const [u,v]=toLocal(w.frame,...pos),side=o.side??-(outsideAt(w,o)??-1),leaf=o.kind==='double'?o.w/2:o.w;
  return Math.hypot(v,Math.max(0,Math.abs(u-w.frame.lo-o.at-o.w/2)-o.w/2)*2)<(side*v>0?leaf+.09:.18)+(o.kind==='entrance'?.68:.46);
}));
/** A free place in a room with a clear view of something: near the side it is best seen from, not behind a cupboard. */
export function viewOf(h:House,walk:Walk,level:number,room:Room,{id,name,at,height=.6,far,from,spread=180,fov=74,also=[]}:Aim):Stop|undefined{
  const hide=shownPieces(h,level).filter(tall),plan=levelPlan(h,level),eye=1.5;
  let best:{pos:Pt;score:number}|undefined;
  const seen=(pos:Pt)=>also.filter(p=>{const d:Pt=[p[0]-pos[0],p[1]-pos[1]],u:Pt=[at[0]-pos[0],at[1]-pos[1]];return Math.hypot(...d)>.7&&Math.abs(Math.atan2(u[0]*d[1]-u[1]*d[0],u[0]*d[0]+u[1]*d[1]))*180/Math.PI<fov*.44;}).length;
  for(const k of also.length?[1,1.2,.85,1.45,1.7,.7]:[1,.88,1.14,.76,1.3,.62])for(let a=0;a<360;a+=9){
    const out=frontOf(a),r=far*k,pos:Pt=[at[0]+out[0]*r,at[1]+out[1]*r],off=from===undefined?0:Math.abs(((a-from)%360+540)%360-180);
    if(off>spread||!inside(room.poly,...pos)||!walk.standing(level,...pos))continue;
    // The strip one looks through, a little short of the thing itself.
    const n:Pt=[-out[1]*.18,out[0]*.18],near:Pt=[at[0]+out[0]*Math.min(.7,r*.4),at[1]+out[1]*Math.min(.7,r*.4)],strip:Pt[]=[[near[0]-n[0],near[1]-n[1]],[pos[0]-n[0],pos[1]-n[1]],[pos[0]+n[0],pos[1]+n[1]],[near[0]+n[0],near[1]+n[1]]];
    if([.25,.5,.75].some(t=>!inside(room.poly,near[0]+(pos[0]-near[0])*t,near[1]+(pos[1]-near[1])*t))||hide.some(p=>touch(strip,outlineOf(p))))continue;
    const score=(also.length?seen(pos)/also.length*4-Math.abs(k-1)-off/90:-Math.abs(k-1)*3-off/Math.max(30,spread)*1.4)-(swung(plan,pos)?2:0);
    if(!best||score>best.score)best={pos,score};
  }
  if(!best)return;
  const d=Math.hypot(best.pos[0]-at[0],best.pos[1]-at[1]);
  return {id:`${room.id}/${id}`,name,level,pos:best.pos,look:at,pitch:-Math.atan2(eye-height,d)*.8,fov,kind:'room'};
}
