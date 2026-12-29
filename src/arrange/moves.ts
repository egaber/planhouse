import { mm } from '../house/geometry';
import type { House,Piece,PieceEdit } from '../house/model';
import { onFloor } from '../plan/floors';
import { turnAngle } from '../plan/pieces';
import type { Place } from './space';

/** Where the pieces of a floor go: in the original, or as a change of the layout that is active. */
export function putPieces(h:House,level:number,places:ReadonlyMap<string,Place>):House{
  const {active}=h.layouts,floor=h.floors[level];
  if(active==='original')return onFloor(h,floor.id,f=>{
    let hit=false;
    const pieces=f.pieces.map(p=>{
      const to=places.get(p.id);
      if(!to)return p;
      const x=mm(to.x),y=mm(to.y),a=turnAngle(to.a);
      if(x===p.x&&y===p.y&&a===turnAngle(p.a))return p;
      hit=true;
      return {...p,x,y,a};
    });
    return hit?{...f,pieces}:f;
  });
  const book:Record<string,PieceEdit>={...h.layouts[active]};
  let hit=false;
  for(const p of floor.pieces){
    const to=places.get(p.id),old=book[p.id];
    if(!to)continue;
    const next=editTo(p,to,old);
    if(old&&next&&old.dx===next.dx&&old.dy===next.dy&&old.turn===next.turn||!old&&!next)continue;
    hit=true;
    if(next)book[p.id]=next;else delete book[p.id];
  }
  return hit?{...h,layouts:{...h.layouts,[active]:book}}:h;
}
/** What a layout has to say about a piece so that it stands at a place. Nothing, if that is where it is anyway. */
export function editTo(p:Piece,to:Place,old?:PieceEdit):PieceEdit|undefined{
  const cm=(v:number)=>Math.round(v*1000)/10,next:PieceEdit={dx:cm(to.x-p.x),dy:cm(to.y-p.y),turn:turnAngle(to.a-p.a),scale:old?.scale??100,...(old?.gone?{gone:true}:{})};
  return next.dx||next.dy||next.turn||next.scale!==100||next.gone?next:undefined;
}
/** The same for the picture while something is dragged, before it becomes part of the document. */
export function trialOf(h:House,level:number,places:ReadonlyMap<string,Place>):Record<string,PieceEdit>{
  const {active}=h.layouts,book:Record<string,PieceEdit>=active==='original'?{}:{...h.layouts[active]};
  for(const p of h.floors[level].pieces){
    const to=places.get(p.id);
    if(to)book[p.id]=editTo(p,to,book[p.id])??{dx:0,dy:0,turn:0,scale:100};
  }
  return book;
}

// ---- The way back ----------------------------------------------------------------------------

/** Keep how some pieces stood before a tool first moved them, what it brought along, and what it had no room for. */
export function remember(h:House,key:string,pieces:readonly Piece[],added:readonly string[]=[],away:readonly string[]=[]):House{
  const old=h.design.planned?.[key],known=new Set([...old?.pieces.map(p=>p.id)??[],...old?.added??[]]);
  return {...h,design:{...h.design,planned:{...h.design.planned,[key]:{pieces:[...old?.pieces??[],...pieces.filter(p=>!known.has(p.id))],added,away}}}};
}
/** Make a change, and remember how the pieces it touches stood in the plan. */
export function keeping(h:House,level:number,key:string,change:(h:House)=>House):House{
  const next=change(h),was=h.floors[level],now=next.floors[level];
  if(h.layouts.active!=='original'||was===now)return next;
  const old=h.design.planned?.[key],here=new Map(now.pieces.map(p=>[p.id,p])),before=new Set(was.pieces.map(p=>p.id)),touched=was.pieces.filter(p=>here.get(p.id)!==p);
  return remember(next,key,touched,[...(old?.added??[]).filter(id=>here.has(id)),...now.pieces.filter(p=>!before.has(p.id)).map(p=>p.id)],
    [...(old?.away??[]).filter(id=>!here.has(id)),...touched.filter(p=>!here.has(p.id)&&!old?.added.includes(p.id)).map(p=>p.id)]);
}
export function forget(h:House,key:string):House{
  if(!h.design.planned?.[key])return h;
  const {[key]:_,...planned}=h.design.planned,{planned:all,...design}=h.design;
  return {...h,design:Object.keys(planned).length?{...design,planned}:design};
}
/** What the plan had here, but an arrangement had no room for. */
export function putAway(h:House,level:number,key:string):readonly Piece[]{
  const plan=h.design.planned?.[key];
  if(!plan||h.layouts.active!=='original')return [];
  const here=new Set(h.floors[level].pieces.map(p=>p.id));
  return plan.pieces.filter(p=>plan.away.includes(p.id)&&!here.has(p.id));
}
const look=(p:Piece)=>JSON.stringify([p.k,p.x,p.y,turnAngle(p.a),p.w,p.d,p.style,p.seats,p.stools,p.fit,p.parts]);
/** Do the pieces of a group stand elsewhere than in the plan? */
export function movedFrom(h:House,level:number,key:string,ids:readonly string[]):boolean{
  const {active}=h.layouts;
  if(active!=='original')return ids.some(id=>{const e=h.layouts[active][id];return !!e&&!!(e.dx||e.dy||e.turn);});
  const plan=h.design.planned?.[key];
  if(!plan)return false;
  const now=new Map(h.floors[level].pieces.map(p=>[p.id,p]));
  return plan.added.some(id=>now.has(id))||plan.pieces.some(p=>{const q=now.get(p.id);return q?look(q)!==look(p):plan.away.includes(p.id);});
}
/** Put a group back as the plan has it. In a layout of its own only the moves are taken back. */
export function asPlanned(h:House,level:number,key:string,ids:readonly string[]):House{
  if(h.layouts.active!=='original')return putPieces(h,level,new Map(h.floors[level].pieces.filter(p=>ids.includes(p.id)).map(p=>[p.id,p])));
  const plan=h.design.planned?.[key];
  if(!plan)return h;
  const home=new Map(plan.pieces.map(p=>[p.id,p])),back=putAway(h,level,key);
  return forget(onFloor(h,h.floors[level].id,f=>({...f,pieces:[...f.pieces.filter(p=>!plan.added.includes(p.id)).map(p=>home.get(p.id)??p),...back]})),key);
}
