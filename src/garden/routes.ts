import { rect,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';
import type { Field } from './field';

/** A way through the garden: a line with square corners, and how wide it is laid. */
export interface Way {line:Pt[];w:number}

const steps=[[1,0],[0,1],[-1,0],[0,-1]] as const,step=.25,turn=1.3;
/** Smallest first. */
class Queue {
  private keys:number[]=[];
  private items:number[]=[];
  get size(){return this.items.length;}
  push(key:number,item:number){
    const {keys,items}=this;
    let i=items.length;
    for(;i>0;){
      const p=(i-1)>>1;
      if(keys[p]<=key)break;
      keys[i]=keys[p];items[i]=items[p];i=p;
    }
    keys[i]=key;items[i]=item;
  }
  pop(){
    const {keys,items}=this,top=items[0],key=keys.pop()!,item=items.pop()!,n=items.length;
    if(!n)return top;
    let i=0;
    for(;;){
      let k=2*i+1;
      if(k>=n)break;
      if(k+1<n&&keys[k+1]<keys[k])k++;
      if(keys[k]>=key)break;
      keys[i]=keys[k];items[i]=items[k];i=k;
    }
    keys[i]=key;items[i]=item;
    return top;
  }
}

export interface Search {
  from:Pt;
  /** The way one leaves at first. */
  out?:Pt;
  goal:(x:number,y:number)=>boolean;
  /** Metres from every square to the nearest obstacle, and how many of them the way needs on both sides. */
  room:Float32Array;
  need:number;
  /** What every metre costs on ground that is better left alone. */
  tax?:(k:number)=>number;
  /** The way may not become longer than this. */
  most?:number;
}
/** The shortest way with few turns. It runs along the house or away from it, as paths are laid. */
export function findWay(F:Field,{from,out,goal,room,need,tax,most=Infinity}:Search):Pt[]|undefined{
  const {r}=F,i0=Math.ceil((r.x-from[0])/step)-1,i1=Math.floor((r.X-from[0])/step)+1,j0=Math.ceil((r.y-from[1])/step)-1,j1=Math.floor((r.Y-from[1])/step)+1,nx=i1-i0+1,ny=j1-j0+1;
  if(i0>0||j0>0||i1<0||j1<0)return;
  const cost=new Float32Array(nx*ny*4).fill(Infinity),came=new Int32Array(nx*ny*4).fill(-1),done=new Uint8Array(nx*ny*4),queue=new Queue(),start=(-j0*nx-i0)*4;
  const at=(state:number):Pt=>{const n=state>>2,i=n%nx;return [from[0]+(i+i0)*step,from[1]+((n-i)/nx+j0)*step];};
  steps.forEach(([dx,dy],d)=>{cost[start+d]=out?turn*(1-dx*out[0]-dy*out[1]):0;queue.push(cost[start+d],start+d);});
  while(queue.size){
    const s=queue.pop();
    if(done[s])continue;
    done[s]=1;
    if(goal(...at(s))){
      const line:Pt[]=[];
      for(let k=s;k>=0;k=came[k])line.push(at(k));
      return straighten(line.reverse());
    }
    if(cost[s]>most)return;
    const d=s&3,n=s>>2,i=n%nx,j=(n-i)/nx;
    for(let e=0;e<4;e++){
      const I=i+steps[e][0],J=j+steps[e][1];
      if((e^2)===d||I<0||J<0||I>=nx||J>=ny)continue;
      const X=from[0]+(I+i0)*step,Y=from[1]+(J+j0)*step,k=F.at(X,Y);
      // The last step may leave the plot, or end at the edge of what it leads to.
      if((k<0||room[k]<need)&&!goal(X,Y))continue;
      const t=(J*nx+I)*4+e,c=cost[s]+step*(k<0||!tax?1:tax(k))+(e===d?0:turn);
      if(c<cost[t]-1e-5){cost[t]=c;came[t]=s;queue.push(c,t);}
    }
  }
}
function straighten(line:readonly Pt[]):Pt[]{
  const clean=line.filter((p,i)=>!i||Math.hypot(p[0]-line[i-1][0],p[1]-line[i-1][1])>1e-6);
  return clean.filter((p,i)=>{
    const a=clean[i-1],b=clean[i+1];
    return !a||!b||Math.abs((p[0]-a[0])*(b[1]-p[1])-(p[1]-a[1])*(b[0]-p[0]))>1e-6;
  });
}
/** What a way covers: one rectangle for each of its legs. They meet in the corners. */
export function legs({line,w}:Way,ends=0):Rect[]{
  const h=w/2,last=line.length-2;
  return line.slice(1).map(([X,Y],i)=>{
    const [x,y]=line[i],a=i?h:ends,b=i<last?h:ends,upright=Math.abs(X-x)<1e-6;
    if(upright)return Y>y?rect(x-h,y-a,x+h,Y+b):rect(x-h,Y-b,x+h,y+a);
    return X>x?rect(x-a,y-h,X+b,y+h):rect(X-b,y-h,x+a,y+h);
  });
}
/** The free width along a way. */
export function widthOf(F:Field,room:Float32Array,line:readonly Pt[]){
  let least=Infinity;
  for(let i=1;i<line.length;i++){
    const [a,b]=[line[i-1],line[i]],n=Math.max(1,Math.round(Math.hypot(b[0]-a[0],b[1]-a[1])/.12));
    for(let q=i>1?0:Math.min(n,3);q<=n;q++){const k=F.at(a[0]+(b[0]-a[0])*q/n,a[1]+(b[1]-a[1])*q/n);if(k>=0)least=Math.min(least,room[k]);}
  }
  return 2*least;
}
