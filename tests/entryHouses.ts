import { defaultRoof,emptyHouse,levelNames,type Floor,type Flight,type House,type Opening,type OpeningKind,type Pt,type Room,type RoomUse,type Wall } from '../src/house/model';
import { areaOf,boundsOf,corners,dist,offsetPolygon,rect,rotate,signedArea,tidy } from '../src/house/geometry';
import { layAreas,loops,outline } from '../src/house/regions';
import { refreshRooms } from '../src/house/rooms';

/** Houses made up at random, the same ones on every run. */
export type Dice=()=>number;
export function dice(seed:number):Dice{
  let s=seed*2654435761>>>0||1;
  return ()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
}
export const pick=<T>(r:Dice,list:readonly T[])=>list[Math.floor(r()*list.length)];
export const span=(r:Dice,lo:number,hi:number,step=.05)=>Math.round((lo+(hi-lo)*r())/step)*step;

const box=(x:number,y:number,X:number,Y:number)=>corners(rect(x,y,X,Y));
/** One outline around several rectangles, anticlockwise. */
export function union(parts:readonly (readonly Pt[])[]):Pt[]{
  const rings=loops(outline(layAreas(parts.map(poly=>({poly,tag:1 as const})))));
  return tidy(rings.sort((p,q)=>areaOf(q)-areaOf(p))[0]);
}
export type Shape='box'|'l'|'t'|'u'|'z'|'plus'|'cut'|'wedge';
export const shapes:readonly Shape[]=['box','l','t','u','z','plus','cut','wedge'];
export function footprint(r:Dice,shape:Shape=pick(r,shapes)):Pt[]{
  const W=span(r,8,16),D=span(r,7,13),a=span(r,3.4,W-3.4),b=span(r,3.4,D-3.2),w=span(r,3.2,Math.min(5,W/2-.8));
  switch(shape){
    case 'l':return union([box(0,0,W,b),box(0,0,a,D)]);
    case 't':return union([box(0,D-b,W,D),box(W/2-w/2,0,W/2+w/2,D)]);
    case 'u':return union([box(0,0,W,b),box(0,0,w,D+1.5),box(W-w,0,W,D+span(r,-1,3))]);
    case 'z':return union([box(0,0,a+1.6,b),box(a-1.6,b-1.6,W+2,D)]);
    case 'plus':return union([box(0,D/2-w/2,W,D/2+w/2),box(W/2-w/2,0,W/2+w/2,D)]);
    case 'cut':{const c=span(r,1.2,3);return [[0,0],[W,0],[W,D-c],[W-c*1.3,D],[0,D]];}
    case 'wedge':return [[0,0],[W,0],[W-span(r,.5,2.5),D],[span(r,-.8,.8),D-span(r,0,1.5)]];
    default:return box(0,0,W,D);
  }
}
let serial=0;
const id=(k:string)=>`${k}${++serial}`;
export const wall=(a:Pt,b:Pt,t:number,openings:Opening[]=[],more:Partial<Wall>={}):Wall=>({id:id('w'),a,b,t,kind:'wall',openings,...more});
export const gap=(kind:OpeningKind,at:number,w:number,more:Partial<Opening>={}):Opening=>({id:id('o'),kind,at,w,h:kind==='window'?1.3:2.2,sill:kind==='window'?.9:0,...more});
/** Outer walls whose outside lies on the outline. */
export function shell(ring:readonly Pt[],t=.3):Wall[]{
  const axis=offsetPolygon(ring,-t/2);
  return axis.map((a,i)=>wall(a,axis[(i+1)%axis.length],t));
}
export function floorOf(walls:readonly Wall[],k:{below?:number;above?:number;index?:number}={},more:Partial<Floor>={}):Floor{
  const names=levelNames(k.below??0,k.above??0);
  return {...names[k.index??0],rise:3.1,clear:2.8,walls,rooms:refreshRooms([],walls),pieces:[],flights:[],...more};
}
export function houseOf(floors:readonly Floor[],more:Partial<House>={}):House{
  return {...emptyHouse(),floors,ground:0,roof:defaultRoof,...more};
}
export const turned=(p:readonly Pt[],deg:number)=>p.map(q=>rotate(q,deg));

/** A floor with an outline, a few partitions across it with doors, and windows all around. */
export function randomFloor(r:Dice,ring:readonly Pt[],uses:readonly RoomUse[],index=0,above=0):Floor{
  const t=span(r,.2,.35),b=boundsOf(ring),walls=shell(ring,t),partitions:Wall[]=[];
  for(let k=0;k<2;k++){
    const x=span(r,b.x+3,b.X-3),ends=crossings(ring,x);
    if(r()<.75&&!partitions.some(w=>Math.abs(w.a[0]-x)<2.2)&&ends.length===2&&!ring.some(p=>Math.abs(p[0]-x)<.8)&&ends[1]-ends[0]>3)
      partitions.push(wall([x,ends[0]+t/2],[x,ends[1]-t/2],.1,[gap('door',span(r,.6,ends[1]-ends[0]-t-1.6),.85,{hinge:pick(r,['a','b']),side:pick(r,[1,-1])})]));
  }
  const all=walls.map((w,i):Wall=>{
    const l=dist(w.a,w.b),openings:Opening[]=[];
    let width=0;
    for(let at=span(r,.6,1.6);at<l-1.6;at+=width+span(r,.4,1.6)){
      if(i===0&&index===0&&!openings.length){width=Math.min(1.1,l-at-.5);openings.push(gap('entrance',at,width,{h:2.3}));continue;}
      width=span(r,.7,Math.min(2.4,l-at-.5));
      if(!partitions.some(p=>near(p.a,w,at,width)||near(p.b,w,at,width)))openings.push(gap(r()<.25&&width>1.4?'sliding':'window',at,width,r()<.3?{h:2.3,sill:0}:{}));
    }
    return {...w,openings};
  });
  const base=floorOf([...all,...partitions],{above,index},{rise:span(r,2.9,3.5),clear:span(r,2.5,2.75)}),order=[...base.rooms].sort((p,q)=>areaOf(q.poly)-areaOf(p.poly));
  return {...base,rooms:order.map((room,i):Room=>({...room,use:uses[i%uses.length],name:uses[i%uses.length]}))};
}
function near(p:Pt,w:Wall,at:number,width:number){
  const l=dist(w.a,w.b)||1,u=((p[0]-w.a[0])*(w.b[0]-w.a[0])+(p[1]-w.a[1])*(w.b[1]-w.a[1]))/l,v=Math.abs((p[0]-w.a[0])*(w.b[1]-w.a[1])-(p[1]-w.a[1])*(w.b[0]-w.a[0]))/l;
  return v<.4&&u>at-.2&&u<at+width+.2;
}
/** Where an upright line enters and leaves an outline. */
function crossings(ring:readonly Pt[],x:number){
  const ys:number[]=[];
  ring.forEach(([a,b],i)=>{const [c,d]=ring[(i+1)%ring.length];if(a>x!==c>x)ys.push(b+(d-b)*(x-a)/(c-a));});
  return ys.sort((p,q)=>p-q);
}
/** Two floors, the upper one smaller at times, with a terrace beside it. */
export function randomHouse(seed:number,shape?:Shape):House{
  const r=dice(seed),ring=footprint(r,shape),b=boundsOf(ring),ground=randomFloor(r,ring,['living','hall','kitchen','office'],0,1);
  const small=!shape&&r()<.4&&b.Y-b.y>8,upper=small?ring.map(([x,y]):Pt=>[x,Math.min(y,b.Y-2.4)]).filter((p,i,all)=>dist(p,all[(i+1)%all.length])>.01):ring;
  const top=randomFloor(r,signedArea(upper)>0?tidy(upper):ring,['bedroom','bath','bedroom','hall'],1,1);
  return houseOf([ground,top],{roof:{...defaultRoof,kind:pick(r,['gable','hip'])}});
}
export const flight=(path:readonly Pt[],w=1,winders=false):Flight=>({id:id('s'),path,w,...(winders?{winders:true}:{}),rail:1});
