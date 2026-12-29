import type { Flight,Pt } from './model';
import { boundsOf,clamp,inside,signedArea,unit,type Rect } from './geometry';

/** x, y and the height above the lower floor. */
export type Point3=[number,number,number];
export interface Tread {
  /** Outline, anticlockwise. */
  poly:Pt[];
  box:Rect;
  h:number;
  /** Walking direction, or the direction of arrival at a turn. */
  v:Pt;
  turn?:'landing'|'winder';
  /** Edge with the riser. A surface that continues the one before it has none. */
  front?:[Pt,Pt];
}
export interface Stair {
  id:string;
  w:number;
  /** Floor to floor, and one riser of it. */
  total:number;
  step:number;
  path:readonly Pt[];
  treads:Tread[];
  /** Lines along the feet of the risers, just outside both edges. A riser between two levels is a doubled point. */
  sides:{left:Point3[];right:Point3[]};
  /** What has to stay open in the floor above. */
  holes:Pt[][];
  /** Where the flight leaves the lower floor and reaches the upper one. */
  foot:[Pt,Pt];
  head:[Pt,Pt];
}

const headroom=2.10,slab=.24,corner=35*Math.PI/180;
const add=(p:Pt,v:Pt,k:number):Pt=>[p[0]+v[0]*k,p[1]+v[1]*k];
const left=(v:Pt):Pt=>[-v[1],v[0]];
const ccw=(p:Pt[])=>signedArea(p)<0?p.reverse():p;
const turnOf=(u:Pt,v:Pt)=>Math.atan2(u[0]*v[1]-u[1]*v[0],u[0]*v[0]+u[1]*v[1]);

interface Leg {points:Pt[];length:number;count:number;before:number;after:number}
interface Edge {points:Pt[];lengths:number[]}

/** Parallel to a gently bending line, with the ends square to it. */
function beside(points:readonly Pt[],by:number):Pt[]{
  return points.map((p,i)=>{
    const u=i?unit(points[i-1],p):unit(p,points[i+1]),v=i<points.length-1?unit(p,points[i+1]):u;
    const m=left(unit([0,0],[u[0]+v[0],u[1]+v[1]])),k=by/Math.max(.35,m[0]*-u[1]+m[1]*u[0]);
    return add(p,m,k);
  });
}
function edgeOf(leg:Leg,by:number):Edge{
  const lengths=[0];
  for(let i=1;i<leg.points.length;i++)lengths.push(lengths[i-1]+Math.hypot(leg.points[i][0]-leg.points[i-1][0],leg.points[i][1]-leg.points[i-1][1]));
  return {points:beside(leg.points,by),lengths};
}
function along({points,lengths}:Edge,s:number):Pt{
  let i=1;
  while(i<lengths.length-1&&lengths[i]<s)i++;
  const t=clamp((s-lengths[i-1])/(lengths[i]-lengths[i-1]||1),0,1),a=points[i-1],b=points[i];
  return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
}
const between=({points,lengths}:Edge,a:number,b:number)=>points.filter((_,i)=>lengths[i]>a+1e-6&&lengths[i]<b-1e-6);

/** Cut the path into straight or gently curved legs that meet at the sharp corners. */
function legsOf(path:readonly Pt[],w:number){
  const legs:Leg[]=[],corners:{at:Pt;turn:number}[]=[];
  let points:Pt[]=[path[0]];
  for(let i=1;i<path.length;i++){
    points.push(path[i]);
    const turn=i<path.length-1?turnOf(unit(path[i-1],path[i]),unit(path[i],path[i+1])):Infinity;
    if(Math.abs(turn)<corner)continue;
    legs.push({points,length:0,count:0,before:0,after:0});
    if(i<path.length-1)corners.push({at:path[i],turn});
    points=[path[i]];
  }
  legs.forEach((leg,i)=>{
    const trim=(k:number)=>corners[k]?w/2*Math.tan(Math.min(Math.abs(corners[k].turn),2)/2):0;
    const full=leg.points.slice(1).reduce((s,p,j)=>s+Math.hypot(p[0]-leg.points[j][0],p[1]-leg.points[j][1]),0);
    let a=trim(i-1),b=trim(i);
    if(a+b>full){const k=full/(a+b);a*=k;b*=k;}
    leg.before=a;leg.after=b;
    const p=leg.points,n=p.length;
    if(a)p[0]=add(p[0],unit(p[0],p[1]),a);
    if(b)p[n-1]=add(p[n-1],unit(p[n-1],p[n-2]),b);
    leg.length=Math.max(0,full-a-b);
  });
  return {legs,corners};
}

const cache=new WeakMap<Flight,{total:number;stair:Stair}>();
export function stairOf(f:Flight,total:number):Stair{
  const known=cache.get(f);
  if(known?.total===total)return known.stair;
  const stair=build(f,total);
  cache.set(f,{total,stair});
  return stair;
}
function build(f:Flight,total:number):Stair{
  const {w}=f,{legs,corners}=legsOf(f.path,w);
  // A short piece between two turns only widens the landing, which stays level.
  const walked=legs.map(l=>l.length>.18?l.length:0),merged=corners.map((_,i)=>!f.winders&&i>0&&!walked[i]);
  const length=legs.reduce((s,l)=>s+l.length,0),turns=merged.reduce((s,flat)=>s+(flat?0:f.winders?2:1),0);
  // Take the number of risers that walks best in the length drawn.
  let n=Math.max(2,Math.round(total/.172)),worst=Infinity;
  for(let k=Math.max(2,Math.ceil(total/.192));k<=Math.max(2,Math.floor(total/.15));k++){
    const treads=k-1-turns,going=treads>0?length/treads:0,off=Math.abs(2*total/k+going-.63)+(total/k>.182?.04:0);
    if(treads>=0&&off<worst){worst=off;n=k;}
  }
  const step=total/n,treads:Tread[]=[],sides={left:[] as Point3[],right:[] as Point3[]};
  // Share the treads out by length.
  const sum=walked.reduce((a,b)=>a+b,0)||1;
  let used=0,run=0;
  const spread=Math.max(0,n-1-turns);
  legs.forEach((l,i)=>{run+=walked[i];l.count=Math.round(run/sum*spread)-used;used+=l.count;});
  // Where the inner rail turns: both runs meet in one post.
  const inner=(k:number,side:'left'|'right'):Pt|undefined=>{
    const c=corners[k],inward=c?.turn>0?'left':'right';
    if(!c||side!==inward)return;
    const [a,b]=[legs[k],legs[k+1]],N=left(unit(a.points.at(-2)!,a.points.at(-1)!)),M=left(unit(b.points[0],b.points[1]));
    return add(c.at,unit([0,0],[N[0]+M[0],N[1]+M[1]]),(c.turn>0?1:-1)*(w/2+.02)/Math.max(.2,Math.cos(c.turn/2)));
  };
  let level=0;
  const put=(poly:Pt[],v:Pt,front:[Pt,Pt]|undefined,turn?:Tread['turn'])=>{
    if(front)level++;
    const p=ccw(poly);
    treads.push({poly:p,box:boundsOf(p),h:step*level,v,turn,front});
  };
  const mark=(side:'left'|'right',[x,y]:Pt,h:number)=>{
    const line=sides[side],last=line.at(-1);
    if(last&&Math.abs(last[0]-x)+Math.abs(last[1]-y)+Math.abs(last[2]-h)<1e-6)return;
    line.push([x,y,h]);
  };
  legs.forEach((leg,i)=>{
    const L=edgeOf(leg,w/2),R=edgeOf(leg,-w/2),outL=edgeOf(leg,w/2+.02),outR=edgeOf(leg,-w/2-.02);
    const start=step*level;
    for(let j=0;j<leg.count;j++){
      const a=leg.length*j/leg.count,b=leg.length*(j+1)/leg.count,p=along(L,a),q=along(R,a);
      const poly=[q,...between(R,a,b),along(R,b),along(L,b),...between(L,a,b).reverse(),p];
      // Up the flight is square to the front edge.
      put(poly,unit([q[1],p[0]],[p[1],q[0]]),[q,p]);
    }
    const flat=!leg.count&&leg.length>.001;
    if(flat)put([along(R,0),along(R,leg.length),along(L,leg.length),along(L,0)],unit(leg.points[0],leg.points.at(-1)!),
      treads.length?undefined:[along(R,0),along(L,0)],'landing');
    for(const [side,edge] of [['left',outL],['right',outR]] as const){
      const at=(s:number)=>start+(leg.count?step*leg.count*Math.min(1,s/leg.length):0),last=edge.points.length-1;
      edge.points.forEach((p,k)=>mark(side,k===0&&inner(i-1,side)||k===last&&inner(i,side)||p,at(edge.lengths[k])));
    }
    const c=corners[i];
    if(!c)return;
    const next=legs[i+1],u=unit(leg.points.at(-2)!,leg.points.at(-1)!),v=unit(next.points[0],next.points[1]);
    const inward=c.turn>0?1:-1,N=left(u),M=left(v),hw=w/2;
    const ends=(half:number)=>{
      const from=leg.points.at(-1)!,to=next.points[0];
      const a=add(from,N,-inward*half),b=add(to,M,-inward*half),inner=add(from,N,inward*half);
      const mitre=unit([0,0],[N[0]+M[0],N[1]+M[1]]),far=Math.min(half/Math.max(.2,Math.cos(c.turn/2)),half*1.7);
      return {a,b,inner,other:add(to,M,inward*half),outer:add(c.at,mitre,-inward*far)};
    };
    const e=ends(hw),o=ends(hw+.02),outside=inward>0?'right':'left',inside=inward>0?'left':'right';
    const low=step*level;
    if(f.winders){
      put([e.inner,e.a,e.outer],u,[e.inner,e.a],'winder');
      put([e.inner,e.outer,e.b],v,[e.inner,e.outer],'winder');
      mark(outside,o.outer,low+step);mark(outside,o.b,low+2*step);
    }else{
      const poly=Math.hypot(e.inner[0]-e.other[0],e.inner[1]-e.other[1])>.002?[e.inner,e.a,e.outer,e.b,e.other]:[e.inner,e.a,e.outer,e.b];
      put(poly,u,merged[i]?undefined:[e.inner,e.a],'landing');
      for(const p of [o.a,o.outer,o.b])mark(outside,p,step*level);
    }
    mark(inside,inner(i,inside)!,step*level);
  });
  // The last riser leads onto the floor above.
  for(const side of ['left','right'] as const){const p=sides[side].at(-1)!;mark(side,[p[0],p[1]],total);}
  const first=edgeOf(legs[0],w/2).points[0],other=edgeOf(legs[0],-w/2).points[0];
  const end=legs.at(-1)!,topL=edgeOf(end,w/2).points.at(-1)!,topR=edgeOf(end,-w/2).points.at(-1)!;
  return {id:f.id,w,total,step,path:f.path,treads,sides,holes:holesOf(treads,corners,legs,total),foot:[other,first],head:[topR,topL]};
}
function holesOf(treads:Tread[],corners:{turn:number}[],legs:Leg[],total:number):Pt[][]{
  // Flights that run back beside each other share one open well.
  for(let i=1;i<corners.length;i++)if(Math.abs(corners[i-1].turn+corners[i].turn)>2.4&&legs[i].length<.75)
    return [hull(treads.flatMap(t=>t.poly))];
  return treads.filter(t=>t.h+headroom>total-slab).map(t=>t.poly);
}
export function hull(points:readonly Pt[]):Pt[]{
  const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]),out:Pt[]=[];
  const half=(list:readonly Pt[])=>{
    const start=out.length;
    for(const q of list){
      while(out.length>=start+2){
        const a=out[out.length-2],b=out[out.length-1];
        if((b[0]-a[0])*(q[1]-a[1])-(b[1]-a[1])*(q[0]-a[0])>1e-9)break;
        out.pop();
      }
      out.push(q);
    }
    out.pop();
  };
  half(p);half(p.reverse());
  return out;
}

export const onTread=(t:Tread,x:number,y:number)=>x>=t.box.x-1e-6&&x<=t.box.X+1e-6&&y>=t.box.y-1e-6&&y<=t.box.Y+1e-6&&inside(t.poly,x,y);
/** Underside of the closed flight at a tread. */
export const soffit=(s:Stair,t:Tread)=>Math.max(0,t.h-s.step-.14);

export interface Rail {line:Point3[];side:1|-1}
/** The stretches of both edges that no wall protects. `walled` answers for a point beside the flight and its height. */
export function openSides(s:Stair,walled:(x:number,y:number,h:number)=>boolean):Rail[]{
  const rails:Rail[]=[];
  for(const [key,side] of [['left',1],['right',-1]] as const){
    let line:Point3[]=[];
    const close=()=>{
      const length=line.reduce((sum,p,i)=>i?sum+Math.hypot(p[0]-line[i-1][0],p[1]-line[i-1][1]):0,0);
      if(line.length>1&&length>.3)rails.push({line:thin(line),side});
      line=[];
    };
    const points=s.sides[key];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
      if(length<1e-6){if(line.length)line.push(b);continue;}
      const n=Math.max(1,Math.ceil(length/.08));
      for(let j=0;j<n;j++){
        const at=(t:number):Point3=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t,a[2]+(b[2]-a[2])*t],m=at((j+.5)/n);
        if(walled(...m)){close();continue;}
        if(!line.length)line.push(at(j/n));
        line.push(at((j+1)/n));
      }
    }
    close();
  }
  return rails;
}
/** Drop points in the middle of a straight pitch. */
function thin(line:Point3[]){
  return line.filter((p,i)=>{
    const a=line[i-1],b=line[i+1];
    if(!a||!b)return true;
    const u=Math.hypot(p[0]-a[0],p[1]-a[1]),v=Math.hypot(b[0]-p[0],b[1]-p[1]);
    if(u<1e-6||v<1e-6)return true;
    return Math.abs((p[0]-a[0])/u-(b[0]-p[0])/v)+Math.abs((p[1]-a[1])/u-(b[1]-p[1])/v)+Math.abs((p[2]-a[2])/u-(b[2]-p[2])/v)>1e-4;
  });
}
