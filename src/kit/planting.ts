import { chance,drift } from '../garden/field';
import type { HerbKind } from './plants';
import type { SpeciesId } from './foliage';
import type { GroundMap,WallRun,YardPlan,YardTree } from './yardPlans';

/** What grows in a garden, in plan metres. Tall plants stand at the walls, low ones at the edges. */
export interface Shrub {id:SpeciesId;x:number;y:number;h:number;r:number;turn:number}
/** A plant trained on a garden wall. `turn` points it into the garden. */
export interface Climber {id:SpeciesId;x:number;y:number;turn:number;width:number;height:number}
export interface Clump {kind:HerbKind;x:number;y:number;size:number;turn:number;hue:number;stretch:number;level?:number}
/** Leaves of one picture that have dropped under the trees. */
export interface Litter {picture:string;length:number;tint:[number,number,number];spots:Omit<Clump,'kind'>[]}
export interface Planting {trees:Shrub[];shrubs:Shrub[];climbers:Climber[];clumps:Clump[];litter:Litter[]}

const kinds:Record<YardTree['crown'],SpeciesId[]>={light:['feather','citrus','myrtle'],broad:['shade'],olive:['olive'],screen:['column']};
/** Trees of one kind take turns. */
function speciesOf(trees:readonly YardTree[]):SpeciesId[]{
  const n:Partial<Record<YardTree['crown'],number>>={};
  return trees.map(({crown})=>{const i=n[crown]=(n[crown]??-1)+1;return kinds[crown][i%kinds[crown].length];});
}
/** Radius kept free around each plant, the open bed it needs, its distance from a wall and the size it grows to. */
const habit:Record<HerbKind,{room:number;clear:number;wall:number;size:[number,number]}>={
  fountain:{room:.36,clear:.27,wall:.46,size:[.78,1.02]},agapanthus:{room:.30,clear:.22,wall:.30,size:[.80,1.05]},lavender:{room:.25,clear:.16,wall:.24,size:[.82,1.12]},
  arum:{room:.33,clear:.25,wall:.36,size:[.75,1.0]},fern:{room:.28,clear:.18,wall:.32,size:[.78,1.08]},
  gazania:{room:.17,clear:.09,wall:.12,size:[.85,1.15]},vinca:{room:.16,clear:.09,wall:.12,size:[.80,1.10]},mondo:{room:.15,clear:.07,wall:.10,size:[.75,1.15]},
};
/** Plants that are already in the ground, by square metre. */
class Taken {
  private at=new Map<number,{x:number;y:number;room:number}[]>();
  add(x:number,y:number,room:number){
    const k=Math.floor(x)*8192+Math.floor(y),list=this.at.get(k);
    if(list)list.push({x,y,room});else this.at.set(k,[{x,y,room}]);
  }
  fits(x:number,y:number,room:number){
    const i=Math.floor(x),j=Math.floor(y);
    for(let a=i-1;a<=i+1;a++)for(let b=j-1;b<=j+1;b++)for(const t of this.at.get(a*8192+b)??[])if(Math.hypot(t.x-x,t.y-y)<=(t.room+room)*.88)return false;
    return true;
  }
}
const most={shrubs:24,clumps:260,climbers:9};
export interface Soil {
  ground:GroundMap;
  /** Metres of open bed around a point. A wall behind a plant is not a path in front of it. */
  clear(x:number,y:number):number;
  /** Metres to the nearest wall of the plot. */
  wall(x:number,y:number):number;
}
export function plantingFor(y:YardPlan,{ground,clear,wall}:Soil):Planting{
  const {area}=y,seed=y.id.length*31+y.id.charCodeAt(0),r=chance(9000+seed),patch=drift(seed);
  // In a large garden the plants stand a little farther apart, so that all beds get some.
  const beds=ground.areas().bed,loose=Math.min(1.7,Math.max(1,Math.sqrt(beds/42))),pitch=.13*loose;
  const spots:{x:number;y:number;clear:number;wall:number;shade:boolean;q:number}[]=[];
  for(let v=area.y+pitch/2;v<area.Y;v+=pitch)for(let u=area.x+pitch/2;u<area.X;u+=pitch){
    const x=u+(r()-.5)*.09,Y=v+(r()-.5)*.09,q=r();
    if(ground.at(x,Y)!=='bed')continue;
    const free=clear(x,Y);
    if(free>=.06)spots.push({x,y:Y,clear:free,wall:wall(x,Y),shade:y.trees.some(t=>t.crown!=='olive'&&Math.hypot(t.x-x,t.y-Y)<t.r*.62),q});
  }
  const taken=new Taken(),order=spots.sort((a,b)=>a.q-b.q),shrubs:Shrub[]=[],clumps:Clump[]=[];
  for(const t of y.trees)taken.add(t.x,t.y,t.crown==='screen'?.40:.20);
  for(const f of y.fittings)if(f.k==='shower')taken.add(f.x,f.y,.45);
  for(const s of order){
    if(shrubs.length>=most.shrubs)break;
    if(s.clear<.35||s.wall>.85||s.wall<.34||s.shade||!taken.fits(s.x,s.y,.50*loose))continue;
    const flowering=patch(s.x*.34+5,s.y*.34)>.5,h=.72+.42*r();
    shrubs.push({id:flowering?'plumbago':'pittosporum',x:s.x,y:s.y,h,r:.42+.12*r(),turn:r()*6.28});
    taken.add(s.x,s.y,.46*loose);
  }
  const grow=(share:number,choose:(s:typeof spots[number],n:number)=>HerbKind|undefined)=>{
    for(const s of order){
      if(clumps.length>=most.clumps*share)return;
      const kind=choose(s,patch(s.x*.62,s.y*.62));
      if(!kind)continue;
      const {room,clear,wall,size:[low,high]}=habit[kind];
      if(s.clear<clear||s.wall<wall||!taken.fits(s.x,s.y,room*loose))continue;
      clumps.push({kind,x:s.x,y:s.y,size:low+(high-low)*r(),turn:r()*6.28,hue:r()*1.2-.6,stretch:.88+.26*r()});
      taken.add(s.x,s.y,room*loose);
    }
  };
  // The same plant in one drift, then the next: tall clumps, lavender, and carpets along the edges.
  grow(.35,(s,n)=>s.shade?(n>.5?'arum':'fern'):n<.30?'agapanthus':n>.72?'fountain':undefined);
  grow(.62,(s,n)=>s.shade?undefined:n<.36?'agapanthus':'lavender');
  grow(1,(s,n)=>s.shade?(n>.45?'vinca':'mondo'):n>.60?'gazania':n>.36?'mondo':'vinca');
  clumps.push(...boxed(y,r));
  const climbers=climbersFor(y,ground,r),ids=speciesOf(y.trees);
  const trees=y.trees.map((t,i):Shrub=>({id:ids[i],x:t.x,y:t.y,h:t.h,r:t.r*(t.crown==='screen'?1.15:1.25),turn:i*2.4+t.x}));
  return {trees,shrubs,climbers,clumps,litter:litterFor(y,ground,ids,climbers,r)};
}

/** Raised planters and the bowl on the terrace table. */
function boxed(y:YardPlan,r:()=>number):Clump[]{
  const out:Clump[]=[],kinds=['lavender','vinca','gazania','fern'] as const;
  y.fittings.forEach((f,i)=>{
    const a=f.a*Math.PI/180,at=(u:number,v:number)=>({x:f.x+u*Math.cos(a)-v*Math.sin(a),y:f.y+u*Math.sin(a)+v*Math.cos(a)});
    if(f.k==='dining')for(const u of f.w>1.5?[-.21,0,.21]:[0])out.push({kind:u?'lavender':'fern',...at(u,0),size:u?.44:.40,turn:r()*6.28,hue:r()-.5,stretch:u?.80:1,level:.772});
    if(f.k!=='planter')return;
    const wide=f.w>f.d,long=Math.max(f.w,f.d)-.24,deep=Math.min(f.w,f.d),rows=deep>.55?2:1,n=Math.max(2,Math.round(long/.24));
    for(let j=0;j<rows;j++)for(let k=0;k<n;k++){
      const u=((k+.5)/n-.5)*long,v=(j-(rows-1)/2)*deep*.42+(r()-.5)*.04;
      out.push({kind:kinds[(Math.floor(k/3)+j+i)%kinds.length],...at(wide?u:v,wide?v:u),size:.62+.16*r(),turn:r()*6.28,hue:r()-.5,stretch:1,level:f.h-.07});
    }
  });
  return out;
}
const tops={drive:.004,flag:.004,tile:.004,slab:.004,coping:.018,deck:.023,lawn:.012,bed:-.040};
function litterFor(y:YardPlan,ground:GroundMap,ids:readonly SpeciesId[],climbers:Climber[],r:()=>number):Litter[]{
  const drop:Partial<Record<SpeciesId,[string,number,[number,number,number]]>>={
    shade:['laurel',.078,[1.9,1.25,.55]],citrus:['laurel',.082,[2.1,1.6,.5]],feather:['leaflet',.055,[2.2,1.7,.5]],myrtle:['birch',.058,[2.2,1.1,.5]],
    bougainvillea:['bract',.034,[1,1,1]],
  };
  const out=new Map<string,Litter>();
  const scatter=(id:SpeciesId,x:number,v:number,reach:number,count:number)=>{
    const d=drop[id];
    if(!d)return;
    const [picture,length,tint]=d,key=picture+tint.join();
    if(!out.has(key))out.set(key,{picture,length,tint,spots:[]});
    for(let i=0;i<count;i++){
      const a=r()*6.28,q=reach*Math.sqrt(r())*(.35+.95*r()),X=x+Math.cos(a)*q,Y=v+Math.sin(a)*q,on=ground.at(X,Y);
      if(!on||on==='water'||y.fittings.some(f=>Math.hypot(f.x-X,f.y-Y)<Math.max(f.w,f.d)*.55))continue;
      out.get(key)!.spots.push({x:X,y:Y,level:tops[on],size:.7+.5*r(),turn:r()*6.28,hue:r()*1.6-.8,stretch:.3+1.1*r()});
    }
  };
  const share=Math.min(1,14/Math.max(1,y.trees.length));
  y.trees.forEach((t,i)=>scatter(ids[i],t.x,t.y,t.r*1.25,Math.round(26*t.r*share)));
  for(const c of climbers)scatter(c.id,c.x+Math.sin(c.turn)*.55,c.y-Math.cos(c.turn)*.55,1.25,34);
  return [...out.values()].filter(l=>l.spots.length);
}

interface Face {x:number;y:number;/** The angle that a climber turns to, and a step away from the wall. */turn:number;out:readonly [number,number]}
/** The sides of a wall that have soil at their foot. */
function faces({r}:WallRun,ground:GroundMap,at:number):Face[]{
  const all:Face[]=r.Y-r.y>r.X-r.x?[{x:r.X,y:at,turn:Math.PI/2,out:[1,0]},{x:r.x,y:at,turn:-Math.PI/2,out:[-1,0]}]:[{x:at,y:r.y,turn:0,out:[0,-1]},{x:at,y:r.Y,turn:Math.PI,out:[0,1]}];
  return all.filter(f=>ground.at(f.x+f.out[0]*.14,f.y+f.out[1]*.14)==='bed');
}
function climbersFor(y:YardPlan,ground:GroundMap,r:()=>number):Climber[]{
  const out:Climber[]=[],total=y.walls.reduce((s,{r:w})=>s+Math.max(w.X-w.x,w.Y-w.y),0),step=Math.max(3.05,total/most.climbers);
  for(const run of y.walls){
    const upright=run.r.Y-run.r.y>run.r.X-run.r.x,from=upright?run.r.y:run.r.x,to=upright?run.r.Y:run.r.X;
    for(let t=from+Math.min(step/2,Math.max(.9,(to-from)/2));t<to-.8;t+=step*(.92+.16*r()))for(const {x,y:v,turn,out:[p,q]} of faces(run,ground,t)){
      // It needs soil at its foot and no hedge in front of it.
      if([-.9,.9].some(d=>ground.at(x+p*.14+(upright?0:d),v+q*.14+(upright?d:0))!=='bed'))continue;
      if(y.trees.some(k=>k.crown==='screen'&&Math.hypot(k.x-x,k.y-v)<1.3))continue;
      out.push({id:'ivy',x,y:v,turn,width:.86+.26*r(),height:(.90+.12*r())*run.h/1.6});
    }
  }
  // One or two of them flower: the ones seen across the water, or across the lawn.
  const centre=y.pool?[(y.pool.water.x+y.pool.water.X)/2,(y.pool.water.y+y.pool.water.Y)/2]:[(y.area.x+y.area.X)/2,(y.area.y+y.area.Y)/2];
  const best=[...out].sort((a,b)=>Math.hypot(a.x-centre[0],a.y-centre[1])-Math.hypot(b.x-centre[0],b.y-centre[1]));
  // They grow a little through the wall, which nobody may see from the street.
  for(const c of best.filter(c=>c.height>.8).filter((_,i)=>i===0||i===3))c.id='bougainvillea';
  return out;
}
