import { swingAt,type Doorway } from '../kit/doors';
import { clamp,toLocal,toWorld } from '../house/geometry';
import type { Pt } from '../house/model';
import { blockAt,type Block,type Pose,type Walk } from '../house/nav';

/** Within this distance one can take a door by its handle. It stays as it was left until one is this far away. */
const reach=1.2,away=2.3;

/** The place on the threshold that is nearest to somebody, clear of the jambs. */
export function threshold({frame,center,width}:Doorway,x:number,y:number):Pt{
  const half=Math.max(0,width/2-.2);
  return toWorld(frame,clamp(toLocal(frame,x,y)[0],center-half,center+half),0);
}
const farFrom=(d:Doorway,x:number,y:number)=>{const [u,v]=threshold(d,x,y);return Math.hypot(u-x,v-y);};
/** The doors in front of somebody who looks this way, the one he most likely means first. */
export function doorsAhead(doors:readonly Doorway[],{x,y}:Pick<Pose,'x'|'y'>,yaw:number){
  return doors.flatMap(door=>{
    const at=threshold(door,x,y),dx=at[0]-x,dy=at[1]-y,far=Math.hypot(dx,dy);
    // In the doorway itself every direction will do.
    const facing=far<.3?1:(dy*Math.cos(yaw)-dx*Math.sin(yaw))/far;
    return far>reach||facing<.5?[]:[{door,at,far,score:far*(1.6-facing)}];
  }).sort((a,b)=>a.score-b.score);
}

interface Grip {door:Doorway;level:number;open:boolean;/** How far it stands open now. */at:number;/** Nobody holds it any more. It swings to where it would be by itself. */free:boolean}
/** Doors that the visitor holds open or closed. Each works by itself again when he has walked away from it. */
export class Handles {
  grips:Grip[]=[];
  private of(d:Doorway){return this.grips.find(g=>g.door===d);}
  isOpen(d:Doorway){
    const g=this.of(d);
    return g&&!g.free?g.open:d.pivots.some(p=>p.mesh.rotation.y!==p.closed);
  }
  /** Open a door or close it, and hold it there. False if he stands in the way of its leaf. */
  turn(door:Doorway,p:Pose,walk:Walk){
    const open=!this.isOpen(door),old=this.of(door);
    if(!open&&walk.meets(leafOf(door,walk.plans[p.level].z),p.x,p.y,p.h))return false;
    this.grips=[...this.grips.filter(g=>g!==old),{door,level:p.level,open,at:old?.at??swingAt(door,p.x,p.y),free:false}];
    this.bar(walk);
    return true;
  }
  /** One step in time. True while a door swings. */
  advance(dt:number,{x,y,level}:Pose,walk:Walk){
    if(!this.grips.length)return false;
    let swings=false;
    this.grips=this.grips.filter(g=>{
      if(!g.free&&(g.level!==level||farFrom(g.door,x,y)>away))g.free=swings=true;
      const to=!g.free?Number(g.open):g.level===level?swingAt(g.door,x,y):0;
      if(g.at===to)return !g.free;
      g.at+=(to-g.at)*(1-Math.exp(-dt*9));swings=true;
      if(Math.abs(to-g.at)<.004)g.at=to;
      return true;
    });
    this.bar(walk);
    return swings;
  }
  /** All of them work by themselves again, at once. */
  release(walk:Walk){this.grips=[];this.bar(walk);}
  private bar(walk:Walk){walk.shut=this.grips.filter(g=>!g.open&&!g.free).map(g=>leafOf(g.door,walk.plans[g.level].z));}
}
function leafOf({frame,center,width}:Doorway,z:number):Block{
  const [x,y]=toWorld(frame,center,0);
  return blockAt(x,y,frame.deg,width,.06,z,z+2);
}
