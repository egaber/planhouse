import type { House,Piece,Pt } from '../house/model';
import type { Placed } from '../house/nav';
import { levelPlan } from '../house/shell';
import { baysOf,runFit,settle,tallUnit,unitWidth,wallFit,type RunPart,type RunPlace } from '../kit/kitchenFit';
import { editPiece } from '../plan/pieces';

/** An opening in the wall behind a counter, in metres from the left end of the counter and from the floor. */
export interface Behind {lo:number;hi:number;sill:number;top:number;door:boolean}
/** What the wall behind a counter leaves open. */
export function behind(h:House,level:number,run:Placed):Behind[]{
  const a=run.a*Math.PI/180,c=Math.cos(a),s=Math.sin(a),k=run.scale??1,w=run.w*k,back:Pt=[run.x-s*run.d*k/2,run.y+c*run.d*k/2],out:Behind[]=[];
  for(const p of levelPlan(h,level).walls){
    const {wall:q,frame:f}=p,off=-f.s*back[0]+f.c*back[1]-f.line;
    if(Math.abs(c*f.s-s*f.c)>.05||Math.abs(off)>q.t/2+.3)continue;
    for(const o of q.openings){
      const ends=[o.at,o.at+o.w].map(t=>((q.a[0]+f.c*t-run.x)*c+(q.a[1]+f.s*t-run.y)*s+w/2)/k).sort((x,y)=>x-y);
      if(ends[1]>.02&&ends[0]<run.w-.02)out.push({lo:ends[0],hi:ends[1],sill:o.sill,top:o.sill+o.h,door:o.kind!=='window'});
    }
  }
  return out.sort((p,q)=>p.lo-q.lo);
}
/** Stretches of the counter where nothing tall may stand. */
export const lightOf=(open:readonly Behind[])=>open.map(o=>[o.lo,o.hi] as const);

/** The units of a run by their places. Runs of another make get units in about the same places. */
export function partsOf(run:Pick<Placed,'fit'|'w'|'d'|'parts'|'style'>):RunPlace[]{
  if(run.fit==='run'||!run.fit)return [...run.parts??[]];
  if(run.fit==='return')return [];
  const {l,workLeft,sinkX,hob}=wallFit(run as Placed,run.fit!=='window-run'||run.style===2),at=(x:number)=>Math.round((x-l)*1000)/1000;
  return [...run.fit==='appliance-wall'?[{k:'oven' as const,at:.335},{k:'coffee' as const,at:at(workLeft)-.6}]:[],{k:'sink',at:at(sinkX)},...hob?[{k:'hob' as const,at:at(hob.x)}]:[]];
}
/** The units as they are built, side by side. */
export function builtParts(run:Placed):RunPlace[]{
  const {tall,sink,hob}=runFit({w:run.w,parts:partsOf(run)});
  return [...tall,...sink?[sink]:[],...hob?[hob]:[]].sort((a,b)=>a.lo-b.lo).map(u=>({k:u.kind,at:Math.round(((u.lo+u.hi)/2+run.w/2)*1000)/1000}));
}
export const partNames:Readonly<Record<RunPart,string>>={sink:'Sink',hob:'Hob',fridge:'Fridge',oven:'Ovens',pantry:'Pantry',coffee:'Coffee station'};
/** From the counter to the tall units, as they stand in the panel. */
export const partKinds:readonly RunPart[]=['sink','hob','fridge','oven','pantry','coffee'];

const covers=(parts:readonly RunPlace[],light:Light)=>parts.some(p=>tallUnit(p.k)&&light.some(([a,b])=>p.at+unitWidth[p.k]/2>a+.03&&p.at-unitWidth[p.k]/2<b-.03));
type Light=readonly (readonly [number,number])[];
/** Room for the units clear of the windows. Only a run that already stands in the light may go on doing so. */
const placeUnits=(parts:readonly RunPlace[],w:number,light:Light,was:readonly RunPlace[],held?:number)=>settle(parts,w,light,held)??(covers(was,light)?settle(parts,w,[],held):undefined);
/** Units in a new place: the one that moves goes where it is wanted, the others make room for it. */
export function moveUnit(parts:readonly RunPlace[],w:number,light:Light,i:number,at:number):RunPlace[]|undefined{
  const half=Math.min(w,unitWidth[parts[i].k])/2,want=Math.max(half,Math.min(w-half,at));
  // Close to the end of the run or to a neighbour it closes the gap by itself.
  const edges=[0,w,...tallUnit(parts[i].k)?parts.flatMap((p,j)=>j!==i&&tallUnit(p.k)?[p.at-unitWidth[p.k]/2,p.at+unitWidth[p.k]/2]:[]):[]];
  const snap=edges.flatMap(e=>[e+half,e-half]).filter(v=>v>=half-1e-6&&v<=w-half+1e-6).sort((a,b)=>Math.abs(a-want)-Math.abs(b-want))[0];
  return placeUnits(parts.map((p,j)=>j===i?{k:p.k,at:snap!==undefined&&Math.abs(snap-want)<.045?snap:want}:p),w,light,parts,i);
}
/** One more unit, where it disturbs the others least. Tall ones like the ends of a run. */
export function addUnit(parts:readonly RunPlace[],w:number,light:Light,k:RunPart):RunPlace[]|undefined{
  const half=unitWidth[k]/2;
  if(w<unitWidth[k])return;
  let best:{parts:RunPlace[];cost:number}|undefined;
  for(let at=half;at<=w-half+1e-6;at+=.1){
    const next=placeUnits([...parts,{k,at}],w,light,parts);
    if(!next)continue;
    const mine=next.at(-1)!,end=Math.min(mine.at-half,w-mine.at-half),beside=tallUnit(k)?Math.min(end,...next.slice(0,-1).filter(p=>tallUnit(p.k)).map(p=>Math.max(0,Math.abs(p.at-mine.at)-half-unitWidth[p.k]/2))):0;
    const sink=next.find(p=>p.k==='sink'),near=k==='hob'&&sink?Math.abs(Math.abs(mine.at-sink.at)-1.2):0;
    const cost=next.slice(0,-1).reduce((s,p,i)=>s+Math.abs(p.at-parts[i].at),0)*2+beside+near;
    if(!best||cost<best.cost-1e-9)best={parts:next,cost};
  }
  return best?.parts;
}
/** The same run from the other end: what stood left stands right. Not if tall units would then cover a window. */
export const swapSides=(parts:readonly RunPlace[],w:number,light:Light)=>placeUnits(parts.map(p=>({k:p.k,at:Math.round((w-p.at)*1000)/1000})),w,light,parts);

const inOrder=(parts:readonly RunPlace[])=>[...parts].sort((a,b)=>a.at-b.at);
export const setParts=(h:House,level:number,run:string,parts:readonly RunPlace[]):House=>
  editPiece(h,h.floors[level].id,run,{fit:'run',parts:inOrder(parts).map(({k,at})=>({k,at}))});

/** Free lengths of worktop from left to right. */
export function worktops(run:Pick<Piece,'w'|'parts'>):{lo:number;hi:number}[]{
  const fit=runFit(run),half=run.w/2;
  return fit.bases.flatMap(b=>{
    const cuts=[fit.sink,fit.hob].flatMap(u=>u&&u.hi>b.lo&&u.lo<b.hi?[u]:[]).sort((p,q)=>p.lo-q.lo),out:{lo:number;hi:number}[]=[];
    let mark=b.lo;
    for(const u of [...cuts,{lo:b.hi,hi:b.hi}]){if(u.lo-mark>.04)out.push({lo:mark+half,hi:u.lo+half});mark=u.hi;}
    return out;
  });
}
/** The most useful remark about a run, if there is one. */
export function runHint(run:Pick<Piece,'w'|'parts'>,open:readonly Behind[]):string{
  const fit=runFit(run),half=run.w/2,{sink,hob,tall}=fit,gap=(a:{lo:number;hi:number},b:{lo:number;hi:number})=>Math.max(a.lo-b.hi,b.lo-a.hi);
  if(tall.some(t=>open.some(o=>t.hi+half>o.lo+.03&&t.lo+half<o.hi-.03)))return 'A tall unit stands in front of a window. Move it aside to get the light back.';
  if(!sink)return 'This counter has no sink.';
  // Only where there is worktop left to put between them.
  if(hob&&gap(sink,hob)<.295&&run.w-tall.reduce((s,t)=>s+t.hi-t.lo,0)>1.5)return 'Sink and hob are very close. 60 cm of worktop between them are good for preparing.';
  if(hob&&tall.some(t=>gap(t,hob)<.145))return 'The hob stands right beside a tall unit. Leave at least 15 cm for the pans.';
  const most=Math.max(0,...worktops(run).map(t=>t.hi-t.lo));
  return most<.6?`The longest free worktop is ${Math.round(most*100)} cm. 60 cm or more are good for preparing.`:'';
}
export { baysOf,runFit,tallUnit,unitWidth };
export type { RunPart,RunPlace };
