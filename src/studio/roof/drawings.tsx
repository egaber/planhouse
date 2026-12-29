import { useId } from 'react';
import type { Pt,RoofKind } from '../../house/model';
import { boundsOf,offsetPolygon } from '../../house/geometry';
import type { Elevation,Part,ridgeWays } from './elevation';

const metres=(m:number)=>`${m.toFixed(2)} m`,mix=(part:number,colour:string)=>`color-mix(in srgb,${colour} ${part}%,var(--cp-surface))`;
const tone:Record<Exclude<Part,'wall'|'ridge'|'valley'|'rail'>,string>={cap:mix(26,'var(--cp-text)'),glass:mix(52,'#7fb4c9'),door:mix(58,'var(--cp-accent)'),roof:mix(44,'var(--cp-accent)'),verge:mix(72,'var(--cp-accent)')};
/** A side of the house to scale, with the heights of its eaves and its ridge above the ground. */
export function ElevationDrawing({e,title}:{e:Elevation;title:string}){
  const id=useId().replace(/:/g,''),width=326,wide=e.to-e.from;
  // Metres for one pixel of a sheet that is as wide as the panel. A tall house is drawn smaller.
  const k=Math.max(wide/(width-74),e.top/176),W=width*k,H=e.top+30*k,x0=(e.from+e.to-W)/2,font=11.5*k,near=e.faces.at(-1)?.depth??0,far=e.faces[0]?.depth??0;
  const path=(rings:readonly (readonly Pt[])[],open=false)=>rings.map(p=>`M${p.map(([x,z])=>`${x.toFixed(3)} ${(-z).toFixed(3)}`).join('L')}${open?'':'z'}`).join('');
  const measure=(x:number,top:number)=>top>30*k&&<g>
    <path d={`M${x} 0V${-top}M${x-4*k} 0h${8*k}M${x-4*k} ${-top}h${8*k}`} stroke="var(--cp-text-muted)" strokeWidth={k} fill="none"/>
    <text transform={`translate(${x+(x<e.from?-5:13)*k} ${-top/2}) rotate(-90)`} textAnchor="middle" fontSize={font} fontWeight="600" fill="var(--cp-text)">{metres(top)}</text>
  </g>;
  return <svg className="toolDrawing" viewBox={`${x0} ${-H+16*k} ${W} ${H}`} role="img" aria-label={`${title}, to scale. ${e.eaves===undefined?'Top of the roof':`Eaves ${metres(e.eaves)}, ridge`} ${metres(e.top)} above the ground.`}>
    <defs><pattern id={`${id}-tiles`} width="1" height={5*k} patternUnits="userSpaceOnUse"><path d={`M0 ${2.5*k}H1`} stroke="var(--cp-accent)" strokeWidth={.8*k} opacity=".5"/></pattern></defs>
    <g strokeLinejoin="round" strokeWidth={.8*k}>{e.faces.map((f,i)=>{
      const d=path(f.rings,f.part==='ridge'||f.part==='valley');
      if(f.part==='ridge'||f.part==='valley')return <path key={i} d={d} fill="none" stroke={mix(f.part==='ridge'?88:60,'var(--cp-accent)')} strokeWidth={(f.part==='ridge'?2.4:1.2)*k} strokeLinecap="round"/>;
      if(f.part==='rail')return <path key={i} d={d} fill="var(--cp-surface)" fillOpacity=".35" stroke="var(--cp-text-muted)"/>;
      const fill=f.part==='wall'?mix(8+Math.round(9*(f.depth-near)/Math.max(.01,far-near)),'var(--cp-text)'):tone[f.part];
      return <g key={i}><path d={d} fillRule="evenodd" fill={fill} stroke="var(--cp-text-muted)" strokeOpacity={f.part==='wall'?.55:.8}/>{f.part==='roof'&&<path d={d} fillRule="evenodd" fill={`url(#${id}-tiles)`}/>}</g>;
    })}</g>
    <path d={`M${x0} 0H${x0+W}`} stroke="var(--cp-success,var(--cp-text-muted))" strokeWidth={2*k}/>
    {measure(e.to+14*k,e.top)}{e.eaves!==undefined&&measure(e.from-14*k,e.eaves)}
  </svg>;
}
/** The roof from above: its outline, with the ridge and the lines where its slopes meet. */
export function RidgeSketch({rings,lines}:Pick<ReturnType<typeof ridgeWays>[number],'rings'|'lines'>){
  if(!rings.length)return null;
  const edges=rings.map(p=>offsetPolygon(p,.3)),b=boundsOf(edges.flat()),k=Math.max((b.X-b.x)/50,(b.Y-b.y)/34),mx=(b.x+b.X)/2,my=(b.y+b.Y)/2,line=(p:readonly Pt[])=>p.map(([x,y])=>`${x} ${-y}`).join('L');
  return <svg viewBox={`${mx-27*k} ${-my-19*k} ${54*k} ${38*k}`} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
    <path d={edges.map(p=>`M${line(p)}z`).join('')} fillRule="evenodd" fill="color-mix(in srgb,var(--cp-accent) 20%,transparent)" stroke="currentColor" strokeWidth={1.2*k}/>
    {lines.map((c,i)=><path key={i} d={`M${line([c.a,c.b])}`} stroke={c.kind==='ridge'?'var(--cp-accent)':'currentColor'} strokeWidth={(c.kind==='ridge'?3:1)*k} opacity={c.kind==='ridge'?1:.6}/>)}
  </svg>;
}
const shapes:Record<RoofKind,string>={flat:'M7 25V9h32v16M5 9h36M7 12h32',gable:'M9 25V14M37 25V14M4 16 23 4l19 12M9 25h28',hip:'M9 25V15M37 25V15M4 15 14 5h18l10 10zM9 25h28'};
export const KindSketch=({kind}:{kind:RoofKind})=><svg viewBox="0 0 46 28" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={shapes[kind]}/></svg>;
