import { furnishFloor } from '../src/house/furnish';
import { dist,inside,signedArea } from '../src/house/geometry';
import { emptyHouse,levelNames,type Floor,type House,type Opening,type OpeningKind,type Piece,type Pt,type RoomUse,type Wall } from '../src/house/model';
import { nameFor,refreshRooms } from '../src/house/rooms';

/** Houses for the tests of Kitchen, Living and Dining. They also open in the page, to look at the same rooms in 3D. */
let serial=0;
export const open=(kind:OpeningKind,at:number,w:number,more:Partial<Opening>={}):Opening=>
  ({id:`o${++serial}`,kind,at,w,h:kind==='window'?1.35:2.15,sill:kind==='window'?.95:0,...more});
export const wall=(a:Pt,b:Pt,t=.12,openings:Opening[]=[],more:Partial<Wall>={}):Wall=>({id:`w${++serial}`,a,b,t,kind:'wall',openings,...more});
export function floorOf(k:number,below:number,walls:Wall[],uses:readonly [number,number,RoomUse,string?][],more:Partial<Floor>={}):Floor{
  const rooms=refreshRooms([],walls).map((r,i)=>{
    const use=uses.find(([x,y])=>inside(r.poly,x,y));
    return {...r,id:`r${k}${i}`,use:use?.[2]??'room' as const,name:use?.[3]??nameFor(use?.[2]??'room')};
  });
  return {...levelNames(below,3)[k],rise:3,clear:2.7,walls,rooms,pieces:[],flights:[],...more};
}
export const houseOf=(floors:Floor[],ground=0):House=>({...emptyHouse(),floors,ground});
export const furnished=(f:Floor):Floor=>({...f,pieces:furnishFloor(f)});
export const piece=(k:Piece['k'],x:number,y:number,w:number,d:number,a=0,more:Partial<Piece>={}):Piece=>({id:`p${++serial}`,k,x,y,w,d,a,style:0,...more});

/** Two rooms and a bathroom, with a kitchen along one wall of the living room. */
export function apartment():House{
  serial=0;
  const W=8.3,D=6.4,t=.25;
  return houseOf([furnished(floorOf(0,0,[
    wall([0,0],[W,0],t,[open('entrance',3.35,.95),open('window',6.2,.7,{sill:1.5,h:.7})]),
    wall([W,0],[W,D],t,[open('window',3.8,1.5)]),
    wall([W,D],[0,D],t,[open('window',1.1,1.3),open('sliding',4.9,2.6,{h:2.4,hinge:'a'})]),
    wall([0,D],[0,0],t,[open('window',1.2,1.1)]),
    wall([4.95,0],[4.95,D],.1,[open('door',1.5,.8,{side:-1}),open('door',2.95,.85,{side:-1,hinge:'b'})]),
    wall([4.95,2.6],[W,2.6],.1),
  ],[[2,3,'living','Living room'],[6.5,1.2,'bath'],[6.5,4.5,'bedroom']]))]);
}
/** A long house for two families: an open kitchen on the left, a closed one on the right. */
export function twoKitchens():House{
  serial=0;
  const W=16.4,D=8.6,t=.28;
  return houseOf([furnished(floorOf(0,0,[
    wall([0,0],[W,0],t,[open('window',1,1.8),open('entrance',5.1,1),open('window',9.3,1.6),open('entrance',12.6,1),open('window',14.3,1.2)]),
    wall([W,0],[W,D],t,[open('window',1,1.3),open('window',5.2,1.8)]),
    wall([W,D],[0,D],t,[open('sliding',.9,3.2,{h:2.4}),open('window',5.3,1.5,{sill:0,h:2.4}),open('sliding',9.1,3.4,{h:2.4,hinge:'b'}),open('window',13.6,1.7)]),
    wall([0,D],[0,0],t,[open('window',3.9,1.6)]),
    wall([8.2,0],[8.2,D],.2),
    wall([12.1,0],[12.1,3.7],.1,[open('door',2.6,.85,{side:1})]),
    wall([8.2,3.7],[12.1,3.7],.1,[open('opening',1.2,1.4)]),
  ],[[3,4,'living','Family room'],[10,2,'kitchen'],[14,5,'living','Living room']],{pieces:[
    piece('kitchen',7.8,5.7,4.2,.6,-90,{fit:'run',parts:[{k:'fridge',at:.4},{k:'oven',at:1.11},{k:'sink',at:2.2},{k:'hob',at:3.5}]}),
    piece('island',5.95,5.7,2.4,.92,-90,{style:1,fit:'oak'}),
  ]}))]);
}
/** A long, narrow living room in which no wall is square to another. */
export function slanted():House{
  serial=0;
  const t=.24,[a,b,c,d]:Pt[]=[[0,0],[10.4,1.3],[9.8,5.2],[.7,4.2]],p:Pt=[7.1,.8875],q:Pt=[6.75,4.865];
  return houseOf([furnished(floorOf(0,0,[
    wall(a,b,t,[open('entrance',.7,.95),open('window',3,1.7),open('window',8.3,1.2)]),
    wall(b,c,t,[open('window',1.1,1.5)]),
    wall(c,d,t,[open('window',.8,1.4),open('sliding',4.2,3.2,{h:2.35,hinge:'b'})]),
    wall(d,a,t,[open('window',1.3,1.1)]),
    wall(p,q,.1,[open('door',.5,.85,{side:-1})]),
  ],[[3,2.6,'living','Long room'],[8.6,3,'kitchen']]))]);
}

// ---- Rooms by chance -------------------------------------------------------------------------

/** The same numbers for the same seed, everywhere. */
export function dice(seed:number){
  let s=seed*2654435761>>>0||1;
  const next=()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296;};
  next();next();
  return {next,of:(lo:number,hi:number)=>lo+(hi-lo)*next(),pick:<T,>(list:readonly T[])=>list[Math.floor(next()*list.length)]};
}
/** The outline of a room: square, with a corner cut off or taken out, or with slanted sides. */
export function anyOutline(r:ReturnType<typeof dice>):Pt[]{
  const w=r.of(3.3,9.5),d=r.of(3.2,7.8),kind=r.pick(['box','box','box','ell','cut','skew','skew']);
  if(kind==='ell'){const u=r.of(.3,.6)*w,v=r.of(.25,.5)*d;return [[0,0],[w,0],[w,d-v],[u,d-v],[u,d],[0,d]];}
  if(kind==='cut'){const c=r.of(.6,1.6);return [[0,0],[w,0],[w,d-c],[w-c,d],[0,d]];}
  if(kind==='skew'){const s=()=>r.of(-.6,.6);return [[0,0],[w,s()],[w+s(),d+s()],[s(),d]];}
  return [[0,0],[w,0],[w,d],[0,d]];
}
/** A living room somewhere: one to three doors, windows, sometimes open to the kitchen and the dining table. */
export function anyLiving(seed:number,{all=false}:{all?:boolean}={}):House{
  serial=0;
  const r=dice(seed),p=anyOutline(r),n=p.length,lengths=p.map((a,i)=>dist(a,p[(i+1)%n])),t=.2;
  if(signedArea(p)<0)p.reverse();
  const openings:Opening[][]=p.map(()=>[]),free=(i:number,at:number,w:number)=>at>.35&&at+w<lengths[i]-.35&&openings[i].every(o=>at>o.at+o.w+.2||at+w<o.at-.2);
  const put=(kind:OpeningKind,w:number,more:Partial<Opening>={})=>{
    for(let k=0;k<12;k++){
      const i=Math.floor(r.next()*n),at=Math.round(r.of(.36,lengths[i]-w-.36)*100)/100;
      if(free(i,at,w)){openings[i].push(open(kind,at,Math.round(w*100)/100,more));return true;}
    }
    return false;
  };
  put(r.next()<.5?'entrance':'door',.95,{side:1,hinge:r.pick(['a','b'] as const)});
  for(let k=0,m=Math.floor(r.of(0,2.6));k<m;k++)put(r.pick(['door','door','opening'] as const),r.pick([.8,.9,1.2]),{side:r.pick([1,-1] as const),hinge:r.pick(['a','b'] as const)});
  if(r.next()<.65)put('sliding',r.of(2,3.8),{h:2.4,hinge:r.pick(['a','b'] as const)});
  for(let k=0,m=Math.floor(r.of(0,3.2));k<m;k++)put('window',r.of(.9,2.2),r.next()<.35?{sill:0,h:2.4}:{});
  // A box beside the room holds the kitchen, unless the room itself does.
  const walls=p.map((a,i)=>wall(a,p[(i+1)%n],t,openings[i])),x=Math.min(...p.map(q=>q[0]))-6;
  const other=[[x,0],[x+4,0],[x+4,3.4],[x,3.4]] as Pt[],mid:Pt=[p.reduce((s,q)=>s+q[0],0)/n,p.reduce((s,q)=>s+q[1],0)/n];
  const inner:Pt=n===6?[.4,.6]:mid;
  if(!all)walls.push(...other.map((a,i)=>wall(a,other[(i+1)%4],t,i?[]:[open('door',1.4,.9)])));
  return houseOf([furnished(floorOf(0,0,walls,[[...inner,'living'],[x+2,1.7,'kitchen']]))]);
}

/** A closed kitchen of any size, with a door or two and mostly a window. */
export function anyKitchen(seed:number):House{
  serial=0;
  const r=dice(seed),w=r.of(2.2,6.4),d=r.of(2.2,5.6),p:Pt[]=r.next()<.25?[[0,0],[w,r.of(-.4,.4)],[w+r.of(-.4,.4),d],[0,d]]:[[0,0],[w,0],[w,d],[0,d]],openings:Opening[][]=p.map(()=>[]);
  const put=(kind:OpeningKind,wide:number,more:Partial<Opening>={})=>{
    for(let k=0;k<9;k++){
      const i=Math.floor(r.next()*4),l=dist(p[i],p[(i+1)%4]),at=Math.round(r.of(.3,l-wide-.3)*100)/100;
      if(at>.2&&at+wide<l-.2&&openings[i].every(o=>at>o.at+o.w+.15||at+wide<o.at-.15)){openings[i].push(open(kind,at,wide,more));return;}
    }
  };
  put('door',.85,{side:r.pick([1,-1] as const),hinge:r.pick(['a','b'] as const)});
  if(r.next()<.3)put('opening',1.4);
  if(r.next()<.8)put('window',r.pick([1,1.4,1.8]));
  return houseOf([furnished(floorOf(0,0,p.map((a,i)=>wall(a,p[(i+1)%4],.2,openings[i])),[[w/2,d/2,'kitchen'],[-9,-9,'living']]))]);
}
