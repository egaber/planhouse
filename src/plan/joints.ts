import { newId,type Opening,type Pt,type Wall } from '../house/model';
import { dist,lengthOf,mm,normalOf,toSegment,unit } from '../house/geometry';
import { hull } from '../house/stairs';

/** How walls touch each other, and how the rest of a plan gives way when some of them move. */
export type End='a'|'b';
export const bothEnds=['a','b'] as const;
export const far=(e:End):End=>e==='a'?'b':'a';
/** Ends that were drawn or read a little short still belong to the wall beside them. */
export const slack=.035;
/** Sine of the smallest angle at which two walls form a corner. Below it one is the continuation of the other. */
const bend=.17;

export type Axis=Pick<Wall,'a'|'b'>;
export const cross=(u:Pt,v:Pt)=>u[0]*v[1]-u[1]*v[0];
export const dot=(u:Pt,v:Pt)=>u[0]*v[0]+u[1]*v[1];
export const less=(p:Pt,q:Pt):Pt=>[p[0]-q[0],p[1]-q[1]];
export const go=(p:Pt,u:Pt,k=1):Pt=>[p[0]+u[0]*k,p[1]+u[1]*k];
export const dirOf=(w:Axis)=>unit(w.a,w.b);
export const sameWay=(v:Axis,w:Axis)=>Math.abs(cross(dirOf(v),dirOf(w)))<bend;
/** Metres from the middle of a wall, positive to the left of its direction. */
export const offLine=(p:Pt,w:Axis)=>dot(less(p,w.a),normalOf(w));

export const holds=(w:Wall,p:Pt,extra=slack)=>toSegment(p,w.a,w.b).distance<=w.t/2+extra;
/** The walls that an end of this one runs into. */
export const holders=(walls:readonly Wall[],w:Wall,e:End)=>walls.filter(v=>v.id!==w.id&&holds(v,w[e]));
/** Ends of other walls at the same corner. */
export function meeting(walls:readonly Wall[],w:Wall,e:End):{wall:Wall;end:End}[]{
  return walls.flatMap(v=>v.id===w.id?[]:bothEnds.filter(f=>dist(v[f],w[e])<=(v.t+w.t)/2+slack).map(end=>({wall:v,end})));
}

/** The outer corner between the ends of two walls, up to the mitre. */
export function cornerFill(w:Wall,e:End,v:Wall,f:End):Pt[]|undefined{
  const p=w[e],q=v[f];
  if(dist(p,q)>(w.t+v.t)/2+slack)return;
  const u=unit(p,w[far(e)]),r=unit(q,v[far(f)]),s=cross(u,r);
  if(Math.abs(s)<.02)return;
  // Both normals point away from the other wall.
  const side=s>0?-1:1,n:Pt=[-u[1]*side,u[0]*side],m:Pt=[r[1]*side,-r[0]*side];
  const det=cross(n,m),k=dot(n,p)+w.t/2,l=dot(m,q)+v.t/2,tip:Pt=[(k*m[1]-l*n[1])/det,(n[0]*l-m[0]*k)/det];
  const limit=2.2*Math.max(w.t,v.t),long=dist(p,tip);
  return hull([go(p,n,w.t/2),go(p,n,-w.t/2),go(q,m,v.t/2),go(q,m,-v.t/2),long>limit?go(p,unit(p,tip),limit):tip]);
}
export function cornerFills(walls:readonly Wall[]):Pt[][]{
  const out:Pt[][]=[];
  walls.forEach((w,i)=>{
    for(const v of walls.slice(i+1))for(const e of bothEnds)for(const f of bothEnds){const p=cornerFill(w,e,v,f);if(p)out.push(p);}
  });
  return out;
}

/** The part of a wall between the bodies of the walls at its ends: where openings can go. */
export function clearSpan(walls:readonly Wall[],w:Wall):[number,number]{
  const l=lengthOf(w),u=dirOf(w);
  const reach=(e:End,sign:1|-1)=>Math.max(0,...holders(walls,w,e).filter(v=>!sameWay(v,w)).map(v=>{
    const s=dot(u,normalOf(v))*sign,into=offLine(w[e],v)*Math.sign(s);
    return (v.t/2-into)/Math.abs(s)+w.t/2*Math.abs(dot(u,dirOf(v))/s);
  }));
  return [Math.min(reach('a',1),l/2),Math.max(l-reach('b',-1),l/2)];
}

/** Openings pushed apart as little as possible, between two points of their wall. Undefined if they do not all fit. */
export function settle(openings:readonly Opening[],lo:number,hi:number):readonly Opening[]|undefined{
  const order=[...openings].sort((p,q)=>p.at-q.at),at=order.map(o=>o.at);
  let mark=lo;
  order.forEach((o,i)=>{at[i]=Math.max(at[i],mark);mark=at[i]+o.w;});
  mark=hi;
  for(let i=order.length-1;i>=0;i--){at[i]=Math.min(at[i],mark-order[i].w);mark=at[i];}
  if(order.length&&at[0]<lo-1e-6)return;
  const place=new Map(order.map((o,i)=>[o.id,mm(at[i])]));
  return openings.every(o=>Math.abs(place.get(o.id)!-o.at)<.0005)?openings:openings.map(o=>({...o,at:place.get(o.id)!}));
}

export const round=([x,y]:Pt):Pt=>[mm(x),mm(y)];
const same=(p:Pt,q:Pt)=>dist(p,q)<1e-6;
/** The new place of a wall. An end that is named was put there by hand and does not look for its old joint. */
export type Place=Axis&{loose?:End};
/**
 * Puts some walls in a new place. Walls that touch them get longer or shorter along their own line, so
 * that every joint stays closed, and openings stay where they are. Undefined if something no longer fits.
 */
export function reshape(walls:readonly Wall[],moved:ReadonlyMap<string,Place>):Wall[]|undefined{
  const axis=(w:Wall):Axis=>moved.get(w.id)??w,next=new Map<string,{a:Pt;b:Pt}>();
  for(const w of walls)next.set(w.id,{a:axis(w).a,b:axis(w).b});
  const runs:{wall:Wall;end:End;by:Wall}[]=[],wanted:{host:Wall;at:Pt;was:Pt}[]=[];
  for(const w of walls)for(const e of bothEnds){
    const mine=moved.has(w.id),touching=holders(walls,w,e);
    if(!touching.length)continue;
    const base=axis(w),u=dirOf(base),others=touching.filter(v=>moved.has(v.id)!==mine);
    let guide:Wall|undefined,best=bend;
    for(const v of others){
      const s=Math.abs(cross(u,dirOf(axis(v))));
      if(s>best){best=s;guide=v;}
      else if(s<=bend&&!mine)runs.push({wall:w,end:e,by:v});
    }
    if(!guide||moved.get(w.id)?.loose===e)continue;
    // Another wall that stays keeps the end of this one closed.
    if(!mine&&touching.some(x=>!moved.has(x.id)&&(!sameWay(x,w)||bothEnds.some(f=>dist(x[f],w[e])<=slack+.01))))continue;
    const line=axis(guide),p=go(base[e],u,(offLine(w[e],guide)-offLine(base[e],line))/dot(u,normalOf(line)));
    next.get(w.id)![e]=p;
    wanted.push({host:guide,at:p,was:w[e]});
  }
  // An end that slid past the end of the wall that holds it takes that wall along.
  for(const {host,at,was} of wanted){
    const n=next.get(host.id)!,u=dirOf(axis(host)),l=dot(less(n.b,n.a),u),k=dot(less(at,n.a),u);
    const before=dot(less(was,host.a),dirOf(host)),low=k-Math.min(0,before),high=k-l-Math.max(0,before-lengthOf(host));
    if(low<0)n.a=go(n.a,u,low);else if(high>0)n.b=go(n.b,u,high);
  }
  const links=runs.flatMap(r=>bridge(walls,next,r));
  const out:Wall[]=[];
  for(const w of walls){
    const n=next.get(w.id)!,base=axis(w),u=dirOf(base),a=same(n.a,w.a)?w.a:round(n.a),b=same(n.b,w.b)?w.b:round(n.b);
    if(a===w.a&&b===w.b){out.push(w);continue;}
    const length=dot(less(b,a),u);
    if(length<.02){if(length<-.02||w.openings.length)return;continue;}
    // Where only the start of a wall was moved, openings keep their distance from the end.
    const from=same(base.b,w.b)&&!same(base.a,w.a)?dist(base.a,base.b)-lengthOf(w):0,shift=from-dot(less(a,base.a),u);
    out.push({...w,a,b,openings:Math.abs(shift)<.0005?w.openings:w.openings.map(o=>({...o,at:mm(o.at+shift)}))});
  }
  for(const l of links)out.push({id:newId('w'),a:round(l.a),b:round(l.b),t:l.like.t,...(l.like.h!==undefined?{h:l.like.h}:{}),kind:l.like.kind,openings:[]});
  return closed(walls,out,moved)?refit(walls,out):undefined;
}
/** Does everything that touched a wall before still touch one? */
function closed(before:readonly Wall[],walls:readonly Wall[],moved:ReadonlyMap<string,Place>){
  const old=new Map(before.map(w=>[w.id,w])),now=new Map(walls.map(w=>[w.id,w]));
  return walls.every(w=>{
    const was=old.get(w.id);
    return !was||bothEnds.every(e=>{
      if(moved.get(w.id)?.loose===e)return true;
      const held=holders(before,was,e);
      return was===w&&held.every(v=>now.get(v.id)===v)||!held.length||holders(walls,w,e).length>0;
    });
  });
}
/** Openings slide out of the way of the walls at the corners. Undefined if one of them has no room left. */
export function refit(before:readonly Wall[],walls:readonly Wall[]):Wall[]|undefined{
  const out=[...walls];
  for(let i=0;i<out.length;i++){
    const w=out[i],old=before.find(v=>v.id===w.id);
    if(!w.openings.length||!old)continue;
    // An opening that already sat a little too close to the corner may stay so.
    const was=clearSpan(before,old),is=clearSpan(walls,w),first=Math.min(...old.openings.map(o=>o.at)),last=Math.max(...old.openings.map(o=>o.at+o.w));
    const openings=settle(w.openings,Math.max(0,is[0]+Math.min(0,first-was[0])),Math.min(lengthOf(w),is[1]+Math.max(0,last-was[1])));
    if(!openings)return;
    if(openings!==w.openings)out[i]={...w,openings};
  }
  return out;
}
/** Two walls in one line, of which one has moved: draw the other after it, or join them with a short wall. */
function bridge(walls:readonly Wall[],next:ReadonlyMap<string,{a:Pt;b:Pt}>,{wall:w,end:e,by:v}:{wall:Wall;end:End;by:Wall}):{a:Pt;b:Pt;like:Wall}[]{
  const f=bothEnds.find(q=>dist(v[q],w[e])<=(v.t+w.t)/2+slack);
  if(!f)return [];
  const n=next.get(w.id)!,p=n[e],q=next.get(v.id)![f],u=dirOf(w),out=e==='a'?-1:1;
  const holdsBoth=walls.some(x=>x.id!==w.id&&x.id!==v.id&&!sameWay(x,w)&&[p,q].every(s=>holds({...x,...next.get(x.id)!},s)));
  if(holdsBoth)return [];
  const ahead=dot(less(q,p),u)*out,beside=cross(u,less(q,p)),stand=go(p,u,ahead*out);
  if(Math.abs(beside)<(w.t+v.t)/2-.01){if(ahead>slack)n[e]=stand;return [];}
  n[e]=stand;
  return [{a:stand,b:q,like:w.t<v.t?w:v}];
}

/** The largest part of a change that still leaves a sound plan. */
export function furthest<T>(change:(part:number)=>T|undefined):T|undefined{
  const whole=change(1);
  if(whole)return whole;
  let lo=0,hi=1,best:T|undefined;
  for(let i=0;i<12;i++){
    const k=(lo+hi)/2,got=change(k);
    if(got){best=got;lo=k;}else hi=k;
  }
  return best;
}
