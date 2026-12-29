import { boundsOf } from '../house/geometry';
import type { YardLayout } from '../house/model';
import { layAreas,type Trap } from '../house/regions';
import { rect,type Pt,type Rect } from './plan';

/** A garden in plan metres: what covers the ground, what stands on it and what grows. */
export type YardId=YardLayout;
export type Paving='flag'|'tile'|'slab'|'drive'|'deck';
export type Ground=Paving|'lawn'|'bed';
export interface Patch {kind:Paving;shape:Pt[]}
/** A lawn, and the beds inside of it. */
export interface Turf {shape:Pt[];beds:Pt[][]}
export interface PoolStep {r:Rect;depth:number}
export interface YardPool {outer:Rect;water:Rect;steps:PoolStep[]}
export type Crown='light'|'broad'|'olive'|'screen';
export interface YardTree {x:number;y:number;h:number;r:number;crown:Crown}
export type YardPiece='bar'|'counter'|'stool'|'dining'|'chair'|'sofa'|'armchair'|'coffee'|'sunbed'|'lounge'|'side'|'shower'|'planter'|'bench'|'firepit';
export interface Fitting {k:YardPiece;x:number;y:number;w:number;d:number;a:number;h:number}
/** A stretch of the wall around the plot. */
export interface WallRun {r:Rect;h:number}
export interface YardPlan {
  id:YardId;
  /** Inside the walls of the plot. Whatever nothing else covers is a planted bed. */
  area:Rect;
  /** The house, and openings in the ground. */
  holes:readonly (readonly Pt[])[];
  lawns:readonly Turf[];
  /** Round beds under the trees in the grass. */
  rings:readonly {x:number;y:number;r:number}[];
  /** Later pieces lie on top of the earlier ones. */
  paving:readonly Patch[];
  /** Single slabs with gaps between them. */
  stones:readonly Patch[];
  pool?:YardPool;
  trees:readonly YardTree[];
  fittings:readonly Fitting[];
  walls:readonly WallRun[];
}
export const cornersOf=(r:Rect):Pt[]=>[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]];
export const patch=(kind:Paving,x:number,y:number,X:number,Y:number):Patch=>({kind,shape:cornersOf(rect(x,y,X,Y))});
/** Paving around a pool in up to four pieces, so that nothing covers the water. */
export function around(kind:Paving,r:Rect,hole:Rect):Patch[]{
  return [[r.x,r.y,r.X,hole.y],[r.x,hole.Y,r.X,r.Y],[r.x,hole.y,hole.x,hole.Y],[hole.X,hole.y,r.X,hole.Y]]
    .filter(([x,y,X,Y])=>X-x>.001&&Y-y>.001).map(([x,y,X,Y])=>patch(kind,x,y,X,Y));
}
export const coping=.20;
/** Nested treads in one corner, deepest first, with a seat along the longer wall. Smaller in a small pool. */
export function basin(outer:Rect,east:boolean,north:boolean,bench=1.7,edge=coping):YardPool{
  const water=rect(outer.x+edge,outer.y+edge,outer.X-edge,outer.Y-edge),{x,y,X,Y}=water,w=X-x,d=Y-y,wide=w>d;
  const s=Math.min(1,Math.min(w,d)/2.5,Math.max(w,d)/4.2),long=Math.min(bench,Math.max(0,(wide?w:d)-1.7*s-.5));
  const at=(u:number,v:number,U:number,V:number)=>rect(east?X-U:x+u,north?Y-V:y+v,east?X-u:x+U,north?Y-v:y+V);
  const seat=wide?at(1.38*s,0,1.38*s+long,.46):at(0,1.40*s,.46,1.40*s+long);
  return {outer,water,steps:[{r:at(0,0,1.70*s,1.69*s),depth:.98},{r:at(0,0,1.38*s,1.40*s),depth:.72},...long>.6?[{r:seat,depth:.50}]:[],
    {r:at(0,0,1.10*s,1.09*s),depth:.46},{r:at(0,0,.80*s,.78*s),depth:.20}]};
}
export const fit=(k:YardPiece,x:number,y:number,w:number,d:number,h:number,a=0):Fitting=>({k,x,y,w,d,a,h});

/** The paving in pieces that do not overlap, without what lies under the house or in the pool. */
export const layPaving=({paving,holes,pool}:Pick<YardPlan,'paving'|'holes'|'pool'>):Trap<Paving>[]=>
  layAreas<Paving>([...paving.map(p=>({poly:p.shape,tag:p.kind})),...holes.map(poly=>({poly,tag:null})),...pool?[{poly:cornersOf(pool.outer),tag:null}]:[]]);

export type Surface=Ground|'water'|'coping';
const finishes:readonly Surface[]=['flag','tile','slab','drive','deck','lawn','bed','water','coping'];
/** What lies at every point of a garden. Built once for a plan, and fast to ask. */
export class GroundMap {
  readonly nx:number;
  readonly ny:number;
  /** One number for each square of 5 cm to 10 cm: 0 where there is no garden. */
  readonly cells:Uint8Array;
  readonly cell:number;
  constructor(readonly plan:Pick<YardPlan,'area'|'holes'|'lawns'|'rings'|'paving'|'stones'|'pool'>){
    const {x,y,X,Y}=plan.area,cell=this.cell=(X-x)*(Y-y)>900?.1:.05;
    this.nx=Math.max(1,Math.ceil((X-x)/cell));this.ny=Math.max(1,Math.ceil((Y-y)/cell));
    this.cells=new Uint8Array(this.nx*this.ny).fill(finishes.indexOf('bed')+1);
    for(const {shape,beds} of plan.lawns){this.fill(shape,'lawn');for(const b of beds)this.fill(b,'bed');}
    for(const {x:u,y:v,r} of plan.rings)this.fill(Array.from({length:14},(_,i):Pt=>[u+r*Math.cos(i*Math.PI/7),v+r*Math.sin(i*Math.PI/7)]),'bed');
    for(const p of [...plan.paving,...plan.stones])this.fill(p.shape,p.kind);
    for(const p of plan.holes)this.fill(p);
    if(plan.pool){this.fill(cornersOf(plan.pool.outer),'coping');this.fill(cornersOf(plan.pool.water),'water');}
  }
  private fill(poly:readonly Pt[],kind?:Surface){
    const {cell,nx,ny,cells,plan:{area:{x,y}}}=this,b=boundsOf(poly),v=kind?finishes.indexOf(kind)+1:0,cuts:number[]=[];
    for(let j=Math.max(0,Math.ceil((b.y-y)/cell-.5));j<=Math.min(ny-1,Math.floor((b.Y-y)/cell-.5));j++){
      const at=y+(j+.5)*cell;
      cuts.length=0;
      for(let k=0,p=poly.length-1;k<poly.length;p=k++){
        const [x0,y0]=poly[p],[x1,y1]=poly[k];
        if(y0>at!==y1>at)cuts.push(x0+(x1-x0)*(at-y0)/(y1-y0));
      }
      cuts.sort((p,q)=>p-q);
      for(let k=1;k<cuts.length;k+=2){
        const i=Math.max(0,Math.ceil((cuts[k-1]-x)/cell-.5)),I=Math.min(nx-1,Math.floor((cuts[k]-x)/cell-.5));
        if(I>=i)cells.fill(v,j*nx+i,j*nx+I+1);
      }
    }
  }
  at(u:number,v:number):Surface|undefined{
    const {x,y}=this.plan.area,i=Math.floor((u-x)/this.cell),j=Math.floor((v-y)/this.cell);
    if(i<0||j<0||i>=this.nx||j>=this.ny)return;
    const k=this.cells[j*this.nx+i];
    return k?finishes[k-1]:undefined;
  }
  /** Square metres of every finish. */
  areas():Record<Surface,number>{
    const out=Object.fromEntries(finishes.map(f=>[f,0])) as Record<Surface,number>,n=new Uint32Array(finishes.length+1);
    for(const k of this.cells)n[k]++;
    finishes.forEach((f,i)=>{out[f]=n[i+1]*this.cell**2;});
    return out;
  }
}
