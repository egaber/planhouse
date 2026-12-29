import type { Batch } from './batch';
import { selected,type StairChoice,type Styles } from './designLibrary';
import type { Palette } from './materials';
import type { Railing } from './stairRails';
import { areaOf } from '../house/geometry';
import type { Design,Pt } from '../house/model';
import { soffit,type Stair,type Tread } from '../house/stairs';

export interface FlightLook {stairs:'original'|'steel';railing:Railing;/** The look from Styles that decides about both, and about the steps. */style?:StairChoice}
/** How a flight is built: a look from Styles comes first, then a choice of its own, then the one for the whole house. */
export function flightLook(d:Design,id=''):FlightLook{
  const style=selected((d.styles??{}) as Styles,'stairs',id),own=d.flights?.[id];
  return {stairs:style?.construction??own?.stairs??d.stairs??'original',railing:style?.rail??own?.railing??d.railing??'mesh',...(style?{style}:{})};
}

type Finish=Pick<Palette,'stairOak'|'plaster'|'black'>;
const cap=.027;
const centre=(p:readonly Pt[]):Pt=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];

/** Draw at the front edge of a tread: x along the edge, y up the flight. */
function atFront(b:Batch,t:Pick<Tread,'front'|'poly'>,draw:(width:number,depth:number)=>void){
  const [a,z]=t.front!,[cx,cy]=centre(t.poly),l=Math.hypot(z[0]-a[0],z[1]-a[1]);
  let n:Pt=[-(z[1]-a[1])/l,(z[0]-a[0])/l];
  if((cx-a[0])*n[0]+(cy-a[1])*n[1]<0)n=[-n[0],-n[1]];
  b.at((a[0]+z[0])/2,(a[1]+z[1])/2,0,Math.atan2(-n[0],n[1])*180/Math.PI,()=>draw(l,areaOf(t.poly)/l));
}
const rectangular=(t:Tread)=>{
  if(!t.front||t.poly.length!==4)return false;
  const {poly:p}=t;
  return p.every((a,i)=>{const b=p[(i+1)%4],c=p[(i+2)%4];return Math.abs((b[0]-a[0])*(c[0]-b[0])+(b[1]-a[1])*(c[1]-b[1]))<1e-4;});
};

/** Folded oak treads and risers on a closed plaster flight. Heights are above the lower floor. */
export function closedStair(b:Batch,s:Stair,p:Finish,max=Infinity){
  for(const t of s.treads){
    if(t.h>max)continue;
    const bottom=soffit(s,t);
    b.treadPrism(t.poly,bottom,t.h-cap-bottom,p.plaster);
    if(!t.front){b.treadPrism(t.poly,t.h-cap,cap,p.stairOak);continue;}
    if(!rectangular(t))b.treadPrism(t.poly,t.h-cap,cap,p.stairOak);
    atFront(b,t,(w,d)=>{
      b.box(0,-.008,t.h-s.step,w,.018,s.step-cap,p.stairOak,.001);
      if(rectangular(t))b.box(0,d/2-.011,t.h-cap,w+.005,d+.022,cap,p.stairOak,.0025);
      else b.box(0,-.010,t.h-cap,w+.002,.024,cap,p.stairOak,.0025);
    });
  }
  if(s.total<=max)lastRiser(b,s,p);
}
function lastRiser(b:Batch,s:Stair,p:Finish){
  const [a,z]=s.head,last=s.treads.at(-1);
  if(!last)return;
  const [cx,cy]=centre(last.poly),far:Pt=[a[0]+z[0]-cx,a[1]+z[1]-cy];
  atFront(b,{front:[a,z],poly:[a,z,far]},w=>b.box(0,-.008,s.total-s.step,w,.018,s.step,p.stairOak,.001));
}

/** Oak treads on two folded black steel stringers, with open risers. */
export function steelStair(b:Batch,s:Stair,p:Finish,max=Infinity){
  const oak=.062,plate=.009,web=.038,steel=p.black;
  s.treads.forEach((t,j)=>{
    if(t.h>max)return;
    const seat=t.h-oak-plate,base=seat-web;
    if(!rectangular(t)){
      b.treadPrism(t.poly,t.h-oak,oak,p.stairOak);
      b.treadPrism(t.poly,seat,plate,steel);
      t.poly.forEach(([u,v],k)=>{
        const [U,V]=t.poly[(k+1)%t.poly.length];
        b.slope(u,v,seat-web/2,U,V,seat-web/2,web,web,steel);
      });
      if(t.front)for(const [u,v] of t.front)b.box(u,v,Math.max(0,base-s.step),web,web,Math.min(s.step,base),steel);
      return;
    }
    atFront(b,t,(w,d)=>{
      const lip=t.turn?0:.016;
      b.box(0,(d-lip)/2,t.h-oak,w+.004,d+lip,oak,p.stairOak,.0035);
      b.box(0,d/2,seat,w-.026,d-.012,plate,steel,.001);
      for(const hand of [-1,1]){
        const edge=hand*(w/2-.032),foot=j===0?0:base-s.step;
        b.box(edge,d/2,base,web,d,web,steel,.0015);
        b.box(edge,web/2,Math.max(0,foot),web,web,base-Math.max(0,foot),steel,.0015);
        if(j===s.treads.length-1)b.box(edge,d-web/2,base,web,web,s.step,steel,.0015);
      }
      if(t.turn)for(const y of [web/2,d-web/2])b.box(0,y,base,w-2*.032-web,web,web,steel);
    });
  });
}
