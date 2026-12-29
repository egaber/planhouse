import { useMemo,useRef,type PointerEvent } from 'react';
import type { House,Pt } from '../../house/model';
import { boundsOf } from '../../house/geometry';
import { levelPlans } from '../../house/shell';
import type { Place,SunPosition } from '../../kit/solar';
import { windOf } from '../furniture/apertures';
import { ringsOf } from '../roof/elevation';
import { pathOf,shadowOf } from './day';

const ring=45,wrap=(v:number)=>((Math.round(v)%360)+360)%360;
/** The plan inside a compass, with the way of the sun on this day and the shadow of the house. Drag the ring to turn north. */
export function SunDial({house,sun,place,turn}:{house:House;sun:SunPosition;place:Place;turn(bearing:number):void}){
  const dial=useRef<SVGSVGElement>(null),held=useRef<{id:number;from:number;bearing:number}|null>(null),{bearing}=house.site;
  const floors=useMemo(()=>levelPlans(house).slice(house.ground).map(p=>({rings:ringsOf(p.lid),top:p.z+p.floor.rise})),[house.floors,house.ground]);
  const path=useMemo(()=>pathOf(sun.date,place),[sun.date,place]),all=floors.flatMap(f=>f.rings.flat()),b=all.length?boundsOf(all):undefined,k=b?33/Math.max(6,Math.hypot(b.X-b.x,b.Y-b.y)):1;
  const on=(azimuth:number,r=ring):Pt=>{const a=(azimuth-bearing)*Math.PI/180;return [r*Math.sin(a),-r*Math.cos(a)];},at=(p:Pt)=>p.map(v=>v.toFixed(2)).join(' ');
  const draw=(p:readonly Pt[])=>`M${p.map(([x,y])=>at([(x-(b!.x+b!.X)/2)*k,((b!.y+b!.Y)/2-y)*k])).join('L')}z`;
  const shadow=floors.flatMap(f=>f.rings.flatMap(p=>shadowOf(p,f.top,{...sun,bearing},60/k))).map(draw).join(''),up=sun.elevation>0,spot=on(sun.azimuth);
  const angle=(e:PointerEvent)=>{const r=dial.current!.getBoundingClientRect();return Math.atan2(e.clientX-r.left-r.width/2,r.top+r.height/2-e.clientY)*180/Math.PI;};
  return <svg ref={dial} className="sunDial" viewBox="-64 -64 128 128" fill="none" role="slider" tabIndex={0} aria-label="Direction of north" aria-valuemin={0} aria-valuemax={359} aria-valuenow={wrap(bearing)} aria-valuetext={`The top of the plan looks ${windOf([0,1],bearing)}`}
    onKeyDown={e=>{const by=e.key==='ArrowLeft'||e.key==='ArrowDown'?1:e.key==='ArrowRight'||e.key==='ArrowUp'?-1:0;if(by){e.preventDefault();e.stopPropagation();turn(wrap(bearing+by*(e.shiftKey?15:1)));}}}
    onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);held.current={id:e.pointerId,from:angle(e),bearing};}}
    onPointerMove={e=>{const q=held.current;if(q?.id===e.pointerId){const v=wrap(q.bearing-(angle(e)-q.from));if(v!==wrap(bearing))turn(v);}}}
    onPointerUp={()=>{held.current=null;}} onPointerCancel={()=>{held.current=null;}}>
    <clipPath id="sun-dial"><circle r={ring-4}/></clipPath>
    <circle r={ring-4} fill="var(--cp-surface-soft)"/>
    <g clipPath="url(#sun-dial)">{up&&<path d={shadow} fill="var(--cp-text)" opacity=".2"/>}
      {floors.map((f,i)=><path key={i} d={f.rings.map(draw).join('')} fill="var(--cp-surface)" stroke="var(--cp-text-muted)" strokeWidth="1.1" strokeLinejoin="round"/>)}</g>
    <circle r={ring} stroke="var(--cp-border-strong)"/>
    {path.length>1&&<path d={`M${path.map(a=>at(on(a))).join('L')}`} stroke="var(--cp-warning)" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" opacity=".55"/>}
    {['N','E','S','W'].map((t,i)=>{const [x,y]=on(i*90,57);return <text key={t} x={x} y={y} dy=".36em" textAnchor="middle" className={i?undefined:'sunNorth'}>{t}</text>;})}
    {up&&<><path d={`M${at(on(sun.azimuth,ring-9))}L${at(on(sun.azimuth,22))}`} stroke="var(--cp-accent)" strokeWidth="1.4" strokeDasharray="3 3"/>
      <circle cx={spot[0]} cy={spot[1]} r="6" fill="var(--cp-warning)" stroke="var(--cp-surface)" strokeWidth="2"/></>}
  </svg>;
}
