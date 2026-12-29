import './drawing.css';
import { memo,useId,type CSSProperties } from 'react';
import { boards,chains,circle,cut,deck,deckBoards,floors,fromAfar,garden,names,outline,pool,ripples,sheet,solids,swings,tiles,trees,turns,type P,type Ring,type Solid } from './drawnHouse';

const path=(ring:Ring,closed=true)=>`M${ring.map(([x,y])=>`${x.toFixed(2)},${y.toFixed(2)}`).join('L')}${closed?'Z':''}`;
const paths=(rings:readonly Ring[],closed=true)=>rings.map(r=>path(r,closed)).join('');

/**
 * The eye looks over the lower right corner of the house. The picture is 1000 wide and high. What
 * lies flat is only turned, flattened and shifted, so that a style sheet can bring the paper there
 * from the view straight above, and a house that floats higher is the same picture farther up.
 */
const turn=.7,flat=Math.cos(.8),rise=Math.sin(.8),size=43,[cx,cy]=[6.4,2.85];
const place=(top:number,wide:number,high:number,by:number)=>`translate(500px,${top}px) scale(${wide},${-high}) rotate(${-by}rad) translate(${-cx}px,${-cy}px)`;
const fromAbove=place(490,50,50,0),fromCorner=place(558,size,size*flat,turn);
const [c,s]=[Math.cos(turn),Math.sin(turn)],front:P=[s,-c];
const at=(x:number,y:number,z=0):P=>[500+size*((x-cx)*c+(y-cy)*s),558-size*(((y-cy)*c-(x-cx)*s)*flat+z*rise)];
/** How far the house floats above its drawing. */
const lift=6.4;

const model=fromAfar(solids),slab:Solid={ring:outline,from:-.28,to:0,stuff:'slab'};
function Piece({solid:{ring,from,to,stuff,marks}}:{solid:Solid}){
  const n=ring.length,foot=ring.map(([x,y])=>at(x,y,from)),head=ring.map(([x,y])=>at(x,y,to));
  if(stuff==='leaf'){
    const [x,y]=at((ring[0][0]+ring[n>>1][0])/2,ring[0][1],(from+to)/2),r=Math.abs(head[0][0]-head[n>>1][0])/2;
    return <g className="ph-m-leaf">{[[-.42,.1,.72],[.44,.02,.68],[0,-.42,.74]].map(([u,v,k],i)=><circle key={i} cx={x+u*r} cy={y+v*r} r={k*r}/>)}</g>;
  }
  const out=ring.map((a,i)=>{const b=ring[(i+1)%n];return [b[1]-a[1],a[0]-b[0]];}),seen=out.map(([x,y])=>x*front[0]+y*front[1]>1e-6);
  const masonry=stuff==='wall'||stuff==='sill';
  let lit='',dim='',edges=path(head);
  ring.forEach((p,i)=>{
    const j=(i+1)%n,k=(i+n-1)%n,[x,y]=out[i];
    if(seen[i]){
      const face=path([foot[i],foot[j],head[j],head[i]]);
      if(x>-y)dim+=face;else lit+=face;
      edges+=path([foot[i],foot[j]],false);
    }
    // Upright edges: where the piece ends for the eye, and at sharp corners.
    const [u,v]=out[k],sharp=Math.abs(x*v-y*u)>.6*Math.hypot(x,y)*Math.hypot(u,v);
    if(seen[i]!==seen[k]||seen[i]&&sharp)for(const [a,b] of masonry?turns(p,to):[[from,to]])edges+=path([at(...p,a),at(...p,b)],false);
  });
  return <g className={`ph-m-${stuff}`}>
    {lit&&<path className="lit" d={lit}/>}{dim&&<path className="dim" d={dim}/>}
    <path className={to===cut&&stuff==='wall'?'top cut':'top'} d={path(head)}/>
    <path className="ink" d={edges}/>
    {!!marks?.length&&<path className="ink fine" d={paths(marks.map(m=>m.map(([x,y])=>at(x,y,to))),false)}/>}
  </g>;
}
/** Smallest outline around some points, for the shadow of a piece and its foot together. */
function around(points:P[]):P[]{
  const sorted=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const half=(list:P[])=>list.reduce<P[]>((h,p)=>{
    while(h.length>1&&(h[h.length-1][0]-h[h.length-2][0])*(p[1]-h[h.length-2][1])<=(h[h.length-1][1]-h[h.length-2][1])*(p[0]-h[h.length-2][0]))h.pop();
    return [...h,p];
  },[]).slice(0,-1);
  return [...half(sorted),...half(sorted.reverse())];
}
const shadows=paths(solids.filter(s=>s.stuff!=='glass'&&s.stuff!=='frame')
  .map(({ring,from,to})=>around(ring.flatMap(([x,y]):P[]=>[[x+from*.55,y+from*.4],[x+to*.55,y+to*.4]]))));

const of=(...stuff:Solid['stuff'][])=>paths(solids.filter(s=>stuff.includes(s.stuff)).map(s=>s.ring));
const inside=of('wood','linen','white','stone','dark','leaf'),insideLines=paths(solids.flatMap(s=>s.marks??[]),false);
/** The house as the architect draws it, in metres. */
const Walls=()=><g><path className="fine paper" d={of('sill')}/><path className="fine" d={of('glass')}/><path className="poche" d={of('wall')}/></g>;
const Furniture=()=><g><path className="fine paper" d={inside}/><path className="hair" d={insideLines}/><path className="fine" d={paths(swings,false)}/></g>;
/** The whole sheet. Only the paper it is drawn on moves. */
const Sheet=memo(function Sheet(){
  const text=(x:number,y:number,size:number,what:string,turned=false)=>
    <text transform={`translate(${x} ${y}) ${turned?'rotate(90) ':''}scale(1 -1)`} fontSize={size}>{what}</text>;
  return <g className="ph-drawing ph-sheet-lines">
    <g>
      <path className="hair" d={path([[-2.5,-5.9],[15.3,-5.9],[15.3,11.6],[-2.5,11.6]])+path([[11,-5.9],[11,-5.25],[15.3,-5.25]],false)}/>
      <path className="hair" d={path([[-1.45,0],[14,0]],false)+path([[-1.45,9.4],[14,9.4]],false)+path([[0,-.5],[0,11.3]],false)+path([[13.2,-.5],[13.2,11.3]],false)} strokeDasharray="7 3 1.5 3"/>
    </g>
    <Walls/><Furniture/>
    <g>
      <path className="hair" d={paths([...deckBoards,...ripples],false)}/><path className="fine" d={path(deck)+path(pool)}/><path className="fine paper" d={paths(garden)}/>
      <path className="fine" d={paths(trees.map(([x,y,r])=>circle(x,y,r).map(([a,b],i):P=>[x+(a-x)*(i%2?1:.9),y+(b-y)*(i%2?1:.9)])))}/>
      <path className="hair" d={trees.map(([x,y,r])=>paths(circle(x,y,r*.8,9).map((p):Ring=>[[x,y],p]),false)).join('')}/>
    </g>
    <g>
      {names.map(([x,y,name,area])=><g key={`${name}${x}`}>{text(x,y,.3,name)}{text(x,y-.38,.26,area)}</g>)}
      {chains.map(({at,along,stops})=>{
        const p=(a:number,b:number):P=>along==='x'?[a,b]:[b,a];
        return <g key={along+at}>
          <path className="hair" d={path([p(stops[0]-.25,at),p(stops[stops.length-1]+.25,at)],false)+paths(stops.map(s=>[p(s-.11,at-.11),p(s+.11,at+.11)]),false)}/>
          {stops.slice(1).map((s,i)=>{const [x,y]=p((s+stops[i])/2,at+(along==='x'?.14:-.14));return <g key={s}>{text(x,y,.28,(s-stops[i]).toFixed(2),along==='y')}</g>;})}
        </g>;
      })}
      <g transform="translate(14.35 10.45)"><path className="fine" d={path(circle(0,0,.5))}/><path className="poche" d="M0,.72L.2,-.3L0,-.16L-.2,-.3Z"/>{text(0,.84,.3,'N')}</g>
      {text(13.15,-5.67,.28,'GROUND FLOOR  1:100')}
    </g>
  </g>;
});
/**
 * A soft shadow without a blur, which would have to be drawn again for every step of a movement.
 * Layer over layer it darkens gently at the outside, fast in the middle and gently again.
 */
const layers=20,dark=(t:number)=>t*t*(3-2*t);
const Shade=({ring:[[x,y],,[X,Y]],from,to}:{ring:Ring;from:number;to:number})=><g className="ph-shade">{Array.from({length:layers},(_,i)=>{
  const w=to+(from-to)*i/(layers-1);
  return <rect key={i} x={x-w} y={y-w} width={X-x+2*w} height={Y-y+2*w} rx={Math.max(.1,w-from)} fillOpacity={1-(1-dark((i+1)/layers))/(1-dark(i/layers))}/>;
})}</g>;
function Model(){
  const clip=useId();
  return <>
    <clipPath id={clip}><path d={path(outline)}/></clipPath>
    <Piece solid={slab}/>
    <g style={{transform:fromCorner}} clipPath={`url(#${clip})`}>
      {floors.map(({stuff,ring},i)=><path key={i} className={`ph-f-${stuff}`} d={path(ring)}/>)}
      <path className="ph-joints" d={paths([...boards,...tiles],false)}/>
      {floors.filter(f=>f.stuff==='rug').map(({ring},i)=><path key={i} className="ph-f-rug" d={path(ring)}/>)}
      <path className="ph-swings" d={paths(swings,false)}/>
      <path className="ph-shadows" d={shadows}/>
    </g>
    {model.map((solid,i)=><Piece key={i} solid={solid}/>)}
  </>;
}

/** A floor plan on paper, and the house that rises from it. */
export const HouseDrawing=memo(function HouseDrawing(){
  return <div className="ph-art" style={{'--above':fromAbove,'--corner':fromCorner,'--lift':`${size*lift*rise/10}%`} as CSSProperties}>
    <svg viewBox="0 0 1000 1000"><g className="ph-tilt">
      <Shade ring={sheet.map(([x,y]):P=>[x+.25,y-.35])} from={-.4} to={.7}/>
      <path className="ph-sheet" d={path(sheet)}/><Sheet/>
      <g className="ph-late"><Shade ring={outline.map(([x,y]):P=>[x+.7,y+.4])} from={-1.4} to={1.3}/></g>
    </g></svg>
    <svg className="ph-rise" viewBox="0 0 1000 1000">
      <path className="ph-guides" d={paths(outline.map(([x,y])=>[at(x,y,slab.from),at(x,y,-lift)]),false)}/><Model/>
    </svg>
  </div>;
});

const reach=[slab.from,cut].flatMap(z=>outline.map(([x,y])=>at(x,y,z)));
const [left,top,right,bottom]=[Math.min(...reach.map(p=>p[0])),Math.min(...reach.map(p=>p[1])),Math.max(...reach.map(p=>p[0])),Math.max(...reach.map(p=>p[1]))];
const checked:readonly P[]=[[.15,.15],[13.05,.15],[13.05,9.25],[.15,9.25],[4.37,9.25],[4.37,.15],[.15,4.27],[4.37,4.27],[.15,6.17],[4.37,6.17],[6.93,9.25],[6.93,5.1]];
/** One moment on the way from the drawing to the house. */
export const HouseStill=memo(function HouseStill({what}:{what:'plan'|'upload'|'check'|'model'}){
  if(what==='model')return <svg className="ph-art" viewBox={`${left-40} ${top-30} ${right-left+80} ${bottom-top+70}`} aria-hidden="true">
    <g style={{transform:place(558+size*.7,size,size*flat,turn)}}><Shade ring={outline.map(([x,y]):P=>[x+.5,y-.2])} from={-.8} to={1}/></g><Model/>
  </svg>;
  const paper=(turned:number,x:number,y:number)=><g transform={`translate(${x} ${y}) rotate(${turned} 6.6 4.7)`}>
    <Shade ring={[[-1.6,-1.8],[15,-1.8],[15,10.7],[-1.6,10.7]]} from={-.3} to={.5}/><path className="ph-sheet" d="M-1.700,-1.500H14.900V10.900H-1.700Z"/>
  </g>;
  return <svg className="ph-art" viewBox="-3 -2.300 19.200 14" aria-hidden="true">
    <g transform="translate(0 9.4) scale(1 -1)">
      {what==='upload'&&<>{paper(7,.5,.2)}{paper(-3,-.2,-.1)}</>}
      <g className="ph-drawing" transform={what==='upload'?'translate(-.2 -.1) rotate(-3 6.6 4.7)':undefined}>
        {what==='check'?<>
          <g className="ph-faint"><Furniture/></g>
          <path className="ph-found" d={of('wall')}/><path className="ph-found-window" d={of('sill')}/><path className="ph-found-door" d={paths(swings,false)}/>
          {checked.map(([x,y],i)=><circle key={i} className="ph-handle" cx={x} cy={y} r=".26"/>)}
        </>:<><Walls/><Furniture/></>}
      </g>
    </g>
  </svg>;
});
