import { useRef } from 'react';
import type { House } from '../../house/model';
import { benchAt,unitFor,type BenchPlace,type Wardrobe } from './wardrobe';

const cm=(m:number)=>Math.round(m*1000)/10;
const said:Record<BenchPlace,string>={door:'By the door',after:'60 cm further in',far:'At the far end'};
/**
 * The wardrobe from above, the way somebody sees it who stands before it: the wall at the top. The bench
 * can be dragged along it, tapped into place or moved with the arrow keys.
 */
export function WardrobeSketch({house,wardrobe:w,places,move}:{house:House;wardrobe:Wardrobe;places:readonly BenchPlace[];move:(place:BenchPlace)=>void}){
  const {design}=house,now=benchAt(w,design),half=w.piece.w/2,left=w.near==='left',long=cm(w.piece.w);
  const units=new Map(places.map(p=>[p,unitFor(house,w,design,p)])),u=units.get(now)??unitFor(house,w,design),x=(v:number)=>cm(half+v),deep=cm(u.depth),low=Math.max(60,deep);
  // From the door inwards.
  const order=[...places].sort((a,b)=>(units.get(a)!.seat-units.get(b)!.seat)*(left?1:-1)),step=order.indexOf(now);
  const drag=useRef<{id:number;x:number;start:number}|null>(null);
  const go=(p:BenchPlace|undefined)=>{if(p&&p!==now)move(p);};
  const nearest=(at:number)=>order.reduce((best,p)=>Math.abs(x(units.get(p)!.seat)-at)<Math.abs(x(units.get(best)!.seat)-at)?p:best);
  const seat=x(u.x+u.bench.seat.x),wide=cm(u.bench.opening),font=(long+6)/24;
  return <svg className="entrySketch" viewBox={`-3 -4 ${long+6} ${low+font*1.6+8}`} role="slider" tabIndex={0} aria-label="Move the bench along the wardrobe"
    aria-valuemin={0} aria-valuemax={order.length-1} aria-valuenow={step} aria-valuetext={said[now]}
    onKeyDown={e=>{
      const right=e.key==='ArrowRight'||e.key==='ArrowUp',back=e.key==='ArrowLeft'||e.key==='ArrowDown';
      if(right||back)go(order[step+(right===left?1:-1)]);
      else if(e.key==='Home')go(order[0]);
      else if(e.key==='End')go(order.at(-1));
      else return;
      e.preventDefault();e.stopPropagation();
    }}
    onPointerDown={e=>{
      if(e.button!==0||!e.isPrimary)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      drag.current={id:e.pointerId,x:e.clientX,start:x(u.seat)};
    }}
    onPointerMove={e=>{
      const from=drag.current;
      if(from&&from.id===e.pointerId&&Math.abs(e.clientX-from.x)>4)go(nearest(from.start+(e.clientX-from.x)/e.currentTarget.getScreenCTM()!.a));
    }}
    onPointerUp={e=>{
      const from=drag.current;
      drag.current=null;
      if(!from||from.id!==e.pointerId||Math.abs(e.clientX-from.x)>4)return;
      const {a,e:origin}=e.currentTarget.getScreenCTM()!;
      go(nearest((e.clientX-origin)/a));
    }}
    onLostPointerCapture={()=>{drag.current=null;}}>
    <title>Drag the bench, or tap where it should stand</title>
    <path d={`M0 0V${low}H${long}V0`} fill="none" stroke="var(--cp-border-strong)" strokeDasharray="6 5" strokeWidth="1.5"/>
    {u.bench.towers.map(({r,doors})=><g key={r.x} fill="var(--cp-surface-soft)" stroke="var(--cp-text-muted)" strokeWidth="1.5">
      <rect x={x(u.x+r.x)} width={cm(r.X-r.x)} height={deep}/>
      {Array.from({length:doors-1},(_,i)=>{const v=x(u.x+r.x+(i+1)*(r.X-r.x)/doors);return <path key={i} stroke="var(--cp-border-strong)" d={`M${v} 0V${deep}`}/>;})}
    </g>)}
    {u.oak&&<g fill="var(--cp-highlight)" stroke="var(--cp-accent)" strokeWidth="1.5">
      <rect x={x(u.oak.x-u.oak.w/2)} width={cm(u.oak.w)} height={deep}/><path d={`M${x(u.oak.x)} 0V${deep}M${x(u.oak.x-u.oak.w/2)} ${deep/2}h${cm(u.oak.w)}`}/>
    </g>}
    <rect x={seat} width={wide} height={deep} rx="4" fill="var(--cp-accent)"/>
    <text x={seat+wide/2} y={deep/2+font*.36} fontSize={font} fontWeight="600" textAnchor="middle" fill="var(--cp-accent-fg)">Bench</text>
    <path d={`M0 0H${long}`} stroke="var(--cp-text)" strokeWidth="3"/>
    <g fill="var(--cp-text-muted)" fontSize={font*.92}>
      <text x={left?0:long} y={low+font*1.3} textAnchor={left?'start':'end'}>Front door</text>
      {order.length>1&&<text x={left?long:0} y={low+font*1.3} textAnchor={left?'end':'start'} fill="var(--cp-accent)">Drag the bench</text>}
    </g>
  </svg>;
}
