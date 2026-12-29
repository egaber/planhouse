import { dist,rect,toSegment,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';

/**
 * The plot as a sheet of small squares. Every question about free room is answered here, so that
 * it does not matter how the house on it is shaped. A mask holds 1 where something is.
 */
export class Field {
  readonly nx:number;
  readonly ny:number;
  readonly size:number;
  constructor(readonly r:Rect,readonly cell:number){
    this.nx=Math.max(1,Math.ceil((r.X-r.x)/cell-1e-6));this.ny=Math.max(1,Math.ceil((r.Y-r.y)/cell-1e-6));this.size=this.nx*this.ny;
  }
  mask(){return new Uint8Array(this.size);}
  /** Middle of a square. */
  x(i:number){return this.r.x+(i+.5)*this.cell;}
  y(j:number){return this.r.y+(j+.5)*this.cell;}
  /** The square at a point, or -1 beyond the sheet. */
  at(x:number,y:number){
    const i=Math.floor((x-this.r.x)/this.cell),j=Math.floor((y-this.r.y)/this.cell);
    return i<0||j<0||i>=this.nx||j>=this.ny?-1:j*this.nx+i;
  }
  /** Mark the squares of an outline: all it touches, or with `middle` only those whose middle it holds. */
  fill(m:Uint8Array,poly:readonly Pt[],v=1,middle=false){
    const {r,cell,nx,ny}=this;
    let lo=Infinity,hi=-Infinity;
    for(const [,y] of poly){lo=Math.min(lo,y);hi=Math.max(hi,y);}
    const from=Math.max(0,Math.floor((lo-r.y)/cell)),to=Math.min(ny-1,Math.floor((hi-r.y)/cell-1e-6)),cuts:number[]=[];
    for(let j=from;j<=to;j++){
      // A wall may be thinner than a square: look only where it is.
      const a=Math.max(lo,r.y+j*cell),b=Math.min(hi,r.y+(j+1)*cell);
      for(const t of middle?[.5]:[.02,.5,.98]){
        const y=middle?this.y(j):a+(b-a)*t;
        cuts.length=0;
        for(let k=0,p=poly.length-1;k<poly.length;p=k++){
          const [x0,y0]=poly[p],[x1,y1]=poly[k];
          if(y0>y!==y1>y)cuts.push(x0+(x1-x0)*(y-y0)/(y1-y0));
        }
        cuts.sort((p,q)=>p-q);
        for(let k=1;k<cuts.length;k+=2){
          const p=(cuts[k-1]-r.x)/cell,q=(cuts[k]-r.x)/cell;
          const i=Math.max(0,middle?Math.ceil(p-.5):Math.floor(p+1e-6)),I=Math.min(nx-1,middle?Math.floor(q-.5):Math.ceil(q-1e-6)-1);
          if(I>=i)m.fill(v,j*nx+i,j*nx+I+1);
        }
      }
    }
    return m;
  }
  /** Running totals, to count the marked squares of any rectangle at once. */
  sums(m:Uint8Array){
    const {nx,ny}=this,w=nx+1,s=new Int32Array(w*(ny+1));
    for(let j=0;j<ny;j++)for(let i=0,row=0;i<nx;i++){
      row+=m[j*nx+i];
      s[(j+1)*w+i+1]=s[j*w+i+1]+row;
    }
    return s;
  }
  /** Marked squares that a rectangle touches. Beyond the sheet there is no room at all. */
  count(s:Int32Array,{x,y,X,Y}:Rect){
    const {r,cell,nx,ny}=this,w=nx+1,i=Math.floor((x-r.x)/cell+1e-3),I=Math.ceil((X-r.x)/cell-1e-3),j=Math.floor((y-r.y)/cell+1e-3),J=Math.ceil((Y-r.y)/cell-1e-3);
    if(i<0||j<0||I>nx||J>ny)return Infinity;
    return s[J*w+I]-s[j*w+I]-s[J*w+i]+s[j*w+i];
  }
  /** Metres from every square to the nearest marked one. With `edge`, the world beyond the sheet counts as marked. */
  distance(m:Uint8Array,edge=false){
    const {nx,ny,cell}=this,far=nx+ny,g=new Int32Array(this.size),out=new Float32Array(this.size),s=new Int32Array(nx),t=new Int32Array(nx);
    for(let i=0;i<nx;i++){
      const last=(ny-1)*nx+i;
      g[i]=m[i]?0:edge?1:far;
      for(let k=i+nx;k<this.size;k+=nx)g[k]=m[k]?0:Math.min(far,g[k-nx]+1);
      if(edge)g[last]=Math.min(g[last],1);
      for(let k=last-nx;k>=0;k-=nx)if(g[k+nx]<g[k])g[k]=g[k+nx]+1;
    }
    for(let j=0;j<ny;j++){
      const o=j*nx,f=(x:number,i:number)=>(x-i)*(x-i)+g[o+i]*g[o+i];
      let q=0;
      s[0]=t[0]=0;
      for(let u=1;u<nx;u++){
        while(q>=0&&f(t[q],s[q])>f(t[q],u))q--;
        if(q<0){q=0;s[0]=u;t[0]=0;continue;}
        const w=1+Math.floor((u*u-s[q]*s[q]+g[o+u]*g[o+u]-g[o+s[q]]*g[o+s[q]])/(2*(u-s[q])));
        if(w<nx){q++;s[q]=u;t[q]=w;}
      }
      for(let u=nx-1;u>=0;u--){
        const d=Math.sqrt(f(u,s[q]))*cell;
        out[o+u]=edge?Math.min(d,(u+1)*cell,(nx-u)*cell):d;
        if(u===t[q])q--;
      }
    }
    return out;
  }
  /** Closed lines along which a height is zero, with the higher ground on their left: around a hollow they run clockwise. */
  contour(h:Float32Array):Pt[][]{
    const {nx,ny,cell}=this,w=nx+2,next=new Map<number,number>(),spot=new Map<number,Pt>();
    const v=(i:number,j:number)=>i<1||j<1||i>nx||j>ny?-cell:h[(j-1)*nx+i-1]||-1e-6;
    /** Where the height crosses zero on the way from (i,j) to the right, or up. */
    const cross=(i:number,j:number,up:0|1)=>{
      const k=2*(j*w+i)+up;
      if(!spot.has(k)){
        const a=v(i,j),b=v(i+1-up,j+up),t=a/(a-b);
        spot.set(k,[this.x(i-1+(up?0:t)),this.y(j-1+(up?t:0))]);
      }
      return k;
    };
    for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
      const a=v(i,j)>0,b=v(i+1,j)>0,c=v(i+1,j+1)>0,d=v(i,j+1)>0;
      if(a===b&&b===c&&c===d)continue;
      // Once around the square: where one leaves the high ground, and where one comes back to it.
      const leave:number[]=[],enter:number[]=[];
      if(a!==b)(a?leave:enter).push(cross(i,j,0));
      if(b!==c)(b?leave:enter).push(cross(i+1,j,1));
      if(c!==d)(c?leave:enter).push(cross(i,j+1,0));
      if(d!==a)(d?leave:enter).push(cross(i,j,1));
      const two=leave.length>1;
      next.set(leave[0],enter[two&&a?1:0]);
      if(two)next.set(leave[1],enter[a?0:1]);
    }
    const out:Pt[][]=[];
    for(const first of [...next.keys()]){
      const loop:Pt[]=[];
      for(let k:number|undefined=first;k!==undefined;){
        const to:number|undefined=next.get(k);
        if(to===undefined)break;
        next.delete(k);loop.push(spot.get(k)!);k=to;
      }
      if(loop.length>2)out.push(loop);
    }
    return out;
  }
}

/** Fewer points for a closed line, none of the others off by more than `eps`. */
export function simplify(loop:readonly Pt[],eps:number):Pt[]{
  const n=loop.length;
  if(n<4)return [...loop];
  let far=0;
  loop.forEach((p,i)=>{if(dist(p,loop[0])>dist(loop[far],loop[0]))far=i;});
  const half=(from:number,to:number):Pt[]=>{
    let worst=eps,at=-1;
    for(let i=from+1;i<to;i++){const d=toSegment(loop[i],loop[from],loop[to%n]).distance;if(d>worst){worst=d;at=i;}}
    return at<0?[loop[from]]:[...half(from,at),...half(at,to)];
  };
  return [...half(0,far),...half(far,n)];
}
export const widen=(r:Rect,by:number)=>rect(r.x-by,r.y-by,r.X+by,r.Y+by);
export const meets=(a:Rect,b:Rect,gap=0)=>a.x<b.X+gap&&b.x<a.X+gap&&a.y<b.Y+gap&&b.y<a.Y+gap;
export const sizeOf=(r:Rect)=>[r.X-r.x,r.Y-r.y] as const;
/** Slow, irregular patches between 0 and 1, so that nothing in a garden looks measured. */
export function drift(seed:number){
  const h=(i:number,j:number)=>{const v=Math.sin(i*127.1+j*311.7+seed*17.3)*43758.5453;return v-Math.floor(v);},s=(t:number)=>t*t*(3-2*t);
  return (x:number,y:number)=>{
    const i=Math.floor(x),j=Math.floor(y),u=s(x-i),v=s(y-j);
    return (h(i,j)*(1-u)+h(i+1,j)*u)*(1-v)+(h(i,j+1)*(1-u)+h(i+1,j+1)*u)*v;
  };
}
/** The same numbers for the same garden, every time. */
export function chance(seed:number){
  let v=seed>>>0;
  return ()=>{v=(Math.imul(1664525,v)+1013904223)>>>0;return v/4294967296;};
}
