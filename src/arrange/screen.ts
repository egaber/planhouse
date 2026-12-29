import { clamp,dist,inside,mm,reach } from '../house/geometry';
import { newId,type House,type Piece,type Pt,type Room } from '../house/model';
import { placed,type Placed } from '../house/nav';
import { placedPoint } from '../kit/plan';
import { onFloor } from '../plan/floors';
import { editTo,forget,remember } from './moves';
import { groupOf } from './seating';
import { apart,facing,fits,frontOf,move,outlineOf,rightOf,shownPieces,spaceOf,type Place,type Sized,type Space } from './space';

/** What a living room looks at: a television on a cabinet, one with a fireplace, or a screen that comes down from the ceiling. */
export type ScreenKind='tv'|'fire'|'film';
export const screenKind=(p:Pick<Piece,'k'|'style'>):ScreenKind=>p.k==='cinema'?'film':p.k==='media'&&p.style===1?'fire':'tv';
type Look=Pick<Piece,'k'|'w'|'d'|'style'>;
const usual:Readonly<Record<ScreenKind,Look>>={tv:{k:'media',w:2,d:.42,style:0},fire:{k:'media',w:2.9,d:.42,style:1},film:{k:'cinema',w:2.6,d:.2,style:0}};
const least:Readonly<Record<ScreenKind,number>>={tv:1.2,fire:2.1,film:1.6};
/** The way back to the television of the plan is kept apart from that of the seats. */
export const screenKey=(room:Room)=>`${room.id}-screen`;
export const screenIn=(h:House,level:number,room:Room):Placed|undefined=>groupOf(h,level,room)?.screen
  ??shownPieces(h,level).find(p=>(p.k==='media'||p.k==='cinema'||p.k==='wallTv')&&inside(room.poly,p.x,p.y));

/** Metres of windows and doors behind something that stands at a wall. */
const behind=(s:Space,p:Sized)=>s.edges.reduce((sum,e)=>{
  if(apart(e.angle,p.a)>3)return sum;
  const [x,y]=placedPoint(p,0,p.d/2),dx=x-e.a[0],dy=y-e.a[1],t=dx*e.u[0]+dy*e.u[1],w=p.w*(p.scale??1)/2;
  return Math.abs(dx*e.n[0]+dy*e.n[1])>.15?sum:sum+e.gaps.reduce((v,g)=>v+Math.max(0,Math.min(t+w,g.hi)-Math.max(t-w,g.lo)),0);
},0);
/** A picture that suits the distance it is seen from, and the height of the room. */
function filmWidth(h:House,level:number,far:number){
  const {clear}=h.floors[level];
  return Math.round(clamp(far*.68+.18,least.film,Math.min(3.6,(clear-1.03)*16/9+.18))*20)/20;
}
/** Something else in the place of a piece, its back on the same wall: as wide as there is room, and not far from the middle. */
function atWall(s:Space,q:Placed,{w,d}:Look,to:ScreenKind):Sized|undefined{
  const k=q.scale??1,back=placedPoint(q,0,q.d/2),front=frontOf(q.a),right=rightOf(q.a),clear=fits(s,[outlineOf(q)],{clear:true}),glass=behind(s,q)+.02;
  let best:{p:Sized;score:number}|undefined;
  for(let v=w;v>=Math.min(w,least[to])-1e-6;v-=.1)for(let i=-10;i<=10;i++)for(const off of [0,.02,.05]){
    const t=i*.1,score=v-Math.abs(t)*.8-off;
    if(best&&score<=best.score)continue;
    const [x,y]=move(move(back,right,t),front,off+d*k/2),p:Sized={x:mm(x),y:mm(y),a:q.a,w:mm(v),d,...(q.scale===undefined?{}:{scale:q.scale})};
    // A screen may come down before a window.
    if((to==='film'||behind(s,p)<=glass)&&fits(s,[outlineOf(p)],{clear}))best={p,score};
  }
  return best?.p;
}
function sameWall(p:Piece,q:Piece){
  const [x,y]=placedPoint(p,0,p.d/2),[u,v]=placedPoint(q,0,q.d/2),front=frontOf(q.a);
  return apart(p.a,q.a)<.1&&Math.abs((x-u)*front[0]+(y-v)*front[1])<.08&&Math.hypot(x-u,y-v)<1.1;
}
/** Exchange a piece in the plan. In the layouts its back stays on the wall where they have it. */
function become(h:House,level:number,old:Piece,next:Piece,at?:Place):House{
  const {active}=h.layouts;
  const book=(name:'A'|'B')=>{
    const edits=h.layouts[name],edit=edits[old.id],to=name===active?at:edit&&stay(placed(old,edit),next.d);
    if(!to)return edits;
    const {[old.id]:_,...rest}=edits,now=editTo(next,to,edit);
    return now?{...rest,[old.id]:now}:rest;
  };
  return onFloor({...h,layouts:{active,A:book('A'),B:book('B')}},h.floors[level].id,f=>({...f,pieces:f.pieces.map(p=>p.id===old.id?next:p)}));
}
/** Where a piece stands with another depth, its back where it was. */
function stay(q:Placed,d:number):Place{
  const [x,y]=move([q.x,q.y],frontOf(q.a),(d-q.d)/2*(q.scale??1));
  return {x:mm(x),y:mm(y),a:q.a};
}
/** Change what the room looks at, or bring it in. Undefined if there is no room for it. */
export function switchScreen(h:House,level:number,room:Room,to:ScreenKind):House|undefined{
  const key=screenKey(room),now=screenIn(h,level,room);
  if(!now)return bringScreen(h,level,room,to);
  if(screenKind(now)===to)return h;
  const old=h.floors[level].pieces.find(p=>p.id===now.id)!,home=h.design.planned?.[key]?.pieces.find(p=>p.id===now.id),own=h.layouts.active==='original';
  const next=home&&screenKind(home)===to?home:undefined,rest=own?old:stay(old,(next??usual[to]).d);
  // Still at the wall where the plan has it: there it goes, also when its successor had to step aside.
  if(next&&sameWall(old,next))return forget(become(h,level,old,next,own?next:stay(now,next.d)),key);
  const s=spaceOf(h,level,room,p=>p.id===now.id),sofa=groupOf(h,level,room)?.main,look=next??{...usual[to],...(to==='film'?{w:filmWidth(h,level,sofa?dist([sofa.x,sofa.y],placedPoint(now,0,now.d/2))-sofa.d/2:3.4)}:{})};
  const at=atWall(s,now,look,to);
  if(!at)return;
  const {k,d,style}=look;
  return remember(become(h,level,old,{...old,k,d,style,w:at.w,...(own?{x:at.x,y:at.y,a:old.a}:rest)},at),key,[old],h.design.planned?.[key]?.added??[]);
}
/** A room that looks at nothing gets a screen on the wall that suits its seats, or on the best wall there is. */
function bringScreen(h:House,level:number,room:Room,to:ScreenKind):House|undefined{
  const s=spaceOf(h,level,room),sofa=groupOf(h,level,room)?.main,{d}=usual[to];
  let best:{p:Sized;score:number}|undefined;
  for(const e of s.edges)for(let w=usual[to].w;w>=least[to]-1e-6;w-=.2)for(let t=w/2+.05;t<=e.l-w/2-.05;t+=.1){
    const at=move(move(e.a,e.u,t),e.n,d/2+.005),p:Sized={x:mm(at[0]),y:mm(at[1]),a:Math.round(e.angle*10)/10,w:mm(w),d},glass=behind(s,p);
    if(glass>.02&&to!=='film'||!fits(s,[outlineOf(p)],{clear:true}))continue;
    const seat:Pt|undefined=sofa&&[sofa.x,sofa.y],far=seat?dist(seat,at):reach(room.poly,at,e.n),off=seat?Math.max(apart(sofa!.a,facing(seat,at)),apart(e.angle,facing(at,seat))):0;
    const score=w*.6-glass*.8-(seat?Math.min(off,60)/22+Math.abs(far-3.2)*.35:Math.abs(t/e.l-.5)-Math.min(far,4)*.3-e.l*.05);
    if(!best||score>best.score)best={p,score};
  }
  if(!best)return;
  const id=newId('p'),{k,style}=usual[to];
  return remember(onFloor(h,h.floors[level].id,f=>({...f,pieces:[...f.pieces,{id,k,style,...best!.p}]})),screenKey(room),[],[id]);
}
/** The television of the plan, where the plan has it. A layout keeps it at its own wall. */
export function screenBack(h:House,level:number,room:Room):House{
  const key=screenKey(room),plan=h.design.planned?.[key],floor=h.floors[level];
  if(!plan)return h;
  const [home]=plan.pieces,old=home&&floor.pieces.find(p=>p.id===home.id),own=h.layouts.active==='original',now=old&&placed(old,own?undefined:h.layouts[h.layouts.active as 'A'|'B'][old.id]);
  const next=old&&now?become(h,level,old,home,own?home:stay(now,home.d)):h;
  return forget(onFloor(next,floor.id,f=>({...f,pieces:f.pieces.filter(p=>!plan.added.includes(p.id))})),key);
}
