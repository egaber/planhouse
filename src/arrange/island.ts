import type { House,Piece,Pt,Room } from '../house/model';
import type { Placed } from '../house/nav';
import { islandSeats,mostStools,tucked } from '../kit/kitchenFit';
import { onFloor } from '../plan/floors';
import { addPiece,editPiece,removePieces } from '../plan/pieces';
import { putPieces } from './moves';
import { ahead,clearances,fits,frontOf,move,outlineOf,rightOf,seatsAround,slide,spaceOf,waysOf,type Clearance,type Place,type Shape,type Space } from './space';

/** Two people pass each other, and a drawer opens behind somebody at the counter. */
export const walkway=.9;
/** The room without its island. */
export const islandSpace=(h:House,level:number,room:Room,id?:string):Space=>spaceOf(h,level,room,p=>p.id===id);
const islandShape=(p:Placed,pulls?:readonly number[]):Shape=>({x,y,a})=>{const q={...p,x,y,a};return [outlineOf(q),...seatsAround(q,pulls).map(s=>outlineOf(s))];};

/** `way` is what is left beyond the stools on that side. */
export interface Walkway extends Clearance {way:number;stools:boolean}
export function walkways(s:Space,p:Placed,pulls?:readonly number[]):Walkway[]{
  const seats=seatsAround(p,pulls),k=p.scale??1;
  return clearances(s,p).map((c):Walkway=>{
    // How far the stools on this side reach out.
    const half=(c.side==='left'||c.side==='right'?p.w:p.d)/2*k,here=seats.filter(q=>{const back=frontOf(q.a+180);return back[0]*c.dir[0]+back[1]*c.dir[1]>.9;});
    const out=Math.max(0,...here.map(q=>(q.x-p.x)*c.dir[0]+(q.y-p.y)*c.dir[1]+q.d/2*k-half));
    return {...c,way:Math.max(0,c.distance-out),stools:out>0};
  });
}
export function wayHint(ways:readonly Walkway[]):string{
  const tight=[...ways].sort((a,b)=>a.way-b.way)[0];
  if(!tight||tight.way>=walkway-.005)return '';
  const cm=Math.round(tight.way*100);
  return `Only ${cm} cm ${tight.stools?'are left behind the stools':`between the island and the ${tight.name}`}. ${Math.round(walkway*100)} cm or more are comfortable.`;
}

const sizes=[[2.6,1],[2.4,.95],[2.2,.92],[2,.92],[1.8,.9],[1.6,.85],[1.4,.8]] as const;
/** A place for a new island in front of a counter, with a walkway on every side. */
export function findIsland(h:House,level:number,room:Room,runs:readonly Placed[]):Omit<Piece,'id'>|undefined{
  const s=islandSpace(h,level,room);
  let ways:ReturnType<typeof waysOf>|undefined,best:{piece:Omit<Piece,'id'>;score:number}|undefined;
  for(const run of runs.filter(r=>r.w>1.7)){
    const look=frontOf(run.a),along=rightOf(run.a),from=move([run.x,run.y],look,run.d*(run.scale??1)/2);
    for(const [w,d] of sizes){
      if(w>run.w-.2)continue;
      for(const gap of [1.1,1,.92,1.25,1.4])for(let t=0;t<=Math.max(.4,run.w/2-.6);t+=.2)for(const hand of t?[1,-1]:[1]){
        const [x,y]=move(move(from,look,gap+d/2),along,t*hand),piece:Omit<Piece,'id'>={k:'island',x,y,w,d,a:run.a,style:1,fit:'oak'};
        // Free floor all around, and more on the side of the stools.
        const [cx,cy]=move([x,y],look,.08),around=outlineOf({...piece,x:cx,y:cy,d:d+.16},walkway-.002);
        const score=w*.9-Math.abs(gap-1.1)-t*.35;
        if(best&&score<=best.score||!fits(s,[around])||!fits(s,islandShape({...piece,id:''})({x,y,a:run.a}),{clear:true}))continue;
        if((ways??=waysOf(s)).open(islandShape({...piece,id:''})({x,y,a:run.a})))best={piece,score};
      }
      if(best)break;
    }
  }
  return best?.piece;
}
export const addIsland=(h:House,level:number,piece:Omit<Piece,'id'>)=>addPiece(h,h.floors[level].id,piece).house;
/** An island goes from the plan, or only from the layout that is active. */
export function removeIsland(h:House,level:number,id:string):House{
  const {active}=h.layouts;
  if(active==='original')return removePieces(h,h.floors[level].id,[id]);
  const old=h.layouts[active][id]??{dx:0,dy:0,turn:0,scale:100};
  return {...h,layouts:{...h.layouts,[active]:{...h.layouts[active],[id]:{...old,gone:true as const}}}};
}
/** Bring back an island that only the active layout has put away. */
export function restoreIsland(h:House,id:string):House{
  const {active}=h.layouts;
  if(active==='original'||!h.layouts[active][id]?.gone)return h;
  const {gone:_,...edit}=h.layouts[active][id],{[id]:__,...rest}=h.layouts[active];
  return {...h,layouts:{...h.layouts,[active]:edit.dx||edit.dy||edit.turn||edit.scale!==100?{...rest,[id]:edit}:rest}};
}

/** How far the island stands from the counter behind it, in metres, if it has one there. */
export function counterGap(s:Space,p:Placed):number|undefined{
  const found=clearances(s,p).find(c=>c.side==='back');
  return found?.name==='counter'?found.distance:undefined;
}
/** The distances from the counter for which there is room. */
export function gapRange(s:Space,p:Placed,pulls?:readonly number[]):[number,number]|undefined{
  const now=counterGap(s,p);
  if(now===undefined)return;
  const shape=islandShape(p,pulls),look=frontOf(p.a),ok=(gap:number)=>{const [x,y]=move([p.x,p.y],look,gap-now);return fits(s,shape({x,y,a:p.a}));};
  let lo=now,hi=now;
  while(lo-.01>=.6&&ok(lo-.01))lo-=.01;
  while(hi+.01<=2&&ok(hi+.01))hi+=.01;
  return [lo,hi];
}
export function atGap(s:Space,p:Placed,gap:number):Place{
  const [x,y]=move([p.x,p.y],frontOf(p.a),gap-(counterGap(s,p)??gap));
  return {x,y,a:p.a};
}
export const slideIsland=(s:Space,p:Placed,to:Pt,pulls?:readonly number[])=>slide(s,islandShape(p,pulls),p,to);
export const putIsland=(h:House,level:number,id:string,to:Place)=>putPieces(h,level,new Map([[id,to]]));

/** Fewer stools than fit, or as many as there is room for. */
export const setStools=(h:House,level:number,p:Placed,n:number):House=>{
  const most=mostStools(p),{stools:_,...rest}=h.floors[level].pieces.find(q=>q.id===p.id)??p;
  return onFloor(h,h.floors[level].id,f=>({...f,pieces:f.pieces.map(q=>q.id!==p.id?q:n>=most?rest as Piece:{...rest as Piece,stools:Math.max(0,n)})}));
};
/** The same island with its stools around one end. That takes a deeper top. */
export function aroundEnd(s:Space,p:Placed):{style:number;d:number}|undefined{
  const d=Math.max(p.d,1.05),q={...p,style:0,d,stools:undefined};
  return p.w>=1.6&&fits(s,islandShape(q)(p))&&walkways(s,q).every(w=>w.way>=Math.min(.75,w.distance))?{style:0,d}:undefined;
}
export const setSeating=(h:House,level:number,id:string,change:{style:number;d?:number})=>editPiece(h,h.floors[level].id,id,change);

/** How far each stool is pulled out, in centimetres, by its number at the island. */
export const pullsOf=(h:House,id:string)=>h.design.stools?.[id]??tucked;
/** Pull some stools out or tuck them in. Tucked in, all of them, the document says nothing. */
export function pullTo(h:House,id:string,slots:readonly number[],cm:number):House{
  const pulls=pullsOf(h,id).map((v,i)=>slots.includes(i)?Math.round(cm):v),{[id]:_,...rest}=h.design.stools??{},next=pulls.some(v=>v)?{...rest,[id]:pulls}:rest;
  const {stools:__,...design}=h.design;
  return {...h,design:Object.keys(next).length?{...design,stools:next}:design};
}
/** The numbers of the stools that are there. */
export const slotsOf=(p:Placed)=>islandSeats(p).map(s=>s.slot);
/** Room to pull a stool out before it meets something, in centimetres. */
export function pullRoom(s:Space,p:Placed,slot:number,most:number):number{
  const q=seatsAround(p)[slotsOf(p).indexOf(slot)];
  if(!q)return most;
  const k=p.scale??1,dir=frontOf(q.a+180),free=ahead(s,[q.x+dir[0]*q.d/2*k,q.y+dir[1]*q.d/2*k],dir,q.w/2*k)?.distance??9;
  return Math.max(0,Math.min(most,Math.floor(free*100/k)));
}
