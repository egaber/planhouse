import type { Leaf } from '../../house/model';
import { doorHex,woodFinishes } from '../../kit/frontDoor';
import type { DoorSize,Turn } from './doors';

const line=(...points:(readonly [number,number])[])=>points.map(([x,y],i)=>`${i?'L':'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('');
const box=(x:number,y:number,w:number,h:number)=>`M${x.toFixed(1)} ${y.toFixed(1)}h${w.toFixed(1)}v${h.toFixed(1)}h${(-w).toFixed(1)}z`;
const brass='#a98242',steel='#a9adae',iron='#202224';

/** One leaf from outside, in centimetres from its lower left corner upwards. `latch` is the side of the handle. */
function LeafFace({x,w,h,leaf,latch,bolted}:{x:number;w:number;h:number;leaf:Leaf;latch:1|-1;bolted?:boolean}){
  const hex=doorHex(leaf.color),dark=`color-mix(in srgb,${hex} 62%,#000)`,light=`color-mix(in srgb,${hex} 84%,#fff)`,wood=(woodFinishes as readonly string[]).includes(leaf.color);
  const at=(u:number,z:number,W:number,H:number)=>box(x+u,-(z+H),W,H),edge=(u:number)=>latch===1?x+w-u:x+u,glass='color-mix(in srgb,#b9d2da 72%,var(--cp-surface))';
  const grain=wood?Array.from({length:Math.max(2,Math.round(w/9))},(_,i)=>{const u=(i+.5)*w/Math.round(Math.max(2,w/9));return line([x+u,-2],[x+u+((i*7)%3-1)*.8,-h+3]);}).join(''):'';
  const field=(m:number)=>w-2*m;
  return <g strokeLinejoin="round">
    <path d={at(0,0,w,h)} fill={hex} stroke={dark} strokeWidth=".8"/>
    {grain&&<path d={grain} stroke={dark} strokeWidth=".5" opacity=".45" fill="none"/>}
    {leaf.style==='paneled'&&<><path d={at(9.6,13.5,field(9.6),57)+at(9.6,80.5,field(9.6),h-92)} fill="none" stroke={dark} strokeWidth="2.2"/><path d={at(12.4,16.3,field(12.4),51.4)+at(12.4,83.3,field(12.4),h-97.6)} fill="none" stroke={light} strokeWidth=".7"/></>}
    {leaf.style==='modern'&&<path d={[1,2,3,4].map(k=>line([x+.6,-h*k/5],[x+w-.6,-h*k/5])).join('')} stroke={steel} strokeWidth="1.2"/>}
    {leaf.style==='rustic'&&(()=>{
      const s=Math.min(11.5,w*.22),n=Math.max(1,Math.round(field(s)/11.5)),rows=Math.max(2,Math.min(4,Math.round((h-111.5)/54)));
      return <><path d={at(s,23.5,field(s),62.5)} fill="none" stroke={dark}/><path d={Array.from({length:n-1},(_,i)=>line([x+s+field(s)*(i+1)/n,-23.5],[x+s+field(s)*(i+1)/n,-86])).join('')} stroke={dark} strokeWidth=".7"/>
        <path d={at(s,100,field(s),h-111.5)} fill={glass} stroke={dark}/>
        <path d={(w>69?line([x+w/2,-100],[x+w/2,-h+11.5]):'')+Array.from({length:rows-1},(_,i)=>{const z=100+(h-111.5)*(i+1)/rows;return line([x+s,-z],[x+w-s,-z]);}).join('')} stroke={hex} strokeWidth="3"/>
        {!bolted&&<path d={[13,93,h-6].map(z=>line([latch===1?x:x+w,-z],[latch===1?x+w*.6:x+w*.4,-z])).join('')} stroke={iron} strokeWidth="2.4" strokeLinecap="round"/>}</>;
    })()}
    {leaf.style==='glazed'&&(()=>{
      const s=Math.min(7.5,w*.18),rows=Math.max(1,Math.round((h-112.5)/48));
      return <><path d={at(s,26,field(s),71)+at(s,105,field(s),h-112.5)} fill={glass} stroke={dark}/>
        <path d={(w>61?line([x+w/2,-26],[x+w/2,-97])+line([x+w/2,-105],[x+w/2,-h+7.5]):'')+Array.from({length:rows-1},(_,i)=>{const z=105+(h-112.5)*(i+1)/rows;return line([x+s,-z],[x+w-s,-z]);}).join('')} stroke={hex} strokeWidth="2.2"/></>;
    })()}
    {!bolted&&(leaf.style==='paneled'?<path d={line([edge(12.6),-53],[edge(12.6),-174])} stroke={brass} strokeWidth="3" strokeLinecap="round"/>:
      leaf.style==='modern'?<path d={line([edge(13),-40],[edge(13),-Math.min(h-30,200)])} stroke={steel} strokeWidth="2.8"/>:
      leaf.style==='rustic'?<path d={line([edge(8),-92],[edge(8),-119])} stroke={iron} strokeWidth="2.8" strokeLinecap="round"/>:
      <path d={line([edge(4),-101],[edge(15),-101])} stroke={brass} strokeWidth="2.4" strokeLinecap="round"/>)}
  </g>;
}

/** The door to scale: from outside on the left, and from above with the way it opens on the right. */
export function DoorDrawing({size:{width,half,height},leaf,turn}:{size:DoorSize;leaf:Leaf;turn:Turn}){
  const W=width+half,left=turn.hinge==='left',jamb=4.5,main=width-(half?jamb+.3:2*jamb),side=half?half-jamb-.3:0,x=left?jamb:W-jamb-main,latch:1|-1=left?1:-1,h=height-5.2;
  const px=W+78,wall=22,r=main,way=turn.opens==='in'?-1:1,base=-height/2+(turn.opens==='in'?r/2:-r/2),face=base+way*wall/2,hinge=px+(left?jamb:W-jamb),tip=face+way*r;
  // Letters of eleven pixels in a drawing of 336 by 172, whatever the size of the door.
  const font=11*Math.max((px+W+70)/336,(height+42)/172),high=Math.max(height,height/2+r/2+wall+font),view={x:-font*1.1-15,y:-high-6,w:px+W+font*1.1+43,h:high+font*1.25+20};
  const said=`${half?`A leaf of ${width} and a bolted half leaf of ${half}`:`One leaf in an opening ${W}`} by ${height} centimetres, hinged on the ${turn.hinge}, opening ${turn.opens==='in'?'inwards':'outwards'}`;
  return <svg className="doorDrawing" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} role="img" aria-label={said}>
    <path d={line([view.x+4,0],[W+22,0])} stroke="var(--cp-border-strong)" strokeWidth="1.2"/>
    <path d={box(0,-height,W,height)} fill={iron}/>
    <LeafFace x={x} w={main} h={h} leaf={leaf} latch={latch}/>
    {half>0&&<LeafFace x={left?W-jamb-side:jamb} w={side} h={h} leaf={leaf} latch={latch===1?-1:1} bolted/>}
    <g stroke="var(--cp-text-muted)" strokeWidth=".9"><path d={line([0,8],[W,8])+line([0,4],[0,12])+line([W,4],[W,12])+line([-9,0],[-9,-height])+line([-13,0],[-5,0])+line([-13,-height],[-5,-height])}/></g>
    <g fontSize={font} fill="var(--cp-text)" textAnchor="middle" fontWeight="600"><text x={W/2} y={12+font}>{W}</text><text transform={`translate(${-13} ${-height/2}) rotate(-90)`}>{height}</text></g>
    <g>
      <path d={box(px-26,base-wall/2,26,wall)+box(px+W,base-wall/2,26,wall)} fill="var(--cp-text-muted)"/>
      {half>0&&<path d={line([left?px+W-jamb:px+jamb,face-way*3.4],[left?px+W-half:px+half,face-way*3.4])} stroke="var(--cp-text)" strokeWidth="5"/>}
      <path d={`M${hinge+latch*r} ${face}A${r} ${r} 0 0 ${(latch*way>0)?1:0} ${hinge} ${tip}`} fill="none" stroke="var(--cp-accent)" strokeWidth="1.2" strokeDasharray="5 4"/>
      <path d={line([hinge,face],[hinge,tip])} stroke="var(--cp-accent)" strokeWidth="5"/>
      <g fontSize={font} fill="var(--cp-text-muted)" textAnchor="middle"><text x={px+W/2} y={Math.max(base+wall/2,turn.opens==='out'?tip:-Infinity)+font+2}>Outside</text><text x={px+W/2} y={Math.min(base-wall/2,turn.opens==='in'?tip:Infinity)-6}>Inside</text></g>
    </g>
  </svg>;
}
