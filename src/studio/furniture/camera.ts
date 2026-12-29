import { MOUSE,TOUCH,Vector3 } from 'three';
import type { Floor,Pt,Wall } from '../../house/model';
import { boundsOf,dist,inside,rotate,type Rect } from '../../house/geometry';
import type { Placed } from '../../house/nav';
import { roomAt } from '../../house/rooms';
import { dirOf,dot,go,less } from '../../plan/joints';
import type { Tour } from '../../tour/tour';
import { heightsOf } from './space';

/** Where the editors look from, and what a point of the picture means on the plan. */

const rad=Math.PI/180;
export const levelOf=(t:Tour)=>t.model.levels[t.state.level]?.plan.z??0;
/** A point of the sheet at a height above the floor in view. */
export const spot=(t:Tour,[x,y]:Pt,h:number)=>new Vector3(x,levelOf(t)+h,-y);
/** A part of the plan with room around it, and never so little that one loses one's bearings. */
export function framing(points:readonly Pt[],around=.9,w=5.2,d=4.4):Rect{
  const b=boundsOf(points),x=(b.x+b.X)/2,y=(b.y+b.Y)/2,u=Math.max(w/2,(b.X-b.x)/2+around),v=Math.max(d/2,(b.Y-b.y)/2+around);
  return {x:x-u,y:y-v,X:x+u,Y:y+v};
}

/** The line of sight through a point of the picture, in metres of the sheet. Heights count from the floor in view. */
export interface Sight {o:readonly [number,number,number];d:readonly [number,number,number]}
export function sightAt(t:Tour,x:number,y:number):Sight|undefined{
  const r=t.canvas.getBoundingClientRect(),{camera}=t.studio;
  if(!r.width||!r.height)return;
  camera.updateMatrixWorld();
  const o=new Vector3().setFromMatrixPosition(camera.matrixWorld),d=new Vector3((x-r.left)/r.width*2-1,1-(y-r.top)/r.height*2,.5).unproject(camera).sub(o).normalize();
  return {o:[o.x,-o.z,o.y-levelOf(t)],d:[d.x,-d.z,d.y]};
}
/** The same in the wall's own metres: along it, to its left, and up. */
function beside({o,d}:Sight,w:Wall){
  const u=dirOf(w),n:Pt=[-u[1],u[0]],from=less([o[0],o[1]],w.a),along:Pt=[d[0],d[1]];
  return {o:[dot(from,u),dot(from,n),o[2]],d:[dot(along,u),dot(along,n),d[2]]};
}
/** Where one looks at the face of a wall, `off` metres to the left of its middle. */
export function onWall(s:Sight,w:Wall,off:number):{u:number;z:number}|undefined{
  const {o,d}=beside(s,w),k=(off-o[1])/d[1];
  return Number.isFinite(k)&&k>0?{u:o[0]+d[0]*k,z:o[2]+d[2]*k}:undefined;
}
/** How far away one looks into a part of a wall, or undefined if one looks past it. */
export function intoWall(s:Sight,w:Wall,[lo,hi]:Pt,[low,high]:Pt,extra=.02):number|undefined{
  const {o,d}=beside(s,w),half=w.t/2+extra;
  let near=0,far=Infinity;
  for(const [i,a,b] of [[0,lo,hi],[1,-half,half],[2,low,high]] as const){
    if(Math.abs(d[i])<1e-9){if(o[i]<a||o[i]>b)return;continue;}
    const p=(a-o[i])/d[i],q=(b-o[i])/d[i];
    near=Math.max(near,Math.min(p,q));far=Math.min(far,Math.max(p,q));
  }
  return near<=far?near:undefined;
}

export interface WallShot {wall:Wall;/** The side of the wall to look from. */side:1|-1;/** Middle and width of what should be seen. */at:number;w:number;/** Height of the wall. */top:number;/** How far from the wall the room is cut open. */depth:number}
/** The camera of the editors: down on a floor, or straight at a wall as in an elevation. */
export class Eye {
  private back?:()=>void;
  constructor(private t:Tour){}
  private get aspect(){const {clientWidth:w,clientHeight:h}=this.t.canvas;return Math.max(.3,w/Math.max(1,h));}
  private get reach(){return Math.tan(this.t.studio.camera.fov/2*rad);}
  /** Look down on a part of the floor in view. */
  down(r:Rect){
    this.leave();
    if(this.t.state.mode!=='cutaway')this.t.mode('cutaway');
    const far=Math.max(r.Y-r.y,(r.X-r.x)/this.aspect)*.6/this.reach;
    this.t.aimAt(spot(this.t,[(r.x+r.X)/2,(r.y+r.Y)/2],.35),new Vector3(.07,1,.55).setLength(Math.max(3.6,far)));
  }
  /** Look straight at a wall from inside. What stands or runs between it and the eye is cut away. */
  wall({wall:w,side,at,w:wide,top,depth}:WallShot){
    this.leave();
    const {t}=this,{orbit}=t,{camera}=t.studio;
    if(t.state.mode!=='cutaway')t.mode('cutaway');
    const u=dirOf(w),n:Pt=[-u[1]*side,u[0]*side],face=go(go(w.a,u,at),n,w.t/2),far=Math.max(top+.6,(wide+1.6)/this.aspect)/2/this.reach;
    const old={near:camera.near,maxPolarAngle:orbit.maxPolarAngle,enableRotate:orbit.enableRotate,minDistance:orbit.minDistance,left:orbit.mouseButtons.LEFT,one:orbit.touches.ONE};
    const trim=()=>{
      const away=(camera.position.x-face[0])*n[0]+(-camera.position.z-face[1])*n[1];
      camera.near=Math.max(old.near,away-depth);camera.updateProjectionMatrix();
    };
    // Dragging the picture slides along the wall.
    Object.assign(orbit,{maxPolarAngle:Math.PI/2,enableRotate:false,minDistance:1.2});orbit.mouseButtons.LEFT=MOUSE.PAN;orbit.touches.ONE=TOUCH.PAN;
    orbit.addEventListener('change',trim);
    this.back=()=>{
      orbit.removeEventListener('change',trim);
      Object.assign(orbit,{maxPolarAngle:old.maxPolarAngle,enableRotate:old.enableRotate,minDistance:old.minDistance});orbit.mouseButtons.LEFT=old.left;orbit.touches.ONE=old.one;
      camera.near=old.near;camera.updateProjectionMatrix();
      t.showWalls(false);
    };
    t.showWalls(true);
    t.aimAt(spot(t,face,top/2),new Vector3(n[0]*far,0,-n[1]*far));
    trim();
  }
  leave(){const {back}=this;this.back=undefined;back?.();}
}

/** Stand in front of a piece, a few steps away, and look at it. */
export function visitPiece(t:Tour,f:Floor,p:Placed){
  const room=roomAt(f,p.x,p.y),{level}=t.state,at:Pt=[p.x,p.y],[low,high]=heightsOf(p),middle=(low+Math.min(high,2.4))/2;
  for(const far of [2.7,2.1,1.6,1.2])for(const turn of [0,30,-30,60,-60,90,-90,135,-135,180]){
    const pos=go(at,rotate([0,-1],p.a+turn),far+p.d*(p.scale??1)/2);
    if(room&&!inside(room.poly,...pos)||!t.model.walk.standing(level,...pos))continue;
    t.look({id:`piece/${p.id}`,name:room?.name??'Outside',level,pos,look:at,pitch:Math.max(-.25,Math.atan2(middle-1.6,dist(pos,at))*.65),fov:70,kind:room?'room':'outside'});
    return;
  }
  const near=t.stops[level]?.toSorted((a,b)=>dist(a.pos,at)-dist(b.pos,at))[0];
  if(near)t.look({...near,look:at});
}
/** The arrow keys follow the eye: up is away from it. Quarter turns against the sheet. */
export function awayFrom(t:Tour):number{
  const d=t.studio.camera.getWorldDirection(new Vector3());
  return Math.round(Math.atan2(-d.x,-d.z)/rad/90)*90;
}
