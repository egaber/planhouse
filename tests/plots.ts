import { defaultSite,emptyHouse,levelNames,type Floor,type House,type Opening,type OpeningKind,type Pt,type Room,type RoomUse,type Site,type Wall } from '../src/house/model';
import { inside } from '../src/house/geometry';
import { nameFor,refreshRooms } from '../src/house/rooms';

/** Houses of many shapes for the tests of the garden. An outline runs anticlockwise along the middle of the walls. */
let n=0;
export const opening=(kind:OpeningKind,at:number,w:number,more:Partial<Opening>={}):Opening=>({id:`o${++n}`,kind,at,w,h:kind==='window'?1.3:2.2,sill:kind==='window'?1:0,...more});
export const wall=(a:Pt,b:Pt,t=.25,openings:Opening[]=[],kind:Wall['kind']='wall'):Wall=>({id:`w${++n}`,a,b,t,kind,openings});
export function floorOf(k:number,below:number,above:number,walls:Wall[],uses:[number,number,RoomUse][]=[],more:Partial<Floor>={}):Floor{
  const rooms=refreshRooms([],walls).map((r,i):Room=>{const use=uses.find(([x,y])=>inside(r.poly,x,y))?.[2]??'room';return {...r,id:`r${k}${i}`,use,name:nameFor(use)};});
  return {...levelNames(below,above)[k],rise:3.1,clear:2.8,walls,rooms,pieces:[],flights:[],...more};
}
/** Walls around an outline, with openings by the number of the edge. */
export const ring=(poly:readonly Pt[],holes:Readonly<Record<number,Opening[]>>={},t=.25)=>poly.map((a,i)=>wall(a,poly[(i+1)%poly.length],t,holes[i]));
export const houseOf=(floors:Floor[],ground:number,site:Partial<Site>):House=>({...emptyHouse(),floors,ground,site:{...defaultSite,...site}});
const glass=(at:number,w:number)=>opening('sliding',at,w,{h:2.4});
const pane=(at:number,w:number)=>opening('window',at,w,{h:2.4,sill:0});

/** Neighbours on both sides, five metres wide. */
export const rowHouse=()=>houseOf([
  floorOf(0,0,1,[...ring([[0,0],[5.4,0],[5.4,10.5],[0,10.5]],{0:[opening('entrance',3.6,1),opening('window',1,1.6)],2:[glass(.8,3.2)]}),wall([0,5],[5.4,5],.1,[opening('door',3.8,.9)])],[[2,8,'living'],[2,2,'kitchen']]),
  floorOf(1,0,1,ring([[0,0],[5.4,0],[5.4,10.5],[0,10.5]],{0:[opening('window',1,1.6)],2:[opening('window',1,2)]}),[[2,2,'bedroom']]),
],0,{front:3.2,rear:8,left:0,right:0});
/** A flat with a strip of ground around it. */
export const smallFlat=()=>houseOf([floorOf(0,0,0,[...ring([[0,0],[8,0],[8,6.5],[0,6.5]],{0:[opening('entrance',5.8,1)],2:[glass(1,2.6),opening('window',5,1.2)],1:[opening('window',2,1)]}),wall([0,3.2],[8,3.2],.1,[opening('door',4,.9)])],[[2,5,'living'],[2,1,'bedroom']])],0,{front:1.5,rear:1.5,left:1.5,right:1.5});
/** Deep and L-shaped, with the front door on the side. */
export const angled=()=>houseOf([
  floorOf(0,0,1,[...ring([[0,0],[7,0],[7,9],[14,9],[14,15],[0,15]],{5:[opening('entrance',9,1.1)],1:[glass(2,4),opening('door',7.4,.9)],2:[glass(1,3.4)],4:[glass(2,4),pane(8,2.4)]}),wall([0,9],[7,9],.1,[opening('door',4,.9)])],[[3,4,'bedroom'],[4,12,'living']]),
  floorOf(1,0,1,ring([[0,0],[7,0],[7,9],[0,9]],{0:[opening('window',2,2)]}),[[3,4,'bedroom']]),
],0,{front:5.5,rear:9,left:3.4,right:4});
/** Light wells before the garden doors and beside the house, and stairs that come up outside. */
export const cellar=()=>{
  const well=(poly:Pt[],i:number):Room=>({id:`well${i}`,name:'Light well',use:'well',poly});
  const base=floorOf(0,1,0,[...ring([[0,0],[11,0],[11,9],[0,9]],{2:[pane(2,3)],1:[opening('door',3,.9)]}),
    wall([5.6,9],[5.6,10.5],.2),wall([5.6,10.5],[9.6,10.5],.2),wall([9.6,10.5],[9.6,9],.2),wall([11,1.5],[12.6,1.5],.2),wall([12.6,1.5],[12.6,6.6],.2),wall([12.6,6.6],[11,6.6],.2)],[[5,4,'cinema']],{
    flights:[{id:'out',path:[[11.85,2.6],[11.85,6.4]],w:1,rail:1}]});
  const rooms=base.rooms.map(r=>inside(r.poly,8,9.8)?well([...r.poly],1):inside(r.poly,11.9,2)?well([...r.poly],2):r);
  return houseOf([{...base,rooms},
    floorOf(1,1,0,ring([[0,0],[11,0],[11,9],[0,9]],{0:[opening('entrance',4.5,1.1)],2:[glass(1.6,3.6),glass(6.6,3)],1:[opening('door',7.4,.9)]}),[[5,4,'living']])],1,{front:6,rear:10,left:3,right:4.5});
};

export function random(seed:number){let v=seed>>>0;return ()=>{v=(Math.imul(1664525,v)+1013904223)>>>0;return v/4294967296;};}
/** Any house at all: straight, L, T or U-shaped, or with a slanted side, turned, large or tiny, with doors where they happen to be. */
export function anyHouse(seed:number):House{
  const r=random(seed*7919+13),pick=<T,>(a:readonly T[])=>a[Math.floor(r()*a.length)],w=5+r()*14,d=5+r()*12,a=.3+r()*.4,b=.3+r()*.4;
  const shapes:Pt[][]=[
    [[0,0],[w,0],[w,d],[0,d]],
    [[0,0],[w,0],[w,d*a],[w*b,d*a],[w*b,d],[0,d]],
    [[0,0],[w*a,0],[w*a,d*b],[w,d*b],[w,d],[0,d]],
    [[0,0],[w,0],[w,d],[w*.7,d],[w*.7,d*a],[w*.3,d*a],[w*.3,d],[0,d]],
    [[0,0],[w,0],[w,d*.6],[w*.7,d],[0,d]],
    [[0,d*.35],[w*.4,0],[w,0],[w,d],[0,d]],
  ];
  const poly=pick(shapes).map(([x,y]):Pt=>[Math.round(x*20)/20,Math.round(y*20)/20]),holes:Record<number,Opening[]>={};
  let door=false;
  poly.forEach((p,i)=>{
    const q=poly[(i+1)%poly.length],l=Math.hypot(q[0]-p[0],q[1]-p[1]),list:Opening[]=[];
    for(let at=.5+r()*1.2;at<l-1.6;){
      const kind=pick(['window','window','sliding','door','pane','entrance'] as const),wide=kind==='sliding'?1.8+r()*2:kind==='pane'?1+r()*2:kind==='window'?.7+r()*1.3:.9;
      if(at+wide>l-.4)break;
      if(kind==='entrance'&&door)list.push(opening('window',at,wide));
      else{if(kind==='entrance')door=true;list.push(kind==='pane'?pane(at,wide):opening(kind,at,wide));}
      at+=wide+.6+r()*3;
    }
    holes[i]=list;
  });
  const margin=()=>pick([0,.4,1,1.5,2.4,3.2,4.5,6,8,11,16,40]),levels=1+Math.floor(r()*2);
  const base=floorOf(0,0,levels-1,ring(poly,holes),[]);
  const upper=levels>1?[floorOf(1,0,1,ring(poly.map(([x,y]):Pt=>[x+(r()<.2?.6:0),y])),[])]:[];
  const cars=Array.from({length:Math.floor(r()*4)},(_,i)=>({id:`c${i}`,model:pick(['tesla','sportage','picanto','i20']),x:-6+r()*(w+12),y:-6+r()*(d+8),a:pick([0,90,180,-90,15])}));
  return houseOf([base,...upper],0,{front:margin(),rear:margin(),left:margin(),right:margin(),cars:r()<.5?cars:[]});
}
