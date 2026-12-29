import type { ReactNode } from 'react';
import type { Opening,Wall } from '../house/model';
import { unit } from '../house/geometry';
import { slideOf } from '../house/nav';
import { bar,trace,type Ink } from './ink';

interface Props {
  w:Wall;
  o:Opening;
  ink:Ink;
  /** Side that faces the open air: 1 is left of the wall. */
  out?:1|-1;
  /** Colour of the floor that runs through a doorway. */
  ground?:string;
  plain?:boolean;
}
const across=(a:number,b:number,v:number)=>trace([[a,v],[b,v]],false);

/** An opening in the wall's own metres: x along it from its start, y to its left. */
export function OpeningMark({w,o,ink,out,ground=ink.floor,plain=false}:Props){
  const [c,s]=unit(w.a,w.b),h=w.t/2,a=o.at,b=o.at+o.w,side=o.side??(out?-out:1);
  const faces=(stroke:string,width:number,...dash:number[])=><path d={across(a,b,h)+across(a,b,-h)} fill="none" stroke={stroke} {...ink.pen(width,...dash)}/>;
  return <g transform={`matrix(${c} ${s} ${-s} ${c} ${w.a[0]} ${w.a[1]})`}>
    <path d={bar(a,-h,b,h)} fill={o.kind==='window'&&o.sill>.05?ink.floor:ground}/>
    {o.kind==='window'?<Glass {...{w,o,ink,plain}} faces={faces}/>:o.kind==='opening'?faces(ink.line,.9,4,3):o.kind==='sliding'?<Slider {...{w,o,ink,plain}} inner={out?-out:1} faces={faces}/>:<>
      {out||o.kind==='entrance'?faces(ink.soft,.8):null}
      {!plain&&<path d={bar(a,-h,a+.025,h)+bar(b-.025,-h,b,h)} fill={ink.floor} stroke={ink.line} {...ink.pen(.8)}/>}
      <Leaves {...{w,o,ink}} side={side} glazed={o.kind!=='entrance'&&(!!o.glass||!!out)}/>
      {o.kind==='entrance'&&!plain&&<path d={trace([[(a+b)/2-.16,(out??-side)*(h+.37)],[(a+b)/2+.16,(out??-side)*(h+.37)],[(a+b)/2,(out??-side)*(h+.1)]])} fill={ink.accent}/>}
    </>}
  </g>;
}
type Part=Pick<Props,'w'|'o'|'ink'>&{plain?:boolean;faces:(stroke:string,width:number,...dash:number[])=>ReactNode};

function Glass({w,o,ink,plain,faces}:Part){
  const a=o.at,b=o.at+o.w,h=w.t/2,f=Math.min(h,.04),n=Math.max(1,Math.round(o.w/1.35)),high=o.sill>1.4;
  if(plain)return <>{faces(ink.wall,.9)}<path d={across(a,b,0)} stroke={ink.glass} {...ink.pen(1)}/></>;
  return <>
    {faces(o.sill>.05?ink.wall:ink.soft,o.sill>.05?1:.8,...high?[5,3]:[])}
    <path d={bar(a+.04,-.014,b-.04,.014)} fill={ink.pane} stroke={ink.glass} {...ink.pen(.9)}/>
    <path d={bar(a,-f,a+.045,f)+bar(b-.045,-f,b,f)+Array.from({length:n-1},(_,i)=>{const u=a+o.w*(i+1)/n;return bar(u-.02,-f*.8,u+.02,f*.8);}).join('')} fill={ink.door} stroke={ink.door} {...ink.pen(.6)}/>
  </>;
}
/** Panes on two tracks: the one that moves runs on the room's side. */
function Slider({w,o,ink,plain,inner,faces}:Part&{inner:number}){
  const {lo,hi,leaf,right}=slideOf(o),a=o.at,b=o.at+o.w,v=inner*.027,n=Math.round(o.w/leaf)-1,start=right?a:hi,h=w.t/2,from=(lo+hi)/2,way=right?-1:1;
  const tip=from+way*Math.min(.42,leaf*.45),y=inner*(h+.13);
  return <>
    {faces(ink.soft,.8)}
    <path d={Array.from({length:n},(_,i)=>bar(start+i*leaf+(i||!right?0:.02),-v-.017,start+(i+1)*leaf,-v+.017)).join('')} fill={ink.pane} stroke={ink.glass} {...ink.pen(.9)}/>
    <path d={bar(lo-(right?.05:0),v-.017,hi+(right?0:.05),v+.017)} fill={ink.pane} stroke={ink.glass} {...ink.pen(1.3)}/>
    {!plain&&<><path d={bar(a,-Math.min(h,.06),a+.04,Math.min(h,.06))+bar(b-.04,-Math.min(h,.06),b,Math.min(h,.06))} fill={ink.door} stroke={ink.door} {...ink.pen(.6)}/>
      <path d={trace([[from-way*.2,y],[tip,y]],false)+trace([[tip-way*.08,y+.05],[tip,y],[tip-way*.08,y-.05]],false)} fill="none" stroke={ink.line} strokeLinecap="round" strokeLinejoin="round" {...ink.pen(.9)}/></>}
  </>;
}
/** Leaves stand open at a right angle, with the arc they sweep. */
function Leaves({w,o,ink,side,glazed}:Pick<Props,'w'|'o'|'ink'>&{side:number;glazed:boolean}){
  const h=w.t/2,a=o.at+.025,b=o.at+o.w-.025,thick=o.kind==='entrance'?.06:.04,last=o.hinge==='b';
  const half=o.kind==='entrance'&&o.leaf?.half&&o.leaf.half/100<o.w-.5?o.leaf.half/100:0;
  const leaves:{at:number;way:1|-1;r:number}[]=o.kind==='double'?[{at:a,way:1,r:(b-a)/2},{at:b,way:-1,r:(b-a)/2}]:[{at:last?b:a,way:last?-1:1,r:b-a-half}];
  return <>
    {half>0&&<path d={last?bar(a,side*h-side*thick,a+half,side*h):bar(b-half,side*h-side*thick,b,side*h)} fill={ink.floor} stroke={ink.door} {...ink.pen(1)}/>}
    {leaves.map(({at,way,r},i)=><g key={i}>
      <path d={`M${at+way*r} ${side*h}A${r} ${r} 0 0 ${way*side>0?1:0} ${at} ${side*(h+r)}`} fill="none" stroke={ink.line} {...ink.pen(.8)}/>
      <path d={bar(at,side*h,at+way*thick,side*(h+r))} fill={glazed?ink.pane:o.kind==='entrance'?ink.door:ink.floor} stroke={glazed?ink.glass:ink.door} {...ink.pen(1)}/>
    </g>)}
  </>;
}
