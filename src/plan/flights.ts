import { newId,type Flight,type House,type Pt } from '../house/model';
import { areaOf,clamp,dist,mm,rotate,unit } from '../house/geometry';
import { stairOf } from '../house/stairs';
import { onFloor } from './floors';
import { cross,go,less,round } from './joints';
import type { Made } from './walls';

export type FlightShape='straight'|'l'|'u'|'curved';
export const flightShapes:readonly {id:FlightShape;name:string}[]=[
  {id:'straight',name:'Straight'},{id:'l',name:'Quarter turn'},{id:'u',name:'Half turn'},{id:'curved',name:'Curved'},
];
export interface FlightForm {shape:FlightShape;w:number;/** 1 turns left on the way up. */turn:1|-1;winders:boolean}
export const flightWidths=[.6,2.5] as const;
const going=.28,gap=.1,shortest=.3;
const risersFor=(rise:number)=>Math.max(2,Math.round(rise/.172));

/** The middle of a comfortable flight that starts at `foot` and sets off at an angle in degrees. */
export function flightPath({shape,w,turn,winders}:FlightForm,foot:Pt,deg:number,rise:number):Pt[]{
  const n=risersFor(rise),u=rotate([1,0],deg),v=rotate([0,turn],deg),p=(x:number,y:number)=>round(go(go(foot,u,x),v,y));
  if(shape==='straight')return [p(0,0),p((n-1)*going,0)];
  if(shape==='curved'){
    const r=(n-1)*going*2/Math.PI;
    return Array.from({length:10},(_,i)=>{const a=i*Math.PI/18;return p(r*Math.sin(a),r*(1-Math.cos(a)));});
  }
  // A landing takes the place of one tread, turning steps that of two in every corner.
  const treads=Math.max(2,n-1-(winders?shape==='u'?4:2:1)),first=Math.ceil(treads/2)*going+w/2,second=Math.floor(treads/2)*going+w/2;
  return shape==='l'?[p(0,0),p(first,0),p(first,second)]:[p(0,0),p(first,0),p(first,w+gap),p(first-second,w+gap)];
}

export interface Climb {risers:number;riser:number;going:number;length:number;feel:'comfortable'|'steep'|'long'}
/** How a flight walks: twice the riser and one going make a stride of about 63 cm. */
export function climbOf(f:Flight,rise:number):Climb{
  const s=stairOf(f,rise),steps=s.treads.filter(t=>t.front&&!t.turn),deep=steps.length?steps.reduce((sum,t)=>sum+areaOf(t.poly),0)/steps.length/s.w:0;
  const stride=2*s.step+deep,length=f.path.slice(1).reduce((sum,p,i)=>sum+dist(p,f.path[i]),0);
  return {risers:Math.round(s.total/s.step),riser:s.step,going:deep,length,feel:deep<.235||s.step>.192?'steep':stride>.7?'long':'comfortable'};
}

/** A curved flight is a row of points on a circle. It is edited by its ends and its middle. */
export function arcOf(path:readonly Pt[]):{centre:Pt;r:number;middle:Pt}|undefined{
  if(path.length<5)return;
  const a=path[0],m=path[path.length>>1],b=path.at(-1)!,circle=circleThrough(a,m,b);
  if(!circle||path.some(p=>Math.abs(dist(p,circle.centre)-circle.r)>.03))return;
  return {...circle,middle:m};
}
function circleThrough(a:Pt,m:Pt,b:Pt):{centre:Pt;r:number}|undefined{
  const u=less(m,a),v=less(b,a),d=2*cross(u,v);
  if(Math.abs(d)<.02)return;
  const uu=u[0]*u[0]+u[1]*u[1],vv=v[0]*v[0]+v[1]*v[1],c:Pt=[(v[1]*uu-u[1]*vv)/d,(u[0]*vv-v[0]*uu)/d];
  return {centre:go(a,c),r:Math.hypot(...c)};
}
/** Points about every 12 degrees on the arc from a over m to b. */
export function arcPath(a:Pt,m:Pt,b:Pt):Pt[]{
  const circle=circleThrough(a,m,b);
  if(!circle)return [a,b];
  const {centre:c}=circle,angle=(p:Pt)=>Math.atan2(p[1]-c[1],p[0]-c[0]),tau=2*Math.PI,left=cross(less(m,a),less(b,a))>0;
  const sweep=left?(angle(b)-angle(a)+tau)%tau:-((angle(a)-angle(b)+tau)%tau),n=Math.max(4,2*Math.ceil(Math.abs(sweep)/.42));
  return Array.from({length:n+1},(_,i)=>i===n?b:round(rotate(a,sweep*i/n*180/Math.PI,c)));
}

const change=(h:House,level:string,id:string,edit:(f:Flight)=>Flight)=>onFloor(h,level,f=>{
  const old=f.flights.find(q=>q.id===id),next=old&&edit(old);
  return !next||next===old?f:{...f,flights:f.flights.map(q=>q.id===id?next:q)};
});
const walkable=(path:readonly Pt[])=>path.length>1&&path.every((p,i)=>!i||dist(p,path[i-1])>(path.length>4?.08:shortest));

export function addFlight(h:House,level:string,path:readonly Pt[],{w,winders}:Pick<FlightForm,'w'|'winders'>):Made|undefined{
  if(!walkable(path))return;
  const flight:Flight={id:newId('s'),path:path.map(round),w:mm(clamp(w,...flightWidths)),...(winders?{winders:true}:{}),rail:1};
  return {id:flight.id,house:onFloor(h,level,f=>({...f,flights:[...f.flights,flight]}))};
}
export function editFlight(h:House,level:string,id:string,to:Partial<Pick<Flight,'w'|'winders'|'rail'|'path'>>):House{
  return change(h,level,id,f=>{
    const next={...f,...to,w:mm(clamp(to.w??f.w,...flightWidths)),path:to.path?.map(round)??f.path};
    if(!next.winders)delete next.winders;
    return walkable(next.path)?next:f;
  });
}
/** Drag one point of a flight. Of a curved one only the ends and the middle can be dragged. */
export const movePoint=(h:House,level:string,id:string,i:number,to:Pt)=>change(h,level,id,f=>{
  const arc=arcOf(f.path),last=f.path.length-1;
  const path=arc?arcPath(i===0?round(to):f.path[0],i>0&&i<last?round(to):arc.middle,i===last?round(to):f.path[last]):f.path.map((p,j)=>j===i?round(to):p);
  return walkable(path)?{...f,path}:f;
});
/** Points that can be moved one by one: of a curved flight only its ends and its middle. */
export const gripsOf=({path}:Pick<Flight,'path'>)=>arcOf(path)?[0,path.length>>1,path.length-1]:path.map((_,i)=>i);
export const removePoint=(h:House,level:string,id:string,i:number)=>change(h,level,id,f=>{
  const path=f.path.filter((_,j)=>j!==i);
  return !arcOf(f.path)&&walkable(path)?{...f,path}:f;
});
const otherSide=(f:Flight):Flight['rail']=>f.rail===0?0:f.rail===1?-1:1;
/** Climb from the other end. */
export const reverseFlight=(h:House,level:string,id:string)=>change(h,level,id,f=>({...f,path:[...f.path].reverse(),rail:otherSide(f)}));
/** Turn to the other side: a mirror along the first steps. */
export const mirrorFlight=(h:House,level:string,id:string)=>change(h,level,id,f=>{
  const [a,b]=f.path,u=unit(a,b);
  return {...f,rail:otherSide(f),path:f.path.map(p=>{const q=less(p,a),k=2*(q[0]*u[0]+q[1]*u[1]);return round([a[0]+k*u[0]-q[0],a[1]+k*u[1]-q[1]]);})};
});
