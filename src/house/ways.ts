import type { Pt } from './model';
import { boundsOf,inside,toSegment } from './geometry';

type Outline=readonly Pt[];
/** Where somebody can walk in a room, on a fine grid, and whether everything is still within reach with more in it. */
export class Ways {
  private x:number;private y:number;private nx:number;private ny:number;
  private base:Uint8Array;
  /** Goals that could reach each other before anything was added. */
  private groups:number[][][]=[];
  /** `goals` are doors, counters and stairs: one point of each has to be within reach. `body` is half the width of the way. */
  constructor(poly:Outline,solids:readonly Outline[],goals:readonly Outline[],readonly body=.3,private step=.1){
    const b=boundsOf(poly);
    this.x=b.x;this.y=b.y;this.nx=Math.ceil((b.X-b.x)/step)+1;this.ny=Math.ceil((b.Y-b.y)/step)+1;
    this.base=new Uint8Array(this.nx*this.ny);
    for(let j=0;j<this.ny;j++)for(let i=0;i<this.nx;i++)if(!inside(poly,b.x+i*step,b.y+j*step))this.base[j*this.nx+i]=1;
    poly.forEach((a,i)=>this.mark(this.base,[a,poly[(i+1)%poly.length]]));
    for(const q of solids)this.mark(this.base,q);
    const cells=goals.map(g=>g.map(p=>this.around(p)).filter(c=>c.some(k=>!this.base[k]))).filter(g=>g.length),left=new Set(cells);
    for(const g of cells){
      if(!left.delete(g))continue;
      const seen=this.flood(this.base,g.flat().find(k=>!this.base[k])!),group=[g];
      for(const q of left)if(q.some(c=>c.some(k=>seen[k]))){group.push(q);left.delete(q);}
      this.groups.push(group.map(q=>q.flat()));
    }
  }
  /** Is every goal still within reach of the others, and some side of every seat, with these things in the room? */
  open(added:readonly Outline[],seats:readonly (readonly Pt[])[]=[],reach=.75):boolean{
    const grid=this.base.slice(),main:Uint8Array[]=[];
    for(const p of added)this.mark(grid,p);
    for(const group of this.groups){
      const start=group[0].find(k=>!grid[k]);
      if(start===undefined)return false;
      let seen=this.flood(grid,start);
      // The first goal may keep a dead corner of its own: try its other cells too.
      for(const k of group[0])if(!grid[k]&&!seen[k]&&group.some(g=>!g.some(c=>seen[c])))seen=this.flood(grid,k);
      if(group.some(g=>!g.some(k=>seen[k])))return false;
      main.push(seen);
    }
    return !main.length||seats.every(g=>g.some(p=>this.around(p,reach).some(k=>main.some(m=>m[k]))));
  }
  private around([x,y]:Pt,reach=.24){
    const {step,nx,ny}=this,out:number[]=[],n=Math.ceil(reach/step),i0=Math.round((x-this.x)/step),j0=Math.round((y-this.y)/step);
    for(let j=Math.max(0,j0-n);j<=Math.min(ny-1,j0+n);j++)for(let i=Math.max(0,i0-n);i<=Math.min(nx-1,i0+n);i++)
      if(Math.hypot(this.x+i*step-x,this.y+j*step-y)<=reach)out.push(j*nx+i);
    return out;
  }
  private mark(grid:Uint8Array,p:Outline){
    const b=boundsOf(p),{step,body,nx,ny}=this,solid=p.length>2;
    for(let j=Math.max(0,Math.floor((b.y-body-this.y)/step));j<=Math.min(ny-1,Math.ceil((b.Y+body-this.y)/step));j++)
      for(let i=Math.max(0,Math.floor((b.x-body-this.x)/step));i<=Math.min(nx-1,Math.ceil((b.X+body-this.x)/step));i++){
        const k=j*nx+i,q:Pt=[this.x+i*step,this.y+j*step];
        if(grid[k])continue;
        if(solid&&inside(p,...q)||p.some((a,m)=>(solid||!m)&&toSegment(q,a,p[(m+1)%p.length]).distance<body-1e-6))grid[k]=1;
      }
  }
  private flood(grid:Uint8Array,start:number){
    const seen=new Uint8Array(grid.length),queue=[start],{nx}=this;
    seen[start]=1;
    while(queue.length){
      const k=queue.pop()!,i=k%nx;
      for(const q of [i?k-1:-1,i<nx-1?k+1:-1,k-nx,k+nx])if(q>=0&&q<grid.length&&!grid[q]&&!seen[q]){seen[q]=1;queue.push(q);}
    }
    return seen;
  }
}
