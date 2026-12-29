import { Batch } from './batch';
import type { M,Point3 } from './batch';
import type { Palette } from './materials';
import { onTread,type Tread } from '../house/stairs';

export type Railing='mesh'|'bars'|'glass'|'iron'|'slats';

export const railTop=1.035,railBottom=.218;

// Clip both families of cables to the inclined frame in elevation, not UV
// space. The diamonds stay the same size on a landing or a steep flight.
function net(b:Batch,length:number,rise:number,sill:number,metal:M){
  const pitch=.106,height=railTop-sill,grade=rise/length;
  for(const hand of [-1,1]){
    const slope=hand*pitch/.086,delta=slope-grade;
    const first=Math.ceil(-Math.max(0,delta*length)/pitch);
    const last=Math.floor((height-Math.min(0,delta*length))/pitch);
    for(let j=first;j<=last;j++){
      const h=j*pitch,a=-h/delta,c=(height-h)/delta;
      const x=Math.max(0,Math.min(a,c)),X=Math.min(length,Math.max(a,c));
      if(X-x<.001)continue;
      const y=hand*.0015;
      b.rod(x,y,sill+h+x*slope,X,y,sill+h+X*slope,.002,metal,.002,6);
    }
  }
}

/** A rail along points on the pitch line; a repeated point is a riser. `side` says which edge of a flight it is fixed to. */
export interface GuardRun {
  line:Point3[];side:0|1|-1;treads?:readonly Tread[];joinedStart?:boolean;joinedEnd?:boolean;
}
/** The part of a rail below a section cut. */
export function cutRail(run:GuardRun,max:number):GuardRun|undefined{
  const out:Point3[]=[];
  for(const [i,p] of run.line.entries()){
    if(p[2]<=max){out.push(p);continue;}
    const q=run.line[i-1];
    if(q&&q[2]<max){const t=(max-q[2])/(p[2]-q[2]);out.push([q[0]+(p[0]-q[0])*t,q[1]+(p[1]-q[1])*t,max]);}
    break;
  }
  return out.length>1&&Math.hypot(out[0][0]-out.at(-1)![0],out[0][1]-out.at(-1)![1])>.05?{...run,line:out}:undefined;
}
// Fix into the oak edge, not the open air below the inclined pitch line.
function fixingLevel(run:GuardRun,i:number,t:number){
  const [x,y,h]=run.line[i-1],[X,Y,H]=run.line[i],inset=run.side*.040;
  const l=Math.hypot(X-x,Y-y)||1,u=x+(X-x)*t+(Y-y)/l*inset,v=y+(Y-y)*t-(X-x)/l*inset;
  return (run.treads?.find(step=>onTread(step,u,v))?.h??(h+t*(H-h)))-h;
}
function ironInfill(b:Batch,length:number,rise:number,sill:number,panels:number,metal:M){
  const perPanel=Math.max(1,Math.round(length/panels/.23)),count=panels*perPanel;
  const pitch=length/count,radius=pitch*.215,rod=.0055,stem=.055,grade=rise/length;
  for(let j=0;j<count;j++){
    const u=j*pitch;
    if(j%perPanel!==0)b.rod(u,0,grade*u+sill,u,0,grade*u+railTop,rod,metal);
    // Step each loop up the pitch without tilting its legs or shearing the round ends.
    const x=u+pitch/2,bottom=grade*x+sill,top=grade*x+railTop;
    const low=bottom+stem+radius,high=top-stem-radius;
    for(const hand of [-1,1]){
      const side=x+hand*radius,center=hand<0?low:high;
      b.rod(side,0,low,side,0,high,rod,metal);
      b.rod(x,0,center+hand*radius,x,0,hand<0?bottom:top,rod,metal);
      b.tube(Array.from({length:9},(_,k)=>{
        const a=k*Math.PI/8;
        return [x+radius*Math.cos(a),0,center+hand*radius*Math.sin(a)];
      }),rod,metal,false,12);
    }
  }
}
export function metalGuard(b:Batch,run:GuardRun,metal:M,style:Exclude<Railing,'glass'|'slats'>|{slats:M}){
  const {line,side,joinedStart,joinedEnd}=run;
  const slats=typeof style==='object';
  for(let i=1;i<line.length;i++){
    const [x,y,h]=line[i-1],[X,Y,H]=line[i],length=Math.hypot(X-x,Y-y),rise=H-h;
    if(!length)continue;
    const next=line[i+1],lift=next&&next[0]===X&&next[1]===Y?next[2]-H:0;
    const sill=rise===0?.054:railBottom,panels=Math.ceil(length/1.48);
    b.at(x,y,h,Math.atan2(Y-y,X-x)*180/Math.PI,()=>{
      b.slope(0,0,railTop,length,0,rise+railTop,slats?.048:.034,slats?.034:style==='iron'?.018:.025,metal);
      b.slope(0,0,sill,length,0,rise+sill,slats?.048:.019,slats?.032:style==='iron'?.012:.017,metal);
      if(style==='mesh')net(b,length,rise,sill,metal);
      else if(style==='iron')ironInfill(b,length,rise,sill,panels,metal);
      else{
        const count=Math.ceil(length/panels/(slats?.115:.103));
        for(let j=1;j<count*panels;j++){
          if(j%count===0)continue;
          const t=j/(count*panels);
          b.box(length*t,0,rise*t+sill,slats?.036:.012,slats?.042:.016,railTop-sill,slats?style.slats:metal);
        }
      }
      for(let j=0;j<=panels;j++){
        if(j===0&&(i>1||joinedStart))continue;
        if(j===panels&&i===line.length-1&&joinedEnd)continue;
        const u=length*j/panels,z=rise*j/panels,level=fixingLevel(run,i,j/panels);
        const bottom=side?level-.074:level;
        b.box(u,0,bottom,.026,.026,z-bottom+railTop+.009+(j===panels?lift:0),metal,.0015);
        if(side){
          for(const v of [.017,.046])b.rod(u,-side*.040,level-v,u,side*.016,level-v,.006,metal,.006,10);
        }else if(rise===0)b.box(u,0,0,.052,.038,.009,metal,.001);
      }
    });
  }
}

type RailPalette=Pick<Palette,'stairRail'|'glass'|'glassEdge'|'brushedOak'>;
function glassGuard(b:Batch,run:GuardRun,p:RailPalette){
  const {line,side}=run;
  for(let i=1;i<line.length;i++){
    const [x,y,h]=line[i-1],[X,Y,H]=line[i],length=Math.hypot(X-x,Y-y),rise=H-h;
    if(!length)continue;
    const count=Math.ceil(length/1.15),grade=rise/length;
    const sill=rise===0?.034:side?.065:railBottom,height=railTop-sill;
    b.at(x,y,h,Math.atan2(Y-y,X-x)*180/Math.PI,()=>{
      for(let j=0;j<count;j++){
        // Vertical ends, even on a sloping flight. Leave a joint between panes.
        const a=length*j/count+.007,c=length*(j+1)/count-.007;
        for(const hand of [-1,1])b.surface(1,1,(u,v)=>{
          const t=a+(c-a)*u;
          return [t,hand*.007,grade*t+sill+height*v];
        },p.glass,c-a,height,hand<0);
        for(const u of [a,c])b.box(u,0,grade*u+sill,.003,.014,height,p.glassEdge);
        for(const z of [sill,railTop])b.slope(a,0,grade*a+z,c,0,grade*c+z,.015,.004,p.glassEdge);
        for(const t of [.15,.85]){
          const u=a+(c-a)*t,z=u*grade;
          const level=fixingLevel(run,i,u/length),foot=side?level-.061:level;
          b.box(u,0,foot,.044,.032,Math.max(z+sill+.054,level+.018)-foot,p.stairRail,.002);
          if(side)b.rod(u,-side*.042,level-.031,u,side*.021,level-.031,.012,p.stairRail,.012,14);
          else b.box(u,0,level,.078,.054,.009,p.stairRail,.002);
        }
      }
    });
  }
}

export function buildGuards(b:Batch,runs:readonly GuardRun[],p:RailPalette,style:Railing){
  for(const run of runs){
    if(style==='glass')glassGuard(b,run,p);
    else metalGuard(b,run,p.stairRail,style==='slats'?{slats:p.brushedOak}:style);
  }
}
