import type { House,Opening,Piece,PieceEdit,PieceKind,Pt,Wall } from './model';
import { builtEntry } from './entryUnit';
import { frameOf,inside,toWorld,type Frame } from './geometry';
import { inTrap,type Trap } from './regions';
import { levelPlans,openEdges,walled,type LevelPlan } from './shell';
import { onTread,openSides,soffit,type Point3,type Stair } from './stairs';

export const radius=.17;
/** The eye is 10 cm below the crown of somebody 1.60 m tall. */
export const eyeHeight=(cm:number)=>cm/100*(1.50/1.60);
export const railTop=1.035,railBottom=.218;

/** A solid block at any angle: centre, direction of its length, half sizes, and its heights above the ground floor. */
export interface Block {x:number;y:number;c:number;s:number;u:number;v:number;low:number;high:number}
export interface Pose {x:number;y:number;h:number;level:number}

export const passable=(o:Opening)=>o.kind!=='window';
/** The leaf of a sliding opening that moves, measured from the wall's start, and the panes that stay. */
export function slideOf(o:Opening){
  const leaves=Math.max(2,Math.round(o.w/1.35)),w=o.w/leaves,first=o.hinge==='a';
  return {lo:first?o.at:o.at+o.w-w,hi:first?o.at+w:o.at+o.w,leaf:w,right:!first};
}

export const pieceHeights:Partial<Record<PieceKind,number>>={
  bed:.65,nightstand:.55,desk:.78,island:.94,dining:.76,sofa:.86,lounge:.84,armchair:.84,hamper:.55,coffee:.37,media:.66,vanity:.88,
  toilet:.56,plant:1.35,shelf:1.0,lamp:1.5,shoeBench:.45,patioSeat:.79,patioTable:.36,outdoorKitchen:.91,washer:.87,bath:.56,
};
const hung=new Set<PieceKind>(['rug','art','gypsum','downlight','pendant','speaker','outlet','wallTv','lift','shower']);
/** A piece where the active layout puts it. */
export type Placed=Piece&{scale?:number;gone?:boolean};
export function placed(p:Piece,edit?:PieceEdit):Placed{
  if(!edit)return p;
  return {...p,x:p.x+edit.dx/100,y:p.y+edit.dy/100,a:p.a+edit.turn,scale:edit.scale/100,...(edit.gone?{gone:true}:{})};
}
const asDrawn:Readonly<Record<string,PieceEdit>>={};
export function layoutOf(h:House):Readonly<Record<string,PieceEdit>>{
  const {active}=h.layouts;
  return active==='original'?asDrawn:h.layouts[active];
}
export function blockAt(x:number,y:number,deg:number,w:number,d:number,low:number,high:number):Block{
  const a=deg*Math.PI/180;
  return {x,y,c:Math.cos(a),s:Math.sin(a),u:w/2,v:d/2,low,high};
}
/** Solids of a piece on a floor at height z. `clear` is the room's height. */
export function pieceBlocks(p:Placed,z:number,clear:number,seats:readonly {x:number;y:number;a:number}[]=[]):Block[]{
  if(p.gone)return [];
  const k=p.scale??1,a=p.a*Math.PI/180,at=(x:number,y:number):Pt=>[p.x+k*(Math.cos(a)*x-Math.sin(a)*y),p.y+k*(Math.sin(a)*x+Math.cos(a)*y)];
  const chairs=seats.map(s=>blockAt(...at(s.x,s.y),p.a+s.a,.40*k,.40*k,z,z+.87*k));
  if(p.k==='shower'){
    // The tray is part of the floor. Only its screen is solid.
    const gap=p.style===1||p.style===2?Math.min(.70,p.d*.56):0,shift=(p.style===1?-gap:gap)/2;
    return [blockAt(...at(-p.w/2+.013,shift),p.a,.026*k,(p.d-gap)*k,z,z+1.9)];
  }
  if(hung.has(p.k))return chairs;
  const height=p.k==='kitchen'?p.fit==='window-run'||p.fit==='return'?.92:clear:pieceHeights[p.k]!==undefined?pieceHeights[p.k]!*k:clear;
  return [blockAt(p.x,p.y,p.a,p.w*k,p.d*k,z,z+height),...chairs];
}
export function wallBlocks(w:Wall,z:number,clear:number,f:Frame=frameOf(w)):Block[]{
  const top=w.h??clear,out:Block[]=[];
  const add=(lo:number,hi:number,b:number,t:number,depth=w.t)=>{
    if(hi-lo<.004||t-b<.004)return;
    const [x,y]=toWorld(f,f.lo+(lo+hi)/2,0);
    out.push({x,y,c:f.c,s:f.s,u:(hi-lo)/2,v:depth/2,low:z+b,high:z+t});
  };
  let mark=0;
  for(const o of [...w.openings].sort((a,b)=>a.at-b.at)){
    add(mark,o.at,0,top);
    add(o.at,o.at+o.w,0,o.sill);add(o.at,o.at+o.w,Math.min(top,o.sill+o.h),top);
    if(o.kind==='window')add(o.at,o.at+o.w,o.sill,o.sill+o.h,.05);
    else if(o.kind==='sliding'){
      const {lo,hi,right}=slideOf(o);
      if(right)add(o.at,lo,o.sill,o.sill+o.h,.05);else add(hi,o.at+o.w,o.sill,o.sill+o.h,.05);
    }else if(o.kind==='entrance'&&o.leaf?.half){
      const half=o.leaf.half/100,first=o.hinge==='b';
      add(first?o.at:o.at+o.w-half,first?o.at+half:o.at+o.w,o.sill,o.sill+o.h,.07);
    }
    mark=o.at+o.w;
  }
  add(mark,f.hi-f.lo,0,top);
  return out;
}
/** Short pieces of a rail, so that the space below a rising one stays free. */
export function railBlocks(line:readonly Point3[],z=0):Block[]{
  const out:Block[]=[];
  for(let i=1;i<line.length;i++){
    const [x,y,h]=line[i-1],[X,Y,H]=line[i],l=Math.hypot(X-x,Y-y);
    if(l<1e-6)continue;
    const n=Math.max(1,Math.ceil(Math.abs(H-h)/.18));
    for(let j=0;j<n;j++){
      const a=j/n,b=(j+1)/n,m=(a+b)/2;
      out.push({x:x+(X-x)*m,y:y+(Y-y)*m,c:(X-x)/l,s:(Y-y)/l,u:l/n/2,v:.015,low:z+h+(H-h)*a+(H===h?0:railBottom),high:z+h+(H-h)*b+railTop});
    }
  }
  return out;
}

export interface Outside {/** Open ground around the house, at the level of the ground floor. */ground:readonly Trap<unknown>[];blocks:readonly Block[]}
interface Climb {stair:Stair;z:number;level:number}
const cell=1.25,keyOf=(i:number,j:number)=>i*4099+j;

/** Where a visitor can stand and go. Built once for a house; `stature` may change on the way. */
export class Walk {
  readonly plans:LevelPlan[];
  readonly climbs:Climb[]=[];
  private grid=new Map<number,Block[]>();
  constructor(house:House,private outside:Outside,seats:(p:Placed)=>readonly {x:number;y:number;a:number}[]=()=>[],public stature=1.6){
    this.plans=levelPlans(house);
    const edits=layoutOf(house);
    for(const p of this.plans){
      const {clear}=p.floor;
      for(const w of p.walls)this.put(wallBlocks(w.wall,p.z,clear,w.frame));
      for(const piece of p.floor.pieces){const at=placed(piece,edits[piece.id]);this.put(pieceBlocks(at.k==='entryCloset'?builtEntry(at,clear,house.design):at,p.z,clear,seats(at)));}
      for(const stair of p.up){
        this.climbs.push({stair,z:p.z,level:p.index});
        for(const r of openSides(stair,(x,y,h)=>walled(p,x,y,h+.5)))this.put(railBlocks(r.line,p.z));
      }
      if(p.index>house.ground)for(const g of openEdges(p))this.put(railBlocks([[...g.a,0],[...g.b,0]],p.z));
      else for(const g of openEdges(p))if(g.well)this.put(railBlocks([[...g.a,0],[...g.b,0]],p.z));
    }
    this.put(outside.blocks);
  }
  private put(blocks:readonly Block[]){
    for(const b of blocks){
      const rx=Math.abs(b.c)*b.u+Math.abs(b.s)*b.v+radius,ry=Math.abs(b.s)*b.u+Math.abs(b.c)*b.v+radius;
      for(let i=Math.floor((b.x-rx)/cell);i<=Math.floor((b.x+rx)/cell);i++)for(let j=Math.floor((b.y-ry)/cell);j<=Math.floor((b.y+ry)/cell);j++){
        const k=keyOf(i,j),list=this.grid.get(k);
        if(list)list.push(b);else this.grid.set(k,[b]);
      }
    }
  }
  /** Doors that are held closed stand in the way like a wall. */
  shut:readonly Block[]=[];
  /** Is somebody in the way of a block, whose floor is at height h? */
  meets(b:Block,x:number,y:number,h:number){
    if(h+.21>=b.high||h+this.stature<=b.low)return false;
    const dx=x-b.x,dy=y-b.y;
    return Math.hypot(Math.max(0,Math.abs(dx*b.c+dy*b.s)-b.u),Math.max(0,Math.abs(dy*b.c-dx*b.s)-b.v))<radius;
  }
  /** No wall, rail or furniture at a point whose floor is at height h. */
  clearAt(x:number,y:number,h:number){
    const list=this.grid.get(keyOf(Math.floor(x/cell),Math.floor(y/cell)));
    return !this.shut.some(b=>this.meets(b,x,y,h))&&!list?.some(b=>this.meets(b,x,y,h));
  }
  private floorAt(level:number,x:number,y:number){
    const p=this.plans[level];
    return p.ground.some(t=>inTrap(t,x,y))||p.z===0&&this.outside.ground.some(t=>inTrap(t,x,y));
  }
  standing(level:number,x:number,y:number){
    const p=this.plans[level];
    return !!p&&this.floorAt(level,x,y)&&this.clearAt(x,y,p.z);
  }
  step(p:Pose,x:number,y:number):Pose|undefined{
    let best=-Infinity,level=p.level,head=Infinity;
    const consider=(h:number,l:number)=>{if(h<=p.h+.235&&h>=p.h-.25&&h>best){best=h;level=l;}};
    this.plans.forEach((q,i)=>{if(Math.abs(p.h-q.z)<.251&&this.floorAt(i,x,y))consider(q.z,i);});
    for(const {stair:s,z,level:l} of this.climbs){
      if(p.h<z-.26||p.h>z+s.total+.26)continue;
      for(const t of s.treads)if(onTread(t,x,y)){
        consider(z+t.h,t.h>s.total/2?l+1:l);
        if(z+t.h>p.h+.235)head=Math.min(head,z+soffit(s,t));
      }
    }
    if(!Number.isFinite(best)||head-best<this.stature||!this.clearAt(x,y,best))return;
    return {x,y,h:best,level};
  }
  /** The floor or tread under one foot, near the height that somebody walks at. */
  footing=(x:number,y:number,h:number)=>{
    let best=-Infinity;
    const consider=(v:number)=>{if(v<=h+.38&&v>=h-.38&&v>best)best=v;};
    this.plans.forEach((q,i)=>{if(Math.abs(h-q.z)<.38&&this.floorAt(i,x,y))consider(q.z);});
    for(const {stair:s,z} of this.climbs){
      if(h<z-.4||h>z+s.total+.4)continue;
      for(const t of s.treads)if(onTread(t,x,y))consider(z+t.h);
    }
    return Number.isFinite(best)?best:h;
  };
  move(p:Pose,dx:number,dy:number):Pose{
    const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/.055));
    for(let k=0;k<n;k++){
      const next=this.step(p,p.x+dx/n,p.y+dy/n)??this.slide(p,dx/n,dy/n);
      if(!next)break;
      p=next;
    }
    return p;
  }
  /** Glide along whatever is in the way, at any angle. */
  private slide(p:Pose,dx:number,dy:number){
    for(const turn of [.35,-.35,.7,-.7,1.05,-1.05,1.4,-1.4]){
      const c=Math.cos(turn),s=Math.sin(turn),k=c;
      const next=this.step(p,p.x+(dx*c-dy*s)*k,p.y+(dx*s+dy*c)*k);
      if(next)return next;
    }
  }
  /** The nearest free place to a point, looking outward in rings. */
  near(level:number,x:number,y:number,reach=2.4,ok:(x:number,y:number)=>boolean=()=>true):Pt|undefined{
    for(let r=0;r<=reach;r+=.12)for(let k=0,n=Math.max(1,Math.round(r*18));k<n;k++){
      const a=k/n*2*Math.PI,u=x+r*Math.cos(a),v=y+r*Math.sin(a);
      if(ok(u,v)&&this.standing(level,u,v))return [u,v];
    }
  }
  /** The same, without leaving a room. */
  inRoom(level:number,poly:readonly Pt[],x:number,y:number){return this.near(level,x,y,6,(u,v)=>inside(poly,u,v));}
}
