import { furnishFloor,type Mark } from '../house/furnish';
import { boundsOf,cm,dist,heartOf,inside,lengthOf,mm,unit,wallQuad } from '../house/geometry';
import { defaultLayouts,defaultRoof,defaultSite,levelNames,newId,type Flight,type Floor,type House,type Opening,type Pt,type Room,type SheetRef,type Wall } from '../house/model';
import { layAreas,loops,outline,totalArea,components,type Trap } from '../house/regions';
import { nameFor,refreshRooms,roomAt } from '../house/rooms';
import { wallPlans } from '../house/shell';
import { climbOf } from '../plan/flights';
import { finish,type FoundPlan } from './floor';

/** A plan and the storey a person or the sheet has given it: 0 on the ground, −1 below, 1 above. */
export interface Chosen {plan:FoundPlan;storey:number;/** The drawing it was read from, in metres of the plan. */sheet?:SheetRef}

const shift=(f:Floor,dx:number,dy:number):Floor=>{
  const p=([x,y]:Pt):Pt=>[mm(x+dx),mm(y+dy)];
  return dx||dy?{...f,walls:f.walls.map(w=>({...w,a:p(w.a),b:p(w.b)})),rooms:f.rooms.map(r=>({...r,poly:r.poly.map(p)})),pieces:f.pieces.map(q=>({...q,x:mm(q.x+dx),y:mm(q.y+dy)})),
    flights:f.flights.map(s=>({...s,path:s.path.map(p)})),...(f.sheet?{sheet:{...f.sheet,x:mm(f.sheet.x+dx),y:mm(f.sheet.y+dy)}}:{})}:f;
};
const grid=.1;
/** Walls as cells of a grid, thick ones first. */
function cellsOf(f:Floor){
  const on=new Map<string,number>();
  for(const w of f.walls){
    const l=lengthOf(w),u=unit(w.a,w.b),weight=w.t>.17?2:1;
    for(let s=0;s<=l;s+=grid)on.set(`${Math.round((w.a[0]+u[0]*s)/grid)},${Math.round((w.a[1]+u[1]*s)/grid)}`,weight);
  }
  return on;
}
/** How far to move a floor so that it stands on the walls of the one below. */
export function offsetOf(lower:Floor,upper:Floor):Pt{
  const lines=(f:Floor,axis:0|1)=>f.walls.filter(w=>Math.abs(w.a[axis]-w.b[axis])<.02).map(w=>({at:w.a[axis],l:lengthOf(w)*(w.t>.17?2:1)})).sort((a,b)=>b.l-a.l).slice(0,14);
  const steps=(axis:0|1)=>{
    const votes=new Map<number,number>([[0,.01]]);
    for(const a of lines(lower,axis))for(const b of lines(upper,axis)){const d=Math.round((a.at-b.at)/.05)*.05;for(const e of [-.05,0,.05]){const k=Math.round((d+e)*100)/100;votes.set(k,(votes.get(k)??0)+Math.sqrt(a.l*b.l)*(e?.5:1));}}
    return [...votes].sort((p,q)=>q[1]-p[1]).slice(0,16).map(([d])=>d);
  };
  const below=cellsOf(lower),above=[...cellsOf(upper)].map(([k,v])=>[...k.split(',').map(Number),v] as [number,number,number]),stairs=(f:Floor)=>f.flights.map(s=>{const b=boundsOf(s.path);return [(b.x+b.X)/2,(b.y+b.Y)/2] as Pt;}),lifts=(f:Floor)=>f.rooms.filter(r=>r.use==='lift').map(r=>heartOf(r.poly).at);
  const shafts=lifts(lower).flatMap(a=>lifts(upper).map((b):[Pt,Pt]=>[a,b])),pairs:[Pt,Pt][]=[...stairs(lower).flatMap(a=>stairs(upper).map((b):[Pt,Pt]=>[a,b])),...shafts],all=above.reduce((n,c)=>n+c[2],0)||1;
  const dxs=steps(0),dys=steps(1);
  for(const [a,b] of pairs){dxs.push(cm(a[0]-b[0]));dys.push(cm(a[1]-b[1]));}
  let best:Pt=[0,0],most=-Infinity;
  const score=(dx:number,dy:number)=>{
    const i=Math.round(dx/grid),j=Math.round(dy/grid);
    let hit=0;
    for(const [x,y,v] of above){
      if(below.has(`${x+i},${y+j}`))hit+=v;
      else if(below.has(`${x+i+1},${y+j}`)||below.has(`${x+i-1},${y+j}`)||below.has(`${x+i},${y+j+1}`)||below.has(`${x+i},${y+j-1}`))hit+=v*.6;
    }
    // Stairs and lifts run through all floors in the same place.
    const same=pairs.filter(([a,b])=>dist(a,[b[0]+dx,b[1]+dy])<.45).length;
    // A shaft is straight, even where an upper floor juts out over the walls below.
    const plumb=Math.max(0,...shafts.map(([a,b])=>1-dist(a,[b[0]+dx,b[1]+dy])/.3));
    return hit/all+Math.min(.5,same*.22)+plumb*.8-Math.hypot(dx,dy)*.002;
  };
  for(const dx of new Set(dxs))for(const dy of new Set(dys)){const s=score(dx,dy);if(s>most){most=s;best=[dx,dy];}}
  // The exact position from the walls that lie on each other now.
  const fine=(axis:0|1)=>{
    const near=lines(lower,axis).flatMap(a=>lines(upper,axis).map(b=>({d:a.at-b.at-best[axis],l:Math.min(a.l,b.l)}))).filter(q=>Math.abs(q.d)<.09),sum=near.reduce((n,q)=>n+q.l,0);
    return sum?near.reduce((n,q)=>n+q.d*q.l,0)/sum:0;
  };
  return [cm(best[0]+fine(0)),cm(best[1]+fine(1))];
}

/**
 * Walls that stand on each other were read a centimetre or two apart. They get the same line and thickness, as they have
 * in the building, and what is fixed to them moves along.
 */
export function stacked(upper:Floor,lower:Floor):Floor{
  let f=upper;
  for(const axis of [0,1] as const){
    const along=1-axis as 0|1,flat=(w:Wall)=>Math.abs(w.a[axis]-w.b[axis])<.002,reach=(w:Wall)=>[Math.min(w.a[along],w.b[along]),Math.max(w.a[along],w.b[along])],shifts=new Map<number,{to:number;l:number}>(),thick=new Map<string,number>();
    for(const w of f.walls){
      if(!flat(w)||w.kind!=='wall'||lengthOf(w)<1)continue;
      const [lo,hi]=reach(w),near=lower.walls.filter(v=>flat(v)&&v.kind==='wall'&&Math.abs(v.a[axis]-w.a[axis])<.07&&Math.abs(v.t-w.t)<.09).map(v=>{const [a,b]=reach(v);return {v,shared:Math.min(b,hi)-Math.max(a,lo)};}).sort((p,q)=>q.shared-p.shared)[0];
      if(!near||near.shared<Math.min(1,(hi-lo)*.4))continue;
      thick.set(w.id,near.v.t);
      const at=w.a[axis],before=shifts.get(at);
      if(!before||near.shared>before.l)shifts.set(at,{to:near.v.a[axis],l:near.shared});
    }
    if(!shifts.size)continue;
    // Everything on such a line moves with it; other lines stay where they are.
    const move=(p:Pt):Pt=>{const s=shifts.get(p[axis]);if(!s)return p;const q:Pt=[...p];q[axis]=s.to;return q;};
    const walls=f.walls.map(w=>({...w,a:move(w.a),b:move(w.b),...(thick.has(w.id)?{t:thick.get(w.id)!}:{})})),lines=[...shifts].map(([from,{to}])=>({from,by:to-from}));
    const carried=(p:Pt)=>lines.filter(l=>Math.abs(p[axis]-l.from)<.75).sort((a,b)=>Math.abs(p[axis]-a.from)-Math.abs(p[axis]-b.from))[0]?.by??0;
    f={...f,walls,rooms:refreshRooms(f.rooms,walls),pieces:f.pieces.map(p=>axis?{...p,y:mm(p.y+carried([p.x,p.y]))}:{...p,x:mm(p.x+carried([p.x,p.y]))})};
  }
  return f;
}
/** Turn a flight round if one could not get onto it from below or off it above. */
function climbing(f:Flight,lower:Floor,upper:Floor):Flight{
  const step=(from:Pt,to:Pt):Pt=>{const u=unit(from,to);return [to[0]+u[0]*.45,to[1]+u[1]*.45];};
  const standing=(floor:Floor,[x,y]:Pt)=>{const r=roomAt(floor,x,y);return r?r.use==='void'?-1:1:floor.walls.some(w=>inside(wallQuad(w),x,y))?-1:-.4;};
  const p=f.path,start=step(p[1],p[0]),end=step(p.at(-2)!,p.at(-1)!),up=standing(lower,start)+standing(upper,end),down=standing(lower,end)+standing(upper,start);
  return down>up+.1?{...f,path:[...p].reverse()}:f;
}
/** The open side of a flight: where there is no wall along it. */
function railed(f:Flight,floor:Floor):Flight{
  let left=0,right=0;
  for(let i=1;i<f.path.length;i++){
    const a=f.path[i-1],b=f.path[i],u=unit(a,b),l=dist(a,b);
    for(let s=.2;s<l;s+=.2)for(const side of [1,-1]){
      const x=a[0]+u[0]*s-u[1]*side*(f.w/2+.12),y=a[1]+u[1]*s+u[0]*side*(f.w/2+.12);
      if(floor.walls.some(w=>inside(wallQuad(w,.03),x,y))){if(side>0)left++;else right++;}
    }
  }
  return {...f,rail:left>right?-1:1};
}

/** The stairs between two floors. Both plans show them, the lower one often only up to the cut and the upper one as a whole. */
function flightsBetween(lower:Floor,upper:Floor,from:readonly [FoundPlan,FoundPlan],top:boolean,used:readonly Pt[]):{flight:Flight;/** The drawing says which end is lower. */told:boolean}[]{
  const middle=(f:Flight):Pt=>{const b=boundsOf(f.path);return [(b.x+b.X)/2,(b.y+b.Y)/2];},near=(a:Pt,b:Pt)=>dist(a,b)<1.7;
  const all=([[lower,from[0],false],[upper,from[1],true]] as const).flatMap(([floor,plan,high])=>floor.flights.map((f,i)=>({f,at:middle(f),high,sure:plan.climbs[i]??.5,way:plan.ways[i]??0}))),spots:(typeof all)[]=[];
  for(const c of all){const s=spots.find(q=>near(q[0].at,c.at));if(s)s.push(c);else spots.push([c]);}
  const both=spots.filter(s=>s.some(c=>c.high)&&s.some(c=>!c.high)),mine=spots.filter(s=>s.every(c=>!c.high)&&!used.some(u=>near(u,s[0].at))),lowOnly=spots.filter(s=>s.every(c=>!c.high)),highOnly=spots.filter(s=>s.every(c=>c.high));
  const chosen=both.length?[...both,...top?highOnly:[]]:mine.length?mine:lowOnly.length?lowOnly:highOnly,feel={comfortable:1,long:.6,steep:.3};
  return chosen.map(s=>{
    const {f}=s.map(c=>({c,score:feel[climbOf(c.f,lower.rise).feel]+c.sure*.5+(c.high?top?.35:.1:0)})).sort((a,b)=>b.score-a.score)[0].c;
    // Numbers on the steps or a word beside them say where they begin. So does the lower plan, where only the first steps
    // are drawn dark. A floor in the middle also shows the stairs that go on from there: what it says counts less.
    const weight=(c:typeof s[number])=>Math.abs(c.way)-(!c.high?-.5:top?0:1.5),told=s.filter(c=>c.way&&weight(c)>.5).sort((a,b)=>weight(b)-weight(a))[0];
    if(!told)return {flight:f,told:false};
    const start=told.way>0?told.f.path[0]:told.f.path.at(-1)!;
    return {flight:dist(start,f.path[0])>dist(start,f.path.at(-1)!)+.2?{...f,path:[...f.path].reverse()}:f,told:Math.abs(told.way)>1};
  });
}

/**
 * Stairs that run on in the same place begin above each other. Otherwise one would step off the lower flight under the
 * first steps of the next. Where the lower plan only shows them up to the cut, the plan above knows their whole shape.
 */
export function inLine(floors:readonly (readonly {flight:Flight;told:boolean}[])[],rises:readonly number[]):Flight[][]{
  const out=floors.map(l=>l.map(q=>({...q}))),turned=(f:Flight):Flight=>({...f,path:[...f.path].reverse()});
  for(let i=out.length-2;i>=0;i--)for(const low of out[i]){
    const a=boundsOf(low.flight.path),high=out[i+1].find(({flight})=>{const b=boundsOf(flight.path);return dist([(a.x+a.X)/2,(a.y+a.Y)/2],[(b.x+b.X)/2,(b.y+b.Y)/2])<1.7&&Math.min(a.X,b.X)-Math.max(a.x,b.x)>-.3&&Math.min(a.Y,b.Y)-Math.max(a.y,b.y)>-.3;});
    if(!high)continue;
    const [s,e]=[low.flight.path[0],low.flight.path.at(-1)!],[S,E]=[high.flight.path[0],high.flight.path.at(-1)!],same=dist(s,S)+dist(e,E)<=dist(s,E)+dist(e,S)+.1;
    if(!same){if(low.told&&!high.told){high.flight=turned(high.flight);high.told=true;}else low.flight=turned(low.flight);}
    if(high.flight.path.length>low.flight.path.length&&low.flight.path.length<5&&climbOf(high.flight,rises[i]).feel!=='steep')low.flight={...high.flight,id:low.flight.id};
  }
  return out.map(l=>l.map(q=>q.flight));
}
type Cover=Trap<1>[];
const cover=(f:Floor):Cover=>layAreas([...f.walls.map(w=>({poly:wallQuad(w),tag:1 as const})),...f.rooms.map(r=>({poly:r.poly,tag:1 as const}))]);
const polys=(c:Cover)=>components(c).map(part=>({area:totalArea(part),poly:loops(outline(part)).sort((a,b)=>Math.abs(shoelace(b))-Math.abs(shoelace(a)))[0]})).filter(q=>q.poly?.length>2);
const shoelace=(p:readonly Pt[])=>p.reduce((s,[x,y],i)=>{const [X,Y]=p[(i+1)%p.length];return s+x*Y-X*y;},0)/2;
/** The bare roof of the floor below becomes a terrace wherever a glazed door leads out to it. */
function terraces(upper:Floor,lower:Floor):Floor{
  const mine=cover(upper),bare=layAreas([...cover(lower).map(t=>({poly:corner(t),tag:1 as const})),...mine.map(t=>({poly:corner(t),tag:null}))]),spots=polys(bare).filter(q=>q.area>2.6&&q.poly.length<40);
  if(!spots.length)return upper;
  const reached=new Set<number>(),plans=wallPlans(upper);
  const walls=upper.walls.map(w=>{
    const p=plans.find(q=>q.wall===w);
    if(!p||!w.openings.length)return w;
    let changed=false;
    const openings=w.openings.map((o):Opening=>{
      const u=o.at+o.w/2,c=p.frame.c,s=p.frame.s;
      for(const side of [1,-1]){
        const x=w.a[0]+c*u-s*side*(w.t/2+.4),y=w.a[1]+s*u+c*side*(w.t/2+.4),i=spots.findIndex(q=>inside(q.poly,x,y));
        if(i<0)continue;
        if(o.kind==='window'&&o.w<1.5)return o;
        reached.add(i);
        if(o.kind==='window'){changed=true;return {...o,kind:'sliding',sill:0,h:cm(Math.min(2.4,upper.clear-.3)),hinge:'a'};}
      }
      return o;
    });
    return changed?{...w,openings}:w;
  });
  const rooms=[...reached].map((i):Room=>({id:newId('r'),name:nameFor('terrace'),use:'terrace',poly:spots[i].poly}));
  return rooms.length?{...upper,walls,rooms:[...upper.rooms,...rooms]}:upper;
}
const corner=(t:Trap<unknown>):Pt[]=>[[t.x0,t.y],[t.X0,t.y],[t.X1,t.Y],[t.x1,t.Y]];

/** Put the floors on top of each other and make a house of them. */
export function houseOf(chosen:readonly Chosen[],furnish=true):House{
  const order=[...chosen].sort((a,b)=>a.storey-b.storey),ground=Math.max(0,order.findIndex(c=>c.storey>=0)),floors:Floor[]=[],marks:Mark[][]=[];
  for(const [i,{plan,sheet}] of order.entries()){
    let f:Floor={...finish(plan,i-ground),...(sheet?{sheet}:{})};
    const [dx,dy]=i?offsetOf(floors[i-1],f):[0,0];
    f=shift(f,dx,dy);
    if(i)f=stacked(f,floors[i-1]);
    floors.push(f);marks.push(plan.marks.map(m=>({...m,at:[m.at[0]+dx,m.at[1]+dy]})));
  }
  const below=order.slice(0,ground).length,names=levelNames(below,floors.length-1-below);
  floors.forEach((f,i)=>{
    const here=order[i].plan.level,next=order[i+1]?.plan.level,gap=here!==undefined&&next!==undefined?next-here:order[i].storey===0&&next!==undefined&&next>2?next:order[i+1]?.storey===0&&here!==undefined&&here<-2?-here:undefined;
    const rise=gap!==undefined&&gap>2.3&&gap<5.5?cm(gap):cm(Math.max(3.05,f.clear+.3));
    floors[i]={...f,...names[i],rise,clear:cm(Math.min(f.clear,rise-.22))};
  });
  // A stair belongs to the floor it starts on, and both floors show it.
  const stairs:{flight:Flight;told:boolean}[][]=[];
  for(let i=0;i<floors.length;i++){
    const up=floors[i+1],before=stairs[i-1]?.map(({flight:s}):Pt=>{const b=boundsOf(s.path);return [(b.x+b.X)/2,(b.y+b.Y)/2];})??[];
    stairs.push(up?flightsBetween(floors[i],up,[order[i].plan,order[i+1].plan],i+2===floors.length,before).map(({flight,told})=>{const f={...flight,id:newId('s')};return {flight:told?f:climbing(f,floors[i],up),told};}):[]);
  }
  inLine(stairs,floors.map(f=>f.rise)).forEach((flights,i)=>{floors[i]={...floors[i],flights:flights.map(f=>railed(f,floors[i]))};});
  for(let i=1;i<floors.length;i++)if(i>ground)floors[i]=terraces(floors[i],floors[i-1]);
  return {version:1,floors:furnish?floors.map((f,i)=>({...f,pieces:furnishFloor(f,floors[i-1],undefined,marks[i])})):floors,ground,roof:defaultRoof,site:defaultSite,layouts:defaultLayouts,design:{}};
}

/** Which storey each plan is, from what the sheets say; the rest in the order they came. */
export function storeysOf(plans:readonly FoundPlan[]):number[]{
  const known=plans.map(p=>p.storey===9?undefined:p.storey??(p.level!==undefined?Math.abs(p.level)<.5?0:p.level<0?-1:Math.max(1,Math.round(p.level/3.3)):undefined)),used=new Set<number>(),out:number[]=Array(plans.length).fill(NaN);
  // The clearest words first. Two plans cannot be the same floor.
  plans.forEach((p,i)=>{const k=known[i];if(k!==undefined&&p.storey!==undefined&&!used.has(k)){out[i]=k;used.add(k);}});
  plans.forEach((p,i)=>{
    if(!Number.isNaN(out[i])||known[i]===undefined||p.storey===9)return;
    let k=known[i]!;
    while(used.has(k))k+=k<0?-1:1;
    out[i]=k;used.add(k);
  });
  plans.forEach((p,i)=>{
    if(!Number.isNaN(out[i])||p.storey===9)return;
    let k=0;
    while(used.has(k))k++;
    out[i]=k;used.add(k);
  });
  plans.forEach((_,i)=>{if(Number.isNaN(out[i])){const k=Math.max(-1,...used)+1;out[i]=k;used.add(k);}});
  return out;
}
/** The drawing under a floor, cut out of the picture it was read from. */
export const sheetRef=(blob:string,width:number,height:number,scale:number,left:number,top:number):SheetRef=>({blob,width,height,scale,x:mm(left),y:mm(top)});
