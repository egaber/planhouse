import { selected } from '../kit/designLibrary';
import { chairsAt,round,tableHeight } from '../kit/diningFit';
import { top as worktop } from '../kit/kitchen';
import { islandSeats } from '../kit/kitchenFit';
import type { Perch } from '../kit/person';
import { item,placedPoint } from '../kit/plan';
import type { ArmchairStyle } from '../kit/seating';
import type { Fitting } from '../kit/yardPlans';
import { entryUnit } from '../house/entryUnit';
import type { Design,Pt } from '../house/model';
import type { Placed,Pose,Walk } from '../house/nav';
import { roomAt } from '../house/rooms';
import { outdoor } from '../house/shell';
import type { LevelModel } from './level';

/**
 * Every place in the house and the garden where a person can sit or lie, wherever the furniture
 * stands now. Each seat is described the way its maker drew it: from the front edge to the back
 * rest. How far back somebody sits, and whether his feet reach the floor, depends on his height.
 */
export type SeatKind='bench'|'sofa'|'armchair'|'chair'|'desk'|'stool'|'garden'|'bed'|'sunbed'|'toilet';
export interface Form {
  /** Front edge and back rest, measured along the seat from its centre; the front is negative. */
  edge:number;back?:number;
  top:number;lean?:number;
}
export interface Seat {
  kind:SeatKind;level:number;
  /** The piece it belongs to, its place on it, and how it is turned there. */
  unit:Placed;at:Pt;turn:number;form:Form;
  /** Which of the places on this piece it is, and whether that is one of the garden plan. */
  slot:number;yard?:boolean;
  /** The number of a chair that can be drawn out from its table. */
  chair?:number;
  table?:{height:number;edge:number};
  rail?:{height:number;ahead:number};
  /** Where his head goes, or where a back rest begins to rise at this angle. */
  bunk?:{top:number;head:number;pillow:number;raise:number;aside:number};
}

const sofaForms={
  plain:(d:number):Form=>({edge:-.474*d,back:.132*d,top:.462,lean:.10}),
  bench:(d:number):Form=>({edge:-.5*d,back:.137*d,top:.452,lean:.08}),
  modular:(d:number):Form=>({edge:-.49*d,back:.154*d,top:.425,lean:.12}),
};
const armchairForms:Record<ArmchairStyle,(d:number)=>Form>={
  upholstered:d=>({edge:-.48*d,back:.257*d-.10,top:.418,lean:.16}),
  sling:d=>({edge:-.41*d,back:.30*d,top:.385,lean:.34}),
};
const cane:Form={edge:-.205,back:.118,top:.482,lean:.03};
const oakChair:Form={edge:-.203,back:.20,top:.476,lean:.03};
const softChair:Form={edge:-.196,back:.165,top:.466,lean:.03};
const patioChair:Form={edge:-.22,back:.17,top:.475,lean:.05};
const stool:Form={edge:-.212,back:.165,top:.652};
const gardenForm=(d:number):Form=>({edge:-d/2+.007,back:d/2-.26,top:.43,lean:.10});
const stoolRail={height:.282,ahead:.155};

/** The middle of every cushion of a sofa. */
const bays=(w:number,arms:number,n:number)=>Array.from({length:n},(_,j)=>(j-(n-1)/2)*(w-arms)/n);

/** The seats of one piece of furniture. `clear` is the height of the room. */
export function seatsOfPiece(i:Placed,level:number,d:Design,floorId='',clear=2.6,outside=false):Seat[]{
  if(i.gone)return [];
  const {w,d:deep}=i,style=selected(d.styles??{},'seating',floorId);
  const seat=(kind:SeatKind,x:number,y:number,turn:number,form:Form,more:Partial<Seat>={}):Seat=>({kind,level,unit:i,at:[x,y],turn,form,slot:0,...more});
  switch(i.k){
    case 'sofa':return bays(w,style?.sofa==='modular'?0:.31,i.style===3||w>2.3?3:2).map(x=>seat('sofa',x,0,0,sofaForms[style?.sofa??'plain'](deep)));
    case 'armchair':return [seat('armchair',0,0,0,armchairForms[i.style===2?'upholstered':style?.chair??d.chairs??'upholstered'](deep))];
    case 'lounge':return [seat(outside?'garden':'armchair',0,0,0,{edge:-.455*deep,back:.27*deep,top:.462,lean:.12})];
    case 'patioSeat':return bays(w,.15,w>1?3:1).map(x=>seat('garden',x,0,0,gardenForm(deep)));
    case 'toilet':return [seat('toilet',0,0,0,{edge:-.448*deep,back:.24*deep,top:.478})];
    case 'desk':return [seat('desk',0,-deep*.56,180,cane,{chair:0,table:{height:.777,edge:-.06*deep}})];
    case 'dining':return chairsAt(i).map((c,chair)=>{
      // How far the middle of the chair is from the edge of the table.
      const off=round(i)?Math.hypot(c.x,c.y)-w/2:Math.max(Math.abs(c.x)-w/2,Math.abs(c.y)-deep/2);
      return seat('chair',c.x,c.y,c.a,i.style===1?softChair:oakChair,{chair,table:{height:tableHeight,edge:-off}});
    });
    case 'island':{
      const pulls=d.stools?.[i.id];
      return islandSeats(i,pulls).map(c=>seat('stool',c.x,c.y,c.a,stool,{chair:c.slot,rail:stoolRail,table:{height:worktop,edge:(i.fit==='pine'?-.072:.085)-(pulls?.[c.slot]??0)/100}}));
    }
    case 'bed':{
      // The covers of the large bed lie lower than the quilt on the others.
      const large=i.style===2,top=large?.592:.622;
      return [-1,1].map(side=>seat('bed',side*w/2,-deep*.06,side*90,{edge:-.02,top},
        {bunk:{top,head:deep/2-(large?.17:.11),pillow:.16,raise:0,aside:w>1.4?w*.24:0}}));
    }
    // A plant stands at its right end.
    case 'shoeBench':return [seat('bench',-.175,0,0,{edge:-deep/2,back:deep/2,top:.45})];
    case 'entryCloset':{
      const {bench:{seat:s,opening,reverse,seatTop},x,y,depth}=entryUnit(i,clear,d);
      // Not on the plant or the cushions in its niche.
      return [seat('bench',x+s.x+opening*(reverse?.33:.66),y,0,{edge:-depth/2,back:depth/2-.03,top:seatTop})];
    }
  }
  return [];
}
/** The seats among the garden furniture. */
export function seatsOfFitting(f:Fitting,index:number,level:number):Seat[]{
  const unit:Placed={...item('patioSeat',f.x,f.y,f.w,f.d,f.a),id:`yard${index}`};
  const seat=(kind:SeatKind,form:Form,more:Partial<Seat>={},at:Pt=[0,0],turn=0):Seat=>({kind,level,unit,at,turn,form,slot:0,yard:true,...more});
  switch(f.k){
    case 'stool':return [seat('stool',stool,{chair:index,rail:stoolRail,table:{height:.93,edge:.02}})];
    case 'chair':return [seat('chair',patioChair,{chair:index,table:{height:.76,edge:-.16}})];
    case 'sofa':case 'armchair':case 'lounge':return bays(f.w,.15,f.w>1?3:1).map(x=>seat('garden',gardenForm(f.d),{},[x,0]));
    case 'bench':return bays(f.w,.2,2).map(x=>seat('bench',{edge:-f.d/2,top:.433},{},[x,0]));
    case 'sunbed':return [-1,1].map(side=>seat('sunbed',{edge:-.02,top:.335},{bunk:{top:.335,head:.32,pillow:-.05,raise:.72,aside:0}},[side*f.w/2,-f.d*.06],side*90));
  }
  return [];
}
/** All seats of a floor, and those of the garden if it lies at the level of this floor. */
export function seatsOn(m:Pick<LevelModel,'plan'|'pieces'|'design'>|undefined,garden:readonly Fitting[]=[]):Seat[]{
  if(!m)return [];
  const {plan:{index,floor},pieces,design}=m,count=(list:Seat[])=>list.map((s,slot):Seat=>({...s,slot}));
  return [...pieces.flatMap(i=>count(seatsOfPiece(i,index,design,floor.id,floor.clear,outdoor(roomAt(floor,i.x,i.y))))),...garden.flatMap((f,k)=>count(seatsOfFitting(f,k,index)))];
}
/** The place a seat takes in the plan of its floor, front towards negative y like all furniture. */
export function placeOfSeat({unit,at,turn}:Seat):Placed{
  const [x,y]=placedPoint(unit,...at);
  return {...unit,x,y,a:unit.a+turn};
}

/** The recorded body: thigh, pelvis to back and to belly, hip to crown, and hip to where the back rises on a sunbed, for a height of 1.82 m. */
const body={height:1.8218,thigh:.398,behind:.17,belly:.145,trunk:.50,above:.925,bend:.271};
export const sittingEye=(top:number,cm:number)=>top+.76*cm/160;

/**
 * How a person of this height sits there, coming from where he stands now. Nothing if he cannot
 * get to it. Without `from` he may come from anywhere, like somebody who is brought to the seat.
 */
export function perchFor(seat:Seat,cm:number,walk:Walk,from?:Pose,near=1.25):Perch|undefined{
  const {level}=seat,size=cm/100/body.height,floor=walk.plans[level].z;
  const reaches=(to:Pt)=>{
    if(!walk.standing(level,...to))return false;
    if(!from)return true;
    const q=walk.move(from,to[0]-from.x,to[1]-from.y);
    return Math.abs(q.h-floor)<.02&&Math.hypot(q.x-to[0],q.y-to[1])<.03;
  };
  const home=placeOfSeat(seat),scale=home.scale??1,{edge,back,top,lean=0}=seat.form,yaw=home.a*Math.PI/180+Math.PI;
  // Knees just past the front edge, or against the back rest if the seat is shallower than that.
  const deepest=back===undefined?Infinity:back*scale-body.behind*size,wished=edge*scale+body.thigh*size-.02;
  const hipAt=seat.bunk?Math.min(wished,.16):Math.min(wished,deepest);
  // His chair is drawn out until there is room for him before the table, as far as the wall behind it allows.
  const wish=seat.table&&seat.chair!==undefined?body.belly*size+.012-hipAt+seat.table.edge*scale:0;
  let room=0;
  while(room<wish&&walk.clearAt(...placedPoint(home,0,.25+(.17+room)/scale),floor))room+=.03;
  const pull=wish<.015?0:Math.min(wish,room);
  const [hx,hy]=placedPoint(home,0,pull/scale),i={...home,x:hx,y:hy},hip=placedPoint(i,0,hipAt/scale);
  // On a deep sofa he slides forward and leans further back instead.
  const slack=Number.isFinite(deepest)?Math.max(0,deepest-hipAt):0,rest=Math.min(.42,lean+Math.atan(slack/(body.trunk*size)));
  const spot=(x:number,y:number)=>placedPoint(i,x/scale,y/scale),front=edge*scale;
  const table=seat.table&&{height:seat.table.height*scale,ahead:hipAt+pull-seat.table.edge*scale};
  const tucked=!!table&&table.ahead<.42*size+.18;
  const doors=(tucked?[[-.52,.05],[.52,.05],[-.42,.46],[.42,.46],[0,.62],[-.70,.30],[.70,.30],[0,.80]]:
    [...[.24,.34,.18].flatMap(y=>[0,-.22,.22,-.45,.45].map(x=>[x,front-y])),...seat.bunk?[]:[[-.66,-.1],[.66,-.1],[-.66,-.4],[.66,-.4]]]).map(([x,y])=>spot(x,y));
  const [x,y]=from?[from.x,from.y]:hip,far=(p:Pt)=>Math.hypot(p[0]-x,p[1]-y);
  // One who is brought there stands up where there is room for it, not on the coffee table.
  const start=doors.filter(p=>!from||far(p)<near+.35).sort((a,b)=>far(a)-far(b)).find(reaches)??(from?undefined:walk.near(level,...doors[0],2));
  if(!start)return;
  const perch:Perch={hip,yaw,top:floor+top*scale,floor,lean:rest,path:[start]};
  if(table&&table.ahead<.62*size)perch.table=table;
  if(pull)perch.pull=pull;
  if(seat.rail)perch.rail={height:seat.rail.height*scale,ahead:seat.rail.ahead*scale+hipAt};
  if(tucked){
    // Slip in from the side that he comes from.
    const left=spot(-.34,hipAt),right=spot(.34,hipAt),gap=(p:Pt)=>Math.hypot(p[0]-start[0],p[1]-start[1]);
    perch.side=gap(left)<=gap(right)?left:right;
  }
  if(seat.bunk){
    const {unit,bunk}=seat,s=unit.scale??1,side=Math.sign(seat.at[0]);
    // On a back rest his hips lie well before its foot, however tall he is, or his back would sink into the cushion.
    const along=bunk.raise?(bunk.head-.065)*s-body.bend*size:bunk.head*s-body.above*size;
    perch.bunk={hip:placedPoint(unit,side*bunk.aside,along/s),yaw:unit.a*Math.PI/180+Math.PI,top:floor+bunk.top*s,pillow:bunk.pillow,raise:bunk.raise};
  }
  return perch;
}

export interface Offer {seat:Seat;perch:Perch}
/** The seat he most likely means: close by, and in the direction he looks. */
export function seatNear(seats:readonly Seat[],from:Pose,yaw:number,cm:number,walk:Walk,reach=1.25):Offer|undefined{
  if(Math.abs(from.h-(walk.plans[from.level]?.z??Infinity))>.02)return;
  const u=-Math.sin(yaw),v=Math.cos(yaw);
  const ranked=seats.flatMap(seat=>{
    if(seat.level!==from.level)return [];
    const i=placeOfSeat(seat),x=i.x-from.x,y=i.y-from.y,far=Math.hypot(x,y);
    if(far>reach+.35)return [];
    const facing=far<.05?1:(x*u+y*v)/far;
    return facing<.15?[]:[{seat,score:far*(1.75-facing)}];
  }).sort((a,b)=>a.score-b.score);
  for(const {seat} of ranked.slice(0,5)){
    const perch=perchFor(seat,cm,walk,from,reach);
    if(perch)return {seat,perch};
  }
}
/** The seat nearest to a point of a floor, for somebody who is brought there. */
export function seatAt(seats:readonly Seat[],[x,y]:Pt,cm:number,walk:Walk,reach=1.6):Offer|undefined{
  const ranked=seats.map(seat=>{const i=placeOfSeat(seat);return {seat,far:Math.hypot(i.x-x,i.y-y)};}).filter(s=>s.far<reach).sort((a,b)=>a.far-b.far);
  for(const {seat} of ranked){
    const perch=perchFor(seat,cm,walk);
    if(perch)return {seat,perch};
  }
}
