import type { Flight,House,Pt } from '../../house/model';
import { boundsOf,dist,inside,mid,unit,wallQuad } from '../../house/geometry';
import { trapAt } from '../../house/regions';
import { levelPlan,outdoor } from '../../house/shell';
import { onTread,soffit,stairOf,type Stair } from '../../house/stairs';
import { flightLook } from '../../kit/flights';
import type { Railing } from '../../kit/stairRails';
import { choose,type Styles } from '../../kit/designLibrary';
import { arcOf,climbOf,editFlight,flightWidths } from '../../plan/flights';

/** A flight of the house with the floor it starts on. `tag` names both floors it joins. */
export interface FlightAt {flight:Flight;stair:Stair;level:number;tag:string;name:string}
export function flightsOf(h:House):FlightAt[]{
  return h.floors.flatMap((f,level)=>{
    const above=h.floors[level+1],list=levelPlan(h,level).up;
    return above?list.map((stair,i):FlightAt=>{
      const no=list.length>1?` ${i+1}`:'';
      return {flight:f.flights.find(q=>q.id===stair.id)!,stair,level,tag:`${f.tag} – ${above.tag}${no}`,name:`${f.name} to ${above.name}${no&&` ·${no}`}`};
    }):[];
  });
}
/** Flights that are drawn on the top floor lead nowhere. */
export const deadEnds=(h:House)=>h.floors.at(-1)?.flights.filter(f=>f.path.length>1).length??0;

// ---- How they are built --------------------------------------------------------------------

type Look=Partial<Pick<ReturnType<typeof flightLook>,'stairs'|'railing'>>;
/** Another type or railing for some flights. It takes the place of their look from Styles and keeps its other half. */
export function build(h:House,ids:readonly string[],change:Look):House{
  const all=flightsOf(h).map(f=>f.flight.id),d=h.design,book=(d.styles??{}) as Styles;
  const now=new Map(all.map(id=>{const {stairs,railing}=flightLook(d,id);return [id,ids.includes(id)?{stairs:change.stairs??stairs,railing:change.railing??railing}:{stairs,railing}];}));
  // What most flights have holds for the house, and only the others are noted by themselves.
  const most=<T extends string>(list:readonly T[],usual:T)=>[...new Set([usual,...list])].map(v=>({v,n:list.filter(q=>q===v).length})).sort((a,b)=>b.n-a.n)[0].v;
  const stairs=most([...now.values()].map(v=>v.stairs),d.stairs??'original'),railing=most([...now.values()].map(v=>v.railing),d.railing??'mesh');
  const styles=choose(book,'stairs',ids.filter(id=>book.stairs?.[id])),flights=Object.fromEntries([...now].filter(([id])=>!styles.stairs?.[id]).flatMap(([id,v])=>{
    const own={...(v.stairs!==stairs?{stairs:v.stairs}:{}),...(v.railing!==railing?{railing:v.railing}:{})};
    return Object.keys(own).length?[[id,own] as const]:[];
  }));
  const {styles:_,flights:__,...rest}=d;
  return {...h,design:{...rest,stairs,railing,...(Object.keys(styles).length?{styles}:{}),...(Object.keys(flights).length?{flights}:{})}};
}
/** The flights without their looks from Styles. */
export function plain(h:House,ids:readonly string[]):House{
  const {styles,...rest}=h.design,next=choose((styles??{}) as Styles,'stairs',ids);
  return {...h,design:Object.keys(next).length?{...rest,styles:next}:rest};
}
export const railings=[['mesh','Mesh'],['bars','Bars'],['glass','Glass'],['iron','Iron'],['slats','Slats']] as const satisfies readonly (readonly [Railing,string])[];

// ---- How they walk -------------------------------------------------------------------------

/** Metres. `at` counts the step where the head comes closest to something. */
export interface Facts {risers:number;riser:number;going:number;width:number;headroom:number;at:number}
export const comfort={riser:.175,going:.26,width:.80,headroom:2.00} as const;
export function factsOf(h:House,{flight,stair,level}:Pick<FlightAt,'flight'|'stair'|'level'>):Facts{
  const {risers,riser,going}=climbOf(flight,h.floors[level].rise);
  let headroom=Infinity,at=0;
  for(const t of stair.treads){
    // Above the front edge and the middle, a hand away from the sides.
    const c:Pt=[t.poly.reduce((s,p)=>s+p[0],0)/t.poly.length,t.poly.reduce((s,p)=>s+p[1],0)/t.poly.length],[p,q]=t.front??[c,c];
    for(const k of [.12,.5,.88])for(const by of [.02,.5]){
      const e:Pt=[p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k],free=above(h,level,stair,e[0]+(c[0]-e[0])*by,e[1]+(c[1]-e[1])*by,t.h)-t.h;
      if(free<headroom-1e-6){headroom=free;at=Math.round(t.h/stair.step);}
    }
  }
  return {risers,riser,going,width:flight.w,headroom,at};
}
/** Height of the first thing over a step, above the floor it belongs to: a slab, a ceiling or the flight above. */
function above(h:House,level:number,own:Stair,x:number,y:number,from:number){
  let base=0,best=Infinity;
  for(let i=level;i<h.floors.length;i++){
    const plan=levelPlan(h,i);
    for(const s of plan.up){
      const t=s!==own&&s.treads.find(q=>onTread(q,x,y)),z=t?base+soffit(s,t):0;
      if(z>from+.3)best=Math.min(best,z);
    }
    if(trapAt(plan.lid,x,y)&&base+plan.floor.clear>from-.01)return Math.min(best,base+plan.floor.clear);
    base+=plan.floor.rise;
  }
  return best;
}
const cm=(m:number)=>(Math.round(m*1000)/10).toString();
/** What is not comfortable about a flight, in plain words. */
export function doubts(f:Facts):string[]{
  const out:string[]=[];
  if(f.riser>comfort.riser+.0005)out.push(`Steps of ${cm(f.riser)} cm are high for every day. Up to 17.5 cm is comfortable; a longer flight has room for more and lower steps.`);
  if(f.going<comfort.going-.0005)out.push(`Treads of ${cm(f.going)} cm are short. From 26 cm on, a whole foot rests on them.`);
  if(f.width<comfort.width-.0005)out.push(`${cm(f.width)} cm is narrow. With 80 cm or more, furniture can be carried up.`);
  if(f.headroom<comfort.headroom-.0005)out.push(`Only ${f.headroom.toFixed(2)} m of headroom above step ${f.at}. People need 2.00 m; a higher ceiling on this floor helps.`);
  return out;
}

// ---- What can be changed here --------------------------------------------------------------

/** Points along an outline, close enough to find any wall that crosses it. */
const around=(poly:readonly Pt[])=>poly.flatMap((a,i)=>{const b=poly[(i+1)%poly.length],n=Math.max(1,Math.ceil(dist(a,b)/.06));return Array.from({length:n},(_,k):Pt=>[a[0]+(b[0]-a[0])*k/n,a[1]+(b[1]-a[1])*k/n]);});
/** How much of a flight stands in walls or outside of the rooms, in samples. */
function astray(h:House,level:number,flight:Flight){
  const f=h.floors[level],walls=f.walls.filter(w=>w.kind!=='garden').map(w=>({q:wallQuad(w),b:boundsOf(wallQuad(w))})),rooms=f.rooms.filter(r=>!outdoor(r));
  let n=0;
  for(const t of stairOf(flight,f.rise).treads)for(const p of around(t.poly)){
    // A finger's width in from the edge, which may touch a wall.
    const u=unit(p,mid([t.box.x,t.box.y],[t.box.X,t.box.Y])),x=p[0]+u[0]*.012,y=p[1]+u[1]*.012;
    if(walls.some(({q,b})=>x>b.x&&x<b.X&&y>b.y&&y<b.Y&&inside(q,x,y))||!rooms.some(r=>inside(r.poly,x,y)))n++;
  }
  return n;
}
/** Widths from the least one up to where a wall is in the way, in centimetres. */
export function widthRange(h:House,{flight,level}:Pick<FlightAt,'flight'|'level'>):[number,number]{
  const now=Math.round(flight.w*100),before=astray(h,level,flight);
  let most=now;
  while(most<flightWidths[1]*100&&astray(h,level,{...flight,w:(most+1)/100})<=before)most++;
  return [Math.min(now,flightWidths[0]*100),most];
}
/** Ways to draw a flight with deeper or shorter treads: its foot moves along the first steps, its head stays. */
export function goings(h:House,{flight,level}:Pick<FlightAt,'flight'|'level'>):Map<number,readonly Pt[]>{
  const found=new Map<number,{path:readonly Pt[];by:number}>();
  if(arcOf(flight.path))return new Map();
  const {rise}=h.floors[level],[a,b]=flight.path,u=unit(b,a),before=astray(h,level,flight),l=Math.hypot(b[0]-a[0],b[1]-a[1]);
  for(let i=-150;i<=250;i++){
    const by=i/100;
    if(l+by<flight.w*.5+.55)continue;
    const path=[[a[0]+u[0]*by,a[1]+u[1]*by] as Pt,...flight.path.slice(1)],next={...flight,path},deep=climbOf(next,rise).going*100,wish=Math.round(deep),known=found.get(wish);
    if(wish<20||wish>36||Math.abs(deep-wish)>.6||known&&Math.abs(known.by)<=Math.abs(by)||by>0&&astray(h,level,next)>before)continue;
    found.set(wish,{path,by});
  }
  return new Map([...found].sort((p,q)=>p[0]-q[0]).map(([k,v])=>[k,v.path]));
}
export const setWidth=(h:House,{flight,level}:Pick<FlightAt,'flight'|'level'>,cm:number)=>editFlight(h,h.floors[level].id,flight.id,{w:cm/100});
export const setPath=(h:House,{flight,level}:Pick<FlightAt,'flight'|'level'>,path:readonly Pt[])=>editFlight(h,h.floors[level].id,flight.id,{path});
