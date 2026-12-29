import type { Pt } from '../../house/model';
import { rotate } from '../../house/geometry';
import type { Placed } from '../../house/nav';
import type { Annotator } from '../../kit/measure';
import { inkFor,trace } from '../../plan/ink';
import { go } from '../../plan/joints';
import { LiveDims } from '../../plan/marks';
import { PieceMark } from '../../plan/PieceMark';
import type { Guide } from '../../plan/snap';
import type { Tour } from '../../tour/tour';
import { spot } from './camera';
import { drawDistance } from './distance';
import { cm } from './parts';
import { cornersOf,doorArea,partsOf,type Box,type Clash,type Gap,type Space } from './space';

/** What is drawn around furniture, in the picture and on the plan: the same things in both. */
export interface PieceScene {
  space:Space;
  pieces:readonly Placed[];
  piece?:Placed;
  clashes:readonly Clash[];
  gaps:readonly Gap[];
  guides:readonly Guide[];
  /** Another piece under the pointer. */
  over?:Placed;
  /** Where a piece that is being dragged came from. */
  was?:Placed;
  /** Can it be turned by its handle? */
  loose:boolean;
}
const ink=inkFor('paper');
const outline=(p:Placed,by:number)=>{const [b]=partsOf(p),grown:Box={...b,u:b.u+by,v:b.v+by};return cornersOf(grown);};
/** Beside the right front corner of a piece, where its handle for turning is. The distances start in the middle of its sides. */
export const handleOf=(p:Placed,away:number):Pt=>{const k=(p.scale??1)/2;return go([p.x,p.y],rotate([p.w*k+away*.7,-p.d*k-away*.7],p.a));};
/** The outlines of everything a piece gets in the way of. */
const trouble=({space,pieces,clashes}:PieceScene,by:number):(readonly Pt[])[]=>clashes.flatMap(c=>{
  if(c.kind==='door'||c.kind==='swing')return doorArea(space,c.id!);
  const other=c.kind==='piece'&&pieces.find(p=>p.id===c.id);
  return other?[outline(other,by)]:[];
});

/** The handle for turning in the picture, and how far from it a pointer still means it. A small piece keeps its middle to be taken by. */
export interface Knob {at:Pt;most:number}
export function drawPieces(m:Annotator,t:Tour,s:PieceScene,nameOf:(p:Placed)=>string):Knob|undefined{
  // Read once: asking again after something was drawn would make the browser lay out the page each time.
  const {piece,over,gaps,guides,loose}=s,low=.03,size:Pt=[t.canvas.clientWidth,t.canvas.clientHeight],line=(a:Pt,b:Pt,cls:string)=>m.line(spot(t,a,low),spot(t,b,low),cls),ring=(p:readonly Pt[],cls:string)=>p.forEach((a,i)=>line(a,p[(i+1)%p.length],cls));
  // From above there is no ceiling, and nothing to be seen of what hangs from it.
  if(t.state.mode!=='walk')for(const q of s.pieces)if(q.k==='cinema'&&!q.gone&&q.id!==piece?.id&&q.id!==over?.id)ring(outline(q,0),'openEdge');
  if(over){
    ring(outline(over,.045),'pieceEdge faint');
    m.tag(spot(t,[over.x,over.y],t.state.mode==='walk'?.9:.5),nameOf(over),'itemTag',true);
  }
  if(!piece||piece.gone)return;
  for(const area of trouble(s,.02))ring(area,'clashEdge');
  ring(outline(piece,.045),s.clashes.length?'pieceEdge blocked':'pieceEdge');
  for(const [a,b] of guides)line(a,b,'leg');
  const end=loose?spot(t,handleOf(piece,.34),low):undefined;
  if(end){line(handleOf(piece,.06),handleOf(piece,.34),'turnStem');m.tag(end,'↻','turnTag',true);}
  for(const g of gaps.toSorted((p,q)=>p.gap-q.gap))drawDistance(m,size,spot(t,g.a,low),spot(t,g.b,low),`${cm(g.gap)} cm`);
  const at=end&&m.point(end),middle=m.point(spot(t,[piece.x,piece.y],.3));
  return at?{at,most:middle?Math.hypot(at[0]-middle[0],at[1]-middle[1])*.55:Infinity}:undefined;
}
export function PieceMarks({px,...s}:PieceScene&{/** The size of a pixel in metres. */px:number}){
  const {piece,over,was,gaps,guides,loose}=s,away=26*px,end=piece&&handleOf(piece,away);
  return <>
    {over&&<path className="planEdge faint" d={trace(outline(over,4*px))}/>}
    {trouble(s,1.5*px).map((p,i)=><path key={i} className="planClash" d={trace(p)}/>)}
    {was&&piece&&<><path className="planEdge before" d={trace(outline(was,0))}/><PieceMark piece={piece} ink={ink}/></>}
    {piece&&<path className={`planEdge${piece.gone?' before':s.clashes.length?' blocked':''}`} d={trace(outline(piece,4*px))}/>}
    {guides.map(([a,b],i)=><path key={i} className="pe-guide" d={trace([a,b],false)}/>)}
    {gaps.length>0&&<LiveDims px={px} ink={ink} dims={gaps.map(g=>({a:g.a,b:g.b,off:[0,0],text:String(cm(g.gap))}))}/>}
    {piece&&end&&!piece.gone&&loose&&<g className="planTurn"><path d={trace([handleOf(piece,5*px),end],false)}/>
      <g transform={`translate(${end[0]} ${end[1]}) scale(1 -1)`}><circle r={11.5*px}/><text y={5.2*px} fontSize={16*px}>↻</text></g></g>}
  </>;
}
