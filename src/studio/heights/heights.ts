import type { Design,House } from '../../house/model';
import { ceilingPlan,fullGlass,heightDefaults,minCurtainGap,minLedGap } from '../../house/ceiling';
import { toWorld } from '../../house/geometry';
import { roofPlan } from '../../house/roof';
import { levelPlan,outsideAt,sidesAt } from '../../house/shell';
import { stairOf } from '../../house/stairs';
import { heights,setHeights } from '../../plan/levels';
import type { Aim } from '../finishes/sights';

/** Settings of this tool. The heights of the floors belong to the plan and stay when these are taken back. */
export const heightKeys=['personHeight','thirdPerson','glazingDrop','ceiling','gypsumDrop','gypsumGap','perimeterLed','curtains'] as const satisfies readonly (keyof Design)[];
export const untouched=(d:Design)=>heightKeys.every(k=>d[k]===undefined||d[k]===false&&k!=='perimeterLed'||d[k]===(heightDefaults as Partial<Design>)[k]||k==='ceiling'&&d[k]==='none'||k==='perimeterLed'&&d[k]===true);
export const asBefore=Object.fromEntries(heightKeys.map(k=>[k,undefined])) as Partial<Design>;

/** Everything about the ceiling and the glass of the ground floor, in metres above its floor. */
export interface Ceiling {
  bare:number;finished:number;
  on:boolean;
  /** Centimetres below the bare ceiling. */
  drop:number;gap:number;
  led:{can:boolean;on:boolean};curtains:{can:boolean;on:boolean};
  /** The rafters are in view, so there is no ceiling to lower. */
  open:boolean;
  /** Top of the full-height glass as it is drawn, as one sees it, and how many such windows there are. */
  glass?:{drawn:number;top:number;count:number};
}
/** Full-height glass in the outer walls of the ground floor, the largest towards a living space first. */
export function glazingOf(h:House){
  const plan=levelPlan(h,h.ground);
  return plan.walls.filter(w=>w.wall.kind==='wall').flatMap(w=>w.wall.openings.flatMap(o=>{
    const out=outsideAt(w,o);
    if(!out||!fullGlass(o,true))return [];
    const {left,right}=sidesAt(w,o),room=out===1?right:left,worth=o.w*o.h*(room?.use==='living'||room?.use==='dining'||room?.use==='kitchen'?2:1)*(w.frame.c*out>.5?1.6:1);
    return [{w,o,out,room,worth}];
  })).sort((a,b)=>b.worth-a.worth);
}
export function ceilingOf(h:House):Ceiling{
  const {design:d}=h,bare=h.floors[h.ground].clear,open=h.roof.vaulted&&h.roof.kind!=='flat'&&h.ground===h.floors.length-1,on=d.ceiling==='ground'&&!open;
  const drop=d.gypsumDrop??heightDefaults.gypsumDrop,gap=d.gypsumGap??heightDefaults.gypsumGap,plan=ceilingPlan(levelPlan(h,h.ground),{...d,ceiling:on?'ground':'none'},true,[]);
  const all=glazingOf(h),drawn=Math.max(0,...all.map(({o})=>Math.min(bare,o.h)));
  return {bare,finished:bare-(on?drop/100:0),on,drop,gap,open,led:{can:on&&gap>=minLedGap,on:plan.led},curtains:{can:on&&gap>=minCurtainGap,on:plan.curtains},
    ...(all.length?{glass:{drawn,top:Math.min(drawn,bare-(d.glazingDrop??0)/100),count:all.length}}:{})};
}
/** Centimetres that the top of the glass lies above the finished ceiling, or below it. */
export const apart=(c:Ceiling)=>c.glass?Math.round((c.glass.top-c.finished)*100):0;
/** All full-height glass ends at the finished ceiling: higher glass comes down with the drop, lower glass is raised in the plan. */
export function matchGlass(h:House):House{
  const c=ceilingOf(h),cm=Math.round((c.bare-c.finished)*100),lift=new Set(glazingOf(h).filter(({o})=>o.h<c.finished-.004).map(({o})=>o.id)),{glazingDrop:_,...rest}=h.design;
  const floors=lift.size?h.floors.map((f,i)=>i!==h.ground?f:{...f,walls:f.walls.map(w=>w.openings.some(o=>lift.has(o.id))?{...w,openings:w.openings.map(o=>lift.has(o.id)?{...o,h:Math.min(w.h??c.bare,c.bare)-o.sill}:o)}:w)}):h.floors;
  return {...h,floors,design:cm?{...rest,glazingDrop:cm}:rest};
}
/** The garden through the glass, from inside. */
export const gardenAims=(h:House):Aim[]=>glazingOf(h).slice(0,6).map(({w,o,out,room})=>
  ({level:h.ground,at:toWorld(w.frame,w.frame.lo+o.at+o.w/2,-out*(w.wall.t/2+.03)),height:1.5,width:Math.min(4.5,o.w+.4),front:[w.frame.s*out,-w.frame.c*out],room,clear:.1}));

// ---- Floors --------------------------------------------------------------------------------

/** Centimetres. */
export const riseRange=[heights.rise[0]*100,450] as const,clearRange=[210,400] as const,leastSlab=20;
export interface FloorHeights {rise:number;clear:number;slab:number;/** The roof is above it. */top:boolean;/** Its rooms go up to the rafters, which start at the clear height. */open:boolean;/** Steps of the stairs that climb it. */steps?:{count:number;height:number};/** Doors and windows that are higher than the ceiling. */cut:number}
export function heightsOf(h:House,level:number):FloorHeights{
  const f=h.floors[level],flight=h.floors[level+1]&&f.flights.find(s=>s.path.length>1),s=flight&&stairOf(flight,f.rise),top=level===h.floors.length-1;
  return {rise:Math.round(f.rise*100),clear:Math.round(f.clear*100),slab:Math.round((f.rise-f.clear)*100),top,open:top&&!!roofPlan(h)?.vaulted,...(s?{steps:{count:Math.round(s.total/s.step),height:Math.round(s.step*1000)/10}}:{}),
    cut:f.walls.filter(w=>w.kind==='wall').reduce((n,w)=>n+w.openings.filter(o=>o.sill+o.h>(w.h??f.clear)+.005).length,0)};
}
/** The slab keeps its thickness when a floor gets higher, and has at least 20 cm. */
export const setRise=(h:House,level:number,cm:number)=>setHeights(h,h.floors[level].id,{rise:cm/100});
export const setClear=(h:House,level:number,cm:number)=>setHeights(h,h.floors[level].id,{clear:cm/100});
/** What to know about a clear height. Israeli planning rules ask for 2.50 m in living rooms and bedrooms. */
export const roomDoubt=(cm:number)=>cm<220?'Doors and cupboards hardly fit under a ceiling this low.':cm<250?'Living rooms and bedrooms usually need 2.50 m.':undefined;
