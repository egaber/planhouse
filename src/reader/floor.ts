import { newId,type Flight,type Floor,type Opening,type Piece,type Pt,type Room,type RoomUse,type Wall } from '../house/model';
import { areaOf,boundsOf,cm,dist,heartOf,inside,lengthOf,mm,normalOf,unit } from '../house/geometry';
import type { Mark } from '../house/furnish';
import { enclosedAreas,nameFor,refreshRooms } from '../house/rooms';
import { wallPlans,type WallPlan } from '../house/shell';
import { freeSpans } from '../plan/openings';
import type { Bar } from './bars';
import { climbs,type Climb } from './climbs';
import { leafOf,type Leaf } from './doors';
import { gapsOf } from './frame';
import { closeGaps,near,type Wip } from './gaps';
import { boxOf,filled,groups } from './groups';
import { spoken,type Line } from './lines';
import { sidesOf,type Scale } from './scale';
import type { ObjectName,Sight } from './sight';
import { objectAt,seenIn,thingsIn } from './things';
import { areaOf as areaText,clearOf,isLightWell,levelOf,placeOf,stepsOf,storeyOf,wayOf,type Place } from './vocab';

/** One plan on a sheet, turned into a floor. Its origin is the lower left corner of the house. */
export interface FoundPlan {
  floor:Floor;
  /** Pixels of the picture the network saw: left, top, right, bottom. */
  box:[number,number,number,number];
  /** The point of that picture where the floor has its origin. */
  origin:Pt;
  ppm:number;
  /** What the sheet says about the floor: −1 below the ground, 0 on it, 9 under the roof; and its height in metres. */
  storey?:number;
  level?:number;
  /** Total clear area in square metres. */
  area:number;
  /** Things a person should look at. */
  doubts:string[];
  /** By how much the scale would have to change to fit the areas written in the rooms. */
  areas:number[];
  /** How well the flights of the floor fit the drawing, from 0 to 1, and whether they lead up along their path (above 0) or down, as far as the drawing says: 3 for numbers on the steps, 2 for a word at their end, 1 for darker lines. */
  climbs:number[];
  ways:number[];
  /** Names of spaces, where they are written. */
  marks:Mark[];
  /** The floor before it was known where it lies. See `finish`. */
  draft:Draft;
}
interface Draft {walls:readonly Wall[];leaves:[string,Leaf][];/** Not read as walls, but needed to close a room. */guessed:string[];/** Marked as the edge of an opening in the floor. */edges:string[];/** Where the word for the entrance stands. */entries:Pt[]}

/** Pixels, y down, to metres, y up. */
const metres=(o:Pt,ppm:number)=>([x,y]:readonly [number,number]):Pt=>[cm((x-o[0])/ppm),cm((o[1]-y)/ppm)];

function wallsOf(bars:readonly Bar[],s:Sight,o:Pt,ppm:number):Wip[]{
  const to=metres(o,ppm),out=bars.map((bar):Wip=>({bar,leaves:new Map(),wall:{id:newId('w'),a:to(bar.a),b:to(bar.b),t:Math.max(.05,cm(bar.t/ppm)),kind:'wall',openings:[],...(bar.rail?{t:.03,kind:'glass' as const,h:1.05}:{})}})).filter(w=>lengthOf(w.wall)>.05),walls=out.map(w=>w.wall);
  for(const w of out){
    if(w.bar.rail)continue;
    const l=lengthOf(w.wall),k=l/Math.hypot(w.bar.b[0]-w.bar.a[0],w.bar.b[1]-w.bar.a[1]),openings:Opening[]=[];
    for(const g of gapsOf(w.bar,s,ppm)){
      let lo=g.from*k,hi=g.to*k;
      // An opening ends where another wall begins.
      const span=freeSpans(walls,w.wall).map(([a,b])=>({a:Math.max(a,lo),b:Math.min(b,hi)})).sort((p,q)=>(q.b-q.a)-(p.b-p.a))[0];
      if(!span||span.b-span.a<(g.kind==='window'?.2:.4))continue;
      lo=cm(Math.max(span.a,openings.at(-1)?openings.at(-1)!.at+openings.at(-1)!.w+.02:0));hi=cm(span.b);
      if(hi-lo<.2)continue;
      const opening:Opening={id:newId('o'),kind:g.kind==='window'?'window':'door',at:lo,w:cm(hi-lo),h:g.kind==='window'?1.3:2.1,sill:g.kind==='window'?.95:0},leaf=g.kind==='door'?leafOf(w.bar,g,s,ppm):undefined;
      if(leaf)w.leaves.set(opening.id,leaf);
      openings.push(opening);
    }
    w.wall={...w.wall,openings};
    walls[out.indexOf(w)]=w.wall;
  }
  return out;
}

interface Label {at:Pt;text:string;sure:number;use?:Place;lightWell?:boolean;level?:number;storey?:number;clear?:number;area?:number;/** Numbers of steps, and where they are written. */steps?:readonly {n:number;at:Pt;sure:number}[]}
const outdoors:readonly Place[]=['garden','pool'];
/** A small name in a large space belongs to a cupboard or a shaft in it: square metres. */
const largest:Readonly<Partial<Record<RoomUse,number>>>={wc:8,lift:8,laundry:16,closet:24,storage:36,bath:30,safe:30,stairs:40,tech:60};

/** What a room is for: its label first, then what stands in it, then its size and place. */
function useOf(room:Room,labels:readonly Label[],seen:Partial<Record<ObjectName,number>>,facts:{doors:number;windows:number;stairs:number;ground:boolean;biggest:boolean}):RoomUse{
  const area=areaOf(room.poly),has=(k:ObjectName,least=.05)=>(seen[k]??0)>=least;
  const said=labels.flatMap(l=>l.use&&!outdoors.includes(l.use)&&!(l.use==='tech'&&area>5&&/^(פיר|shaft)/i.test(spoken(l.text)))?[l.use as RoomUse]:[]).filter(u=>area<=(largest[u]??Infinity)&&!((u==='void'||u==='well')&&facts.stairs>.5));
  // One big space carries several names.
  for(const k of ['living','kitchen','bedroom','void','well'] as const)if(said.includes(k))return k;
  if(said.length)return said.filter(u=>u!=='closet').at(0)??said[0];
  if(has('lift',.7)&&area<5)return 'lift';
  // A bathroom whose door was not seen is one space with the room next to it. The larger part gives the name.
  if(has('toilet')&&area<17)return has('bath',.35)||has('shower',.3)||area>3.4?'bath':'wc';
  if(has('bath',.45)&&area<17||has('shower',.5)&&area<12)return 'bath';
  if(has('bed',1)&&area<48)return 'bedroom';
  const cooks=has('hob',.08)||has('counter',.8)&&has('sink');
  if(has('sofa',.7))return 'living';
  if(cooks)return area>24?'living':'kitchen';
  if(has('car',4))return 'garage';
  if(has('washer',.2)&&area<9)return 'laundry';
  if(facts.stairs>area*.45)return 'stairs';
  if(has('table',.8)&&area>7)return facts.biggest?'living':'dining';
  if(has('desk',.4))return 'office';
  if(has('closet',.8)&&area<9)return 'closet';
  const b=boundsOf(room.poly),narrow=area/Math.max(b.X-b.x,b.Y-b.y);
  if(facts.stairs>1||facts.doors>=3&&(narrow<2.4||area<14))return 'hall';
  if(facts.biggest&&area>16)return 'living';
  if(area<2.4)return facts.windows?'wc':'storage';
  if(area<5.5)return facts.windows?'bath':facts.doors>1?'hall':'storage';
  if(area>30&&facts.ground)return 'living';
  return facts.windows?'bedroom':'room';
}

const grand:readonly RoomUse[]=['living','kitchen','dining','hall','terrace','gym'],small:readonly RoomUse[]=['bath','wc','laundry','storage','tech','closet'];
/** Sizes and kinds that a plan does not tell, from what lies on either side. */
function finished(o:Opening,p:WallPlan,leaf:Leaf|undefined,ground:boolean,clear:number,front:string|undefined,before:readonly Piece[]):Opening{
  const beside=(s:readonly {lo:number;hi:number;room?:Room}[])=>{const u=p.frame.lo+o.at+o.w/2;return s.find(q=>u>=q.lo&&u<=q.hi)?.room;};
  const left=beside(p.left),right=beside(p.right),open=(r?:Room)=>!r||r.use==='terrace'||r.use==='well',exterior=open(left)!==open(right),inner=open(left)?right:left,top=cm(Math.max(1.9,clear-.3)),tall=cm(Math.min(2.4,top));
  const swing=leaf?{side:leaf.side,...(leaf.hinge==='both'?{}:{hinge:leaf.hinge})}:{side:(open(left)?-1:1) as 1|-1,hinge:'a' as const};
  if(o.kind==='opening')return {...o,h:Math.min(2.25,top)};
  if(o.kind==='window'){
    const terrace=left?.use==='terrace'||right?.use==='terrace',use=inner?.use??'room';
    if(!exterior&&!open(left))return {...o,h:cm(Math.min(1.4,top-.95)),sill:.95};
    if(small.includes(use))return o.w>1.3?{...o,h:.8,sill:cm(Math.min(1.4,top-.8))}:{...o,h:.6,sill:cm(Math.min(1.55,top-.6))};
    // Nobody walks out over a counter or a bed.
    const stands=blocking(o,p,open(left)?-1:1,before);
    if(stands)return stands==='kitchen'?{...o,h:cm(Math.min(1.1,top-1.05)),sill:1.05}:{...o,h:cm(Math.min(1.35,top-.95)),sill:.95};
    // Wide glass towards the garden or a terrace is a door.
    if(o.w>=1.7&&(ground&&grand.includes(use)||terrace))return {...o,kind:'sliding',h:tall,sill:0,hinge:'a'};
    if(o.w>=1.7&&use==='bedroom'&&ground)return {...o,kind:'sliding',h:tall,sill:0,hinge:'a'};
    if(o.w>=2.6)return {...o,h:tall,sill:0};
    if(use==='kitchen')return {...o,h:1.1,sill:1.05};
    return {...o,h:cm(Math.min(1.35,top-.95)),sill:.95};
  }
  if(o.id===front)return {...o,kind:'entrance',h:cm(Math.min(2.3,top)),hinge:'a',...swing,leaf:{style:'modern',color:'oak',half:o.w>1.35?Math.round((o.w-.95)*100):0}};
  if(exterior)return o.w>1.7&&!leaf?{...o,kind:'sliding',h:tall,hinge:'a'}:{...o,kind:o.w>1.25||leaf?.hinge==='both'?'double':'door',h:cm(Math.min(2.3,top)),glass:'clear',...swing};
  if(leaf)return {...o,kind:leaf.hinge==='both'||o.w>1.35?'double':'door',h:Math.min(2.1,top),...swing};
  const quiet=[left,right].some(r=>r&&(small.includes(r.use)||r.use==='bedroom'||r.use==='office'||r.use==='safe'||r.use==='lift'));
  return o.w>1.4||!quiet?{...o,kind:'opening',h:Math.min(2.25,top)}:{...o,kind:'door',h:Math.min(2.1,top),...swing};
}

/** What stands right in front of an opening and takes up a good part of it. */
function blocking(o:Opening,p:WallPlan,inner:1|-1,pieces:readonly Piece[]){
  const {c,s,line,lo}=p.frame,solid=pieces.filter(q=>['kitchen','bed','desk','vanity','closet','washer','bath','shower','toilet','media','sofa'].includes(q.k));
  return solid.find(q=>{
    const a=q.a*Math.PI/180,along=(x:number,y:number)=>c*x+s*y,off=(x:number,y:number)=>(-s*x+c*y-line)*inner,ends=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j]):Pt=>[q.x+Math.cos(a)*q.w/2*i-Math.sin(a)*q.d/2*j,q.y+Math.sin(a)*q.w/2*i+Math.cos(a)*q.d/2*j]);
    const us=ends.map(e=>along(...e)),near=Math.min(...ends.map(e=>off(...e)))-p.wall.t/2,shared=Math.min(Math.max(...us),lo+o.at+o.w)-Math.max(Math.min(...us),lo+o.at);
    return near<.35&&near>-.2&&shared>o.w*.4;
  })?.k;
}
function stepMarks(l:Line,to:(p:readonly [number,number])=>Pt):Label['steps']{
  const q=l.sure>.3?stepsOf(l.text):undefined;
  if(!q)return;
  if(q.n===1)return [{n:q.from,at:to([l.x,l.y]),sure:.5}];
  // The numbers of a line stand side by side, each in the middle of its step.
  const half=l.w/2*(1-1/q.n),dx=Math.cos(l.angle)*half,dy=Math.sin(l.angle)*half,sure=q.n>2?3:1;
  return [{n:q.from,at:to([l.x-dx,l.y-dy]),sure},{n:q.to,at:to([l.x+dx,l.y+dy]),sure}];
}
/** Which way the numbers of the steps grow: above 0 along the path. Only numbers that are as far apart as steps are count. */
export function growing(path:readonly Pt[],w:number,marks:readonly NonNullable<Label['steps']>[]):number{
  const place=(p:Pt)=>{
    let best=Infinity,at=0,done=0;
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],l=dist(a,b),u=unit(a,b),s=Math.max(0,Math.min(l,(p[0]-a[0])*u[0]+(p[1]-a[1])*u[1])),d=dist(p,[a[0]+u[0]*s,a[1]+u[1]*s]);
      if(d<best){best=d;at=done+s;}
      done+=l;
    }
    return best<w/2+.5?at:undefined;
  };
  const all=marks.map(m=>m.flatMap(q=>{const s=place(q.at);return s===undefined?[]:[{...q,s}];})),vote=(a:{n:number;s:number},b:{n:number;s:number},weight:number)=>{
    const steps=Math.abs(b.n-a.n),far=Math.abs(b.s-a.s)/Math.max(1,steps);
    return steps&&far>.12&&far<.9?weight*Math.sign((b.n-a.n)*(b.s-a.s)):0;
  };
  let sum=0;
  all.forEach((m,i)=>{
    if(m.length===2)sum+=vote(m[0],m[1],m[0].sure);
    for(const o of all.slice(i+1))if(m.length&&o.length)sum+=vote(m[0],o[0],.5);
  });
  return sum;
}
function flightsOf(list:readonly Climb[],o:Pt,ppm:number,box:readonly number[],labels:readonly Label[]):{flight:Flight;sure:number;way:number}[]{
  const to=metres(o,ppm),signs=labels.flatMap(l=>{const w=l.sure>.3?wayOf(l.text):undefined;return w?[{at:l.at,w}]:[];}),marks=labels.flatMap(l=>l.steps?[l.steps]:[]);
  // UP stands at the foot of a stair, DN at its head.
  const told=(path:readonly Pt[])=>signs.reduce((n,{at,w})=>{const a=dist(at,path[0]),b=dist(at,path.at(-1)!);return Math.min(a,b)>1.5||Math.abs(a-b)<.25?n:n+(a<b===(w==='up')?1:-1);},0);
  return list.filter(c=>c.box[0]>=box[0]-ppm&&c.box[2]<=box[2]+ppm&&c.box[1]>=box[1]-ppm&&c.box[3]<=box[3]+ppm&&c.sure>.4).map(c=>({sure:c.sure,way:3*Math.sign(Math.trunc(growing(c.path.map(to),c.w/ppm,marks)*2))||2*Math.sign(told(c.path.map(to)))||c.way,flight:{id:newId('s'),path:c.path.map(to),w:cm(Math.max(.7,Math.min(1.6,c.w/ppm-.02))),...(c.winders?{winders:true}:{}),rail:1}}));
}

/** Names as people use them: the largest of several bedrooms and living rooms has its own, the others are counted in the order one reads the plan. */
const numbered=(list:readonly Room[]):Room[]=>{
  const count=new Map<string,number>(),all=new Map<string,number>(),largest=(use:RoomUse)=>list.filter(r=>r.use===use).sort((a,b)=>areaOf(b.poly)-areaOf(a.poly)),beds=largest('bedroom'),seats=largest('living');
  const own=(r:Room)=>r===beds[0]&&beds[1]&&areaOf(r.poly)>areaOf(beds[1].poly)*1.15?'Main bedroom':r.use==='living'&&r!==seats[0]?'Family room':r.name;
  const place=(r:Room)=>{const {at}=heartOf(r.poly);return Math.round(-at[1]/2.5)*1000+at[0];},rooms=[...list].sort((a,b)=>place(a)-place(b)).map(r=>({...r,name:own(r)}));
  for(const r of rooms)all.set(r.name,(all.get(r.name)??0)+1);
  return rooms.map(r=>{
    if(all.get(r.name)===1)return r;
    const n=(count.get(r.name)??0)+1;
    count.set(r.name,n);
    return {...r,name:`${r.name} ${n}`};
  });
};

/** Every plan on a sheet. `ink` is the brightness of the picture the network saw. */
export function plansOf(s:Sight,ink:Uint8Array,bars:readonly Bar[],lines:readonly Line[],{ppm}:Scale,titles:readonly Line[]=[]):FoundPlan[]{
  const found:FoundPlan[]=[],stairs=climbs(s,ink,ppm),look=objectAt(s.object,s.hw,s.hh),large=groups(bars,.05*ppm).filter(g=>g.length>3).map(group=>({group,b:boxOf(group)})).filter(({b})=>(b.X-b.x)*(b.Y-b.y)>=9*ppm*ppm);
  for(const {group,b} of large){
    // What is written between two plans belongs to the nearer one.
    const away=(q:typeof b,l:Line)=>Math.hypot(Math.max(0,q.x-l.x,l.x-q.X),Math.max(0,q.y-l.y,l.y-q.Y)),own=(l:Line)=>large.every(o=>o.b===b||away(o.b,l)>=away(b,l)-.05*ppm);
    const plan=planOf(group,s,ink,[b.x,b.Y],ppm,lines.filter(own),stairs,look,titles.filter(own));
    if(plan)found.push(plan);
  }
  // A plan inside another one is a part of it that hangs loose.
  return found.filter(p=>!found.some(q=>q!==p&&q.area>p.area&&p.box[0]>=q.box[0]&&p.box[1]>=q.box[1]&&p.box[2]<=q.box[2]&&p.box[3]<=q.box[3])).sort((p,q)=>q.area-p.area);
}
function planOf(group:readonly Bar[],s:Sight,ink:Uint8Array,first:Pt,ppm:number,lines:readonly Line[],stairs:readonly Climb[],lookPx:(x:number,y:number)=>ObjectName,titles:readonly Line[]):FoundPlan|undefined{
  const doubts:string[]=[],px=([x,y]:readonly [number,number]):Pt=>[first[0]+x*ppm,first[1]-y*ppm],indoors=(poly:readonly Pt[])=>filled(s.inside,s.hw,s.hh,poly.map(px));
  /** How much of the way between two points one of the lines beside it runs along: 1 for a line all the way. */
  const drawn=(a:Pt,b:Pt,t:number)=>{
    const [ax,ay]=px(a),[bx,by]=px(b),l=Math.hypot(bx-ax,by-ay),n=Math.max(4,Math.round(l/3)),r=Math.max(3,Math.round((t/2+.04)*ppm)),ux=(bx-ax)/l,uy=(by-ay)/l,hits=new Uint16Array(2*r+3);
    for(let i=0;i<n;i++){
      const x=ax+ux*l*(i+.5)/n,y=ay+uy*l*(i+.5)/n,row:number[]=[];
      for(let v=-r-1;v<=r+1;v++){const X=Math.round(x-uy*v),Y=Math.round(y+ux*v);row.push(X<0||Y<0||X>=s.w||Y>=s.h?255:ink[Y*s.w+X]);}
      const paper=Math.max(...row);
      row.forEach((v,k)=>{if(Math.min(v,row[k-1]??255,row[k+1]??255)<paper-26)hits[k]++;});
    }
    return Math.max(...hits)/n;
  };
  let list=closeGaps(wallsOf(group,s,first,ppm),indoors,drawn,doubts);
  const to=metres(first,ppm),labelOf=(l:Line):Label=>{
    // The network that finds writing is not always sure whether it is a figure or a word. The letters are.
    const wordy=l.text.replace(/[^a-zא-ת]/g,'').length>1,use=wordy?placeOf(l.text):undefined;
    return {at:to([l.x,l.y]),text:l.text,sure:l.sure,use:use&&use.sure*l.sure>.3?use.use:undefined,lightWell:!!use&&isLightWell(use.word),level:levelOf(l.text),storey:wordy?storeyOf(l.text):undefined,clear:clearOf(l.text),area:areaText(l.text),steps:stepMarks(l,to)};
  },labels=lines.map(labelOf);
  // Keep the house, let go of the garden: rooms are where the network sees an inside, or where the plan says so.
  let rooms:Room[]=[];
  for(let round=0;round<3;round++){
    const walls=list.map(w=>w.wall),all=refreshRooms([],walls),keep=all.filter(r=>{
      const inner=labels.filter(l=>inside(r.poly,...l.at)&&l.use).map(l=>l.use!),area=areaOf(r.poly);
      if(inner.some(u=>outdoors.includes(u))&&!inner.some(u=>!outdoors.includes(u)&&u!=='terrace'&&u!=='garage'))return false;
      if(inner.some(u=>u==='terrace'||u==='well'))return area<140;
      return indoors(r.poly)>.5&&(area<170||inner.some(u=>!outdoors.includes(u)));
    });
    const plans=wallPlans({walls,rooms:keep}),held=list.filter(w=>{
      const p=plans.find(q=>q.wall===w.wall);
      if(!p)return false;
      const l=lengthOf(w.wall),along=(side:WallPlan['left'])=>side.reduce((n,q)=>n+(q.room?q.hi-q.lo:0),0);
      return along(p.left)+along(p.right)>Math.min(.3,l*.5)||keep.some(r=>inside(r.poly,...mids(w.wall)));
    });
    rooms=keep;
    if(held.length===list.length)break;
    list=held;
  }
  rooms=together(rooms,list.map(w=>w.wall));
  if(!rooms.length)return;
  list=list.filter(w=>rooms.some(r=>beside(w.wall,r)));
  const area=rooms.reduce((n,r)=>n+areaOf(r.poly),0);
  if(area<7||rooms.length<2&&area<16)return;
  list=list.map(w=>({...w,wall:trimmed(w.wall,rooms,list.map(q=>q.wall))}));
  // The house begins at its own corner, not at that of the garden wall.
  const all=list.flatMap(({wall:w})=>{const n=normalOf(w);return [w.a,w.b].flatMap((p):Pt[]=>[[p[0]+n[0]*w.t/2,p[1]+n[1]*w.t/2],[p[0]-n[0]*w.t/2,p[1]-n[1]*w.t/2]]);}),b=boundsOf(all),dx=-cm(b.x),dy=-cm(b.y);
  const move=([x,y]:Pt):Pt=>[mm(x+dx),mm(y+dy)],origin:Pt=[first[0]-dx*ppm,first[1]+dy*ppm],leaves=new Map(list.flatMap(w=>[...w.leaves]));
  const walls=list.map(({wall:w})=>({...w,a:move(w.a),b:move(w.b)})),toPx=(x:number,y:number):Pt=>[origin[0]+x*ppm,origin[1]-y*ppm],look=(x:number,y:number)=>lookPx(...toPx(x,y));
  const box:FoundPlan['box']=[origin[0],origin[1]-(b.Y-b.y)*ppm,origin[0]+(b.X-b.x)*ppm,origin[1]],mine=labels.map(l=>({...l,at:move(l.at),steps:l.steps?.map(q=>({...q,at:move(q.at)}))})),flights=flightsOf(stairs,origin,ppm,box,mine);
  const within=mine.filter(l=>l.at[0]>0&&l.at[1]>0&&l.at[0]<b.X-b.x&&l.at[1]<b.Y-b.y);
  const level=middle(within.flatMap(l=>l.level===undefined?[]:[l.level])),storey=storeyIn([...mine,...titles.map(l=>{const q=labelOf(l);return {...q,at:move(q.at)};})],b.X-b.x,b.Y-b.y,level);
  const ground=storey===undefined||storey===0;
  if(storey!==undefined&&storey>=0){
    // A light well is a hole in the garden, not a room of this floor.
    const wells=within.filter(l=>l.use==='well'&&l.lightWell);
    rooms=rooms.filter(r=>!wells.some(l=>inside(r.poly.map(move),...l.at)));
  }
  const clear=middle(within.flatMap(l=>l.clear?[l.clear]:[]))??2.8;
  // Nobody puts a window between two rooms: what it looks into, and no door leads to, is open to the sky.
  const early=wallPlans({walls,rooms:rooms.map(r=>({...r,poly:r.poly.map(move)}))}),shaft=(r:Room)=>{
    let panes=0,ways=0;
    for(const p of early)for(const o of p.wall.openings){
      const u=p.frame.lo+o.at+o.w/2,side=(s:WallPlan['left'])=>s.find(q=>u>=q.lo&&u<=q.hi)?.room,a=side(p.left),b=side(p.right);
      if(!a||!b||a===b||a.id!==r.id&&b.id!==r.id)continue;
      if(o.kind==='window')panes+=o.w;else ways++;
    }
    return panes>.7&&!ways;
  },named=(r:Room)=>within.some(l=>l.use&&l.sure>.3&&inside(r.poly.map(move),...l.at)),airy=new Set(rooms.filter(r=>areaOf(r.poly)<40&&!named(r)&&shaft(r)).map(r=>r.id));
  if(ground)rooms=rooms.filter(r=>!airy.has(r.id));
  const kept=rooms.map(r=>({...r,poly:r.poly.map(move)})),near=walls.filter(w=>kept.some(r=>beside(w,r))),solid=near.map(w=>trimmed(w,kept,near));
  const open=rooms.filter(r=>airy.has(r.id)).map(r=>r.poly.map(move));
  rooms=refreshRooms([],solid).filter(r=>rooms.some(q=>inside(q.poly.map(move),...heartOf(r.poly).at)));
  const plans=wallPlans({walls:solid,rooms}),most=Math.max(...rooms.map(r=>areaOf(r.poly)));
  rooms=numbered(rooms.map(r=>{
    const near=within.filter(l=>inside(r.poly,...l.at)&&l.sure>.3),openings=plans.flatMap(p=>p.wall.openings.filter(o=>[p.left,p.right].some(side=>side.some(q=>q.room===r&&p.frame.lo+o.at+o.w/2>=q.lo&&p.frame.lo+o.at+o.w/2<=q.hi))));
    const climb=stairs.reduce((n,c)=>{const [x0,y0,x1,y1]=c.box,mid:Pt=[((x0+x1)/2-origin[0])/ppm,(origin[1]-(y0+y1)/2)/ppm];return n+(inside(r.poly,...mid)?c.area/ppm/ppm:0);},0);
    const use:RoomUse=open.some(p=>inside(p,...heartOf(r.poly).at))?(storey??0)<0?'well':'terrace':useOf(r,near,seenIn(r,look),{doors:openings.filter(o=>o.kind!=='window').length,windows:openings.filter(o=>o.kind==='window').length,stairs:climb,ground,biggest:areaOf(r.poly)>=most-.01});
    return {...r,use,name:nameFor(use)};
  }));
  const things=rooms.flatMap(r=>r.use==='void'?[]:thingsIn(r,look)),floor:Floor={id:'G',name:'',tag:'G',rise:3.1,clear,walls:solid,rooms,pieces:things.map(d=>({...d,id:newId('p')})),flights:flights.map(f=>f.flight)};
  const draft:Draft={walls:solid,leaves:[...leaves],guessed:list.filter(w=>w.guess).map(w=>w.wall.id),edges:list.filter(w=>w.bar.edge&&w.wall.t<.16).map(w=>w.wall.id),entries:within.filter(l=>/כניסה|entr|foyer|eingang|ingresso/i.test(spoken(l.text))).map(l=>l.at)};
  for(const r of waysIn(wallPlans({walls:solid,rooms}),rooms,new Set(draft.guessed)).shut)doubts.push(`${r.name} has no door. Add one in the plan editor.`);
  // One open space can hold the areas of several rooms.
  const areas=rooms.flatMap(r=>{
    const here=within.filter(l=>l.sure>.5&&inside(r.poly,...l.at)),said=here.filter(l=>l.area&&l.sure>.6).reduce((n,l)=>n+l.area!,0),box=boundsOf(r.poly),w=box.X-box.x,h=box.Y-box.y;
    // Sides of a room count where they have the shape of the room.
    const sides=here.flatMap(l=>{const q=sidesOf(l.text);if(!q)return [];const [a,b]=q[0]>q[1]===w>h?q:[q[1],q[0]],along=w/a,across=h/b;return Math.abs(Math.log2(along/across))<.13?[Math.sqrt(along*across)]:[];});
    return [...said?[Math.sqrt(areaOf(r.poly)/said)]:[],...sides];
  });
  const marks=within.flatMap((l):Mark[]=>l.use&&l.sure>.3&&!outdoors.includes(l.use)?[{at:l.at,use:l.use as RoomUse}]:[]),plan:FoundPlan={floor,box,origin,ppm,storey,level,area,areas,climbs:flights.map(f=>f.sure),ways:flights.map(f=>f.way),marks,doubts:[...new Set(doubts)],draft};
  return {...plan,floor:finish(plan,storey??0)};
}
/** What depends on where a floor lies: which doors lead out, how high the glass is, and what is a rail. */
export function finish({floor,draft}:Pick<FoundPlan,'floor'|'draft'>,storey:number):Floor{
  const {rooms,pieces,clear}=floor,{walls}=draft,known=wallPlans({walls,rooms}),leaves=new Map(draft.leaves),guessed=new Set(draft.guessed),edges=new Set(draft.edges),ground=storey===0,front=ground?frontDoor(known,draft.entries,leaves):undefined,{ways}=waysIn(known,rooms,guessed),airside=(r?:Room)=>!r||r.use==='terrace'||r.use==='well';
  return {...floor,walls:known.map((p):Wall=>{
    // One looks over a rail from the landing into the space below.
    if(edges.has(p.wall.id)&&!p.wall.openings.length&&[p.left,p.right].some(s=>s.some(q=>q.room?.use==='void'))&&[...p.left,...p.right].every(q=>q.room&&['void','hall','living','stairs','kitchen','dining'].includes(q.room.use)))return {...p.wall,t:.03,kind:'glass',h:1.05};
    // Around a terrace there is a rail or a low wall, not a wall up to the ceiling.
    if(storey>=0&&[...p.left,...p.right].every(q=>airside(q.room)))return guessed.has(p.wall.id)?{...p.wall,t:.03,kind:'glass',h:1.05,openings:[]}:{...p.wall,kind:'parapet',h:1.1,openings:p.wall.openings.filter(o=>o.kind!=='window').map(o=>({...o,kind:'opening',h:1.1,sill:0}))};
    // No door leads into thin air.
    const deep=(o:Opening)=>{const u=p.frame.lo+o.at+o.w/2;return o.kind!=='window'&&[p.left,p.right].some(s=>s.some(q=>u>=q.lo&&u<=q.hi&&q.room?.use==='void'));};
    return {...p.wall,openings:p.wall.openings.filter(o=>!deep(o)).map(o=>finished(ways.has(o.id)?{...o,kind:'opening',sill:0}:o,p,leaves.get(o.id),ground,clear,front,pieces))};
  })};
}
/** A garden wall that goes on from the house is cut off where the house ends. */
function trimmed(w:Wall,rooms:readonly Room[],walls:readonly Wall[]):Wall{
  const l=lengthOf(w),n=normalOf(w),u=unit(w.a,w.b),off=w.t/2+.04,at=(s:number):Pt=>[w.a[0]+u[0]*s,w.a[1]+u[1]*s],used=(s:number)=>{const [x,y]=at(s);return rooms.some(r=>inside(r.poly,x+n[0]*off,y+n[1]*off)||inside(r.poly,x-n[0]*off,y-n[1]*off));};
  let lo=0,hi=l;
  while(lo<l&&!used(lo))lo+=.05;
  while(hi>lo&&!used(hi))hi-=.05;
  if(lo>=hi)return w;
  // Up to the far side of the wall that closes the last room.
  const close=(s:number,d:1|-1)=>{const near=walls.filter(q=>q!==w&&Math.abs(unit(q.a,q.b)[0]*u[1]-unit(q.a,q.b)[1]*u[0])>.3).flatMap(q=>[q.a,q.b,at(s)].filter(p=>near2(p,q)).map(p=>({along:(p[0]-w.a[0])*u[0]+(p[1]-w.a[1])*u[1],t:q.t}))).filter(p=>(p.along-s)*d>-.05&&(p.along-s)*d<.5).sort((a,b)=>(a.along-b.along)*d)[0];return near?near.along:s+d*.1;};
  const from=lo>.45?cm(Math.max(0,close(lo,-1))):0,to=l-hi>.45?cm(Math.min(l,close(hi,1))):l;
  if(from<=0&&to>=l)return w;
  return {...w,a:from>0?at(from):w.a,b:to<l?at(to):w.b,openings:w.openings.map(o=>({...o,at:cm(o.at-from)})).filter(o=>o.at>=0&&o.at+o.w<=to-from+.01)};
}
const near2=(p:Pt,w:Wall)=>near(p,w,.02);
/** Does a wall stand at a room, or in it? */
function beside(w:Wall,r:Room){
  const n=normalOf(w),l=lengthOf(w),u=unit(w.a,w.b),off=w.t/2+.03;
  for(let k=1;k<12;k++){
    const x=w.a[0]+u[0]*l*k/12,y=w.a[1]+u[1]*l*k/12;
    if(inside(r.poly,x+n[0]*off,y+n[1]*off)||inside(r.poly,x-n[0]*off,y-n[1]*off))return true;
  }
  return false;
}
/** The rooms that share walls with the largest one, directly or through others. A gate house or a bin store is not part of the house. */
function together(rooms:readonly Room[],walls:readonly Wall[]):Room[]{
  const touching=walls.map(w=>rooms.filter(r=>beside(w,r))),out=new Set<Room>(),todo=[...rooms].sort((a,b)=>areaOf(b.poly)-areaOf(a.poly)).slice(0,1);
  for(let r=todo.pop();r;r=todo.pop()){
    if(out.has(r))continue;
    out.add(r);
    for(const list of touching)if(list.includes(r))todo.push(...list.filter(q=>!out.has(q)));
  }
  return rooms.filter(r=>out.has(r));
}
/** The storey that the title and the height marks speak of. Notes mention other floors too, so the marks decide between them. */
function storeyIn(labels:readonly Label[],w:number,h:number,level?:number):number|undefined{
  // A title stands straight below, above or beside its plan.
  const far=([x,y]:Pt)=>{const dx=Math.max(0,-x,x-w),dy=Math.max(0,-y,y-h);return Math.hypot(dx,dy)+2*Math.min(dx,dy);};
  const said=labels.filter(l=>l.storey!==undefined&&l.sure>.45).map(l=>{const plain=l.sure*(spoken(l.text).length<20?1.4:.6);return {n:l.storey!,plain,score:plain/(1+(far(l.at)/8)**2)};}),fits=(n:number)=>level===undefined||(Math.abs(level)<.6?n===0:level<0?n<0:n>0);
  const best=said.filter(s=>fits(s.n)).sort((a,b)=>b.score-a.score)[0]??said.filter(s=>s.plain>.95).sort((a,b)=>b.score-a.score)[0];
  // A clear title counts for more than a mark: many sheets start again from ±0.00 on every floor.
  if(best)return best.n;
  return level===undefined?undefined:Math.abs(level)<.6?0:level<-1.4?-1:undefined;
}
/** Every room has a way in. Where none was read, a line taken for a pane between two rooms is the edge of a passage. */
function waysIn(plans:readonly WallPlan[],rooms:readonly Room[],guessed:ReadonlySet<string>){
  const ways=new Set<string>(),shut:Room[]=[],beside=plans.flatMap(p=>p.wall.openings.map(o=>{const u=p.frame.lo+o.at+o.w/2,side=(s:WallPlan['left'])=>s.find(q=>u>=q.lo&&u<=q.hi)?.room;return {o,guess:guessed.has(p.wall.id),rooms:[side(p.left),side(p.right)]};}));
  for(const r of rooms){
    if(['void','well','terrace','lift'].includes(r.use)||areaOf(r.poly)<1.2||beside.some(b=>b.rooms.includes(r)&&(b.o.kind!=='window'||ways.has(b.o.id))))continue;
    const pane=beside.filter(b=>b.guess&&b.o.w>.6&&b.rooms.includes(r)&&b.rooms.every(q=>q&&!['void','well','terrace'].includes(q.use))).sort((a,b)=>b.o.w-a.o.w)[0];
    if(pane)ways.add(pane.o.id);else shut.push(r);
  }
  return {ways,shut};
}
const mids=(w:Wall):Pt=>[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2];
const middle=(v:readonly number[])=>v.length?[...v].sort((a,b)=>a-b)[v.length>>1]:undefined;

/** The outer door that leads to the hall, or the one closest to the word for it. */
function frontDoor(plans:readonly WallPlan[],entries:readonly Pt[],leaves:ReadonlyMap<string,Leaf>):string|undefined{
  let best:string|undefined,most=-Infinity;
  for(const p of plans)for(const o of p.wall.openings){
    if(o.kind!=='door')continue;
    const u=p.frame.lo+o.at+o.w/2,beside=(s:WallPlan['left'])=>s.find(q=>u>=q.lo&&u<=q.hi)?.room,left=beside(p.left),right=beside(p.right),open=(r?:Room)=>!r||r.use==='terrace'||r.use==='well';
    if(open(left)===open(right))continue;
    const r=(open(left)?right:left)!,at:Pt=[p.wall.a[0]+p.frame.c*(o.at+o.w/2),p.wall.a[1]+p.frame.s*(o.at+o.w/2)];
    const word=entries.reduce((n,e)=>Math.max(n,4-dist(e,at)),0);
    const score=word*1.5+(r.use==='hall'?3:r.use==='living'||r.use==='stairs'?2:r.use==='kitchen'?.6:0)+(leaves.has(o.id)?1.5:0)+(o.w>=.85&&o.w<1.9?1:0);
    if(score>most){most=score;best=o.id;}
  }
  return best;
}
