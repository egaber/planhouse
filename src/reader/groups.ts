import type { Pt } from '../house/model';
import { boundsOf } from '../house/geometry';
import { lengthOf,way,type Bar,type Spot } from './bars';

/** Bars that touch each other, directly or through others. */
export function groups(bars:readonly Bar[],slack:number):Bar[][]{
  const root=bars.map((_,i)=>i),find=(i:number):number=>{while(root[i]!==i)i=root[i]=root[root[i]];return i;};
  for(let i=0;i<bars.length;i++)for(let j=0;j<i;j++)if(find(i)!==find(j)&&touch(bars[i],bars[j],slack))root[find(i)]=find(j);
  const out=new Map<number,Bar[]>();
  bars.forEach((b,i)=>{const r=find(i);out.set(r,[...out.get(r)??[],b]);});
  return [...out.values()];
}
const less=(p:Spot,q:Spot):Spot=>[p[0]-q[0],p[1]-q[1]];
/** Distance from a point to the axis of a bar. */
export function offAxis(p:Spot,b:Bar){
  const u=way(b),l=lengthOf(b),d=less(p,b.a),s=Math.max(0,Math.min(l,d[0]*u[0]+d[1]*u[1]));
  return Math.hypot(d[0]-u[0]*s,d[1]-u[1]*s);
}
export function touch(b:Bar,o:Bar,slack:number){
  const near=(b.t+o.t)/2+slack;
  if(offAxis(b.a,o)<near||offAxis(b.b,o)<near||offAxis(o.a,b)<near||offAxis(o.b,b)<near)return true;
  const u=less(b.b,b.a),v=less(o.b,o.a),k=u[0]*v[1]-u[1]*v[0];
  if(Math.abs(k)<1e-6)return false;
  const d=less(o.a,b.a),s=(d[0]*v[1]-d[1]*v[0])/k,t=(d[0]*u[1]-d[1]*u[0])/k;
  return s>=0&&s<=1&&t>=0&&t<=1;
}
export const boxOf=(bars:readonly Bar[])=>boundsOf(bars.flatMap((b):Pt[]=>[b.a,b.b]));

/** Share of a polygon, in pixels, where a map at half size is on. */
export function filled(map:Uint8Array,hw:number,hh:number,poly:readonly Spot[],least=128){
  const b=boundsOf(poly as Pt[]),n=Math.max(3,Math.min(60,Math.round(Math.max(b.X-b.x,b.Y-b.y)/6)));
  let all=0,on=0;
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const x=b.x+(b.X-b.x)*(i+.5)/n,y=b.y+(b.Y-b.y)*(j+.5)/n;
    if(!within(poly,x,y))continue;
    all++;
    const X=x>>1,Y=y>>1;
    if(X>=0&&Y>=0&&X<hw&&Y<hh&&map[Y*hw+X]>=least)on++;
  }
  return all?on/all:0;
}
export function within(p:readonly Spot[],x:number,y:number){
  let odd=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++)if(p[i][1]>y!==p[j][1]>y&&x<(p[j][0]-p[i][0])*(y-p[i][1])/(p[j][1]-p[i][1])+p[i][0])odd=!odd;
  return odd;
}
