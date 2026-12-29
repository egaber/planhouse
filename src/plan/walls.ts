import { newId,type Floor,type House,type Pt,type Wall,type WallKind } from '../house/model';
import { clamp,dist,lengthOf,mm,normalOf,rotate,unit } from '../house/geometry';
import { onFloor,withWalls } from './floors';
import { bothEnds,cross,dirOf,dot,far,furthest,go,holders,holds,less,meeting,offLine,refit,reshape,round,sameWay,settle,type Axis,type End,type Place } from './joints';

export const leastWall=.1;
export const wallLimits={t:[.02,1],h:[.1,8]} as const;
export type NewWall=Pick<Wall,'a'|'b'|'t'|'kind'>&{h?:number};
export interface Made {house:House;id:string}

/** Undefined for a wall that is too short to be meant. */
export function addWall(h:House,level:string,w:NewWall):Made|undefined{
  const wall:Wall={id:newId('w'),a:round(w.a),b:round(w.b),t:w.t,kind:w.kind,...(w.h!==undefined?{h:w.h}:{}),openings:[]};
  if(lengthOf(wall)<leastWall)return;
  const house=onFloor(h,level,f=>withWalls(f,refit(f.walls,[...f.walls,wall])??[...f.walls,wall]));
  return house===h?undefined:{house,id:wall.id};
}
export const removeWalls=(h:House,level:string,ids:readonly string[])=>onFloor(h,level,f=>withWalls(f,f.walls.filter(w=>!ids.includes(w.id))));

const moveOn=(f:Floor,moved:(part:number)=>ReadonlyMap<string,Place>)=>withWalls(f,furthest(k=>reshape(f.walls,moved(k))));
/** Move walls as far as the plan allows. Walls that touch them follow. */
export function moveWalls(h:House,level:string,ids:readonly string[],d:Pt):House{
  if(!d[0]&&!d[1])return h;
  return onFloor(h,level,f=>moveOn(f,k=>new Map(f.walls.filter(w=>ids.includes(w.id)).map(w=>[w.id,{a:round(go(w.a,d,k)),b:round(go(w.b,d,k))}]))));
}
/** A wall that nothing holds can go anywhere; one between others only moves sideways. */
export const standsFree=(walls:readonly Wall[],w:Wall)=>
  bothEnds.every(e=>!holders(walls,w,e).length)&&!walls.some(v=>v.id!==w.id&&bothEnds.some(e=>holders([w],v,e).length));

const turned=(w:Axis,e:End,to:Pt):Place=>e==='a'?{a:to,b:w.b,loose:e}:{a:w.a,b:to,loose:e};
/**
 * Drag the end of a wall. In a corner the walls keep their directions and take along what stands on
 * them. With `bend` the corner itself moves and its walls turn; `alone` pulls this wall out of the corner.
 */
export function moveEnd(h:House,level:string,id:string,e:End,to:Pt,mode:'keep'|'bend'|'alone'='keep'):House{
  const f=h.floors.find(q=>q.id===level),w=f?.walls.find(q=>q.id===id);
  if(!f||!w)return h;
  const d=less(to,w[e]),u=dirOf(w),partner=[...holders(f.walls,w,e)].filter(v=>!sameWay(v,w)).sort((p,q)=>Math.abs(cross(u,dirOf(q)))-Math.abs(cross(u,dirOf(p))))[0];
  if(mode==='keep'&&partner){
    const r=dirOf(partner),det=cross(u,r),along=cross(d,r)/det,across=cross(u,d)/det;
    const inLine=(v:Wall)=>[v,...meeting(f.walls,w,e).map(m=>m.wall).filter(x=>x.id!==v.id&&sameWay(x,v))].map(x=>x.id);
    return moveWalls(moveWalls(h,level,inLine(partner),[u[0]*along,u[1]*along]),level,inLine(w),[r[0]*across,r[1]*across]);
  }
  return onFloor(h,level,()=>moveOn(f,k=>{
    const moved=new Map<string,Place>([[w.id,turned(w,e,round(go(w[e],d,k)))]]);
    if(mode==='bend')for(const m of meeting(f.walls,w,e))moved.set(m.wall.id,turned(moved.get(m.wall.id)??m.wall,m.end,round(go(m.wall[m.end],d,k))));
    return moved;
  }));
}
/** Give a wall another length. The wall it ends on moves; the other end stays. */
export function setLength(h:House,level:string,id:string,length:number,fixed:End='a'):House{
  return onFloor(h,level,f=>{
    const w=f.walls.find(q=>q.id===id),e=far(fixed);
    if(!w||length<leastWall)return f;
    const full=length-lengthOf(w),u=unit(w[fixed],w[e]);
    return moveOn(f,k=>{
      const step=(p:Pt)=>round(go(p,u,full*k)),moved=new Map<string,Place>([[w.id,turned(w,e,step(w[e]))]]);
      for(const m of meeting(f.walls,w,e))if(sameWay(m.wall,w))moved.set(m.wall.id,turned(m.wall,m.end,step(m.wall[m.end])));
      for(const v of holders(f.walls,w,e))if(!sameWay(v,w))moved.set(v.id,{a:step(v.a),b:step(v.b)});
      return moved;
    });
  });
}
/** Direction in degrees, anticlockwise from the right of the sheet. The wall turns about its start. */
export const angleOf=(w:Axis)=>{const [c,s]=dirOf(w);return Math.round(Math.atan2(s,c)*18000/Math.PI)/100;};
export function setAngle(h:House,level:string,id:string,deg:number):House{
  return onFloor(h,level,f=>{
    const w=f.walls.find(q=>q.id===id);
    if(!w)return f;
    const by=deg-angleOf(w);
    return moveOn(f,k=>new Map([[w.id,{a:w.a,b:round(rotate(w.b,by*k,w.a))}]]));
  });
}
export interface WallChange {t?:number;/** null: up to the ceiling. */h?:number|null;kind?:WallKind}
/** `keep` names what stays in place when a wall gets thicker. */
export function editWall(h:House,level:string,id:string,{t,h:height,kind}:WallChange,keep:'middle'|'left'|'right'='middle'):House{
  const w=h.floors.find(q=>q.id===level)?.walls.find(q=>q.id===id);
  if(!w)return h;
  const thick=t===undefined?w.t:mm(clamp(t,...wallLimits.t)),by=(w.t-thick)/2*(keep==='left'?1:keep==='right'?-1:0),n=normalOf(w);
  return onFloor(moveWalls(h,level,[id],[mm(n[0]*by),mm(n[1]*by)]),level,f=>{
    const now=f.walls.find(q=>q.id===id)!,{h:old,...rest}=now,top=height===undefined?old:height===null?undefined:mm(clamp(height,...wallLimits.h));
    const next:Wall={...rest,t:thick,kind:kind??now.kind,...(top!==undefined?{h:top}:{}),openings:kind==='glass'?[]:now.openings.map(o=>top!==undefined&&o.sill+o.h>top?{...o,h:Math.max(.2,mm(top-o.sill))}:o)};
    if(next.t===now.t&&next.h===now.h&&next.kind===now.kind)return f;
    const walls=f.walls.map(q=>q.id===id?next:reachFor(q,now,thick));
    return withWalls(f,refit(f.walls,walls)??walls);
  });
}
/** A wall that ended on the face of another one still does when that gets thinner. */
function reachFor(w:Wall,host:Wall,t:number):Wall{
  let next=w;
  if(t<host.t&&!sameWay(w,host))for(const e of bothEnds){
    const off=offLine(w[e],host);
    if(!holds(host,w[e])||Math.abs(off)<=t/2)continue;
    const u=dirOf(w),k=(Math.sign(off)*t/2-off)/dot(u,normalOf(host)),p=round(go(w[e],u,k));
    next=e==='a'?{...next,a:p,openings:next.openings.map(o=>({...o,at:mm(o.at-k)}))}:{...next,b:p};
  }
  return next;
}

/** Cut a wall in two, beside an opening rather than through it. */
export function splitWall(h:House,level:string,id:string,at:number):Made|undefined{
  const w=h.floors.find(q=>q.id===level)?.walls.find(q=>q.id===id);
  if(!w)return;
  const l=lengthOf(w),hit=w.openings.find(o=>at>o.at&&at<o.at+o.w),cut=mm(hit?at-hit.at<hit.w/2?hit.at:hit.at+hit.w:at);
  if(cut<leastWall||cut>l-leastWall)return;
  const p=round(go(w.a,dirOf(w),cut)),rest:Wall={...w,id:newId('w'),a:p,openings:w.openings.filter(o=>o.at>=cut-.001).map(o=>({...o,at:mm(Math.max(0,o.at-cut))}))};
  const first:Wall={...w,b:p,openings:w.openings.filter(o=>o.at<cut-.001)};
  return {id:rest.id,house:onFloor(h,level,f=>withWalls(f,f.walls.flatMap(q=>q.id===id?[first,rest]:[q])))};
}
/** One wall out of two in a line, or a closed corner out of two that point at each other. Undefined if they do neither. */
export function mergeWalls(h:House,level:string,ids:readonly [string,string]):Made|undefined{
  const f=h.floors.find(q=>q.id===level),w=f?.walls.find(q=>q.id===ids[0]),v=f?.walls.find(q=>q.id===ids[1]);
  if(!f||!w||!v||w===v)return;
  const u=dirOf(w),s=cross(u,dirOf(v));
  if(Math.abs(s)<.035){
    const along=(p:Pt)=>dot(less(p,w.a),u),l=lengthOf(w),ends=[along(v.a),along(v.b)],off=Math.max(...[v.a,v.b].map(p=>Math.abs(cross(u,less(p,w.a)))));
    const lo=Math.min(...ends),hi=Math.max(...ends);
    if(off>Math.max(w.t,v.t)/2+.02||lo>l+1.5||hi<-1.5)return;
    const start=Math.min(0,lo),end=Math.max(l,hi),flip=ends[0]>ends[1];
    const openings=[...w.openings.map(o=>({...o,at:mm(o.at-start)})),...v.openings.map(o=>flip
      ?{...o,at:mm(ends[0]-o.at-o.w-start),hinge:o.hinge==='b'?'a' as const:'b' as const,...(o.side?{side:-o.side as 1|-1}:{})}
      :{...o,at:mm(ends[0]+o.at-start)})];
    const fits=settle(openings,0,end-start);
    if(!fits)return;
    const one:Wall={...w,a:round(go(w.a,u,start)),b:round(go(w.a,u,end)),openings:fits};
    return {id:w.id,house:onFloor(h,level,q=>withWalls(q,q.walls.flatMap(x=>x.id===w.id?[one]:x.id===v.id?[]:[x])))};
  }
  // Where both lines cross, the nearer ends go there. A wall that is crossed further inside stays whole.
  const k=cross(less(v.a,w.a),dirOf(v))/s,p=round(go(w.a,u,k)),next=[w,v].map(x=>{
    const e:End=dist(x.a,p)<dist(x.b,p)?'a':'b',at=dot(less(p,x.a),dirOf(x)),inner=at>.4&&at<lengthOf(x)-.4;
    return inner?undefined:{id:x.id,axis:turned(x,e,p),gap:dist(x[e],p)};
  }).filter(x=>!!x);
  if(!next.length||next.every(x=>x.gap<.001)||next.some(x=>dist(x.axis.a,x.axis.b)<leastWall||x.gap>6))return;
  const walls=reshape(f.walls,new Map(next.map(x=>[x.id,x.axis])));
  return walls&&{id:w.id,house:onFloor(h,level,q=>withWalls(q,walls))};
}
