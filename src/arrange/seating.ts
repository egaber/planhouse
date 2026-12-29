import { clamp,dist,inside } from '../house/geometry';
import { newId,type House,type Piece,type PieceKind,type Pt,type Room } from '../house/model';
import { slideOf,type Placed } from '../house/nav';
import { outsideAt } from '../house/shell';
import type { Ways } from '../house/ways';
import { placedPoint } from '../kit/plan';
import { onFloor } from '../plan/floors';
import { putAway,putPieces,remember } from './moves';
import { ahead,apart,facing,fits,frontOf,move,outlineOf,rightOf,shownPieces,solidOf,spaceOf,touch,waysOf,within,type Place,type Sized,type Solid,type Space } from './space';

/** Ways to arrange the seats of a living room. */
export type SeatingKind='tv'|'window'|'garden'|'corner'|'opposite';
/** What the armchairs look at, or that there are none. */
export type ChairsFace='none'|'tv'|'sofa'|'split';
/** From the sofa to the coffee table, in centimetres. */
export const coffeeGap={least:30,most:70,usual:45} as const;

/** The seats of a room and what goes with them. */
export interface Group {
  main:Placed;
  /** A second sofa that belongs to the plan, or one that an arrangement has brought along. */
  second?:Placed;
  extra?:Placed;
  chairs:Placed[];
  table?:Placed;
  rug?:Placed;
  /** Lamps and plants, which step aside. */
  loose:Placed[];
  /** What everybody looks at. */
  screen?:Placed;
  /** The plan had these, but there is no room for them now. */
  away:readonly Piece[];
  /** Ids of what an arrangement has brought along. */
  added:ReadonlySet<string>;
}
type Member=Pick<Piece,'k'|'w'|'d'|'style'>&{id?:string;scale?:number};
/** A piece where an arrangement puts it. Without an id it is a new one. */
export type Seat=Member&Place;
export interface Seating {kind:SeatingKind;face:ChairsFace;seats:Seat[];/** Ids of what has no room. */away:string[];score:number}

const centre=(p:Pick<Placed,'x'|'y'>):Pt=>[p.x,p.y],isSeat=(p:Pick<Piece,'k'>)=>p.k==='armchair'||p.k==='lounge';
const screens:readonly PieceKind[]=['media','cinema','wallTv'];
/** The living corner of a room: its main sofa with the seats, table, rug and lamps around it. */
export function groupOf(h:House,level:number,room:Room):Group|undefined{
  const here=shownPieces(h,level).filter(p=>inside(room.poly,p.x,p.y)),away=putAway(h,level,room.id).filter(p=>inside(room.poly,p.x,p.y));
  const plan=h.layouts.active==='original'?h.design.planned?.[room.id]:undefined,added=new Set(plan?.added),sofas=here.filter(p=>p.k==='sofa');
  const looks=here.filter(p=>screens.includes(p.k)),far=(p:Placed)=>Math.min(6,...looks.map(q=>dist(centre(p),centre(q))));
  const [main]=sofas.filter(p=>!added.has(p.id)).sort((a,b)=>b.w-a.w+(far(a)-far(b))*.2);
  if(!main)return;
  const by=(p:Placed)=>dist(centre(p),centre(main)),close=(list:readonly Placed[],most:number)=>list.filter(p=>by(p)<most).sort((a,b)=>by(a)-by(b));
  const rug=close(here.filter(p=>p.k==='rug'),3.4)[0]??away.find(p=>p.k==='rug'),home=plan?.pieces.find(p=>p.id===rug?.id);
  const tables=close(here.filter(p=>p.k==='coffee'),4).sort((a,b)=>b.w*b.d-a.w*a.d),rest=close(sofas.filter(p=>p!==main&&!added.has(p.id)),5.2);
  return {
    main,second:rest[0],extra:sofas.find(p=>added.has(p.id)),chairs:[...here.filter(p=>isSeat(p)&&by(p)<5.2),...away.filter(isSeat)].sort((a,b)=>a.id<b.id?-1:1),
    // An arrangement may have made the rug smaller.
    table:tables[0],rug:rug&&{...rug,w:home?.w??rug.w,d:home?.d??rug.d},loose:[...here.filter(p=>p.k==='plant'||p.k==='lamp'&&by(p)<5.2),...away.filter(p=>p.k==='plant'||p.k==='lamp')],
    screen:close(looks,20).sort((a,b)=>screens.indexOf(a.k)-screens.indexOf(b.k))[0],away,added,
  };
}
/** The sofas and armchairs that are there now. */
export const seatsOf=(g:Group)=>[g.main,...g.second?[g.second]:[],...g.extra?[g.extra]:[],...g.chairs.filter(c=>!g.away.some(q=>q.id===c.id))];
export const membersOf=(g:Group)=>[...seatsOf(g),...g.table?[g.table]:[],...g.rug?[g.rug]:[],...g.loose].filter(p=>!g.away.some(q=>q.id===p.id));
/** The room without the seats that are about to move. */
export function seatingSpace(h:House,level:number,room:Room,g:Group):Space{
  const ids=new Set(membersOf(g).map(p=>p.id)),s=spaceOf(h,level,room,p=>ids.has(p.id)),q=g.screen;
  // Nobody sits right in front of the television.
  return q?{...s,keep:[...s.keep,solidOf(q.k,[[-q.w/2,-q.d/2],[-q.w/2,-q.d/2-.55],[q.w/2,-q.d/2-.55],[q.w/2,-q.d/2]].map(([x,y])=>placedPoint(q,x,y)))]}:s;
}

// ---- Where the main sofa can stand -----------------------------------------------------------

const wideOf=(p:Pick<Sized,'w'|'scale'>)=>p.w*(p.scale??1),deepOf=(p:Pick<Sized,'d'|'scale'>)=>p.d*(p.scale??1);
const mm=(v:number)=>Math.round(v*1000)/1000;
const seatOf=(p:Member,at:Place):Seat=>({...(p.id===undefined?{}:{id:p.id}),k:p.k,w:p.w,d:p.d,style:p.style,...(p.scale===undefined?{}:{scale:p.scale}),x:mm(at.x),y:mm(at.y),a:Math.round(at.a*10)/10});
/** A place seen from a sofa: `u` to its right hand as one looks at it, `v` ahead of it. */
const beside=(s:Sized,u:number,v:number)=>placedPoint({...s,scale:1},u,-v);
interface Try {at:Place;score:number}
/** A window or the fixed part of a glass door, in lengths along its edge. */
interface Glass {e:Space['edges'][number];lo:number;hi:number;full:boolean}
export function glassOf(s:Space):Glass[]{
  return s.edges.flatMap(e=>e.gaps.flatMap(({lo,hi,o,wall}):Glass[]=>{
    if(o.kind!=='window'&&o.kind!=='sliding'||!outsideAt(wall,o)||o.sill>1.25||hi-lo<.6)return [];
    if(o.kind==='window')return [{e,lo,hi,full:o.sill<.65}];
    const leaf=slideOf(o),[a,b]=[leaf.lo,leaf.hi].map(t=>(wall.wall.a[0]+wall.frame.c*t-e.a[0])*e.u[0]+(wall.wall.a[1]+wall.frame.s*t-e.a[1])*e.u[1]).sort((p,q)=>p-q);
    return [a-lo>hi-b?{e,lo,hi:Math.max(lo+.1,a),full:true}:{e,lo:Math.min(hi-.1,b),hi,full:true}];
  }));
}
/** The room behind a seat: against a wall or with a real walkway, but nothing in between. */
function backRoom(s:Space,p:Seat){
  const free=ahead(s,placedPoint(p,0,p.d/2),frontOf(p.a+180),wideOf(p)*.42)?.distance??9;
  return {free,score:free<.16?.4:free<.3?-.2:free<.72?-1.1:free<.88?-.2:.15};
}
const steps=(from:number,to:number,by:number)=>Array.from({length:Math.max(0,Math.floor((to-from)/by+1e-6)+1)},(_,i)=>from+i*by);
const sideways=[0,.2,-.2,.4,-.4,.65,-.65,.95,-.95];
/** The width of the picture of a television or a projection screen. */
const pictureWidth=(p:Sized&{k:PieceKind})=>wideOf(p)*(p.k==='media'?.738:1)-(p.k==='cinema'?.18:0);

/** Is there nothing but air and the coffee table between a sofa and what it looks at? */
function sees(s:Space,from:Pt,to:Pt){
  const d=dist(from,to);
  if(d<.2)return true;
  const u:Pt=[(to[0]-from[0])/d,(to[1]-from[1])/d],n:Pt=[-u[1]*.45,u[0]*.45],a=move(from,u,.08);
  const strip:Pt[]=[[a[0]-n[0],a[1]-n[1]],[to[0]-n[0],to[1]-n[1]],[to[0]+n[0],to[1]+n[1]],[a[0]+n[0],a[1]+n[1]]];
  return !s.solids.some(q=>touch(strip,q.poly));
}
/** Places from which a sofa looks at `from`. `look` is the way from there into the room. */
function towards(s:Space,sofa:Member,from:Pt,look:Pt,least:number,most:number,ideal:number):Try[]{
  const d=sofa.d*(sofa.scale??1),along:Pt=[-look[1],look[0]],a=facing(look,[0,0]),out:Try[]=[];
  for(const t of sideways){
    const o=move(from,along,t);
    for(const v of steps(least,most,.15)){
      let p=seatOf(sofa,{x:o[0]+look[0]*(v+d/2),y:o[1]+look[1]*(v+d/2),a});
      if(!fits(s,[outlineOf(p)],{clear:true})||!sees(s,o,placedPoint(p,0,-p.d/2)))continue;
      let {free,score}=backRoom(s,p),reach=v;
      if(free<.6&&free>.03){
        // Rather right against the wall than with a useless gap behind it.
        reach=v+free-.03;p=seatOf(sofa,{x:o[0]+look[0]*(reach+d/2),y:o[1]+look[1]*(reach+d/2),a});
        if(!fits(s,[outlineOf(p)],{clear:true}))continue;
        score=.4;
      }
      out.push({at:p,score:score-Math.abs(reach-ideal)*(reach<ideal?1.3:.8)-Math.abs(t)*1.4});
    }
  }
  return out;
}
function mains(s:Space,g:Group,kind:SeatingKind):Try[]{
  const {main,screen,table}=g,deep=table?deepOf(table):.6,eye=screen&&centre(screen);
  const far=(p:Place)=>eye?dist([p.x,p.y],eye):0;
  if(kind==='tv'||kind==='corner'&&screen){
    if(!screen)return [];
    const wide=pictureWidth(screen)*1.147,look=frontOf(screen.a);
    return towards(s,main,move(centre(screen),look,deepOf(screen)/2),look,Math.max(1.2,deep+.65),4.9,clamp(1.3*wide-.5,Math.max(1.9,deep+1),3.4));
  }
  const glass=glassOf(s),full=glass.some(q=>q.full);
  if(kind==='garden')return glass.filter(q=>q.full===full).flatMap(({e,lo,hi})=>
    towards(s,main,move(e.a,e.u,(lo+hi)/2),e.n,Math.max(1.3,deep+.65),4.4,deep+1.75).map(t=>({...t,score:t.score+Math.min(4,hi-lo)*.35-far(t.at)*.15})));
  const w=wideOf(main),d=deepOf(main);
  return glass.flatMap(({e,lo,hi,full})=>sideways.flatMap((t):Try[]=>{
    const at=(lo+hi)/2+t,p=seatOf(main,{x:e.a[0]+e.u[0]*at+e.n[0]*(.1+d/2),y:e.a[1]+e.u[1]*at+e.n[1]*(.1+d/2),a:e.angle});
    return at<w/2||at>e.l-w/2||!fits(s,[outlineOf(p)],{clear:true})?[]:[{at:p,score:Math.min(4,hi-lo)*.35+(full?.8:0)-Math.abs(t)*.8-far(p)*.22}];
  }));
}

// ---- The other seats -------------------------------------------------------------------------

const cover=(p:Seat,name='')=>solidOf(name,outlineOf(p),p.id);
/** Where the coffee table stands, `gap` metres in front of a sofa. */
function tableBefore(sofa:Sized,table:Member,gap:number):Seat{
  const [x,y]=beside(sofa,0,deepOf(sofa)/2+gap+table.d*(table.scale??1)/2);
  return seatOf(table,{x,y,a:sofa.a});
}
/** A second sofa at a right angle to the first, on either side of the table. */
function flanks(s:Space,sofa:Seat,table:Seat|undefined,second:Member,also:readonly Solid[]):Seat[]{
  const D=deepOf(sofa),W=wideOf(sofa),k=second.scale??1,d=second.d*k,ahead=table?dist(centre(sofa),centre(table)):D/2+.8,half=table?wideOf(table)/2:.5,out:{p:Seat;score:number}[]=[];
  const widths=second.id===undefined?[...new Set([second.w,2.2,1.9,1.6].filter(w=>w<=second.w))]:[second.w];
  for(const width of widths)for(const hand of [1,-1])for(const u of [half+.45,half+.65,W/2+.06])for(const v of steps(0,.75,.15)){
    const w=width*k,start=u>=W/2+.05?-D/2:D/2+.08,along=Math.max(start+w/2,ahead)+v,[x,y]=beside(sofa,hand*(u+d/2),along);
    const p=seatOf({...second,w:width},{x,y,a:sofa.a-90*hand});
    if(!fits(s,[outlineOf(p)],{clear:true,also,gap:.03}))continue;
    out.push({p,score:backRoom(s,p).score*.6-Math.abs(along-ahead)*.9-Math.abs(u-half-.45)*.6-(second.w-width)*.6});
  }
  return out.sort((a,b)=>b.score-a.score).slice(0,6).map(q=>q.p);
}
interface Chairs {seats:Seat[];score:number}
/** Places for the armchairs around the table, all turned to what they look at. */
function chairsAround(s:Space,sofa:Seat,middle:Pt,half:Pt,chairs:readonly Member[],face:ChairsFace,screen:Placed|undefined,view:boolean,also:readonly Solid[],free:boolean):Chairs[]{
  if(!chairs.length)return [{seats:[],score:0}];
  const ahead=dist(centre(sofa),middle),eye=screen&&centre(screen);
  const choices=(c:Member,to:'tv'|'sofa'):{p:Seat;u:number;v:number;score:number}[]=>{
    const target=to==='tv'?eye:centre(sofa);
    if(!target)return [];
    const reach=Math.max(wideOf(c),deepOf(c))/2,out:ReturnType<typeof choices>=[];
    for(const u of steps(0,2.6,.2).flatMap(q=>q?[q,-q]:[q]))for(const v of steps(-1.4,2,.2)){
      const near=Math.hypot(Math.max(0,Math.abs(u)-half[0]),Math.max(0,Math.abs(v)-half[1]))-reach;
      // Close enough to reach a cup, but not in the way of the knees, and never between the sofa and the picture.
      if(near<.32||near>1.05||view&&v>0&&Math.abs(u)<.55+reach)continue;
      const [x,y]=beside(sofa,u,ahead+v),a=Math.round(facing([x,y],target));
      if(apart(a,facing([x,y],middle))>82)continue;
      const p=seatOf(c,{x,y,a});
      if(!fits(s,[outlineOf(p)],{clear:true,also,gap:.06}))continue;
      out.push({p,u,v,score:-.6*Math.abs(near-.5)-(to==='tv'?.45*Math.abs(v+.05):.35*Math.abs(v-(view?.6:.9)))-(to==='sofa'&&!view?.25*Math.abs(Math.abs(u)-.7):0)});
    }
    return out.sort((a,b)=>b.score-a.score);
  };
  const [one,two,...more]=chairs,targets:('tv'|'sofa')[]=face==='split'?['tv','sofa']:face==='tv'?['tv','tv']:['sofa','sofa'],first=choices(one,targets[0]).slice(0,45),out:Chairs[]=[];
  if(!two)return [...first.slice(0,5).map(q=>({seats:[q.p],score:q.score})),...free?[{seats:[],score:-1.6}]:[]];
  const other=choices(two,targets[1]).slice(0,45);
  for(const a of first)for(const b of other){
    if(touch(outlineOf(a.p),outlineOf(b.p),.12))continue;
    const mirrored=Math.abs(a.u+b.u)<.01&&Math.abs(a.v-b.v)<.01,row=Math.abs(a.u-b.u)<.01&&face!=='split';
    out.push({seats:[a.p,b.p],score:a.score+b.score+(mirrored?.9:row?.35:0)});
  }
  out.sort((a,b)=>b.score-a.score);
  const best=out.slice(0,5);
  if(free)best.push(...first.slice(0,2).map(q=>({seats:[q.p],score:q.score-1.6})),...other.slice(0,2).map(q=>({seats:[q.p],score:q.score-1.6})),{seats:[],score:-3.2});
  // Three or four armchairs: the others take what is left around the table.
  return best.flatMap(({seats,score}):Chairs[]=>{
    for(const c of more){
      const next=[...choices(c,face==='tv'?'tv':'sofa'),...choices(c,face==='tv'?'sofa':'tv')].find(q=>!seats.some(p=>touch(outlineOf(p),outlineOf(q.p),.1)));
      if(next)seats=[...seats,next.p];else if(free)score-=1.6;else return [];
    }
    return [{seats,score}];
  });
}
/** A rug lies under the table and the feet of the sofa, but never up a wall. With `free` it may be a smaller one. */
function rugUnder(s:Space,sofa:Seat,middle:Pt,rug:Placed,free:boolean):Seat|undefined{
  const v=dist(centre(sofa),middle);
  for(const k of free?[1,.9,.8,.7,.6]:[1])for(const back of [-.1,-.25,-.4,.05,.2,-.6])for(const u of [0,.15,-.15,.3,-.3,.5,-.5]){
    const [x,y]=beside(sofa,u,v+back),p=seatOf({...rug,w:mm(rug.w*k),d:mm(rug.d*k)},{x,y,a:sofa.a}),shape=outlineOf(p);
    if(within(s.room.poly,shape)&&!s.solids.some(q=>touch(shape,q.poly,q.name==='stairs'?0:-.15)))return p;
  }
}
/** Where a lamp or a plant can go: where it is, beside a seat, or in a corner that is free. The best first. */
function asides(s:Space,p:Placed,seats:readonly Seat[],also:readonly Solid[]):Seat[]{
  const out:Seat[]=[],w=wideOf(p),d=deepOf(p),lamp=p.k==='lamp',to=centre(lamp?seats[0]:p);
  const take=(at:Place)=>{const q=seatOf(p,at);if(out.length<8&&fits(s,[outlineOf(q)],{clear:true,also,gap:.02}))out.push(q);};
  if(!lamp||seats.some(q=>dist(centre(q),centre(p))<Math.max(q.w,q.d)/2+.7))take(p);
  if(lamp)for(const q of seats)for(const hand of [1,-1])for(const off of [.1,.3]){
    const [x,y]=beside(q,hand*(wideOf(q)/2+off+w/2),-deepOf(q)/2+d/2+.06);
    take({x,y,a:q.a});
  }
  const spots=s.edges.flatMap(e=>steps(w/2+.06,e.l-w/2-.06,.25).filter(t=>!e.gaps.some(g=>g.hi>t-w/2&&g.lo<t+w/2)).map((t):Place=>({x:e.a[0]+e.u[0]*t+e.n[0]*(d/2+.05),y:e.a[1]+e.u[1]*t+e.n[1]*(d/2+.05),a:e.angle})));
  for(const at of spots.sort((a,b)=>dist([a.x,a.y],to)-dist([b.x,b.y],to)).slice(0,60))take(at);
  take(p);
  return out;
}
// ---- All together ----------------------------------------------------------------------------

/** With `free`, a second sofa or a pair of armchairs may join in, and what finds no room may leave. */
interface Freedom {free:boolean}
/** The best arrangement of one kind for this very room, if there is any. */
export function arrangeSeats(s:Space,g:Group,kind:SeatingKind,face:ChairsFace,{free}:Freedom,ways=waysOf(s)):Seating|undefined{
  const two=kind==='corner'||kind==='opposite',second:Member|undefined=g.second??(two?free?g.extra??{k:'sofa',w:g.main.w,d:g.main.d,style:g.main.style}:undefined:undefined);
  if(two&&!second||kind==='corner'&&g.second)return;
  let best:Seating|undefined,found=0,tries=0;
  for(const start of (kind==='opposite'?pairs(s,g,second!):mains(s,g,kind).map(t=>({...t,other:undefined}))).sort((a,b)=>b.score-a.score).slice(0,30)){
    if(found>3||tries>14||best&&start.score+1<best.score)break;
    const sofa=seatOf(g.main,start.at),table=g.table&&tableBefore(sofa,g.table,coffeeGap.usual/100);
    const taken=[cover(sofa)];
    if(table&&!fits(s,[outlineOf(table)],{clear:true,also:taken}))continue;
    if(table)taken.push(cover(table));
    const others=start.other?[start.other]:second?flanks(s,sofa,table,second,taken):[undefined];
    for(const other of others){
      tries++;
      const done=complete(s,g,sofa,table,other,face,kind!=='opposite'&&(kind==='tv'||kind==='corner'&&!!g.screen),free,ways);
      if(!done)continue;
      const score=start.score+done.score;
      found++;
      if(!best||score>best.score)best={kind,face,seats:done.seats,away:done.away,score};
      break;
    }
  }
  return best;
}
/** Two sofas that look at each other, with the television or the window at the end between them. */
function pairs(s:Space,g:Group,second:Member):(Try&{other:Seat})[]{
  const {main,screen,table}=g,glass=glassOf(s).sort((a,b)=>Number(b.full)-Number(a.full)||b.hi-b.lo-(a.hi-a.lo))[0],out:(Try&{other:Seat})[]=[];
  const ends=screen?[{at:move(centre(screen),frontOf(screen.a),deepOf(screen)/2),look:frontOf(screen.a),gap:.6}]:glass?[{at:move(glass.e.a,glass.e.u,(glass.lo+glass.hi)/2),look:glass.e.n,gap:.5}]:
    s.edges.filter(e=>e.l>2.4&&!e.gaps.length).map(e=>({at:move(e.a,e.u,e.l/2),look:e.n,gap:.5}));
  const widths=second.id===undefined?[...new Set([second.w,2.2,1.9,1.6].filter(w=>w<=second.w))]:[second.w],half=(table?deepOf(table):.6)/2+coffeeGap.usual/100;
  for(const {at,look,gap} of ends){
    const across=rightOf(facing([0,0],look)),long=Math.max(wideOf(main),second.w*(second.scale??1))/2;
    for(const t of sideways)for(const v of steps(long+gap,long+gap+2.4,.2))for(const width of widths)for(const hand of g.second?[1,-1]:[1]){
      const o=move(move(at,look,v),across,t),own=half+deepOf(main)/2,its=half+second.d*(second.scale??1)/2;
      const p=seatOf(main,{x:o[0]+across[0]*hand*own,y:o[1]+across[1]*hand*own,a:facing(across,[0,0])+(hand===1?0:180)});
      const q=seatOf({...second,w:width},{x:o[0]-across[0]*hand*its,y:o[1]-across[1]*hand*its,a:p.a+180});
      if(!fits(s,[outlineOf(p),outlineOf(q)],{clear:true,gap:.02}))continue;
      out.push({at:p,other:q,score:-Math.abs(v-long-gap-.35)*1.1-Math.abs(t)-(second.w-width)*.6+(backRoom(s,p).score+backRoom(s,q).score)*.5});
    }
  }
  return out;
}
const newChairs:readonly Member[]=[1,0].map(style=>({k:'armchair',w:.85,d:.82,style}));
/** Everything around a sofa that has its place. */
function complete(s:Space,g:Group,sofa:Seat,table:Seat|undefined,other:Seat|undefined,face:ChairsFace,view:boolean,free:boolean,ways:Ways):Omit<Seating,'kind'|'face'>|undefined{
  const taken=[cover(sofa),...table?[cover(table)]:[],...other?[cover(other)]:[]],middle:Pt=table?centre(table):beside(sofa,0,deepOf(sofa)/2+.8);
  const across=!!table&&Math.abs(apart(table.a,sofa.a)-90)<45,half:Pt=table?across?[deepOf(table)/2,wideOf(table)/2]:[wideOf(table)/2,deepOf(table)/2]:[.5,.3];
  if(!ways.open(taken.map(q=>q.poly)))return;
  const wanted:readonly Member[]=face==='none'?[]:g.chairs.length||!free?g.chairs:newChairs;
  for(const chairs of chairsAround(s,sofa,middle,half,wanted,face,g.screen,view,taken,free)){
    const fixed=[sofa,...other?[other]:[],...chairs.seats],also=[...taken,...chairs.seats.map(p=>cover(p))],seats=[...fixed,...table?[table]:[]],away=g.chairs.filter(c=>!chairs.seats.some(p=>p.id===c.id)).map(c=>c.id);
    const sit=fixed.map(p=>[0,.3-p.w/2,p.w/2-.3].map(x=>placedPoint(p,x,-p.d/2-.12))),open=(more?:Seat)=>ways.open([...also.map(q=>q.poly),...more?[outlineOf(more)]:[]],sit);
    if(!open())continue;
    let ok=true,score=chairs.score;
    if(g.rug){
      const rug=rugUnder(s,sofa,middle,g.rug,free);
      if(rug)seats.push(rug);else if(free){away.push(g.rug.id);score-=.6;}else seats.push(seatOf(g.rug,g.rug));
    }
    for(const p of [...g.loose].sort((a,b)=>Number(b.k==='lamp')-Number(a.k==='lamp'))){
      const q=asides(s,p,fixed,also).find(open);
      if(q){seats.push(q);also.push(cover(q));}else if(free){away.push(p.id);score-=.3;}else ok=false;
    }
    if(ok)return {seats,away,score};
  }
}
/** Other places for the armchairs of a group that otherwise stays as it is. */
export function turnChairs(s:Space,g:Group,face:ChairsFace,{free}:Freedom,ways=waysOf(s)):Omit<Seating,'kind'|'face'>|undefined{
  const other=g.second??g.extra,view=!!g.screen&&apart(g.main.a,facing(centre(g.main),centre(g.screen)))<30;
  return complete(s,{...g,rug:undefined},seatOf(g.main,g.main),g.table&&seatOf(g.table,g.table),other&&seatOf(other,other),face,view,free,ways);
}
/** Move the group, bring in what is new and put away what has no room. The plan keeps the way back. */
export function applySeating(h:House,level:number,room:Room,g:Group,to:Pick<Seating,'seats'|'away'>):House{
  const floor=h.floors[level];
  if(h.layouts.active!=='original')return putPieces(h,level,new Map(to.seats.flatMap(p=>p.id===undefined?[]:[[p.id,p]])));
  const ids=new Set(membersOf(g).map(p=>p.id)),seats=to.seats.map(p=>({...p,id:p.id??newId('p')})),kept=new Map(seats.map(p=>[p.id,p])),old=new Map([...floor.pieces,...g.away].map(p=>[p.id,p]));
  // What was only added leaves for good; what belongs to the plan is put away.
  const gone=new Set([...to.away,...g.extra&&!kept.has(g.extra.id)?[g.extra.id]:[]]),added=seats.filter(p=>g.added.has(p.id)||!old.has(p.id)).map(p=>p.id);
  const next=remember(h,room.id,floor.pieces.filter(p=>ids.has(p.id)),added,to.away.filter(id=>!g.added.has(id)));
  const place=(p:Piece):Piece=>{const q=kept.get(p.id);if(!q)return p;const {scale:_,...rest}=q;return {...p,...rest};};
  const came=seats.filter(p=>!floor.pieces.some(q=>q.id===p.id)).map(p=>place(old.get(p.id)??p));
  return onFloor(next,floor.id,f=>({...f,pieces:[...f.pieces.filter(p=>!gone.has(p.id)).map(place),...came]}));
}
// ---- Reading what is there -------------------------------------------------------------------

/** What the armchairs look at now. Nothing, if they stand in some way of their own. */
export function faceOf(g:Group):ChairsFace|undefined{
  const chairs=seatsOf(g).filter(isSeat),eye=g.screen&&centre(g.screen);
  if(!chairs.length)return 'none';
  const at=(c:Placed,to:Pt|undefined)=>!!to&&apart(c.a,facing(centre(c),to))<9,tv=chairs.filter(c=>at(c,eye)).length,sofa=chairs.filter(c=>at(c,centre(g.main))).length;
  return tv===chairs.length?'tv':sofa===chairs.length?'sofa':chairs.length>1&&tv>0&&sofa>0&&chairs.every(c=>at(c,eye)||at(c,centre(g.main)))?'split':undefined;
}
/** Do the sofas and armchairs stand as an arrangement has them, give or take so many metres? */
export function standsAs(g:Group,to:Seating,slack=.03):boolean{
  const now=seatsOf(g),then=to.seats.filter(p=>p.k==='sofa'||isSeat(p));
  return now.length===then.length&&now.every(p=>then.some(q=>(q.id??p.id)===p.id&&q.k===p.k&&dist(centre(p),centre(q))<slack&&apart(p.a,q.a)<2));
}
/** The distance from the sofa to the table before it, in centimetres. */
export function gapNow(g:Group):number|undefined{
  const {main,table}=g;
  if(!table)return;
  const front=frontOf(main.a),right=rightOf(main.a),dx=table.x-main.x,dy=table.y-main.y,v=dx*front[0]+dy*front[1],u=dx*right[0]+dy*right[1];
  if(Math.abs(u)>wideOf(main)/2||v<=0)return;
  const turned=Math.abs(apart(table.a,main.a)-90)<45,gap=v-deepOf(main)/2-(turned?wideOf(table):deepOf(table))/2;
  return gap>.1&&gap<1.6?Math.round(gap*100):undefined;
}
/** Places that change with the distance of the table: the table, or both sofas when they stand face to face. */
export function withGap(g:Group,cm:number):Map<string,Place>{
  const {main,table}=g,now=gapNow(g),other=g.second??g.extra,out=new Map<string,Place>();
  if(!table||now===undefined)return out;
  const by=(cm-now)/100,front=frontOf(main.a),go=(p:Placed,u:Pt,d:number)=>{const [x,y]=move(centre(p),u,d);out.set(p.id,{x:mm(x),y:mm(y),a:p.a});};
  if(other&&apart(other.a,main.a)>170){go(main,front,-by);go(other,frontOf(other.a),-by);}
  else go(table,front,by);
  return out;
}
/** From the front of the sofa to the television or the wall of the screen it looks at, in centimetres. */
export function screenDistance({main,screen}:Group):number|undefined{
  if(!screen||apart(main.a,facing(centre(main),centre(screen)))>14||apart(main.a,screen.a+180)>20)return;
  const front=frontOf(main.a),[x,y]=placedPoint(screen,0,screen.k==='cinema'?screen.d/2:-screen.d/2);
  return Math.round(((x-main.x)*front[0]+(y-main.y)*front[1]-deepOf(main)/2)*100);
}
/** All seats moved along with their table, rug and lamps, closer to the screen or farther away. */
export function withDistance(g:Group,cm:number):Map<string,Place>{
  const now=screenDistance(g),front=frontOf(g.main.a),lamps=g.loose.filter(p=>p.k==='lamp'&&!g.away.some(q=>q.id===p.id)&&dist(centre(p),centre(g.main))<2.4),rug=g.rug&&!g.away.some(q=>q.id===g.rug!.id)?[g.rug]:[];
  return new Map(now===undefined?[]:[...seatsOf(g),...g.table?[g.table]:[],...rug,...lamps].map((p):[string,Place]=>{const [x,y]=move(centre(p),front,(now-cm)/100);return [p.id,{x:mm(x),y:mm(y),a:p.a}];}));
}
/** Move some of the group by hand. The plan keeps where everything stood. */
export function shift(h:House,level:number,room:Room,places:ReadonlyMap<string,Place>):House{
  const next=putPieces(h,level,places),plan=h.design.planned?.[room.id];
  return next===h||h.layouts.active!=='original'?next:remember(next,room.id,h.floors[level].pieces.filter(p=>places.has(p.id)),plan?.added,plan?.away);
}
/** The distances for which there is room, around the one at hand. */
export const gapRange=(s:Space,g:Group)=>roomFor(s,g,gapNow(g),coffeeGap,cm=>withGap(g,cm));
export const distanceRange=(s:Space,g:Group)=>roomFor(s,g,screenDistance(g),{least:140,most:640},cm=>withDistance(g,cm));
function roomFor(s:Space,g:Group,now:number|undefined,{least,most}:{least:number;most:number},places:(cm:number)=>Map<string,Place>):[number,number]|undefined{
  if(now===undefined)return;
  const all=[...seatsOf(g),...g.loose.filter(p=>!g.away.some(q=>q.id===p.id)),...g.table?[g.table]:[]],ways=waysOf(s),clear=ways.open(all.map(p=>outlineOf(p)));
  // What stands clear of the doors now stays clear of them.
  const calm=new Set(all.filter(p=>fits(s,[outlineOf(p)],{clear:true})).map(p=>p.id));
  const ok=(cm:number)=>{
    const to=places(cm),rug=g.rug&&to.get(g.rug.id);
    if(rug&&within(s.room.poly,outlineOf(g.rug!))&&!within(s.room.poly,outlineOf({...g.rug!,...rug})))return false;
    const rest=all.filter(p=>!to.has(p.id)).map(p=>solidOf('',outlineOf(p))),moved=all.flatMap(p=>{const at=to.get(p.id);return at?[{shape:outlineOf({...p,...at}),clear:calm.has(p.id)}]:[];});
    return moved.every(q=>fits(s,[q.shape],{also:rest,clear:q.clear}))&&(!clear||ways.open([...moved.map(q=>q.shape),...rest.map(q=>q.poly)]));
  };
  let lo=now,hi=now;
  while(lo>least&&ok(lo-1))lo--;
  while(hi<most&&ok(hi+1))hi++;
  return [Math.min(lo,now),Math.max(hi,now)];
}
