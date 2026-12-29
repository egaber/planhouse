import { boundsOf,inside,type Rect } from '../house/geometry';
import type { House,Pt } from '../house/model';
import { footOf,levelPlan,outdoor } from '../house/shell';
import { placeOf,sunAt } from '../kit/solar';
import { GroundMap } from '../kit/yardPlans';
import type { GardenPlan } from './compose';
import { Field,widen } from './field';

/** What a layout gives and takes, in square metres. */
export interface GardenFacts {
  water:number;lawn:number;/** With the places for cars. */paving:number;drive:number;deck:number;planting:number;
  /** Metres from the nearest glass door to the water. */
  distance?:number;
}
const away=(r:Rect,x:number,y:number)=>Math.hypot(Math.max(r.x-x,0,x-r.X),Math.max(r.y-y,0,y-r.Y));
const known=new WeakMap<GardenPlan,GardenFacts>();
export function factsOf(p:GardenPlan):GardenFacts{
  let f=known.get(p);
  if(!f){
    const a=new GroundMap(p).areas(),w=p.pool?.water,glass=p.survey.doors.filter(d=>d.kind==='glass'||d.kind==='door'&&d.pass);
    const far=w?glass.flatMap(d=>[-.5,0,.5].map(t=>away(w,d.at[0]-d.out[1]*d.w*t,d.at[1]+d.out[0]*d.w*t))):[];
    // The map only comes close to the edge of the water. Its drawn size is exact.
    known.set(p,f={water:w?(w.X-w.x)*(w.Y-w.y):0,lawn:a.lawn,paving:a.flag+a.tile+a.slab+a.drive+a.coping,drive:a.drive,deck:a.deck,planting:a.bed,distance:far.length?Math.min(...far):undefined});
  }
  return f;
}

export const sunDays=[['06-21','21 Jun'],['03-21','21 Mar'],['12-21','21 Dec']] as const;
type Roofs={F:Field;top:Float32Array;most:number};
const shades=new WeakMap<House['floors'],{key:string;roofs:Roofs}>();
/** How high the house stands at every point. */
function roofsOf(h:House):Roofs{
  const key=JSON.stringify([h.roof,h.ground]),last=shades.get(h.floors);
  if(last?.key===key)return last.roofs;
  const levels=h.floors.slice(h.ground).map((_,i)=>{const {z,floor,walls}=levelPlan(h,h.ground+i);return {top:z+floor.rise,polys:[...walls.filter(w=>w.wall.kind==='wall').map(w=>footOf(w,0)),...floor.rooms.filter(r=>!outdoor(r)).map(r=>r.poly)]};});
  const F=new Field(widen(boundsOf([[0,0],...levels.flatMap(l=>l.polys.flat())]),.5),.3),top=new Float32Array(F.size);
  let most=0;
  levels.forEach((level,i)=>{
    const m=F.mask();
    for(const p of level.polys)F.fill(m,p);
    const out=F.distance(m.map(v=>1-v),true),pitched=h.roof.kind!=='flat'&&i===levels.length-1;
    for(let k=0;k<F.size;k++)if(m[k]){top[k]=level.top+(pitched?out[k]*h.roof.pitch/100:.3);most=Math.max(most,top[k]);}
  });
  const roofs={F,top,most};
  shades.set(h.floors,{key,roofs});
  return roofs;
}
const suns=new WeakMap<GardenPlan,Map<string,number[]>>();
/** Hours of direct sun on the water, or on the lawn, on a clear day in summer, spring and winter. Only the house itself gives shade. */
export function sunHours(p:GardenPlan,h:House):number[]{
  const {latitude,longitude,bearing}=h.site,key=[latitude,longitude,bearing,h.roof.kind,h.roof.pitch].join();
  let all=suns.get(p);
  if(!all)suns.set(p,all=new Map());
  let hours=all.get(key);
  if(!hours){
    const {F,top,most}=roofsOf(h),spots=spotsOf(p),place=placeOf(h.site);
    hours=sunDays.map(([day])=>{
      let sum=0;
      for(let minute=240;minute<1290;minute+=30){
        const sun=sunAt({date:`2026-${day}`,minute,bearing},place);
        if(!sun||sun.elevation<5)continue;
        const flat=Math.hypot(sun.direction.x,sun.direction.z)||1e-6,dx=sun.direction.x/flat,dy=-sun.direction.z/flat,rise=sun.direction.y/flat;
        let lit=0;
        for(const [x,y] of spots){
          let free=true;
          for(let t=.3;free&&t*rise<most&&t<70;t+=.3){const k=F.at(x+dx*t,y+dy*t);if(k>=0&&top[k]>t*rise)free=false;}
          if(free)lit++;
        }
        sum+=.5*lit/Math.max(1,spots.length);
      }
      return sum;
    });
    all.set(key,hours);
  }
  return hours;
}
function spotsOf({pool,lawns,area}:GardenPlan):Pt[]{
  if(pool){const {x,y,X,Y}=pool.water;return [.12,.31,.5,.69,.88].flatMap(u=>[.15,.5,.85].map((v):Pt=>[x+(X-x)*u,y+(Y-y)*v]));}
  const out:Pt[]=[];
  for(let i=0;i<12;i++)for(let j=0;j<12;j++){const q:Pt=[area.x+(area.X-area.x)*(i+.5)/12,area.y+(area.Y-area.y)*(j+.5)/12];if(!lawns.length||lawns.some(l=>inside(l.shape,...q)))out.push(q);}
  return out;
}