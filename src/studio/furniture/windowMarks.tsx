import type { Opening,Pt,Wall } from '../../house/model';
import { wallQuad } from '../../house/geometry';
import type { Annotator } from '../../kit/measure';
import { inkFor,trace } from '../../plan/ink';
import { dirOf,go } from '../../plan/joints';
import { LiveDims } from '../../plan/marks';
import type { Guide } from '../../plan/snap';
import type { Tour } from '../../tour/tour';
import type { Aperture,Face,Part } from './apertures';
import { spot } from './camera';
import { drawDistance } from './distance';
import { cm } from './parts';

/** What is drawn around windows, in the picture and on the plan. */

export interface Hung {wall:Wall;opening:Opening}
export interface WindowScene {
  list:readonly Aperture[];
  chosen?:Hung&{id:string;side:1|-1;face:Face;/** Filled in with wall. */gone:boolean};
  over?:{id:string;part:Part};
  /** A new window at the pointer. */
  fresh?:Hung;
  guides:readonly Guide[];
}
/** From above the walls are cut at this height, or end below it. */
export const cutOf=(w:Wall)=>Math.min(1,w.h??1);
const ink=inkFor('paper');
/** The free wall to both sides of an opening, up to its neighbours or the corners of the room, with the opening between them. */
function chain({wall:w,opening:o,face:f}:NonNullable<WindowScene['chosen']>):Pt[]{
  const rest=w.openings.filter(q=>q.id!==o.id),lo=Math.max(f.lo,...rest.filter(q=>q.at+q.w<=o.at+.01).map(q=>q.at+q.w)),hi=Math.min(f.hi,...rest.filter(q=>q.at>=o.at+o.w-.01).map(q=>q.at));
  return ([[Math.min(lo,o.at),o.at],[o.at,o.at+o.w],[o.at+o.w,Math.max(hi,o.at+o.w)]] as Pt[]).filter(([p,q])=>q-p>.01);
}

export interface EdgeOnScreen {part:Part;p:readonly [number,number];q:readonly [number,number]}
/** `upright` is the view straight at a wall. Returns where the edges that can be dragged are in the picture. */
export function drawWindows(m:Annotator,t:Tour,{list,chosen:c,over,fresh,guides}:WindowScene,upright:boolean):EdgeOnScreen[]{
  const size:Pt=[t.canvas.clientWidth,t.canvas.clientHeight];
  const ring=({wall:w,opening:o}:Hung,cls:string)=>{
    const u=dirOf(w),n:Pt=[-u[1],u[0]],at=(k:number,off:number,h:number)=>spot(t,go(go(w.a,u,k),n,off),h),lo=o.at,hi=o.at+o.w,h=cutOf(w),half=w.t/2+.03,f=(c?.side??1)*(w.t/2+.01);
    const p=upright?[at(lo,f,o.sill),at(hi,f,o.sill),at(hi,f,o.sill+o.h),at(lo,f,o.sill+o.h)]:[at(lo,-half,h),at(hi,-half,h),at(hi,half,h),at(lo,half,h)];
    p.forEach((v,i)=>m.line(v,p[(i+1)%4],cls));
    return p;
  };
  for(const q of list){
    if(q.id===c?.id||upright&&q.wall.id!==c?.wall.id)continue;
    const p=ring(q,q.id===over?.id?'pieceEdge':'openEdge');
    if(q.id===over?.id)m.tag(p[0].clone().add(p[2]).multiplyScalar(.5),q.name,'itemTag',true);
  }
  if(fresh)ring(fresh,'pieceEdge');
  if(!c)return [];
  const p=ring(c,c.gone?'pieceEdge blocked':'pieceEdge');
  if(c.gone)return [];
  // The free wall beside it, and in the wall view also above and below.
  const {wall:w,opening:o,face,side}=c,u=dirOf(w),n:Pt=[-u[1]*side,u[0]*side],mid=o.at+o.w/2,low=upright?Math.max(.12,o.sill-.22):cutOf(w),at=(k:number,h:number)=>spot(t,go(go(w.a,u,k),n,w.t/2+(upright?.02:.3)),h);
  const dim=(a:Pt,b:Pt)=>drawDistance(m,size,at(...a),at(...b),`${cm(Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]))} cm`);
  for(const [a,b] of chain(c))dim([a,low],[b,low]);
  if(upright)for(const [a,b] of [[0,o.sill],[o.sill+o.h,face.top]])if(b-a>.02)dim([mid,a],[mid,b]);
  for(const [a,b] of guides)m.line(spot(t,a,low),spot(t,b,low),'leg');
  // A door has no sill to drag.
  const edges:[Part,number,number][]=upright?[...o.kind==='window'?[['sill',0,1] as [Part,number,number]]:[],['b',1,2],['top',2,3],['a',3,0]]:[['b',1,2],['a',3,0]];
  return edges.flatMap(([part,i,j])=>{
    const a=m.point(p[i]),b=m.point(p[j]);
    if(!a||!b)return [];
    m.dot([(a[0]+b[0])/2,(a[1]+b[1])/2],'edgeKnob',over?.id===c.id&&over.part===part?7.5:5.5);
    return [{part,p:a,q:b}];
  });
}
export function WindowMarks({px,list,chosen:c,over,fresh,guides}:WindowScene&{/** The size of a pixel in metres. */px:number}){
  const box=({wall:w,opening:o}:Hung,by:number)=>trace(wallQuad(w,by*px,o.at,o.at+o.w)),u=c&&dirOf(c.wall),off=c?c.side*(c.wall.t/2+20*px):0;
  return <>
    {list.map(q=>q.id!==c?.id&&<path key={q.id} className={`planOpening${over?.id===q.id?' over':''}`} d={box(q,2.5)}/>)}
    {fresh&&<path className="planOpening chosen" d={box(fresh,3)}/>}
    {c&&u&&<>
      <path className={`planOpening chosen${c.gone?' gone':''}`} d={box(c,3.5)}/>
      {guides.map(([p,q],i)=><path key={i} className="pe-guide" d={trace([p,q],false)}/>)}
      {!c.gone&&<LiveDims px={px} ink={ink} dims={chain(c).map(([p,q])=>({a:go(c.wall.a,u,p),b:go(c.wall.a,u,q),off:[-u[1]*off,u[0]*off],text:String(cm(q-p))}))}/>}
      {!c.gone&&[c.opening.at,c.opening.at+c.opening.w].map((k,i)=>{const [x,y]=go(c.wall.a,u,k);return <circle key={i} className="planEdgeKnob" cx={x} cy={y} r={(over?.id===c.id&&over.part===(i?'b':'a')?6.5:5)*px}/>;})}
    </>}
  </>;
}
