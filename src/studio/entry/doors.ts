import type { House,Leaf,Opening,Pt,Room,RoomUse,Wall } from '../../house/model';
import { inside,lengthOf,toWorld,wallQuad } from '../../house/geometry';
import { placesOf } from '../../house/scopes';
import { levelPlan,outdoor,outsideAt,sidesAt,type WallPlan } from '../../house/shell';
import { choose,selected,type Entrance as Look,type Styles } from '../../kit/designLibrary';
import { doorRanges } from '../../kit/frontDoor';
import { addOpening,drawOpening,editOpening,freeSpans,openingTypes,wallTop } from '../../plan/openings';
import { outlineOf,shownPieces } from '../../arrange/space';

/** An entrance of the house. `out` is the side of its wall that faces the open air: 1 is left of the wall's direction. */
export interface Entrance {id:string;name:string;level:number;room?:Room;plan:WallPlan;wall:Wall;opening:Opening;out:1|-1}
export const plainLeaf:Leaf={style:'paneled',color:'charred',half:0};
const cm=(m:number)=>Math.round(m*100);

/** Every entrance of the house, the one towards the street first. */
export function entrancesOf(h:House):Entrance[]{
  return placesOf(h).entry.flatMap(({id,name,level,room})=>{
    for(const plan of levelPlan(h,level).walls){
      const opening=plan.wall.openings.find(o=>o.id===id);
      if(opening)return [{id,name,level,room,plan,wall:plan.wall,opening,out:outsideAt(plan,opening)??(opening.side===1?-1:1)}];
    }
    return [];
  });
}
/** The leaf as one sees it, and the look from Styles that covers its own one. */
export function leafOf(h:House,o:Opening):{leaf:Leaf;look?:Look}{
  const own=o.leaf??plainLeaf,look=selected((h.design.styles??{}) as Styles,'entry',o.id);
  return look?{leaf:{...own,style:look.style,color:look.tone},look}:{leaf:own};
}
function withoutLook(h:House,id:string):House{
  const {styles,...rest}=h.design,book=(styles??{}) as Styles;
  if(!book.entry?.[id])return h;
  const next=choose(book,'entry',[id]);
  return {...h,design:Object.keys(next).length?{...rest,styles:next}:rest};
}
export const ownLeaf=(h:House,e:Entrance)=>withoutLook(h,e.id);
/** Another style or colour. It starts from what one sees, and takes the place of a look from Styles. */
export function dress(h:House,e:Entrance,change:Partial<Pick<Leaf,'style'|'color'>>):House{
  return editOpening(withoutLook(h,e.id),h.floors[e.level].id,e.id,{leaf:{...leafOf(h,e.opening).leaf,...change}});
}

// ---- Sizes ---------------------------------------------------------------------------------

/** Centimetres: the leaf that opens with its share of the frame, a bolted half leaf or 0, and the height. */
export interface DoorSize {width:number;half:number;height:number}
export function sizeOf(o:Opening):DoorSize{
  const w=cm(o.w),half=o.leaf?.half??0,pair=half>15&&half<w-50;
  return {width:pair?w-half:w,half:pair?half:0,height:cm(o.h)};
}
export const leastPair=doorRanges.width[0]+doorRanges.half[0];
/** The widest opening the wall has room for at this place, and the highest. */
export function roomFor(h:House,e:Entrance):{width:number;height:number}{
  const f=h.floors[e.level],mid=e.opening.at+e.opening.w/2,span=freeSpans(f.walls,e.wall,e.opening).find(([a,b])=>a<=mid&&b>=mid);
  return {width:Math.max(cm(e.opening.w),span?Math.floor((span[1]-span[0])*100+1e-6):0),height:Math.floor(wallTop(f,e.wall)*100+1e-6)};
}
const between=(v:number,lo:number,hi:number)=>Math.max(lo,Math.min(hi,v));
/** Keep the chosen sizes where they fit. Otherwise narrow the door, then leave out its half leaf. */
export function fitDoor({width,half}:Pick<DoorSize,'width'|'half'>,limit:number){
  const [w,W]=doorRanges.width,[s,S]=doorRanges.half;
  if(half>0&&limit>=leastPair){
    const side=between(half,s,Math.min(S,limit-w));
    return {half:side,width:between(width,w,Math.min(W,limit-side))};
  }
  return {half:0,width:between(width,Math.min(w,limit),Math.min(W,limit))};
}
/** Resize a door about its hinges. */
export function resize(h:House,e:Entrance,change:Partial<DoorSize>):House{
  const {opening:o}=e,was=sizeOf(o),room=roomFor(h,e),wide=change.width!==undefined||change.half!==undefined;
  const {width,half}=wide?fitDoor({...was,...change},room.width):was,w=wide?(width+half)/100:o.w;
  return editOpening(h,h.floors[e.level].id,e.id,{w,at:o.hinge==='b'?o.at+o.w-w:o.at,...(change.height!==undefined?{h:Math.min(change.height,room.height)/100}:{}),
    ...(half!==was.half?{leaf:{...(o.leaf??plainLeaf),half}}:{})});
}
/** A half leaf beside the one that opens. A wide single door is divided, a narrow one grows. */
export function pairOf({width}:DoorSize,limit:number):Pick<DoorSize,'width'|'half'>{
  const half=width>=doorRanges.width[1]?between(width-100,...doorRanges.half):45;
  return fitDoor(width+half>limit||width>=doorRanges.width[1]?{width:Math.min(width,limit)-half,half}:{width,half},limit);
}

// ---- Hinges --------------------------------------------------------------------------------

/** How a door turns, as somebody sees it who stands outside. */
export interface Turn {hinge:'left'|'right';opens:'in'|'out'}
export function turnOf(e:Pick<Entrance,'opening'|'out'>):Turn{
  const {opening:o,out}=e;
  return {hinge:(o.hinge==='b')===(out===1)?'left':'right',opens:(o.side??-out)===out?'out':'in'};
}
export function turn(h:House,e:Entrance,change:Partial<Turn>):House{
  const {hinge,opens}={...turnOf(e),...change};
  return editOpening(h,h.floors[e.level].id,e.id,{hinge:(hinge==='left')===(e.out===1)?'b':'a',side:opens==='out'?e.out:-e.out as 1|-1});
}

// ---- A house without a front door ----------------------------------------------------------

const welcome:Partial<Record<RoomUse,number>>={hall:5,living:3.5,stairs:3,dining:2,kitchen:1.5,room:1};
/** The best place for a front door: into the hall or the living room, towards the street, with nothing behind it. */
export function addEntrance(h:House):{house:House;id:string}|undefined{
  const f=h.floors[h.ground];
  if(!f)return;
  const plan=levelPlan(h,h.ground),type=openingTypes.find(t=>t.kind==='entrance')!,things=shownPieces(h,h.ground).map(p=>outlineOf(p));
  const steps=[...plan.up.flatMap(s=>s.treads.map(t=>t.poly)),...plan.down.flatMap(s=>s.holes)];
  let best:{wall:Wall;opening:Opening;score:number}|undefined;
  for(const w of plan.walls){
    const l=lengthOf(w.wall);
    if(w.wall.kind!=='wall'||l<1.2)continue;
    for(let u=.6;u<l-.5;u+=.2){
      const o=drawOpening(f,w.wall,type,u),out=o&&outsideAt(w,o);
      if(!o||!out||o.w<.9||o.h<1.95)continue;
      const {left,right}=sidesAt(w,o),room=out===1?right:left,worth=room&&!outdoor(room)?welcome[room.use]:undefined;
      if(!room||worth===undefined)continue;
      const at=(across:number,along=0):Pt=>toWorld(w.frame,w.frame.lo+o.at+o.w/2+along,across);
      const before=[.35,.8,1.2].flatMap(d=>[-.4,0,.4].map(a=>at(-out*(w.wall.t/2+d),a))),step=at(out*(w.wall.t/2+.6));
      if(before.some(([x,y])=>!inside(room.poly,x,y)||steps.some(p=>inside(p,x,y)))||f.walls.some(v=>v!==w.wall&&inside(wallQuad(v,.1),...step)))continue;
      // The street lies along the lower edge of the sheet.
      const taken=things.filter(p=>before.some(([x,y])=>inside(p,x,y))).length,score=worth-3*w.frame.c*out-taken*1.2-Math.abs(u-l/2)/l*.6;
      if(!best||score>best.score+1e-6)best={wall:w.wall,opening:o,score};
    }
  }
  return best&&addOpening(h,f.id,best.wall.id,{...best.opening,leaf:plainLeaf});
}
