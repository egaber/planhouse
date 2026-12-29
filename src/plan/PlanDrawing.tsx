import { memo } from 'react';
import { outdoorUses,wetUses,type CarSpot,type Floor,type Piece,type Pt,type Room,type Wall } from '../house/model';
import { lengthOf,solidSpans,wallQuad } from '../house/geometry';
import { outdoor,sidesAt,wallPlans } from '../house/shell';
import { stairOf } from '../house/stairs';
import { spanOf } from './areas';
import { flat,mounted } from './catalog';
import { planBounds } from './floors';
import { inkFor,trace,type Ink,type Tone } from './ink';
import { cornerFills,cross,dirOf,dot,go,less } from './joints';
import { labelFor } from './labels';
import { markup } from './markup';
import { OpeningMark } from './OpeningMark';
import { CarMark,PieceMark,type Shown } from './PieceMark';
import { StairDown,StairUp } from './StairMark';

export { planBounds } from './floors';
export type Detail='full'|'plain'|'mini';
export interface DrawingProps {
  floor:Floor;
  /** `plain` leaves out furniture and hatching, `mini` also everything too fine for a small map. */
  detail?:Detail;
  labels?:boolean;
  /** Other furniture than the floor's own, for instance as a layout places it. */
  pieces?:readonly Shown[];
  tone?:Tone;
  /** The floor underneath: its stairs arrive on this one. */
  below?:Floor;
  cars?:readonly CarSpot[];
  /** Clear sizes under the names of the rooms. */
  sizes?:boolean;
  /** Names and sizes of the furniture as tooltips. */
  titles?:boolean;
  /** How many metres a pixel shows, so that the names of the rooms stay readable from afar. */
  px?:number;
  ink?:Ink;
}
const font="'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif",inks=new Map<Tone,Ink>();
const inkOf=(tone:Tone)=>{const known=inks.get(tone);if(known)return known;const ink=inkFor(tone);inks.set(tone,ink);return ink;};
const none:readonly Shown[]=[];

/**
 * A floor as an architect would draw it. The group turns the sheet over itself: place it in a view box
 * of metres with y running down, from -Y to -y.
 */
export function PlanDrawing({floor,detail='full',labels=detail!=='mini',pieces=detail==='full'?floor.pieces:none,tone='paper',below,cars,sizes=false,titles=false,px=0,ink=inkOf(tone)}:DrawingProps){
  return <g transform="scale(1 -1)" fontFamily={font}>
    <Rooms rooms={floor.rooms} ink={ink} detail={detail}/>
    {pieces.some(p=>flat(p.k)&&!small(p))&&<Pieces pieces={pieces} layer="flat" ink={ink} detail={detail} titles={titles}/>}
    <Stairs flights={floor.flights} rise={floor.rise} below={below} ink={ink} detail={detail}/>
    {pieces.length>0&&<Pieces pieces={pieces} layer="standing" ink={ink} detail={detail} titles={titles}/>}
    {cars&&<g opacity={sizes?.45:undefined}>{cars.map(c=><CarMark key={c.id} car={c} ink={ink}/>)}</g>}
    <Walls walls={floor.walls} ink={ink} detail={detail}/>
    <Openings walls={floor.walls} rooms={floor.rooms} ink={ink} detail={detail}/>
    {pieces.some(small)&&<Pieces pieces={pieces} layer="small" ink={ink} detail={detail} titles={titles}/>}
    {labels&&<Labels rooms={floor.rooms} walls={floor.walls} pieces={pieces} flights={floor.flights} wells={below?.flights} sizes={sizes} least={px&&Math.min(.9,1.2**Math.round(Math.log(9.5*px)/Math.log(1.2)))} ink={ink}/>}
  </g>;
}
/** Lights and outlets are drawn on top of everything else. */
const small=(p:Pick<Piece,'k'>)=>mounted(p.k)&&p.k!=='gypsum';

const Pieces=memo(function Pieces({pieces,layer,ink,detail,titles}:{pieces:readonly Shown[];layer:'flat'|'standing'|'small';ink:Ink;detail:Detail;titles:boolean}){
  const list=pieces.filter(p=>layer==='small'?small(p):layer==='flat'?flat(p.k)&&!small(p):!flat(p.k));
  // The largest first, so that a rug on a rug or a lamp behind a sofa stays visible.
  return <>{[...list].sort((a,b)=>b.w*b.d-a.w*a.d).map(p=><Mark key={p.id} piece={p} ink={ink} plain={detail==='mini'} title={titles}/>)}</>;
});
const Mark=memo(PieceMark);

const Rooms=memo(function Rooms({rooms,ink,detail}:{rooms:readonly Room[];ink:Ink;detail:Detail}){
  return <>{rooms.map(r=><Area key={r.id} room={r} ink={ink} detail={detail}/>)}</>;
});
const Area=memo(function Area({room:{poly,use},ink,detail}:{room:Room;ink:Ink;detail:Detail}){
  const lines=detail!=='full'?'':wetUses.includes(use)?tiles(poly,.3):use==='terrace'?tiles(poly,.6,1.2):use==='well'?tiles(poly,.12,0):'';
  return <>
    <path d={trace(poly)} fill={ink.tint(use)} {...outdoorUses.includes(use)||use==='void'?{stroke:ink.soft,...ink.pen(.8)}:{}}/>
    {lines&&<path d={lines} fill="none" stroke={ink.hatch} {...ink.pen(.7)}/>}
    {use==='void'&&<path d={hollow(poly)} fill="none" stroke={ink.soft} {...ink.pen(.9,6,4)}/>}
  </>;
});
/** The parts of a line through an outline, as lengths from its origin. */
function through(poly:readonly Pt[],o:Pt,u:Pt):[number,number][]{
  const cuts:number[]=[];
  poly.forEach((a,i)=>{
    const b=poly[(i+1)%poly.length],p=cross(u,less(a,o)),q=cross(u,less(b,o));
    if(p>0===q>0)return;
    const k=p/(p-q);
    cuts.push(dot(less([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k],o),u));
  });
  cuts.sort((a,b)=>a-b);
  return Array.from({length:cuts.length>>1},(_,i)=>[cuts[2*i],cuts[2*i+1]]);
}
/** Joints of tiles from the corner of a room. Slabs longer than they are deep are laid in bond; `long` 0 draws a grating. */
function tiles(poly:readonly Pt[],deep:number,long=deep){
  const {u,w,d,from}=spanOf(poly),v:Pt=[-u[1],u[0]];
  let out='';
  for(let i=1;i*deep<d-.02;i++)for(const [a,b] of through(poly,go(from,v,i*deep+1e-4),u))out+=trace([go(go(from,v,i*deep),u,a),go(go(from,v,i*deep),u,b)],false);
  if(!long)return out;
  const bond=long>deep;
  for(let row=0;row*deep<(bond?d:deep);row++)for(let k=bond&&row%2?long/2:long;k<w-.02;k+=long){
    const o=go(from,u,k+1e-4);
    for(const [a,b] of through(poly,o,v)){
      const lo=bond?Math.max(a,row*deep):a,hi=bond?Math.min(b,(row+1)*deep):b;
      if(hi-lo>.01)out+=trace([go(go(from,u,k),v,lo),go(go(from,u,k),v,hi)],false);
    }
  }
  return out;
}
/** A cross from corner to corner of an opening in the floor. */
function hollow(poly:readonly Pt[]){
  const {u,w,d,from}=spanOf(poly),v:Pt=[-u[1],u[0]],l=Math.hypot(w,d);
  return ([[from,[u[0]*w+v[0]*d,u[1]*w+v[1]*d]],[go(from,v,d),[u[0]*w-v[0]*d,u[1]*w-v[1]*d]]] as [Pt,Pt][]).flatMap(([o,q])=>{
    const r:Pt=[q[0]/l,q[1]/l],o2=go(o,[-r[1],r[0]],1e-4);
    return through(poly,o2,r).map(([a,b])=>trace([go(o,r,a),go(o,r,b)],false));
  }).join('');
}

/** Below the height at which a plan is cut. */
export const isLow=(w:Wall)=>w.kind==='parapet'||w.kind==='garden'||w.kind==='wall'&&w.h!==undefined&&w.h<1.2;
const solid=(walls:readonly Wall[])=>[...walls.flatMap(w=>solidSpans(w).map(([a,b])=>wallQuad(w,0,a,b))),...cornerFills(walls)].map(p=>trace(p)).join('');
const Walls=memo(function Walls({walls,ink,detail}:{walls:readonly Wall[];ink:Ink;detail:Detail}){
  const low=walls.filter(isLow),high=walls.filter(w=>w.kind==='wall'&&!isLow(w)),glass=walls.filter(w=>w.kind==='glass'),lower=low.length?solid(low):'';
  return <>
    {lower&&<><path d={lower} fill={ink.low} stroke={ink.line} strokeLinejoin="miter" {...ink.pen(1.8)}/><path d={lower} fill={ink.low}/></>}
    {glass.map(w=><Balustrade key={w.id} w={w} ink={ink} plain={detail==='mini'}/>)}
    {/* One path of overlapping pieces: neither corners nor joints show. */}
    <path d={solid(high)} fill={ink.wall} stroke={ink.tone==='overlay'?'none':ink.wall} strokeLinejoin="miter" {...ink.pen(detail==='mini'?1.2:.7)}/>
  </>;
});
function Balustrade({w,ink,plain}:{w:Wall;ink:Ink;plain:boolean}){
  const l=lengthOf(w),u=dirOf(w),n=Math.max(1,Math.round(l/1.2)),half=Math.max(w.t/2,.02),post=Math.min(.05,l/4);
  return <>
    <path d={trace(wallQuad({...w,t:2*half}))} fill={ink.pane} stroke={ink.glass} {...ink.pen(plain?1.2:.9)}/>
    {!plain&&<path d={Array.from({length:n+1},(_,i)=>{const k=post/2+(l-post)*i/n;return trace(wallQuad({a:go(w.a,u,k-post/2),b:go(w.a,u,k+post/2),t:2*half+.02}));}).join('')} fill={ink.glass}/>}
  </>;
}
const Openings=memo(function Openings({walls,rooms,ink,detail}:{walls:readonly Wall[];rooms:readonly Room[];ink:Ink;detail:Detail}){
  return <>{wallPlans({walls:walls.filter(w=>w.openings.length),rooms}).flatMap(p=>p.wall.openings.map(o=>{
    const {left,right}=sidesAt(p,o),inner=[left,right].filter(r=>!outdoor(r)),floor=inner.find(r=>!wetUses.includes(r!.use))??inner[0];
    return <OpeningMark key={o.id} w={p.wall} o={o} ink={ink} out={inner.length===1?outdoor(left)?1:-1:undefined} ground={floor&&ink.tint(floor.use)} plain={detail==='mini'}/>;
  }))}</>;
});
const Stairs=memo(function Stairs({flights,rise,below,ink,detail}:{flights:Floor['flights'];rise:number;below?:Floor;ink:Ink;detail:Detail}){
  const under=below?.flights.filter(f=>f.path.length>1).map(f=>stairOf(f,below.rise))??[];
  return <>
    {under.map(s=><StairDown key={s.id} s={s} ink={ink} plain={detail==='mini'}/>)}
    {flights.map(f=><StairUp key={f.id} flight={f} rise={rise} ink={ink} under={under} plain={detail==='mini'}/>)}
  </>;
});

const Labels=memo(function Labels({rooms,walls,pieces,flights,wells=[],sizes,least,ink}:{rooms:readonly Room[];walls:readonly Wall[];pieces:readonly Shown[];flights:Floor['flights'];wells?:Floor['flights'];sizes:boolean;least:number;ink:Ink}){
  return <g textAnchor="middle" stroke={ink.halo} strokeLinejoin="round" paintOrder="stroke" pointerEvents="none">{rooms.map(r=>{
    const {at,size:s,name,area,sides}=labelFor(r,{pieces,flights,wells,walls},sizes,least),rows=[...name.map(text=>({text,size:s,weight:600,fill:ink.text})),...[area,sides].flatMap(text=>text?[{text,size:s*.8,weight:400,fill:ink.muted}]:[])];
    const high=rows.reduce((sum,q)=>sum+q.size*1.18,0);
    let y=-high/2;
    return <g key={r.id} transform={`translate(${at[0]} ${at[1]}) scale(1 -1)`} strokeWidth={s*.24}>
      {rows.map((q,i)=>{y+=q.size*1.18;return <text key={i} y={Math.round((y-q.size*.3)*1000)/1000} fontSize={Math.round(q.size*1000)/1000} fontWeight={q.weight} fill={q.fill}>{q.text}</text>;})}
    </g>;
  })}</g>;
});

export interface PictureOptions extends Omit<DrawingProps,'floor'|'ink'> {
  /** The light colours as they are, for a file or for print, instead of the theme of the page. */
  print?:boolean;
  /** Metres around the plan. */
  margin?:number;
}
/** A floor as a picture of its own, `size` pixels along its longer side. */
export function planSvg(floor:Floor,size:number,{print=false,margin=.3,tone='paper',detail=size<260?'mini':'full',...rest}:PictureOptions={}):string{
  const b=planBounds(floor),w=b.X-b.x+2*margin,h=b.Y-b.y+2*margin,metre=Math.max(w,h)/size,n=(v:number)=>Math.round(v*1000)/1000;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${n(b.x-margin)} ${n(-b.Y-margin)} ${n(w)} ${n(h)}" width="${Math.round(w/metre)}" height="${Math.round(h/metre)}">${
    markup(<PlanDrawing floor={floor} tone={tone} detail={detail} labels={size>=420&&detail!=='mini'} px={metre} {...rest} ink={inkFor(tone,{print,metre})}/>)}</svg>`;
}
