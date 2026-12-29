import type { Floor,House,Opening,Pt,Room,Wall } from '../../house/model';
import { areaOf,clamp,frameOf,lengthOf } from '../../house/geometry';
import type { Placed } from '../../house/nav';
import { outdoor,outsideAt,sidesAt,wallPlans,within,type WallPlan } from '../../house/shell';
import { flat } from '../../plan/catalog';
import { floorOf } from '../../plan/floors';
import { clearSpan,dirOf,dot,go,less } from '../../plan/joints';
import { addOpening,drawOpening,editOpening,findOpening,freeSpans,glazedKind,moveOpening,openingName,openingTypes,resizeOpening,spotFor,takesOpenings,wallTop,type OpeningType } from '../../plan/openings';
import { snapOpening,toStep,type Guide } from '../../plan/snap';
import { cornersOf,heightsOf,partsOf } from './space';

/** Windows and glazed doors as somebody standing in the room sees them. */

const winds=['north','north-east','east','south-east','south','south-west','west','north-west'] as const;
/** The compass direction of a direction on the sheet. `bearing` is that of the top of the sheet. */
export const windOf=([x,y]:Pt,bearing:number)=>winds[Math.round(((Math.atan2(x,y)*180/Math.PI+bearing)%360+360)%360/45)%8];
/** The side of a wall that belongs to a room: the only one indoors, or the larger of two rooms. 1 is left of its direction. */
function inner(p:WallPlan,at:Pick<Opening,'at'|'w'>):{side:1|-1;room?:Room;other?:Room}{
  const {left,right}=sidesAt(p,at),out=outsideAt(p,at);
  const side=out?-out as 1|-1:left&&(!right||areaOf(left.poly)>=areaOf(right.poly))||!right?1:-1;
  return side===1?{side,room:left,other:right}:{side,room:right,other:left};
}
const outward=(p:WallPlan,side:1|-1):Pt=>[p.frame.s*side,-p.frame.c*side];

export interface Aperture {
  id:string;
  wall:Wall;
  opening:Opening;
  /** The side from which one looks at it: 1 is left of the wall's direction. */
  side:1|-1;
  room?:Room;
  /** "Sliding door, north", with a number where a room has several of them. */
  name:string;
}
/** Windows, sliding doors and the glazed doors to the open air. A door between two rooms only counts if it has glass. */
export function aperturesOf(f:Pick<Floor,'walls'|'rooms'>,bearing:number):Aperture[]{
  const list=wallPlans(f).flatMap(p=>p.wall.openings.flatMap((opening):Aperture[]=>{
    const out=outsideAt(p,opening),leaf=opening.kind==='door'||opening.kind==='double';
    if(!glazedKind(opening)&&!(leaf&&out))return [];
    const {side,room,other}=inner(p,opening),kind=leaf?opening.kind==='double'?'Glazed double door':'Glazed door':openingName(opening);
    return [{id:opening.id,wall:p.wall,opening,side,room,name:`${kind}${out?`, ${windOf(outward(p,side),bearing)}`:other&&other!==room?` to ${other.name}`:''}`}];
  }));
  const seen=new Map<string,number>();
  for(const a of list){const key=`${a.room?.id}/${a.name}`,n=(seen.get(key)??0)+1;seen.set(key,n);if(n>1)a.name+=` ${n}`;}
  const place=(r?:Room)=>r?f.rooms.indexOf(r):f.rooms.length;
  return list.sort((a,b)=>place(a.room)-place(b.room));
}

/** The clear stretch of a wall in one room, in metres from the wall's start. */
export interface Face {lo:number;hi:number;top:number;/** Seen from the room, the wall runs from right to left. */flip:boolean}
export function faceOf(f:Floor,w:Wall,side:1|-1,at:number):Face{
  const frame=frameOf(w),clear=f.rooms.filter(r=>r.use!=='void').flatMap(r=>within(r.poly,frame,side*(w.t/2+.02),frame.lo,frame.hi)).map(([a,b]):[number,number]=>[a-frame.lo,b-frame.lo]);
  const [lo,hi]=clear.find(([a,b])=>at>a-.01&&at<b+.01)??clearSpan(f.walls,w);
  return {lo,hi,top:wallTop(f,w),flip:side===1};
}
const middle=(o:Opening)=>o.at+o.w/2;
export const faceFor=(f:Floor,a:Pick<Aperture,'wall'|'side'|'opening'>)=>faceOf(f,a.wall,a.side,middle(a.opening));
export const fromLeft=({lo,hi,flip}:Face,o:Opening)=>flip?hi-o.at-o.w:o.at-lo;
export const fromRight=({lo,hi,flip}:Face,o:Opening)=>flip?o.at-lo:hi-o.at-o.w;

export type Measure='width'|'height'|'sill'|'top'|'left'|'right';
/** Give a window one size or distance in metres. It stays inside its wall, and apart from its neighbours. */
export function measure(h:House,level:string,{id,wall,opening:o}:Pick<Aperture,'id'|'wall'|'opening'>,v:Face,what:Measure,value:number):House{
  const head=o.sill+o.h;
  switch(what){
    case 'width':return editOpening(h,level,id,{w:value});
    case 'height':return editOpening(h,level,id,{h:value});
    // The head stays where it is while the sill moves, and the sill while the head does.
    case 'sill':{const sill=clamp(value,0,head-.2);return editOpening(h,level,id,{sill,h:head-sill});}
    case 'top':return editOpening(h,level,id,{h:Math.max(.2,v.top-value-o.sill)});
    case 'left':case 'right':return moveOpening(h,level,id,wall.id,(what==='left')===v.flip?v.hi-value-o.w:v.lo+value);
  }
}

/** The whole opening, or one of its edges: the jambs a and b, the head and the sill. */
export type Part='move'|'a'|'b'|'top'|'sill';
/** A change of an opening that has not been made yet, and lines that explain it. */
export interface Pull {make:(h:House)=>House;guides:readonly Guide[]}
/** What dragging an opening or one of its edges leads to. The pointer has gone `by` along the wall and `up`, in metres. */
export function pull(f:Floor,{wall:w,opening:o}:Pick<Aperture,'wall'|'opening'>,part:Part,by:number,up:number,free=false):Pull{
  const level=f.id,head=o.sill+o.h,step=free?0:.05;
  if(part==='move'){
    const s=snapOpening(f.walls,w,o,o.at+by,{reach:.15,step,free});
    return {guides:s?.guides??[],make:h=>s?moveOpening(h,level,o.id,w.id,s.at):h};
  }
  if(part==='a'||part==='b'){
    // The other edge stays.
    const size=toStep(part==='a'?o.w-by:o.w+by,step);
    return {guides:[],make:h=>resizeOpening(h,level,o.id,part,part==='a'?o.at+o.w-size:o.at+size)};
  }
  // Heights catch the sills and heads that others on this floor have.
  const others=f.walls.flatMap(q=>q.openings).filter(q=>q.id!==o.id).flatMap(q=>[q.sill,q.sill+q.h]);
  const even=(z:number)=>(free?undefined:others.filter(v=>Math.abs(v-z)<.04).sort((p,q)=>Math.abs(p-z)-Math.abs(q-z))[0])??toStep(z,step);
  if(part==='top')return {guides:[],make:h=>editOpening(h,level,o.id,{h:Math.max(.2,even(head+up)-o.sill)})};
  const sill=clamp(even(o.sill+up),0,head-.2);
  return {guides:[],make:h=>editOpening(h,level,o.id,{sill,h:head-sill})};
}

/** Put a window back as it was in an earlier house, also one that has been filled in. The same house if there is no room for it any more. */
export function restoreOpening(h:House,then:House,level:string,id:string):House{
  const f=floorOf(h,level),was=floorOf(then,level),old=was&&findOpening(was,id);
  if(!f||!old)return h;
  const {opening:o,wall}=old,now=findOpening(f,id);
  if(now)return editOpening(h,level,id,{kind:o.kind,at:o.at,w:o.w,h:o.h,sill:o.sill,glass:o.glass,hinge:o.hinge,side:o.side,leaf:o.leaf});
  const w=f.walls.find(q=>q.id===wall.id),at=w&&spotFor(freeSpans(f.walls,w),o.w,o.at);
  return at===undefined?h:addOpening(h,level,wall.id,{...o,at}).house;
}
export const glassTypes:readonly OpeningType[]=openingTypes.filter(t=>t.kind==='window'||t.kind==='sliding'||!!t.glass);
/** How far from a wall a room is cut open to look straight at a window: through as little furniture as possible, and in front of what would hide the window. */
export function sectionDepth({wall:w,side,opening:o}:Pick<Aperture,'wall'|'side'|'opening'>,{lo,hi}:Pick<Face,'lo'|'hi'>,pieces:readonly Placed[]):number{
  const u=dirOf(w),n:Pt=[-u[1]*side,u[0]*side],face=go(w.a,n,w.t/2);
  const standing=pieces.filter(p=>!p.gone&&!flat(p.k)).flatMap(p=>{
    // Leaves reach further than their pot, and a blanket hangs over the edge of its bed.
    const at=partsOf(p).flatMap(cornersOf).map(c=>less(c,face)),far=at.map(d=>dot(d,n)),along=at.map(d=>dot(d,u)),leaves=p.k==='plant'?.21:0,a=Math.min(...along),b=Math.max(...along);
    return a<hi&&b>lo&&Math.max(...far)>0?[{near:Math.min(...far)-.04-leaves,far:Math.max(...far)+.01+leaves,hides:heightsOf(p)[1]>o.sill+.2&&a<o.at+o.w&&b>o.at}]:[];
  });
  const cost=(d:number)=>Math.abs(d-1.5)*.4+standing.reduce((sum,p)=>sum+(p.near<d?(p.far>d+.03?1:0)+(p.hides?2:0):0),0);
  return [1.5,...standing.flatMap(p=>[p.near,p.far])].filter(d=>d>=.75&&d<=2.8).sort((p,q)=>cost(p)-cost(q))[0];
}

/** A stretch of wall where a window could go. */
export interface Site {key:string;wall:Wall;side:1|-1;at:number;room?:Room;name:string}
export function sitesFor(f:Floor,type:OpeningType,bearing:number):Site[]{
  const list=wallPlans(f).filter(p=>takesOpenings(p.wall)&&p.wall.kind!=='garden').flatMap(p=>{
    const cuts=[...new Set([...p.left,...p.right].flatMap(s=>[s.lo-p.frame.lo,s.hi-p.frame.lo]).map(v=>Math.round(v*100)/100))].sort((a,b)=>a-b);
    return cuts.slice(1).flatMap((hi,i):Site[]=>{
      const lo=cuts[i],at=(lo+hi)/2;
      if(hi-lo<.6)return [];
      const {side,room,other}=inner(p,{at,w:0}),out=outsideAt(p,{at,w:0});
      if(!room)return [];
      // The middle of the stretch, or of the largest gap in it.
      const free=freeSpans(f.walls,p.wall).map(([a,b]):[number,number]=>[Math.max(a,lo),Math.min(b,hi)]).sort((a,b)=>b[1]-b[0]-a[1]+a[0])[0];
      if(!free||free[1]-free[0]<.3)return [];
      const spot=free[0]<=at&&free[1]>=at?at:(free[0]+free[1])/2;
      if(!drawOpening(f,p.wall,type,spot))return [];
      return [{key:`${p.wall.id}/${i}`,wall:p.wall,side,at:spot,room,name:out?`${windOf(outward(p,side),bearing)} wall`:other&&!outdoor(other)&&other!==room?`wall to ${other.name}`:'inner wall'}];
    });
  });
  const place=(r?:Room)=>r?f.rooms.indexOf(r):f.rooms.length;
  return list.sort((a,b)=>place(a.room)-place(b.room));
}
/** The wall nearest to a point of the plan, and the place along it. */
export function wallNear(f:Pick<Floor,'walls'>,[x,y]:Pt,reach:number):{wall:Wall;at:number;side:1|-1}|undefined{
  return f.walls.filter(takesOpenings).map(wall=>{
    const [c,s]=dirOf(wall),dx=x-wall.a[0],dy=y-wall.a[1],off=c*dy-s*dx;
    return {wall,at:c*dx+s*dy,side:off>=0?1 as const:-1 as const,far:Math.abs(off)-wall.t/2};
  }).filter(q=>q.far<reach&&q.at>-.1&&q.at<lengthOf(q.wall)+.1).sort((a,b)=>a.far-b.far)[0];
}
