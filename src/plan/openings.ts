import { newId,type Floor,type GlassStyle,type House,type Opening,type OpeningKind,type Wall } from '../house/model';
import { clamp,lengthOf,mm } from '../house/geometry';
import { outsideAt,wallPlans } from '../house/shell';
import { floorOf,onFloor,withWall } from './floors';
import { clearSpan,cross,dirOf,dot,less,sameWay,slack } from './joints';
import type { Made } from './walls';

export interface OpeningType {id:string;name:string;kind:OpeningKind;w:number;h:number;sill:number;glass?:GlassStyle}
export const openingTypes:readonly OpeningType[]=[
  {id:'window',name:'Window',kind:'window',w:1.2,h:1.3,sill:.9},
  {id:'tall',name:'Full-height window',kind:'window',w:1.6,h:2.4,sill:0},
  {id:'door',name:'Door',kind:'door',w:.9,h:2.1,sill:0},
  {id:'double',name:'Double door',kind:'double',w:1.6,h:2.1,sill:0},
  {id:'glazed',name:'Glazed door',kind:'door',w:.95,h:2.3,sill:0,glass:'clear'},
  {id:'sliding',name:'Sliding door',kind:'sliding',w:2.4,h:2.3,sill:0},
  {id:'entrance',name:'Entrance door',kind:'entrance',w:1.1,h:2.3,sill:0},
  {id:'opening',name:'Opening',kind:'opening',w:1.1,h:2.2,sill:0},
];
export const typeOf=(o:Pick<Opening,'kind'|'sill'|'glass'>)=>openingTypes.find(t=>t.kind===o.kind&&
  (o.kind==='window'?t.sill>0===o.sill>.05:o.kind==='door'?!!t.glass===!!o.glass:true))!;
export const openingName=(o:Pick<Opening,'kind'|'sill'|'glass'>)=>typeOf(o).name;
export const swings=(k:OpeningKind)=>k==='door'||k==='double'||k==='entrance';
export const glazedKind=(o:Pick<Opening,'kind'|'glass'>)=>o.kind==='window'||o.kind==='sliding'||o.kind==='door'&&!!o.glass;
export const leastOpening=.3;
/** Balustrades are all glass already. */
export const takesOpenings=(w:Wall)=>w.kind!=='glass';

/** Where other walls stand against or run through this one, in metres from its start. */
export function posts(walls:readonly Wall[],w:Wall):[number,number][]{
  const l=lengthOf(w),u=dirOf(w);
  return walls.flatMap(v=>{
    if(v.id===w.id||sameWay(v,w))return [];
    const r=dirOf(v),s=cross(u,r),k=cross(less(v.a,w.a),r)/s,along=dot(less(w.a,v.a),r)+k*dot(u,r),half=v.t/2/Math.abs(s)+w.t/2*Math.abs(dot(u,r)/s);
    return k>half&&k<l-half&&along>-w.t/2-slack&&along<lengthOf(v)+w.t/2+slack?[[k-half,k+half] as [number,number]]:[];
  });
}
/** Stretches of a wall that have room for an opening. `skip` is one that is being moved. */
export function freeSpans(walls:readonly Wall[],w:Wall,skip?:Opening):[number,number][]{
  const [lo,hi]=clearSpan(walls,w),own=skip&&w.openings.some(o=>o.id===skip.id)?skip:undefined;
  const taken=[...w.openings.filter(o=>o.id!==skip?.id).map((o):[number,number]=>[o.at,o.at+o.w]),
    // An opening that already stands before a partition may stay there.
    ...posts(walls,w).filter(([a,b])=>!own||b<=own.at+.001||a>=own.at+own.w-.001)].sort((p,q)=>p[0]-q[0]);
  const out:[number,number][]=[];
  let mark=own?Math.min(lo,Math.max(0,own.at)):lo;
  const end=own?Math.max(hi,Math.min(lengthOf(w),own.at+own.w)):hi;
  for(const [a,b] of taken){if(a-mark>.001)out.push([mark,a]);mark=Math.max(mark,b);}
  if(end-mark>.001)out.push([mark,end]);
  return out;
}
/** The nearest place along a wall where an opening of this width fits. */
export function spotFor(spans:readonly [number,number][],width:number,at:number):number|undefined{
  return spans.filter(([a,b])=>b-a>width-.0005).map(([a,b])=>clamp(at,a,Math.max(a,b-width))).sort((p,q)=>Math.abs(p-at)-Math.abs(q-at))[0];
}
export const wallTop=(f:Pick<Floor,'clear'>,w:Wall)=>w.h??f.clear;
function under(o:Opening,top:number):Opening{
  const sill=mm(clamp(o.sill,0,Math.max(0,top-.2))),h=mm(clamp(o.h,Math.min(.2,top),top-sill));
  return sill===o.sill&&h===o.h?o:{...o,sill,h};
}
/** The side of a wall that faces the open air at this place: 1 is left of its direction. */
export function outsideOf(f:Pick<Floor,'rooms'>,w:Wall,o:Pick<Opening,'at'|'w'>):1|-1|undefined{
  const [plan]=wallPlans({walls:[w],rooms:f.rooms});
  return plan&&outsideAt(plan,o);
}
export function findOpening(f:Pick<Floor,'walls'>,id:string):{wall:Wall;opening:Opening}|undefined{
  for(const wall of f.walls)for(const opening of wall.openings)if(opening.id===id)return {wall,opening};
}

/** What a new opening of this type looks like at a point of a wall, or undefined where nothing fits. */
export function drawOpening(f:Floor,w:Wall,type:OpeningType,centre:number,side?:1|-1):Opening|undefined{
  if(!takesOpenings(w))return;
  const top=wallTop(f,w),spans=freeSpans(f.walls,w);
  let width=type.w,at=spotFor(spans,width,centre-width/2);
  if(at===undefined||Math.abs(at+width/2-centre)>type.w+.6){
    // Make it narrower where the pointer is, rather than jump far away.
    const here=spans.find(([a,b])=>centre>a-.05&&centre<b+.05&&b-a>=leastOpening);
    if(here&&here[1]-here[0]<width){width=Math.floor((here[1]-here[0])*100+1e-6)/100;at=here[0]+(here[1]-here[0]-width)/2;}
  }
  if(at===undefined||top<.4)return;
  const out=outsideOf(f,w,{at,w:width}),turns=swings(type.kind);
  return under({id:newId('o'),kind:type.kind,at:mm(at),w:width,h:type.h,sill:type.sill,
    ...(turns||type.kind==='sliding'?{hinge:at+width/2<lengthOf(w)/2?'a' as const:'b' as const}:{}),
    ...(turns?{side:out?-out as 1|-1:side??1}:{}),...(type.glass?{glass:type.glass}:{})},top);
}
export function addOpening(h:House,level:string,wall:string,o:Opening):Made{
  return {id:o.id,house:onFloor(h,level,f=>{
    const w=f.walls.find(q=>q.id===wall);
    return w?withWall(f,{...w,openings:[...w.openings,o]}):f;
  })};
}
/** Move an opening along its wall or to another one. It stays where it is if there is no room. */
export function moveOpening(h:House,level:string,id:string,to:string,at:number,side?:1|-1):House{
  return onFloor(h,level,f=>{
    const found=findOpening(f,id),target=f.walls.find(w=>w.id===to);
    if(!found||!target||!takesOpenings(target))return f;
    const {wall,opening:o}=found,spot=spotFor(freeSpans(f.walls,target,o),o.w,at);
    if(spot===undefined)return f;
    const next=under({...o,at:mm(spot),...(side&&side!==o.side&&swings(o.kind)?{side}:{})},wallTop(f,target));
    if(target.id===wall.id)return next.at===o.at&&next.side===o.side?f:withWall(f,{...wall,openings:wall.openings.map(q=>q.id===id?next:q)});
    return withWall(withWall(f,{...wall,openings:wall.openings.filter(q=>q.id!==id)}),{...target,openings:[...target.openings,next]});
  });
}
/** Drag one jamb. The other one stays. */
export function resizeOpening(h:House,level:string,id:string,jamb:'a'|'b',u:number):House{
  return onFloor(h,level,f=>{
    const found=findOpening(f,id);
    if(!found)return f;
    const {wall,opening:o}=found,mid=o.at+o.w/2,[a,b]=freeSpans(f.walls,wall,o).find(s=>s[0]<=mid&&s[1]>=mid)??[o.at,o.at+o.w];
    const lo=jamb==='a'?mm(clamp(u,a,o.at+o.w-leastOpening)):o.at,hi=jamb==='b'?mm(clamp(u,o.at+leastOpening,b)):o.at+o.w;
    if(Math.abs(lo-o.at)<.0005&&Math.abs(hi-o.at-o.w)<.0005)return f;
    return withWall(f,{...wall,openings:wall.openings.map(q=>q.id===id?{...q,at:lo,w:mm(hi-lo)}:q)});
  });
}
export type OpeningChange=Partial<Omit<Opening,'id'>>;
/** Change anything about an opening. It gets no wider than the wall allows and moves over if it has to. */
export function editOpening(h:House,level:string,id:string,change:OpeningChange):House{
  return onFloor(h,level,f=>{
    const found=findOpening(f,id);
    if(!found)return f;
    const {wall,opening:o}=found,spans=freeSpans(f.walls,wall,o);
    let next:Opening={...o,...change};
    if(change.w!==undefined&&change.w!==o.w){
      const mid=o.at+o.w/2,here=spans.find(([a,b])=>a<=mid&&b>=mid),room=here?here[1]-here[0]:o.w;
      const w=mm(clamp(change.w,leastOpening,Math.max(room,leastOpening)));
      next={...next,w,at:change.at??mm(mid-w/2)};
    }
    const at=spotFor(spans,next.w,next.at);
    if(at===undefined)return f;
    next=under({...next,at:mm(at)},wallTop(f,wall));
    for(const k of ['glass','leaf','hinge','side'] as const)if(k in change&&change[k]===undefined)delete next[k];
    return (Object.keys({...o,...next}) as (keyof Opening)[]).every(k=>o[k]===next[k])?f:withWall(f,{...wall,openings:wall.openings.map(q=>q.id===id?next:q)});
  });
}
/** Turn an opening into another type, with the sill and height that go with it. */
export function setType(h:House,level:string,id:string,type:OpeningType):House{
  const f=floorOf(h,level),found=f&&findOpening(f,id);
  if(!f||!found||typeOf(found.opening)===type)return h;
  const {opening:o,wall}=found,door=type.kind!=='window',was=o.kind!=='window';
  return editOpening(h,level,id,{kind:type.kind,sill:type.sill,h:door===was&&o.sill===type.sill?o.h:type.h,w:Math.abs(o.w-typeOf(o).w)<.02?type.w:o.w,
    glass:type.glass??(type.kind==='window'||type.kind==='sliding'?o.glass:undefined),leaf:type.kind==='entrance'?o.leaf:undefined,
    hinge:swings(type.kind)||type.kind==='sliding'?o.hinge??'a':undefined,
    side:swings(type.kind)?o.side??((-(outsideOf(f,wall,o)??-1)) as 1|-1):undefined});
}
export const removeOpenings=(h:House,level:string,ids:readonly string[])=>onFloor(h,level,f=>
  f.walls.some(w=>w.openings.some(o=>ids.includes(o.id)))?{...f,walls:f.walls.map(w=>w.openings.some(o=>ids.includes(o.id))?{...w,openings:w.openings.filter(o=>!ids.includes(o.id))}:w)}:f);
