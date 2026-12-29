import type { Pt,Room,Wall } from '../house/model';
import { areaOf,dist,frameOf,inside,offsetPolygon,signedArea,tidy,toLocal,unit,wallQuad } from '../house/geometry';
import { layAreas,loops,outline,totalArea,trapArea,type Area,type Trap } from '../house/regions';
import { within } from '../house/shell';

export const sum=<T>(list:readonly T[],value:(v:T)=>number)=>list.reduce((n,v)=>n+value(v),0);

type Poly=readonly Pt[];
/** Part of a floor: outlines laid over one another, of which the last one counts. */
export type Region=readonly Area<1>[];
export const cover=(polys:readonly Poly[]):Region=>polys.map(poly=>({poly,tag:1}));
/** Without what other regions cover, which have no holes themselves. */
export const minus=(r:Region,...others:readonly Region[]):Region=>[...r,...others.flat().map(({poly})=>({poly,tag:null}))];
const laid=new WeakMap<Region,Trap<1>[]>();
function lay(r:Region){
  const known=laid.get(r)??layAreas(r);
  laid.set(r,known);
  return known;
}
export const area=(r:Region)=>totalArea(lay(r));
export const holds=(r:Region,[x,y]:Pt)=>r.findLast(({poly})=>inside(poly,x,y))?.tag===1;

/** Closed outlines. Gaps that a drawing leaves between two walls are no courtyards. */
const rings=(r:Region)=>loops(outline(lay(r))).filter(p=>areaOf(p)>.5).map(p=>tidy(p,.006));
export interface Rim {a:Pt;b:Pt;length:number;/** Away from the region. */out:Pt}
export const rims=(r:Region):Rim[]=>rings(r).flatMap(p=>p.map((a,i)=>{
  const b=p[(i+1)%p.length],u=unit(a,b);
  return {a,b,length:dist(a,b),out:[u[1],-u[0]] as Pt};
}));
export const around=(r:Region)=>sum(rims(r),e=>e.length);
/** Wider by the same measure on every side, with its courtyards filled in. */
export const grown=(r:Region,by:number)=>cover(rings(r).filter(p=>signedArea(p)>0).map(p=>offsetPolygon(p,by)));
/** What lies beyond another region. A ledge where a thinner wall stands on a thicker one does not count. */
export const beyond=(r:Region,other:Region):Region=>area(minus(r,grown(other,.35)))>.4?minus(r,other):[];

export interface Joint {ends:readonly (readonly [Wall,0|1])[];polys:Pt[][]}
/** Walls are drawn along their axes. Where two of them end in a corner, this is what is still missing outside. */
export function joints(walls:readonly Wall[]):Joint[]{
  const ends=walls.flatMap(w=>[{w,k:0 as const,p:w.a,u:unit(w.a,w.b)},{w,k:1 as const,p:w.b,u:unit(w.b,w.a)}]),out:Joint[]=[];
  const strip=([x,y]:Pt,[X,Y]:Pt,h:number):Pt[]=>{const [c,s]=unit([x,y],[X,Y]);return [[x+s*h,y-c*h],[X+s*h,Y-c*h],[X-s*h,Y+c*h],[x-s*h,y+c*h]];};
  ends.forEach((e,i)=>{
    for(const g of ends.slice(i+1)){
      const h=e.w.t/2,j=g.w.t/2,det=e.u[0]*g.u[1]-e.u[1]*g.u[0];
      if(g.w===e.w||dist(e.p,g.p)>cornerReach(e.w,g.w)||Math.abs(det)<.12)continue;
      const cross=(p:Pt,q:Pt):Pt=>{const s=((q[0]-p[0])*g.u[1]-(q[1]-p[1])*g.u[0])/det;return [p[0]+e.u[0]*s,p[1]+e.u[1]*s];};
      const at=cross(e.p,g.p),polys=[strip(at,e.p,h),strip(at,g.p,j)];
      for(const side of [1,-1]){
        const a:Pt=[at[0]-side*e.u[1]*h,at[1]+side*e.u[0]*h],b:Pt=[at[0]+side*g.u[1]*j,at[1]-side*g.u[0]*j],tip=cross(a,b);
        if(dist(at,tip)<4*Math.max(h,j))polys.push([at,a,tip,b]);
      }
      out.push({ends:[[e.w,e.k],[g.w,g.k]],polys});
    }
  });
  return out;
}
const cornerReach=(a:Wall,b:Wall)=>Math.max(a.t,b.t)/2+.06;
/** The part of a wall between the faces of the walls it runs into. */
export function clearRun(w:Wall,walls:readonly Wall[]):[number,number]{
  const f=frameOf(w),trim=([x,y]:Pt,dir:1|-1)=>Math.max(0,...walls.map(o=>{
    if(o===w||o.kind!=='wall')return 0;
    const g=frameOf(o),[u,v]=toLocal(g,x,y),slope=dir*(g.c*f.s-g.s*f.c),m=cornerReach(w,o);
    if(Math.abs(slope)<.2||Math.abs(v)>o.t/2+.03||u<g.lo+m||u>g.hi-m)return 0;
    return (Math.sign(slope)*o.t/2-v)/slope;
  }));
  const lo=trim(w.a,1),hi=f.hi-f.lo-trim(w.b,-1);
  return hi>lo?[lo,hi]:[0,f.hi-f.lo];
}

/** A stretch of a wall that a room looks at: side 1 is left of a→b, -1 right of it and 0 the end of a wall. */
export interface Touch {room:Room;wall:Wall;side:1|-1|0;lo:number;hi:number}
/** Follow the edges of every room along its walls. An edge without a wall is open to the space next to it. */
export function touches(rooms:readonly Room[],walls:readonly Wall[]):Touch[]{
  const frames=walls.map(wall=>({wall,f:frameOf(wall)})),out:Touch[]=[];
  for(const room of rooms)room.poly.forEach((p,i)=>{
    const q=room.poly[(i+1)%room.poly.length],l=dist(p,q),[dx,dy]=unit(p,q);
    if(l<.01)return;
    const near:{gap:number;a:number;b:number;touch:(a:number,b:number)=>Touch}[]=[];
    for(const {wall,f} of frames){
      const along=dx*f.c+dy*f.s,up=dy*f.c-dx*f.s,[u,v]=toLocal(f,...p),h=wall.t/2;
      let gap=Infinity,a=0,b=0,touch:(a:number,b:number)=>Touch;
      if(Math.abs(along)>.999){
        const side=along>0?1:-1,at=u-f.lo;
        gap=Math.abs(v+up*l/2-side*h);a=side*(side>0?f.lo-u:f.hi-u);b=side*(side>0?f.hi-u:f.lo-u);
        touch=(m,n)=>({room,wall,side,lo:side>0?at+m:at-n,hi:side>0?at+n:at-m});
      }else if(Math.abs(up)>.999){
        const start=up>0;
        // A face goes before the end of a wall that stops at it.
        gap=Math.abs(u+along*l/2-(start?f.lo:f.hi))+.015;a=start?-h-v:v-h;b=start?h-v:v+h;
        touch=(m,n)=>({room,wall,side:0,lo:0,hi:n-m});
      }else continue;
      if(gap<.06&&Math.min(l,b)-Math.max(0,a)>.005)near.push({gap,a:Math.max(0,a),b:Math.min(l,b),touch});
    }
    let free:[number,number][]=[[0,l]];
    for(const n of near.sort((m,n)=>m.gap-n.gap)){
      for(const [a,b] of free){const lo=Math.max(a,n.a),hi=Math.min(b,n.b);if(hi-lo>.002)out.push(n.touch(lo,hi));}
      free=without(free,n.a,n.b,.002);
    }
  });
  // The outline of a room says nothing about what stands free in the middle of it, such as the shaft of a lift.
  for(const {wall,f} of frames)for(const side of [1,-1] as const){
    let free:[number,number][]=[[0,f.hi-f.lo]];
    for(const t of out)if(t.wall===wall&&t.side===side)free=without(free,t.lo-.06,t.hi+.06,.1);
    for(const room of byArea(rooms).reverse())for(const [a,b] of within(room.poly,f,side*(wall.t/2+.02),f.lo,f.hi)){
      for(const [m,n] of free){const lo=Math.max(m,a-f.lo),hi=Math.min(n,b-f.lo);if(hi-lo>.1)out.push({room,wall,side,lo,hi});}
      free=without(free,a-f.lo,b-f.lo,.1);
    }
  }
  return out;
}
const without=(list:readonly [number,number][],lo:number,hi:number,least:number)=>
  list.flatMap(([a,b]):[number,number][]=>hi<=a||lo>=b?[[a,b]]:[[a,lo],[hi,b]]).filter(([a,b])=>b-a>least);
/** The largest first. */
const byArea=(rooms:readonly Room[])=>[...rooms].sort((a,b)=>areaOf(b.poly)-areaOf(a.poly));
/** Clear floor of every room, without walls and rooms that stand inside it and without holes in the floor. */
export function clearFloors(rooms:readonly Room[],walls:readonly Wall[],holes:readonly Poly[]){
  const areas=new Map<Room,number>(rooms.map(r=>[r,0]));
  for(const t of layAreas<Room>([...byArea(rooms).map(r=>({poly:r.poly,tag:r})),...walls.map(w=>({poly:wallQuad(w),tag:null})),...holes.map(poly=>({poly,tag:null}))]))
    areas.set(t.tag,areas.get(t.tag)!+trapArea(t));
  return areas;
}
export interface Stretch {lo:number;hi:number;room?:Room}
/** The rooms along one side of a wall, from end to end. Where a partition meets it, its neighbours share the spot. */
export function along(list:readonly Touch[],length:number):Stretch[]{
  const out:Stretch[]=[];
  let mark=0;
  for(const {lo,hi,room} of [...list].sort((a,b)=>a.lo-b.lo)){
    const last=out.at(-1);
    let from=lo;
    if(lo-mark>.6)out.push({lo:mark,hi:lo});
    else if(last){from=(last.hi+lo)/2;last.hi=from;}
    else from=0;
    out.push({lo:from,hi,room});mark=hi;
  }
  if(length-mark>.6||!out.length)out.push({lo:mark,hi:length});else out[out.length-1].hi=length;
  return out;
}
