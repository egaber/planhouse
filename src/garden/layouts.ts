import { clamp,rect,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';
import { around,basin,cornersOf,fit,type Paving,type YardId } from '../kit/yardPlans';
import { legs,widthOf,type Way } from './routes';
import { findSpot,type Aim,type Sheet } from './sheet';
import { mirror,type Group,type Terrace } from './terrace';

/** The six gardens. The words are the same for every house; what fits is worked out on the plot. */
export interface Layout {id:YardId;name:string;note:string;pros:readonly string[];cons:readonly string[]}
export const layouts:readonly Layout[]=[
  {id:'plan',name:'Landscape garden',note:'A pool in the far corner with natural stone around it, sunbeds beside the water and a lawn along the side.',
    pros:['The pool keeps its distance from the living room','Sunbeds, deck and shower are beside the water'],cons:['The lawn becomes a strip beside the pool']},
  {id:'lane',name:'Lap pool',note:'A long pool at the far wall, with the lawn between the water and the terrace.',
    pros:['Long enough to swim lengths','A lawn as wide as the garden beside the terrace'],cons:['The largest water surface to heat and to fence']},
  {id:'terrace',name:'Terrace pool',note:'The water starts at the edge of the terrace. The lawn and a fire corner lie behind it.',
    pros:['One step from the table to the water','Easy to watch from inside'],cons:['Close to the table, so splashes and safety need attention']},
  {id:'east',name:'Side pool',note:'A pool along the wall on the right. The middle of the garden stays open as one lawn.',
    pros:['A clear view over the grass from the house','The lawn stays in one piece'],cons:['The pool is seen at an angle from the living room']},
  {id:'compact',name:'Plunge pool',note:'A small pool in a wooden deck in the far corner, with raised beds and the most room to play.',
    pros:['Costs less to dig, heat and run','Room for ball games and a vegetable garden'],cons:['For cooling off, not for swimming lengths']},
  {id:'lawn',name:'Open lawn',note:'No pool. One lawn with a large tree, a deck and a place to sit.',
    pros:['The most lawn and the lowest cost','A pool can still be added later'],cons:['More to water than paving or beds']},
];
export const layoutOf=(id:YardId)=>layouts.find(l=>l.id===id)??layouts[0];

/** A part of the garden that is placed as one: paving, perhaps a pool, and what stands there. */
interface Court extends Group {
  patches:{kind:Paving;shape:Pt[]}[];
  pool?:{outer:Rect;east:boolean;north:boolean;bench:number;edge?:number};
}
const flat=(kind:Paving,x:number,y:number,X:number,Y:number)=>({kind,shape:cornersOf(rect(x,y,X,Y))});
const beds=(n:number,u:number,v:number,a:number,pitch=.98)=>Array.from({length:n},(_,i)=>fit('sunbed',a%180?u:u+(i-(n-1)/2)*pitch,a%180?v+(i-(n-1)/2)*pitch:v,.68,1.94,.42,a));

function cornerPool(l:number,w:number,sun:number,deck:boolean):Court{
  const r=sun?3.35:.6,d=Math.max(1+w+(deck?1.3:.4),sun*.98+.7),W=.5+l+r,outer=rect(.5,1,.5+l,1+w),wood=Math.min(3.1,l+.5);
  return {w:W,d,pool:{outer,east:true,north:false,bench:1.7},
    patches:[...around('flag',rect(0,0,W,d),outer),...deck?[flat('deck',0,1+w+.02,wood,d)]:[]],
    // A pair of sunbeds, a table, and perhaps one for yourself.
    pieces:[...sun?[...(sun>2?[-1.21,-.33,1.21]:[-.64,.64]).map(v=>fit('sunbed',W-1.2,d/2+v,.68,1.94,.42,-90)),fit('side',W-.62,d/2+(sun>2?.44:0),.42,.42,.40),fit('shower',.5+l+.42,d-.36,.32,.32,2.25)]:[],
      ...deck?[fit('lounge',wood*.24,1+w+.76,.72,.86,.78,12),fit('lounge',wood*.76,1+w+.76,.72,.86,.78,-12)]:[]]};
}
function lanePool(l:number,w:number,sun:boolean):Court{
  const d=1+w+.25,x=.6+l+.25,W=x+(sun?2.75:0),outer=rect(.6,1,.6+l,1+w);
  return {w:W,d,pool:{outer,east:false,north:false,bench:1.9},patches:[...around('tile',rect(0,0,x,d),outer),...sun?[flat('deck',x,0,W,d)]:[]],
    pieces:sun?[...beds(2,x+1.38,d-1.35,0,1.5),fit('side',x+1.38,d-.75,.46,.46,.40)]:[]};
}
function terracePool(l:number,w:number,sun:number):Court{
  const d=w+.6,x=l+.6,W=x+(sun?3.1:0),outer=rect(0,0,l,w);
  return {w:W,d,pool:{outer,east:true,north:true,bench:1.9,edge:.25},patches:[...around('tile',rect(0,0,x,d),outer),...sun?[flat('deck',x,0,W,d)]:[]],
    pieces:sun?[...beds(sun,W-1.18,d/2,-90,Math.min(1.1,(d-.8)/sun)),fit('side',W-.42,d/2-.5,.34,.34,.40)]:[]};
}
function sidePool(l:number,w:number):Court{
  const outer=rect(.85,.36,.85+w,.36+l);
  return {w:.85+w,d:.72+l,pool:{outer,east:false,north:true,bench:1.5},patches:around('tile',rect(0,0,.85+w,.72+l),outer),pieces:[]};
}
function plungePool(l:number,w:number,sun:boolean):Court{
  const r=sun?2.6:.7,W=.5+l+r,d=1.1+w+.5,outer=rect(.5,1.1,.5+l,1.1+w);
  return {w:W,d,pool:{outer,east:true,north:false,bench:1},patches:around('deck',rect(0,0,W,d),outer),
    pieces:sun?[...beds(2,W-1.15,d/2+.1,-90,1.16),fit('side',W-.52,d/2+.1,.40,.40,.40)]:[]};
}
const sunDeck=(sun:number):Court=>({w:3.05,d:sun*1.08+.2,patches:[flat('deck',0,0,3.05,sun*1.08+.2)],pieces:[...beds(sun,1.52,sun*.54+.1,90,1.08),fit('side',.62,1.18,.34,.34,.40)]});
const seatDeck:Court={w:3.4,d:2.5,patches:[flat('deck',0,0,3.4,2.5)],pieces:[fit('lounge',.76,1.66,.72,.86,.78,28),fit('lounge',2.60,1.66,.72,.86,.78,-28),fit('side',1.68,1.84,.46,.46,.40),fit('bench',1.70,.42,1.50,.42,.44,180)]};
const fireCorner:Court={w:3.5,d:3.5,patches:[{kind:'tile',shape:Array.from({length:28},(_,i):Pt=>{const a=i*Math.PI/14;return [1.75+1.72*Math.cos(a),1.75+1.72*Math.sin(a)];})}],
  pieces:[fit('firepit',1.75,1.75,.84,.84,.38),fit('bench',.92,2.75,1.25,.42,.44,40),fit('bench',2.58,2.75,1.25,.42,.44,-40)]};
const kitchenGarden:Court={w:4.9,d:1.35,patches:[flat('tile',0,0,4.9,1.35)],pieces:[1.02,3.0].map(x=>fit('planter',x,.83,1.80,.80,.62)).concat(fit('planter',4.42,.72,.70,1.10,.62))};

const flip=(c:Court):Court=>({...c,...mirror(c),patches:c.patches.map(p=>({...p,shape:p.shape.map(([x,y]):Pt=>[c.w-x,y]).reverse()})),
  pool:c.pool&&{...c.pool,east:!c.pool.east,outer:rect(c.w-c.pool.outer.X,c.pool.outer.y,c.w-c.pool.outer.x,c.pool.outer.Y)}});

function put(sheet:Sheet,aim:Aim,c:Court,at:Rect){
  const p=([u,v]:Pt)=>aim.pt(at.x+u,at.y+v),r=(q:Rect)=>aim.rect(at.x+q.x,at.y+q.y,at.x+q.X,at.y+q.Y);
  if(c.pool){
    const {outer,east,north,bench,edge}=c.pool,b=basin(outer,east,north,bench,edge),{F}=sheet;
    sheet.pool={outer:r(b.outer),water:r(b.water),steps:b.steps.map(s=>({r:r(s.r),depth:s.depth}))};
    for(const m of [sheet.paved,sheet.stood])F.fill(m,cornersOf(sheet.pool.outer));
  }
  for(const {kind,shape} of c.patches)sheet.lay(kind,shape.map(p));
  for(const f of c.pieces){const [x,y]=p([f.x,f.y]);sheet.stand({...f,x,y,a:f.a+aim.deg});}
}
/** Slabs straight across the grass, from the terrace to what lies beyond it. False if something is in between. */
function bridge(sheet:Sheet,aim:Aim,terraces:readonly Terrace[],court:Rect,kind:Paving,wide:number){
  const near=terraces.map(({box})=>({lo:Math.max(box.x,court.x)+.1,hi:Math.min(box.X,court.X)-.1,from:box.Y,gap:court.y-box.Y})).filter(q=>q.hi-q.lo>.8&&q.gap>-.06).sort((a,b)=>a.gap-b.gap)[0];
  if(!near)return false;
  const {lo,hi,from,gap}=near,{F}=sheet;
  if(gap<.002)return true;
  const taken=sheet.blocked(k=>sheet.solid[k]||sheet.stood[k]);
  if(gap<.45){
    if(F.count(taken,aim.rect(lo,from,hi,court.y)))return false;
    sheet.lay(kind,aim.rect(lo-.1,from-.02,hi+.1,court.y+.02));
    return true;
  }
  const w=Math.min(wide,hi-lo),mid=clamp((court.x+court.X)/2,lo+w/2,hi-w/2),n=Math.max(1,Math.round((gap-.1)/.6)),deep=(gap-(n+1)*.1)/n,way=aim.rect(mid-w/2,from,mid+w/2,court.y);
  if(F.count(taken,way))return false;
  for(let i=0;i<n;i++){const v=from+.1+i*(deep+.1);sheet.lay('slab',aim.rect(mid-w/2,v,mid+w/2,v+deep),'stone');}
  sheet.keep(way);
  return true;
}
/** A way over single slabs, or over paving where there is no room beside it. */
export function layWay(sheet:Sheet,line:Pt[],kind:Paving='tile'){
  const {F,g}=sheet,free=widthOf(F,g.room,line),way:Way={line,w:clamp(free-.1,.5,1)};
  sheet.keep(...legs({line,w:Math.min(.9,way.w)}));
  if(free<1.35){for(const r of legs({line,w:Math.min(free,1.2)},.05))sheet.lay(kind,r,'below');return;}
  const w=.92,deep=.5,pitch=.63;
  line.slice(1).forEach((b,i)=>{
    const a=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:Pt=[(b[0]-a[0])/l,(b[1]-a[1])/l],from=i?w/2+.12:0,to=l-(i<line.length-2?w/2+.12:0),n=Math.floor((to-from+.12)/pitch);
    const slab=(t:number,along:number,across:number)=>{
      const x=a[0]+u[0]*t,y=a[1]+u[1]*t,h=Math.abs(u[0])>.5?along/2:across/2,v=Math.abs(u[0])>.5?across/2:along/2,k=F.at(x,y);
      if(k>=0&&!sheet.paved[k])sheet.lay('slab',rect(x-h,y-v,x+h,y+v),'stone');
    };
    // A larger one where the way turns.
    if(i)slab(0,w,w);
    for(let k=0;k<n;k++)slab(from+(to-from-(n*pitch-.13))/2+k*pitch+deep/2,deep,w);
  });
}

/** Lay out the garden beyond the terraces. Each layout takes the largest version that fits. */
export function layCourts(sheet:Sheet,aim:Aim,id:YardId,yard:Uint8Array,terraces:readonly Terrace[]):{pool:boolean}{
  const {F,g}=sheet,h=aim.box(g.survey.house),area=aim.box(g.area),edge=terraces.length?Math.max(...terraces.map(t=>t.box.Y)):h.Y;
  const far=Math.min(area.Y,Math.max(h.Y,edge)+(id==='lane'?14.5:12.5)),wide=rect(Math.max(area.x,h.x-7),Math.min(h.Y,edge)-8,Math.min(area.X,h.X+7),far);
  const near=F.distance(sheet.over),free=()=>sheet.blocked(k=>!yard[k]||sheet.solid[k]||sheet.paved[k]||sheet.clear[k]||sheet.stood[k]||g.room[k]<.22||near[k]<.5);
  /** The zone without a bed at the walls: how much on the sides, and how much at the far end. */
  const zone=(side:number,end:number)=>rect(wide.x+side,wide.y,wide.X-side,wide.Y-end);
  type Corner='left'|'right';
  /** `join` is the ground between it and the terrace. A `path` is narrower, and finds its way around what stands there. */
  const place=(options:readonly Court[],z:Rect,at:(c:Court,corner:Corner)=>(u:number,v:number)=>number,corners:readonly Corner[]=['left','right'],join:Paving|'path'='tile')=>{
    const taken=free();
    for(const c of options)for(const corner of corners){
      const q=corner==='left'?c:flip(c),spot=findSpot(F,aim,taken,z,q.w,q.d,at(q,corner));
      if(!spot)continue;
      put(sheet,aim,q,spot);
      if(!(join==='path'?bridge(sheet,aim,terraces,spot,'tile',1.5):bridge(sheet,aim,terraces,spot,join,2.7)))sheet.goals.push(aim.pt((spot.x+spot.X)/2,spot.y-.35));
      return {spot,corner};
    }
  };
  const toCorner=(z:Rect)=>(c:Court,corner:Corner)=>(u:number,v:number)=>(corner==='left'?u-z.x:z.X-u-c.w)+1.3*(z.Y-v-c.d);
  const other=(corner?:Corner):Corner[]=>corner==='left'?['right','left']:['left','right'];
  if(id==='plan'){
    const z=zone(.35,.62),sizes=[[7,3.5],[6.2,3.3],[5.4,3],[4.6,2.8],[4,2.5],[3.4,2.3]];
    const court=place([...sizes.slice(0,4).flatMap(([l,w])=>[cornerPool(l,w,3,true),cornerPool(l,w,3,false)]),...sizes.flatMap(([l,w])=>[cornerPool(l,w,2,false),cornerPool(l,w,0,true),cornerPool(l,w,0,false)])],z,toCorner(z),undefined,'flag');
    if(court)return {pool:true};
  }else if(id==='lane'){
    const z=zone(.45,.95),long=[12,11,10,9,8,7,6,5,4.2];
    const court=place([...long.slice(0,6).map(l=>lanePool(l,2.9,true)),...long.flatMap(l=>[lanePool(l,2.9,false),lanePool(l,2.4,false)]).filter(c=>c.w<14)],z,c=>(u,v)=>.3*Math.abs(u+c.w/2-(z.x+z.X)/2)+2*(z.Y-v-c.d));
    if(court)return {pool:true};
  }else if(id==='terrace'){
    const own=[...terraces].sort((a,b)=>(b.box.X-b.box.x)*(b.box.Y-b.box.y)-(a.box.X-a.box.x)*(a.box.Y-a.box.y))[0];
    if(own){
      const z=zone(.4,.6),{box}=own,sizes=[[9,3.4],[8,3.3],[7,3.2],[6,3],[5,2.8],[4.2,2.6],[3.4,2.3]];
      const court=place(sizes.flatMap(([l,w])=>[terracePool(l,w,3),terracePool(l,w,2),terracePool(l,w,0)]),rect(Math.max(z.x,box.x-1.5),box.Y-.02,Math.min(z.X,box.X+4),z.Y),
        ()=>(u,v)=>6*Math.max(0,v-box.Y)+Math.abs(u-box.x));
      if(court){place([fireCorner],zone(.3,.35),toCorner(zone(.3,.35)),undefined,'path');return {pool:true};}
    }
  }else if(id==='east'){
    const z=zone(.7,.6),long=[9,8,7,6,5,4.2,3.4];
    const court=place(long.flatMap(l=>[sidePool(l,2.7),sidePool(l,2.4)]),z,(c,corner)=>(u,v)=>2*(corner==='left'?z.X-u-c.w:u-z.x)+.6*(z.Y-v-c.d));
    if(court){
      // Sunbeds between the lawn and the water, at the far end.
      const {spot}=court,left=court.corner==='left';
      const deck=place([sunDeck(3),sunDeck(2)],rect(left?spot.x-3.1:spot.X-.02,spot.y,left?spot.x+.02:spot.X+3.1,Math.max(spot.Y,z.Y)),c=>(u,v)=>spot.Y-v-c.d,left?['left']:['right'],'path');
      if(!deck)place([sunDeck(3),sunDeck(2)],zone(.5,.6),toCorner(zone(.5,.6)),other(left?'right':'left'),'path');
      return {pool:true};
    }
  }else if(id==='compact'){
    const z=zone(.35,.62),court=place([[4.5,3],[4,2.7],[3.4,2.4],[3,2.2]].flatMap(([l,w])=>[plungePool(l,w,true),plungePool(l,w,false)]),z,toCorner(z),undefined,'deck');
    place([kitchenGarden],zone(.35,.4),toCorner(zone(.35,.4)),other(court?.corner),'path');
    if(court)return {pool:true};
  }
  const z=zone(.35,.45),deck=place([seatDeck],z,toCorner(z),undefined,'path');
  if(id==='lawn')place([fireCorner],z,toCorner(z),other(deck?.corner),'path');
  return {pool:false};
}
