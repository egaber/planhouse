import { outdoorUses,type Floor,type House,type Opening,type Pt,type Room,type Wall } from '../house/model';
import { areaOf,heartOf,inside,lengthOf,mid,solidSpans,toSegment,wallQuad } from '../house/geometry';
import { passable } from '../house/nav';
import { roomAt } from '../house/rooms';
import { outdoor,sidesAt,wallPlans,type WallPlan } from '../house/shell';
import { stairOf } from '../house/stairs';
import { flat,mounted,pieceName } from './catalog';
import { climbOf,cornersOf,openingName,posts,type Picked } from './edit';
import { bothEnds,cross,dirOf,dot,go,holders,less,offLine,slack } from './joints';

/** Something about a floor that its owner should know. `grave` ones cannot be built like this. */
export interface Problem {level:string;text:string;grave:boolean;at?:Pt;pick?:Picked}

const cm=(m:number)=>`${Math.round(m*100)} cm`;
const beside=(p:WallPlan)=>[...new Map([...p.left,...p.right].flatMap(s=>s.room?[[s.room.id,s.room] as const]:[])).values()];
/** A wall by the rooms it stands between. */
export function wallName(f:Pick<Floor,'rooms'>,w:Wall){
  const [plan]=wallPlans({walls:[w],rooms:f.rooms}),rooms=plan?beside(plan):[],out=plan&&(plan.left.some(s=>outdoor(s.room))||plan.right.some(s=>outdoor(s.room)));
  const kind={wall:out?'Outer wall':'Wall',glass:'Balustrade',parapet:'Parapet',garden:'Garden wall'}[w.kind];
  return rooms.length===2&&!out?`${kind} between ${rooms[0].name} and ${rooms[1].name}`:rooms.length?`${kind} of ${rooms[0].name}`:kind;
}
/** Whether a step from a to b goes through a wall instead of one of its openings. */
function through(a:Pt,b:Pt,w:Wall){
  const d=less(b,a),e=less(w.b,w.a),n=cross(d,e),s=cross(less(w.a,a),e)/n,u=cross(less(w.a,a),d)/n*lengthOf(w);
  return Math.abs(n)>1e-6&&s>.02&&s<.98&&u>0&&u<lengthOf(w)&&!w.openings.some(o=>u>o.at&&u<o.at+o.w);
}
/** Whether two convex outlines cover some of the same floor. */
const meet=(p:readonly Pt[],q:readonly Pt[])=>![[p,q],[q,p]].some(([r])=>r.some((a,i)=>{
  const b=r[(i+1)%r.length],n:Pt=[b[1]-a[1],a[0]-b[0]],[u,v]=[p,q].map(s=>s.map(c=>dot(c,n)));
  return Math.max(...u)<=Math.min(...v)||Math.max(...v)<=Math.min(...u);
}));
export interface Named {pick:Picked;name:string}
/** Everything on a floor by name and room, for a list to choose from. */
export function thingsOn(f:Floor):{group:string;list:Named[]}[]{
  const where=(name:string,r?:Room)=>r?`${name} · ${r.name}`:name;
  const all:{group:string;list:Named[]}[]=[
    {group:'Rooms',list:f.rooms.map(r=>({pick:{kind:'room',id:r.id},name:r.name}))},
    {group:'Doors and windows',list:wallPlans(f).flatMap(p=>p.wall.openings.map((o):Named=>{const {left,right}=sidesAt(p,o);return {pick:{kind:'opening',id:o.id},name:where(openingName(o),left??right)};}))},
    {group:'Stairs',list:f.flights.map((s,i)=>({pick:{kind:'flight',id:s.id},name:f.flights.length>1?`Stairs ${i+1}`:'Stairs'}))},
    {group:'Furniture',list:f.pieces.map(p=>({pick:{kind:'piece',id:p.id},name:where(pieceName(p),roomAt(f,p.x,p.y))}))},
  ];
  return all.flatMap(({group,list})=>list.length?[{group,list:[...list].sort((a,b)=>a.name.localeCompare(b.name))}]:[]);
}
const known=new WeakMap<Floor,{on:readonly unknown[];list:Problem[]}>();
export function problemsOf(h:House,index:number):Problem[]{
  const f=h.floors[index],on=[h.floors[index-1],h.floors[index+1],h.ground],old=known.get(f);
  if(old&&old.on.every((v,i)=>v===on[i]))return old.list;
  const list=find(h,index).sort((a,b)=>Number(b.grave)-Number(a.grave));
  known.set(f,{on,list});
  return list;
}
function find(h:House,index:number):Problem[]{
  const f=h.floors[index],below=h.floors[index-1],out:Problem[]=[],say=(text:string,grave:boolean,pick?:Picked,at?:Pt)=>out.push({level:f.id,text,grave,...(pick?{pick}:{}),...(at?{at}:{})});
  if(!f.walls.length){say('This level is empty. Draw its outer walls first.',false);return out;}
  const plans=wallPlans(f),entered=new Set<string>(),lit=new Set<string>();
  for(const p of plans){
    const w=p.wall,l=lengthOf(w),order=[...w.openings].sort((a,b)=>a.at-b.at),place=(o:Opening)=>go(w.a,dirOf(w),o.at+o.w/2);
    order.forEach((o,i)=>{
      const {left,right}=sidesAt(p,o),pick:Picked={kind:'opening',id:o.id},name=openingName(o).toLowerCase(),where=(left??right)?.name;
      for(const r of [left,right])if(r)(passable(o)?entered:lit).add(r.id);
      if(o.kind==='sliding'||o.kind==='door'&&outdoor(left)!==outdoor(right))for(const r of [left,right])if(r)lit.add(r.id);
      if(o.at<-.002||o.at+o.w>l+.002)say(`The ${name}${where?` of ${where}`:''} runs past the end of its wall.`,true,pick,place(o));
      else if(i&&o.at<order[i-1].at+order[i-1].w-.002)say(`Two openings overlap in the wall of ${where??'this level'}.`,true,pick,place(o));
      else if(posts(f.walls,w).some(([a,b])=>b>o.at+.02&&a<o.at+o.w-.02))say(`A wall runs into the ${name}${where?` of ${where}`:''}.`,false,pick,place(o));
      if(o.sill+o.h>(w.h??f.clear)+.002)say(`The ${name}${where?` of ${where}`:''} is higher than its wall.`,true,pick,place(o));
    });
    for(const e of bothEnds){
      if(w.kind!=='wall'||holders(f.walls,w,e).length)continue;
      const near=f.walls.filter(v=>v.id!==w.id).map(v=>({v,gap:toSegment(w[e],v.a,v.b).distance-v.t/2})).filter(q=>q.gap>slack&&q.gap<.4).sort((a,b)=>a.gap-b.gap)[0];
      if(near)say(`A wall stops ${cm(near.gap)} short of the next one, so the rooms beside it run together.`,true,{kind:'wall',id:w.id},w[e]);
    }
  }
  f.walls.forEach((w,i)=>{for(const v of f.walls.slice(i+1))if(lengthOf(w)>.3&&lengthOf(v)>.3&&Math.abs(cross(dirOf(w),dirOf(v)))<.02&&[mid(v.a,v.b),mid(w.a,w.b)].some((m,k)=>{const q=k?v:w;return Math.abs(offLine(m,q))<.04&&toSegment(m,q.a,q.b).t>.02&&toSegment(m,q.a,q.b).t<.98;}))
    say('Two walls lie on top of each other. Delete one of them.',true,{kind:'wall',id:v.id},mid(v.a,v.b));});
  const arrive=below?.flights.filter(s=>s.path.length>1).map(s=>s.path.at(-1)!)??[],reached=(r:Room)=>entered.has(r.id)||[...f.flights.flatMap(s=>s.path),...arrive].some(p=>inside(r.poly,...p));
  for(const r of f.rooms){
    if(outdoorUses.includes(r.use)||r.use==='void'||r.use==='lift'||areaOf(r.poly)<1)continue;
    const pick:Picked={kind:'room',id:r.id},at=heartOf(r.poly).at;
    if(!reached(r))say(`${r.name} has no door.`,false,pick,at);
    if((r.use==='bedroom'||r.use==='living'||r.use==='kitchen'||r.use==='office')&&!lit.has(r.id)&&index>=h.ground)say(`${r.name} has no window.`,false,pick,at);
  }
  for(const s of f.flights){
    if(s.path.length<2)continue;
    const pick:Picked={kind:'flight',id:s.id},c=climbOf(s,f.rise),at=s.path[0];
    if(index===h.floors.length-1)say('These stairs lead nowhere: there is no level above.',false,pick,at);
    else{
      const top=h.floors[index+1],[a,b]=stairOf(s,f.rise).head,land=go(mid(a,b),dirOf({a:s.path.at(-2)!,b:s.path.at(-1)!}),.35);
      if(top.rooms.length&&!top.rooms.some(r=>r.use!=='void'&&inside(r.poly,...land)))say(`These stairs do not arrive in a room of ${top.name}.`,false,pick,s.path.at(-1));
    }
    if(f.walls.some(w=>w.kind==='wall'&&s.path.some((p,i)=>i>0&&through(s.path[i-1],p,w))))say('The stairs run through a wall.',false,pick,at);
    if(c.feel==='steep')say(`The stairs are steep: risers of ${(c.riser*100).toFixed(1)} cm and treads of ${Math.round(c.going*100)} cm. Make them longer.`,c.going<.2,pick,at);
  }
  if(h.floors.length>1&&index<h.floors.length-1&&!f.flights.length&&!f.pieces.some(p=>p.k==='lift'))say(`Nothing leads up to ${h.floors[index+1].name} yet. Add stairs.`,false);
  if(index===h.ground&&!f.walls.some(w=>w.openings.some(o=>o.kind==='entrance')))say('The house has no entrance door yet.',false);
  for(const p of f.pieces){
    if(p.k==='rug'||mounted(p.k)||flat(p.k))continue;
    // It may stand in a doorway, but not in a wall or a window.
    const body=cornersOf({...p,w:Math.max(.02,p.w-.06),d:Math.max(.02,p.d-.06)});
    if(f.walls.some(w=>w.kind==='wall'&&solidSpans({...w,openings:w.openings.filter(passable)}).some(([a,b])=>meet(body,wallQuad(w,-.01,a,b)))))say(`The ${pieceName(p).toLowerCase()} stands in a wall.`,false,{kind:'piece',id:p.id},[p.x,p.y]);
  }
  return out;
}
