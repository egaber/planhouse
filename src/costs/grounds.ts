import { gardenPlan } from '../garden/compose';
import { factsOf } from '../garden/facts';
import { pergolaOn } from '../garden/lean';
import type { House } from '../house/model';
import { dist,type Rect } from '../house/geometry';

/** Clear water of a pool. */
export interface Basin {w:number;d:number}
/** The plot around the house. All areas together with the house make up the plot. */
export interface Grounds {
  /** Of the plot, along the street and away from it. */
  width:number;
  depth:number;
  area:number;
  /** Of the house itself, by its outline. */
  house:Basin;
  front:number;
  spaces:number;
  driveway:number;
  paving:number;
  deck:number;
  green:number;
  pool?:Basin;
  /** Light wells beside the house. */
  wells:number;
  wellCount:number;
  /** Boundary along the street without the gates, and along the neighbours. */
  streetWall:number;
  fence:number;
  /** Garden walls drawn on the plan. */
  walls:number;
  trees:number;
  /** What lies under the walls around the plot, and what the drawing of the garden rounds off. */
  rim:number;
  pergola?:Basin;
}

const none={width:0,depth:0,area:0,front:0,spaces:0,driveway:0,paving:0,deck:0,green:0,wells:0,wellCount:0,streetWall:0,fence:0,walls:0,trees:0,rim:0};
/** The plot as the garden is laid out on it. The estimate prices what the model shows. */
export function groundsOf(h:House,box:Rect,{footprint,terrace,wells,wellCount,walls}:{footprint:number;terrace:number;wells:number;wellCount:number;walls:number}):Grounds{
  const house={w:box.X-box.x,d:box.Y-box.y},{left,right,front,rear}=h.site;
  if(!footprint)return {...none,house};
  const plan=gardenPlan(h),{plot}=plan.survey,facts=factsOf(plan),width=house.w+left+right,depth=house.d+front+rear,area=width*depth,long=(r:Rect)=>Math.max(r.X-r.x,r.Y-r.y);
  const pool=plan.pool&&{w:plan.pool.water.X-plan.pool.water.x,d:plan.pool.water.Y-plan.pool.water.y},runs=plan.walls.map(w=>({l:long(w.r),street:w.r.Y<plot.y+.3&&w.r.X-w.r.x>w.r.Y-w.r.y}));
  // Terraces of the house are paved as well, and one can see right through to the ground in none of these areas.
  const driveway=facts.drive,paving=facts.paving-facts.drive+terrace,{deck}=facts,green=facts.lawn+facts.planting,shade=pergolaOn(h)?.roof;
  return {
    width,depth,area,house,front,spaces:Math.max(h.site.cars.length,Math.min(2,plan.bays.length)),driveway,paving,deck,green,pool,wells,wellCount,
    streetWall:sum(runs.filter(r=>r.street).map(r=>r.l)),fence:sum(runs.filter(r=>!r.street).map(r=>r.l)),walls,trees:Math.round(area/175),
    rim:area-footprint-wells-driveway-paving-deck-green-(pool?pool.w*pool.d:0),
    pergola:shade&&{w:dist(shade[0],shade[1]),d:dist(shade[1],shade[2])},
  };
}
const sum=(v:readonly number[])=>v.reduce((a,b)=>a+b,0);
