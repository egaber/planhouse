import { furnishFloor } from '../house/furnish';
import { defaultLayouts,defaultRoof,defaultSite,levelNames,type Floor,type House,type Opening,type OpeningKind,type Pt,type Room,type RoomUse,type Wall } from '../house/model';
import { inside } from '../house/geometry';
import { nameFor,refreshRooms } from '../house/rooms';

/** A house to look at before uploading anything of one's own. */
let serial=0;
const open=(kind:OpeningKind,at:number,w:number,h=kind==='window'?1.35:2.15,sill=kind==='window'?.95:0,more:Partial<Opening>={}):Opening=>({id:`o${++serial}`,kind,at,w,h,sill,...more});
const wall=(a:Pt,b:Pt,t:number,openings:Opening[]=[],more:Partial<Wall>={}):Wall=>({id:`w${++serial}`,a,b,t,kind:'wall',openings,...more});
const glass=(kind:'window'|'sliding',at:number,w:number)=>open(kind,at,w,2.55,0);

function floor(k:number,walls:Wall[],uses:[number,number,RoomUse,string?][],rise:number,clear:number,more:Partial<Floor>={}):Floor{
  const rooms=refreshRooms([],walls).map((r,i):Room=>{
    const use=uses.find(([x,y])=>inside(r.poly,x,y));
    return {...r,id:`r${k}${i}`,use:use?.[2]??'room',name:use?.[3]??nameFor(use?.[2]??'room')};
  });
  const base:Floor={...levelNames(0,1)[k],rise,clear,walls,rooms,pieces:[],flights:[],...more};
  return {...base,pieces:furnishFloor(base)};
}
export function sampleHouse():House{
  serial=0;
  const W=12.2,D=9.6,t=.26,p=.10;
  const stairs={id:'s1',path:[[5.35,.95],[5.35,3.62],[6.42,3.62],[6.42,.95]] as Pt[],w:.98,rail:1 as const};
  const ground=floor(0,[
    wall([0,0],[W,0],t,[open('window',1.1,1.8),open('entrance',7.45,1.15,2.5,0,{leaf:{style:'modern',color:'oak',half:0},hinge:'a'}),open('window',10.2,.7,.8,1.5)]),
    wall([W,0],[W,D],t,[open('window',2.9,.7,.8,1.5),open('window',5.4,2.1,1.2,1.05)]),
    wall([W,D],[0,D],t,[glass('sliding',.9,3.6),glass('window',5.1,1.5),glass('sliding',7.2,4.2)]),
    wall([0,D],[0,0],t,[open('window',1.4,1.5),open('window',7.2,1.4)]),
    wall([0,4.35],[4.7,4.35],p,[open('door',3.55,.85,2.15,0,{hinge:'b',side:-1})]),
    wall([4.7,0],[4.7,4.35],p),
    wall([9.25,0],[9.25,4.35],p,[open('door',.75,.8,2.15,0,{side:-1}),open('door',3.05,.8,2.15,0,{side:-1})]),
    wall([9.25,4.35],[W,4.35],p),
    wall([9.25,2.35],[W,2.35],p),
  ],[[2,2,'office','Study'],[11,1,'wc'],[11,3.4,'laundry'],[7,7,'living','Living space']],3.12,2.82,{flights:[stairs]});
  const upper=floor(1,[
    wall([0,0],[W,0],t,[open('window',1.1,1.8),open('window',7.3,1.5),open('window',10.1,1.1)]),
    wall([W,0],[W,D-2.2],t,[open('window',1.4,1.1),open('window',5.0,1.6)]),
    wall([W,D-2.2],[7.3,D-2.2],t,[glass('sliding',1.1,2.6)]),
    wall([7.3,D-2.2],[7.3,D],t),
    wall([7.3,D],[0,D],t,[open('window',1.2,1.6),open('window',4.9,1.8)]),
    wall([0,D],[0,0],t,[open('window',2.1,.8,.7,1.6),open('window',6.4,1.2)]),
    wall([0,4.35],[W,4.35],p,[open('door',3.5,.85,2.15,0,{hinge:'b',side:-1}),open('door',5.6,.85,2.15,0,{side:1}),open('door',7.5,.85,2.15,0,{side:1})]),
    wall([4.7,0],[4.7,4.35],p),
    wall([9.0,0],[9.0,4.35],p,[open('door',3.0,.8,2.15,0,{side:-1})]),
    wall([4.3,4.35],[4.3,D],p,[open('door',.35,.8,2.15,0,{side:1})]),
    wall([0,6.75],[4.3,6.75],p),
    wall([7.3,4.35],[7.3,D-2.2],p),
  ],[[2,2,'bedroom','Bedroom 2'],[7,1,'hall','Landing'],[10.5,2,'bath'],[2,5.5,'bath','Main bathroom'],[2,8,'closet','Dressing room'],[5.8,7,'bedroom','Main bedroom'],[9.8,6,'bedroom','Bedroom 3']],3.05,2.75);
  // The rest of the upper floor is a terrace above the living space.
  const terrace:Room={id:'r1t',name:'Terrace',use:'terrace',poly:[[7.3+t/2,D-2.2+t/2],[W+t/2,D-2.2+t/2],[W+t/2,D+t/2],[7.3+t/2,D+t/2]]};
  const above:Floor={...upper,rooms:[...upper.rooms,terrace]};
  return {version:1,floors:[ground,{...above,pieces:furnishFloor({...above,pieces:upper.pieces})}],ground:0,roof:defaultRoof,site:defaultSite,layouts:defaultLayouts,design:{}};
}
