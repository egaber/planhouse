import type { Opening,Pt,Wall } from './model';

export interface Rect {x:number;y:number;X:number;Y:number}
export const rect=(x:number,y:number,X:number,Y:number):Rect=>({x,y,X,Y});
export const inRect=(r:Rect,x:number,y:number)=>x>=r.x&&x<=r.X&&y>=r.y&&y<=r.Y;
export const corners=(r:Rect):Pt[]=>[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]];
export const clamp=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
export const mm=(v:number)=>Math.round(v*1000)/1000;
export const cm=(v:number)=>Math.round(v*100)/100;
export const dist=(a:Pt,b:Pt)=>Math.hypot(b[0]-a[0],b[1]-a[1]);
export const mid=(a:Pt,b:Pt):Pt=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

export function boundsOf(points:Iterable<Pt>):Rect{
  const r=rect(Infinity,Infinity,-Infinity,-Infinity);
  for(const [x,y] of points){r.x=Math.min(r.x,x);r.y=Math.min(r.y,y);r.X=Math.max(r.X,x);r.Y=Math.max(r.Y,y);}
  return r;
}
/** Positive for a polygon that runs anticlockwise. */
export function signedArea(p:readonly Pt[]){
  let s=0;
  for(let i=0,j=p.length-1;i<p.length;j=i++)s+=p[j][0]*p[i][1]-p[i][0]*p[j][1];
  return s/2;
}
export const areaOf=(p:readonly Pt[])=>Math.abs(signedArea(p));
export function inside(p:readonly Pt[],x:number,y:number){
  let odd=false;
  for(let i=0,j=p.length-1;i<p.length;j=i++){
    const [a,b]=p[i],[c,d]=p[j];
    if(b>y!==d>y&&x<(c-a)*(y-b)/(d-b)+a)odd=!odd;
  }
  return odd;
}
export function toSegment([x,y]:Pt,[a,b]:Pt,[c,d]:Pt){
  const dx=c-a,dy=d-b,l=dx*dx+dy*dy,t=l?clamp(((x-a)*dx+(y-b)*dy)/l,0,1):0;
  return {t,distance:Math.hypot(x-a-t*dx,y-b-t*dy),point:[a+t*dx,b+t*dy] as Pt};
}
export const toOutline=(p:readonly Pt[],q:Pt)=>Math.min(...p.map((a,i)=>toSegment(q,a,p[(i+1)%p.length]).distance));
/** From a point in a direction to the outline. */
export const reach=(p:readonly Pt[],[x,y]:Pt,[u,v]:Pt)=>Math.min(...p.map(([a,b],i)=>{
  const [c,d]=p[(i+1)%p.length],k=u*(d-b)-v*(c-a),t=((a-x)*(d-b)-(b-y)*(c-a))/k,s=((a-x)*v-(b-y)*u)/k;
  return Math.abs(k)>1e-9&&t>1e-6&&s>=0&&s<=1?t:Infinity;
}));

/**
 * The point farthest from all walls, roughly: where a label, a lamp or a visitor goes. It works
 * for L-shaped rooms, whose centre of mass may lie in another room.
 */
export function heartOf(p:readonly Pt[]):{at:Pt;room:number}{
  const b=boundsOf(p);
  let step=Math.max(b.X-b.x,b.Y-b.y)/12,best:Pt=[(b.x+b.X)/2,(b.y+b.Y)/2],room=inside(p,...best)?toOutline(p,best):-1;
  let lo:Pt=[b.x,b.y],hi:Pt=[b.X,b.Y];
  for(let pass=0;pass<4;pass++){
    for(let x=lo[0];x<=hi[0]+1e-9;x+=step)for(let y=lo[1];y<=hi[1]+1e-9;y+=step){
      if(!inside(p,x,y))continue;
      const d=toOutline(p,[x,y]);
      if(d>room+1e-6){room=d;best=[x,y];}
    }
    lo=[best[0]-step,best[1]-step];hi=[best[0]+step,best[1]+step];step/=4;
  }
  return {at:best,room:Math.max(0,room)};
}

/** Push every edge outward by its own distance. Edges run anticlockwise, so outward is to their right. */
export function offsetPolygon(p:readonly Pt[],by:number|((edge:number)=>number)):Pt[]{
  const n=p.length,at=typeof by==='number'?()=>by:by,out:Pt[]=[];
  for(let i=0;i<n;i++){
    const a=p[(i+n-1)%n],b=p[i],c=p[(i+1)%n];
    const u=unit(a,b),v=unit(b,c),d=at((i+n-1)%n),e=at(i);
    // Lines through both shifted edges, n·q = k.
    const nu:Pt=[u[1],-u[0]],nv:Pt=[v[1],-v[0]],k=nu[0]*b[0]+nu[1]*b[1]+d,l=nv[0]*b[0]+nv[1]*b[1]+e;
    const det=nu[0]*nv[1]-nu[1]*nv[0];
    if(Math.abs(det)<1e-6)out.push([b[0]+nv[0]*Math.max(d,e),b[1]+nv[1]*Math.max(d,e)]);
    else out.push([(k*nv[1]-l*nu[1])/det,(nu[0]*l-nv[0]*k)/det]);
  }
  return out;
}
export function unit(a:Pt,b:Pt):Pt{
  const l=dist(a,b)||1;
  return [(b[0]-a[0])/l,(b[1]-a[1])/l];
}
/** Drop doubled points and points in the middle of a straight edge. */
export function tidy(p:readonly Pt[],eps=.002):Pt[]{
  let q=p.filter((a,i)=>dist(a,p[(i+p.length-1)%p.length])>eps);
  for(let pass=0;pass<3;pass++){
    const n=q.length;
    if(n<4)break;
    const next=q.filter((b,i)=>{
      const a=q[(i+n-1)%n],c=q[(i+1)%n],u=unit(a,b),v=unit(b,c);
      return Math.abs(u[0]*v[1]-u[1]*v[0])>1e-3||u[0]*v[0]+u[1]*v[1]<0;
    });
    if(next.length===n)break;
    q=next;
  }
  return q;
}

/**
 * A wall seen along its own axis: `x` runs from a to b, `y` to the left of that direction.
 * The origin is the foot of the world's origin on the wall's line, so that the measure along
 * parallel walls agrees and stone courses line up from one wall to the next.
 */
export interface Frame {deg:number;c:number;s:number;line:number;lo:number;hi:number}
export function frameOf({a,b}:Pick<Wall,'a'|'b'>):Frame{
  let [c,s]=unit(a,b);
  // Exactly square walls stay exact.
  if(Math.abs(s)<1e-7){c=Math.sign(c);s=0;}else if(Math.abs(c)<1e-7){s=Math.sign(s);c=0;}
  const line=-s*a[0]+c*a[1],lo=c*a[0]+s*a[1];
  return {deg:Math.atan2(s,c)*180/Math.PI,c,s,line,lo,hi:lo+dist(a,b)};
}
export const toLocal=(f:Frame,x:number,y:number):Pt=>[f.c*x+f.s*y,-f.s*x+f.c*y-f.line];
export const toWorld=(f:Frame,u:number,v:number):Pt=>[f.c*u-f.s*(v+f.line),f.s*u+f.c*(v+f.line)];
export const lengthOf=(w:Pick<Wall,'a'|'b'>)=>dist(w.a,w.b);
export const square=(w:Pick<Wall,'a'|'b'>)=>Math.abs(w.a[0]-w.b[0])<.0005||Math.abs(w.a[1]-w.b[1])<.0005;
export function wallQuad(w:Pick<Wall,'a'|'b'|'t'>,extra=0,from=0,to=lengthOf(w)):Pt[]{
  const [c,s]=unit(w.a,w.b),h=w.t/2+extra,p=(u:number,v:number):Pt=>[w.a[0]+c*u-s*v,w.a[1]+s*u+c*v];
  return [p(from,-h),p(to,-h),p(to,h),p(from,h)];
}
export const openingCentre=(w:Wall,o:Opening):Pt=>{
  const [c,s]=unit(w.a,w.b),u=o.at+o.w/2;
  return [w.a[0]+c*u,w.a[1]+s*u];
};
/** Left-hand normal of a→b. */
export function normalOf(w:Pick<Wall,'a'|'b'>):Pt{const [c,s]=unit(w.a,w.b);return [-s,c];}

/** Solid stretches of a wall between its openings, along a→b. */
export function solidSpans(w:Wall):[number,number][]{
  const out:[number,number][]=[];
  let at=0;
  for(const o of [...w.openings].sort((p,q)=>p.at-q.at)){
    if(o.at-at>.0005)out.push([at,o.at]);
    at=Math.max(at,o.at+o.w);
  }
  const end=lengthOf(w);
  if(end-at>.0005)out.push([at,end]);
  return out;
}

export function rotate([x,y]:Pt,deg:number,[ox,oy]:Pt=[0,0]):Pt{
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [ox+c*(x-ox)-s*(y-oy),oy+s*(x-ox)+c*(y-oy)];
}
