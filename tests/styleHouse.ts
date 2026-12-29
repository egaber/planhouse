import { emptyHouse,levelNames,type Floor,type House,type Opening,type Piece,type Pt,type RoomUse,type Wall } from '../src/house/model';
import { inside } from '../src/house/geometry';
import { nameFor,refreshRooms } from '../src/house/rooms';

let n=0;
const open=(kind:Opening['kind'],at:number,w:number,sill=0,more:Partial<Opening>={}):Opening=>({id:`${kind}${++n}`,kind,at,w,h:2.1,sill,...more});
const wall=(a:Pt,b:Pt,t=.2,openings:Opening[]=[],kind:Wall['kind']='wall'):Wall=>({id:`w${++n}`,a,b,t,kind,openings});
export const piece=(id:string,k:Piece['k'],x:number,y:number,more:Partial<Piece>={}):Piece=>({id,k,x,y,w:2,d:.6,a:0,style:0,...more});
function floor(k:number,walls:Wall[],uses:[number,number,RoomUse,string?][],more:Partial<Floor>={}):Floor{
  const rooms=refreshRooms([],walls).map((r,i)=>{
    const use=uses.find(([x,y])=>inside(r.poly,x,y));
    return {...r,id:`r${k}${i}`,use:use?.[2]??r.use,name:use?.[3]??nameFor(use?.[2]??r.use)};
  });
  return {...levelNames(1,1)[k],rise:3.1,clear:2.8,walls,rooms,pieces:[],flights:[],...more};
}
/** A cellar with a light well, a ground floor with two kitchens and three outer doors, and an upper floor without windows. */
export function house():House{
  const shell=(front:Opening[]=[],back:Opening[]=[],side:Opening[]=[])=>[wall([0,0],[12,0],.3,front),wall([12,0],[12,8],.3,side),wall([12,8],[0,8],.3,back),wall([0,8],[0,0],.3)];
  const cellar=floor(0,[...shell(),wall([4,0],[4,8],.1,[open('sliding',2,1.8)])],[[2,4,'well'],[8,4,'storage','Cellar']],
    {flights:[{id:'up0',path:[[11.3,1],[11.3,5.4]],w:.9,rail:1}]});
  const ground=floor(1,[...shell([open('entrance',2,1)],[open('entrance',9,1.4),open('window',2,2,0)],[open('window',5,1.2,.9)]),
    wall([6,0],[6,8],.1,[open('door',6,.9)]),wall([0,4],[6,4],.1,[open('double',1,1.6)]),wall([6,5.6],[10.6,5.6],.1)],
  [[2,2,'living','Salon'],[2,6,'kitchen'],[8,2,'living','Living space']],
  {flights:[{id:'up1',path:[[6.6,1],[6.6,5]],w:.9,rail:1},{id:'up2',path:[[1,3.4],[5.4,3.4]],w:.9,rail:1}],
    pieces:[piece('k1','kitchen',2,7.4),piece('k2','island',9,2),piece('s1','sofa',3,1.2),piece('f1','fridge',2,2)]});
  const upper=floor(2,[...shell(),wall([4,0],[4,8],.1,[open('opening',1,1)])],[[2,2,'bedroom'],[8,2,'bedroom']]);
  return {...emptyHouse(),floors:[cellar,ground,upper],ground:1};
}
