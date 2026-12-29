import { useId } from 'react';
import type { Opening } from '../../house/model';
import { fromLeft,fromRight,type Aperture,type Face } from './apertures';
import { cm } from './parts';

const wide=272,tall=112;
/** The wall of a room to scale, as one sees it from inside, with the opening at hand and its neighbours. */
export function Elevation({face,opening,others}:{face:Face;/** Undefined where it has been filled in. */opening?:Opening;others:readonly Pick<Aperture,'id'|'opening'>[]}){
  const lines=useId(),{lo,hi,top}=face,k=Math.min((wide-14)/(hi-lo),(tall-24)/top),left=(wide-(hi-lo)*k)/2,ground=tall-17;
  const box=(o:Opening)=>({x:left+fromLeft(face,o)*k,y:ground-(o.sill+o.h)*k,width:o.w*k,height:o.h*k});
  const own=opening&&box(opening),clear=opening?.glass!=='frosted'&&opening?.glass!=='reeded',shown=others.filter(o=>o.opening.at<hi&&o.opening.at+o.opening.w>lo);
  const spans=opening?[[0,fromLeft(face,opening)],[fromLeft(face,opening),opening.w],[fromLeft(face,opening)+opening.w,fromRight(face,opening)]] as const:[];
  return <svg className="elevation" viewBox={`0 0 ${wide} ${tall}`} role="img" aria-label={opening?`The wall from inside: ${cm(opening.w)} by ${cm(opening.h)} cm, ${cm(opening.sill)} cm above the floor, ${cm(fromLeft(face,opening))} cm from the left and ${cm(fromRight(face,opening))} cm from the right`:'The wall from inside. The opening is filled in.'}>
    <defs><pattern id={lines} patternUnits="userSpaceOnUse" width="4" height="8"><path d="M1 0V8" stroke="var(--cp-accent)" strokeOpacity=".5" strokeWidth="1.2"/></pattern></defs>
    <rect x={left} y={ground-top*k} width={(hi-lo)*k} height={top*k} className="wallFace"/>
    <path d={`M3 ${ground-top*k}H${wide-3}M3 ${ground}H${wide-3}`} className="wallEdge"/>
    {shown.map(o=><rect key={o.id} {...box(o.opening)} className="otherPane"/>)}
    {own&&<>
      <rect {...own} className="ownPane" fill={opening.glass==='reeded'?`url(#${lines})`:opening.glass==='frosted'?'var(--cp-border)':'var(--cp-surface)'}/>
      {clear&&own.width>18&&own.height>14&&<path d={`M${own.x+own.width*.3-4} ${own.y+own.height/2+4}l8 -8m-3 10l6 -6`} className="shine"/>}
      <g className="chain">{spans.map(([from,l],i)=>l>.01&&<g key={i}><path d={`M${left+from*k} ${ground+4}v5m0 -2.500h${l*k}m0 -2.500v5`}/>{l*k>20&&<text x={left+(from+l/2)*k} y={ground+15}>{cm(l)}</text>}</g>)}</g>
    </>}
  </svg>;
}
