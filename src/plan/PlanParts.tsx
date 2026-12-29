import { Focus,Minus,Plus } from 'lucide-react';
import type { Pt } from '../house/model';
import { dist,mid,unit } from '../house/geometry';
import { trace,type Ink } from './ink';
import { go } from './joints';
import { metres } from './labels';
import type { Underlay } from './sheet';
import type { Viewing } from './useView';

/** The original drawing in its place under the floor, in a view box with y running down. */
export function SheetPicture({sheet,url,opacity=1}:{sheet:Underlay;url:string;opacity?:number}){
  return <image href={url} width={sheet.width*sheet.scale} height={sheet.height*sheet.scale} opacity={opacity} preserveAspectRatio="none"
    transform={`translate(${sheet.x} ${-sheet.y}) rotate(${-(sheet.a??0)})`} style={{pointerEvents:'none'}}/>;
}
export function ZoomButtons({view,fit}:{view:Viewing;fit:()=>void}){
  return <div className="pv-zoom" role="group" aria-label="Zoom">
    <button type="button" aria-label="Zoom in" title="Zoom in (+)" onClick={()=>view.zoom(1.5,undefined,true)}><Plus/></button>
    <button type="button" aria-label="Show everything" title="Show everything (0)" onClick={fit}><Focus/></button>
    <button type="button" aria-label="Zoom out" title="Zoom out (-)" onClick={()=>view.zoom(1/1.5,undefined,true)}><Minus/></button>
  </div>;
}
/** A ruler of a round length for the zoom at hand. */
export function ScaleBar({k}:{k:number}){
  const m=[.1,.2,.5,1,2,5,10,20,50].find(v=>v*k>=64)??50;
  return <div className="pv-scale" aria-hidden="true"><i style={{width:m*k}}/><span>{m<1?`${m*100} cm`:`${m} m`}</span></div>;
}
/** `bearing` is the direction of the top of the sheet, in degrees clockwise from north. */
export function North({bearing}:{bearing:number}){
  return <div className="pv-north" role="img" aria-label={`North is ${Math.round(((360-bearing)%360+360)%360)} degrees clockwise from the top of the sheet`}>
    <svg viewBox="-14 -14 28 28"><g transform={`rotate(${-bearing})`}><circle r="8.6"/><path d="M0 -8.6L2.9 4.6L0 2.9L-2.9 4.6Z"/><text y="-9.8" textAnchor="middle">N</text></g></svg>
  </div>;
}
/** A tape between two points, with its length on a tag. */
export function Tape({a,b,px,ink}:{a:Pt;b:Pt;px:number;ink:Ink}){
  const l=dist(a,b),[x,y]=mid(a,b),u=unit(a,b),n:Pt=[-u[1]*5*px,u[0]*5*px],text=`${metres(l)} m`,w=(text.length*7+14)*px;
  return <g pointerEvents="none">
    <path d={trace([a,b],false)+[a,b].map(p=>trace([go(p,n),go(p,n,-1)],false)).join('')} fill="none" stroke={ink.accent} strokeLinecap="round" {...ink.pen(2)}/>
    {l>w*.6&&<g transform={`translate(${x} ${y}) scale(1 -1)`}><rect x={-w/2} y={-11*px} width={w} height={22*px} rx={11*px} fill={ink.accent}/>
      <text y={4.4*px} fontSize={12.5*px} fontWeight="650" textAnchor="middle" fill="var(--cp-accent-fg)">{text}</text></g>}
  </g>;
}
/** Where the visitor stands, and where they look. `yaw` is in radians, anticlockwise from the top of the sheet. */
export function Visitor({at:{x,y,yaw},px,ink}:{at:{x:number;y:number;yaw:number};px:number;ink:Ink}){
  const s=Math.max(px*9,.12);
  return <g transform={`translate(${x} ${y}) rotate(${yaw*180/Math.PI})`} pointerEvents="none">
    <path d={`M0 0L${-s*2.5} ${s*5.4}Q0 ${s*6.7} ${s*2.5} ${s*5.4}Z`} fill={ink.accent} fillOpacity=".17" stroke={ink.accent} strokeOpacity=".6" {...ink.pen(1)}/>
    <circle r={s} fill={ink.accent} stroke={ink.halo} {...ink.pen(2.5)}/><path d={`M0 ${s*.55}L${-s*.42} ${-s*.3}L0 ${-s*.08}L${s*.42} ${-s*.3}Z`} fill="var(--cp-accent-fg)"/>
  </g>;
}
/** The snapped point under the pointer. */
export function Target({at,on,px,ink}:{at:Pt;on?:string;px:number;ink:Ink}){
  const s=5.5*px,[x,y]=at;
  return <g transform={`translate(${x} ${y})`} fill="none" stroke={ink.accent} pointerEvents="none">
    {on==='corner'||on==='end'?<rect x={-s} y={-s} width={2*s} height={2*s} fill={ink.halo} {...ink.pen(1.8)}/>:on==='middle'?<path d={trace([[-s,-s*.8],[s,-s*.8],[0,s]])} fill={ink.halo} {...ink.pen(1.8)}/>:
      on?<circle r={s} fill={ink.halo} {...ink.pen(1.8)}/>:<path d={trace([[-s*1.4,0],[s*1.4,0]],false)+trace([[0,-s*1.4],[0,s*1.4]],false)} {...ink.pen(1.3)}/>}
  </g>;
}
