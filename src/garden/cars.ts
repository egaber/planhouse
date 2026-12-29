import { clamp,mm } from '../house/geometry';
import type { CarSpot,House,Pt } from '../house/model';
import { cars as list,carSize } from '../plan/catalog';
import { bayOf,groundsOf,wallWidth,type Bay } from './arrive';
import { outlineOf } from './sheet';
import { surveyOf } from './survey';

/** Height, distance between the axles and paint of the cars that the plan editor offers. Sizes without the mirrors. */
const more:Record<string,{h:number;axles:number;paint:number;shape:'coupe'|'wagon'|'small'}>={
  tesla:{h:1.624,axles:2.890,paint:0xe8e8e2,shape:'coupe'},sportage:{h:1.645,axles:2.680,paint:0x303945,shape:'wagon'},
  picanto:{h:1.485,axles:2.400,paint:0xaa4137,shape:'small'},i20:{h:1.450,axles:2.580,paint:0x597e91,shape:'small'},
};
export interface CarModel {id:string;name:string;w:number;d:number;h:number;axles:number;paint:number;shape:'coupe'|'wagon'|'small'}
export function carOf(id:string):CarModel{
  const {name,w,d}=carSize(id);
  return {id,name,w,d,...more[id]??{h:1.5,axles:d*.58,paint:0x7d8488,shape:'wagon' as const}};
}
export const carModels:readonly CarModel[]=list.map(c=>carOf(c.id));

export const baysOf=(h:House):readonly Bay[]=>groundsOf(surveyOf(h)).bays;
/** The first bay that no car stands in, or a place beside the last car. */
export function freeBay(h:House):Bay|undefined{
  return baysOf(h).find((b,i)=>!h.site.cars.some(c=>bayOf(baysOf(h),c)===i||overlaps(quad(c),outlineOf({...b,d:b.l,w:b.w},-.05))));
}
const quad=(c:Pick<CarSpot,'x'|'y'|'a'|'model'>)=>outlineOf({...c,...sizeAt(c.model)});
const sizeAt=(model:string)=>{const {w,d}=carOf(model);return {w,d};};
/** The nearest place where a car fits, if there is one close by. */
export function settle(h:House,c:CarSpot,reach=1.6):CarSpot|undefined{
  for(let r=0;r<=reach;r+=.1)for(let k=0,n=Math.max(1,Math.round(r*36));k<n;k++){
    const a=k/n*2*Math.PI+Math.PI/2,at={...c,x:mm(c.x+r*Math.cos(a)),y:mm(c.y+r*Math.sin(a))};
    if(carFits(h,at))return at;
  }
}
/** All cars in the middle of a bay each, the nearest one first. Those without a bay stay where they are. */
export function tidyCars(h:House):House{
  const bays=[...baysOf(h)],cars=h.site.cars.map(c=>{
    const at=bays.sort((p,q)=>Math.hypot(p.x-c.x,p.y-c.y)-Math.hypot(q.x-c.x,q.y-c.y)).shift();
    return at?{...c,x:at.x,y:at.y,a:Math.abs(Math.sin((c.a-at.a)*Math.PI/180))<.3?at.a+(Math.cos((c.a-at.a)*Math.PI/180)<0?180:0):at.a}:c;
  });
  return {...h,site:{...h.site,cars}};
}
/** Do two outlines without hollows meet? */
export function overlaps(a:readonly Pt[],b:readonly Pt[]){
  for(const [p,q] of [[a,b],[b,a]])for(let i=0;i<p.length;i++){
    const [x,y]=p[i],[X,Y]=p[(i+1)%p.length],n:Pt=[Y-y,x-X],at=(r:Pt)=>r[0]*n[0]+r[1]*n[1];
    if(Math.max(...p.map(at))<=Math.min(...q.map(at))+1e-9||Math.max(...q.map(at))<=Math.min(...p.map(at))+1e-9)return false;
  }
  return true;
}
/** Everything that a car can hit: the outer walls, garden walls, openings in the ground, the walls of the plot and the other cars. */
function hurdles(h:House,except:string):{poly:Pt[];car:boolean}[]{
  const s=surveyOf(h),{walls}=groundsOf(s),{plot:p}=s;
  return [...s.built,...s.fences,...s.pits.filter(q=>!q.grate).map(q=>q.poly),...walls.map(({r}):Pt[]=>[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]]),
    [[p.x-1,p.y],[p.x,p.y],[p.x,p.Y],[p.x-1,p.Y]] as Pt[],[[p.X,p.y],[p.X+1,p.y],[p.X+1,p.Y],[p.X,p.Y]] as Pt[],
    // It must not stand in the way of people on the pavement.
    [[p.x-1,p.y-3],[p.X+1,p.y-3],[p.X+1,p.y-.02],[p.x-1,p.y-.02]] as Pt[]].map(poly=>({poly,car:false}))
    .concat(h.site.cars.filter(c=>c.id!==except).map(c=>({poly:quad(c),car:true})));
}
/** Can a car stand here? */
export function carFits(h:House,c:CarSpot){
  const q=quad(c);
  return !hurdles(h,c.id).some(({poly})=>parts(poly).some(p=>overlaps(p,q)));
}
/** An outline with hollows, such as an L-shaped room, in triangles that have none. */
function parts(poly:readonly Pt[]):Pt[][]{
  if(poly.length<=4)return [[...poly]];
  const left=[...poly],out:Pt[][]=[];
  for(let guard=0;left.length>3&&guard<400;guard++){
    const i=left.findIndex((b,k)=>{
      const a=left[(k+left.length-1)%left.length],c=left[(k+1)%left.length],turn=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
      return turn>1e-9&&!left.some(p=>p!==a&&p!==b&&p!==c&&within(p,a,b,c));
    });
    if(i<0)break;
    out.push([left[(i+left.length-1)%left.length],left[i],left[(i+1)%left.length]]);left.splice(i,1);
  }
  return [...out,left];
}
const within=(p:Pt,a:Pt,b:Pt,c:Pt)=>[[a,b],[b,c],[c,a]].every(([u,v])=>(v[0]-u[0])*(p[1]-u[1])-(v[1]-u[1])*(p[0]-u[0])>=-1e-9);

export type CarSide='front'|'back'|'left'|'right';
export interface Clearance {/** Metres, up to nine. */gap:number;/** What is there. */to:'car'|'wall'|'street'|'nothing'}
/** The free space on every side of a car. Left and right as seen from the driver's seat. */
export function clearances(h:House,c:CarSpot):Record<CarSide,Clearance>{
  const {w,d}=carOf(c.model),a=c.a*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a),at=(u:number,v:number):Pt=>[c.x+cos*u-sin*v,c.y+sin*u+cos*v],all=hurdles(h,c.id),{plot}=surveyOf(h);
  const look=(from:Pt[],[u,v]:Pt):Clearance=>{
    let best:Clearance={gap:9,to:'nothing'};
    const dir:Pt=[cos*u-sin*v,sin*u+cos*v];
    for(const p of from){
      for(const {poly,car} of all)poly.forEach((q,i)=>{
        const r=poly[(i+1)%poly.length],ex=r[0]-q[0],ey=r[1]-q[1],det=dir[0]*ey-dir[1]*ex;
        if(Math.abs(det)<1e-9)return;
        const t=((q[0]-p[0])*ey-(q[1]-p[1])*ex)/det,s=((q[0]-p[0])*dir[1]-(q[1]-p[1])*dir[0])/det;
        if(t>=-1e-6&&s>=-1e-6&&s<=1+1e-6&&t<best.gap)best={gap:Math.max(0,t),to:car?'car':'wall'};
      });
      const street=dir[1]<-.3?(p[1]-plot.y)/-dir[1]:9;
      if(street<best.gap+.03)best={gap:Math.max(0,street),to:'street'};
    }
    return best;
  };
  const row=(n:number,f:(t:number)=>Pt)=>Array.from({length:n},(_,i)=>f((i+.5)/n-.5));
  return {front:look(row(7,t=>at(t*w,d/2)),[0,1]),back:look(row(7,t=>at(t*w,-d/2)),[0,-1]),left:look(row(13,t=>at(-w/2,t*d)),[-1,0]),right:look(row(13,t=>at(w/2,t*d)),[1,0])};
}
/** Room beside a car to open its doors: comfortable from 70 cm, possible from 50. */
export const doorRoom=(gap:number)=>gap>=.7?'easy':gap>=.5?'tight':'blocked';

/** Move a car as far as it goes: to the wanted place, or along whatever is in the way. */
export function moveCar(h:House,id:string,x:number,y:number):House{
  const car=h.site.cars.find(c=>c.id===id);
  if(!car)return h;
  const {plot}=surveyOf(h),X=mm(clamp(x,plot.x+.3,plot.X-.3)),Y=mm(clamp(y,plot.y+.3,plot.Y-wallWidth-.3)),free=!carFits(h,car);
  const spot=[{...car,x:X,y:Y},{...car,x:X},{...car,y:Y}].find(c=>free||carFits(h,c));
  return spot&&(spot.x!==car.x||spot.y!==car.y)?withCar(h,spot):h;
}
export const withCar=(h:House,car:CarSpot):House=>({...h,site:{...h.site,cars:h.site.cars.map(c=>c.id===car.id?car:c)}});
