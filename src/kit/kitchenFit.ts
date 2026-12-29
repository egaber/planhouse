import type { Item } from './plan';

// Where the parts of a kitchen go, seen from the front: x runs to the right, the front is at -d/2.
export const maxPull=34;
export const tucked:readonly number[]=[0,0,0,0,0,0];
export const tallBay=.60;

export function hobZones({x,y,w,d}:{x:number;y:number;w:number;d:number}){
  const cols=w>.45?2:1,rad=d>.45?.091:cols===1?.066:.079;
  return Array.from({length:cols*2},(_,j)=>({
    x:x+(Math.floor(j/2)-(cols-1)/2)*w*.50,y:y+(j%2?1:-1)*d*.233,rad,
  }));
}
export function wallFit(i:Item,garden:boolean){
  const {w,fit}=i,l=-w/2,r=w/2,tall=fit==='appliance-wall',small=fit==='window-run';
  const bank=fit==='sink-niche'?2*tallBay:0;
  const workLeft=tall?l+.675+1.19:l+bank,workRight=r-bank;
  const sinkX=tall?workLeft+(r-workLeft)*.34:small?l+w*.34:0;
  const hob=fit==='return'?null:garden?{x:r-.80,y:0,w:.60,d:.50}:small?{x:r-.38,y:.012,w:.32,d:.43}:null;
  return {l,r,workLeft,workRight,sinkX,sinkW:garden||!small?.575:.445,hob};
}

export type RunPart='sink'|'hob'|'fridge'|'oven'|'pantry'|'coffee';
export interface RunUnit {kind:RunPart;lo:number;hi:number}
/** A unit by its middle, in metres from the left end of the run. */
export interface RunPlace {k:RunPart;at:number}
export const unitWidth:Readonly<Record<RunPart,number>>={sink:.60,hob:.60,fridge:.80,oven:.62,pantry:.50,coffee:1};
export const tallUnit=(k:RunPart)=>k!=='sink'&&k!=='hob';
/** A run as built: tall units, and the worktop between them with its sink and hob. */
export function runFit(i:Pick<Item,'w'|'parts'>){
  const half=i.w/2,units=(i.parts??[]).map((p):RunUnit=>{
    const w=Math.min(unitWidth[p.k],i.w),at=Math.max(-half+w/2,Math.min(half-w/2,p.at-half));
    return {kind:p.k,lo:at-w/2,hi:at+w/2};
  }).sort((a,b)=>a.lo-b.lo);
  // Slide units apart where the drawing puts them too close together.
  for(let j=1;j<units.length;j++){
    const gap=units[j].lo-units[j-1].hi;
    if(gap<0){units[j].lo-=gap;units[j].hi-=gap;}
  }
  for(let j=units.length-1,end=half;j>=0;end=units[j].lo,j--){
    const over=units[j].hi-end;
    if(over>0){units[j].lo-=over;units[j].hi-=over;}
  }
  const fits=units.filter(u=>u.lo>=-half-.001);
  const tall=fits.filter(u=>tallUnit(u.kind)),bases:{lo:number;hi:number}[]=[];
  let mark=-half;
  for(const t of tall){if(t.lo-mark>.02)bases.push({lo:mark,hi:t.lo});mark=t.hi;}
  if(half-mark>.02)bases.push({lo:mark,hi:half});
  return {tall,bases,sink:fits.find(u=>u.kind==='sink'),hob:fits.find(u=>u.kind==='hob')};
}
export interface Bay {lo:number;hi:number;kind:'drawers'|'door'|'sink'|'hob'|'oven'|'filler'}
/** The fronts below one stretch of worktop. An oven stands below the hob unless a tall unit holds one. */
export function baysOf({lo,hi}:{lo:number;hi:number},{tall,sink,hob}:Pick<ReturnType<typeof runFit>,'tall'|'sink'|'hob'>):Bay[]{
  const cooks=tall.some(t=>t.kind==='oven'),out:Bay[]=[];
  const fixed=[sink,hob].flatMap(u=>u&&(u.lo+u.hi)/2>lo&&(u.lo+u.hi)/2<hi?[{...u,lo:Math.max(lo,u.lo),hi:Math.min(hi,u.hi)}]:[]).sort((a,b)=>a.lo-b.lo);
  let mark=lo;
  for(const u of [...fixed,{lo:hi,hi,kind:undefined}]){
    // The rest divides evenly.
    const span=u.lo-mark,n=span>.12?Math.max(1,Math.round(span/.62)):0,m=span/n;
    for(let j=0;j<n;j++)out.push({lo:mark+j*m,hi:mark+(j+1)*m,kind:m>.32?'drawers':'door'});
    if(!n&&span>.004)out.push({lo:mark,hi:u.lo,kind:'filler'});
    if(u.kind)out.push({lo:u.lo,hi:u.hi,kind:u.kind==='sink'?'sink':!cooks&&u.hi-u.lo>.5?'oven':'hob'});
    mark=u.hi;
  }
  return out;
}
/** Worktop to keep beside a hob, for the pans and because of the heat. */
const apart=(a:RunPart,b:RunPart)=>a!=='hob'&&b!=='hob'?0:a==='sink'||b==='sink'?.30:.15;
/**
 * Where the units of a run can stand side by side: each as near as possible to where it is wanted,
 * the tall ones clear of the windows. The one that is `held` goes first and the others make room.
 */
export function settle(parts:readonly RunPlace[],w:number,windows:readonly (readonly [number,number])[]=[],held=-1):RunPlace[]|undefined{
  return line(parts,w,windows,held,apart)??line(parts,w,windows,held,()=>0);
}
function line(parts:readonly RunPlace[],w:number,windows:readonly (readonly [number,number])[],held:number,space:typeof apart):RunPlace[]|undefined{
  const order=parts.map((_,i)=>i).sort((a,b)=>parts[a].at-parts[b].at||a-b),n=Math.floor(w*100+1e-6);
  // Centimetre by centimetre: the least regret for the units so far, if the last one starts there.
  let last:Float64Array|undefined,shift=0;
  const from:Int32Array[]=[],wide=(k:RunPart)=>Math.min(n,Math.round(unitWidth[k]*100));
  for(const [j,i] of order.entries()){
    const {k,at}=parts[i],u=wide(k),cost=new Float64Array(n+1).fill(Infinity),back=new Int32Array(n+1).fill(-1);
    if(j)shift=wide(parts[order[j-1]].k)+Math.round(space(parts[order[j-1]].k,k)*100);
    let least=last?Infinity:0,where=-1;
    for(let x=0;x+u<=n;x++){
      if(last&&x>=shift&&last[x-shift]<least){least=last[x-shift];where=x-shift;}
      if(!Number.isFinite(least)||tallUnit(k)&&windows.some(([a,b])=>x+u>a*100+1&&x<b*100-1))continue;
      cost[x]=least+Math.abs(x+u/2-at*100)*(i===held?60:1);back[x]=where;
    }
    from.push(back);last=cost;
  }
  if(!last)return [];
  let x=-1;
  for(let q=0;q<=n;q++)if(last[q]<(x<0?Infinity:last[x]))x=q;
  if(x<0)return;
  const out=[...parts];
  for(let j=order.length-1;j>=0;j--){
    const {k}=parts[order[j]];
    out[order[j]]={k,at:Math.round(x*10+wide(k)*5)/1000};
    x=from[j][x];
  }
  return out;
}
// Work from the dining end toward the hob.
export function islandLayout(i:Item){
  const {w,d}=i,row=i.style===1,seatEnd=-w/2,cookEnd=w/2;
  const start=seatEnd+(row?.055:.43),deep=row?start:seatEnd+Math.min(1.335,w*.5),last=cookEnd-.052;
  const face=-d/2+Math.min(.38,d*.36),spine=d/2-Math.min(.38,d*.36),back=d/2-.038;
  const wineW=.42,wineX=last-.014-wineW/2;
  const displayEnd=wineX-wineW/2-.014;
  const drawers=Math.max(1,Math.round((last-deep)/.62)),pitch=(last-deep)/drawers;
  const hob={x:cookEnd-.365,y:d*.14,w:.30,d:Math.min(.50,d-.16)};
  return {row,seatEnd,cookEnd,start,deep,last,face,spine,back,wineW,wineX,displayEnd,hob,drawers,pitch};
}
export function frontBody(i:Item){
  const back=i.d/2-.026,front=-i.d/2+Math.min(.30,i.d*.275);
  const w=i.w-.060,wineW=.42,wineX=-w/2+wineW/2+.022;
  const hob={x:-i.w*.235,y:i.d*.124,w:.60,d:.43};
  return {front,back,cy:(front+back)/2,depth:back-front,w,wineW,wineX,left:wineX+wineW/2+.009,right:w/2-.016,hob};
}
/** A stool: `slot` is its number in the list of how far each one is pulled out. */
export interface Stool {x:number;y:number;a:number;w:number;d:number;slot:number}
/** The places at an island. The owner may have asked for fewer than fit. */
export function islandSeats(i:Item,pulls:readonly number[]=tucked):Stool[]{
  const {w,d}=i,pull=(slot:number)=>(pulls[slot]??0)/100;
  const seat=(slot:number,x:number,y:number,a:number):Stool=>({x,y,a,w:.418,d:.49,slot});
  // One row along the front.
  if(i.fit==='pine'||i.style===1){
    const most=Math.max(1,Math.min(6,Math.floor((w-.10)/.56))),n=Math.max(0,Math.min(most,i.stools??most)),out=i.fit==='pine'?-.072:.085;
    return Array.from({length:n},(_,j)=>seat(j,(j-(n-1)/2)*Math.min(.62,(w-.1)/n),-d/2+out-pull(j),180));
  }
  const {seatEnd}=islandLayout(i),inset=(j:number)=>.085-pull(j);
  // The two end seats occupy the corners; start the opposing pairs past their legs.
  const side=(j:number,offset:number,sign:number)=>seat(j,seatEnd+offset,sign*(d/2-inset(j)),sign===1?0:180);
  const end=(j:number,sign:number)=>seat(j,seatEnd+inset(j),sign*.25,90);
  const all=[end(0,1),side(1,.56,1),...w>2.5?[side(2,1.06,1),side(3,1.06,-1)]:[],side(4,.56,-1),end(5,-1)];
  // The front fills first, then the end, and the side of the cook last.
  const chosen=[4,3,5,0,1,2].filter(slot=>all.some(s=>s.slot===slot)).slice(0,i.stools??6);
  return all.filter(s=>chosen.includes(s.slot));
}
/** How many stools fit. */
export const mostStools=(i:Item)=>islandSeats({...i,stools:undefined}).length;
