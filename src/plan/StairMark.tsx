import type { Flight,Pt } from '../house/model';
import { dist,inside,mid,unit } from '../house/geometry';
import { loops,layAreas,outline } from '../house/regions';
import { stairOf,type Stair } from '../house/stairs';
import { go } from './joints';
import { ring,trace,type Ink } from './ink';

/** A plan is a section at this height: steps above it are dashed. */
const section=1.25;
const middle=(p:readonly Pt[]):Pt=>[p.reduce((s,q)=>s+q[0],0)/p.length,p.reduce((s,q)=>s+q[1],0)/p.length];

/** The line one walks, with rounded corners. */
function way(path:readonly Pt[],radius=.22){
  if(path.length>4)return trace(path,false);
  return path.map((p,i)=>{
    if(!i)return `M${p.join(' ')}`;
    const next=path[i+1];
    if(!next)return `L${p.join(' ')}`;
    const r=Math.min(radius,dist(path[i-1],p)/2,dist(p,next)/2),a=go(p,unit(p,path[i-1]),r),b=go(p,unit(p,next),r);
    return `L${a.join(' ')}Q${p.join(' ')} ${b.join(' ')}`;
  }).join('');
}
function Arrow({path,ink,label,plain}:{path:readonly Pt[];ink:Ink;label:string;plain:boolean}){
  const end=path.at(-1)!,back=unit(end,path.at(-2)!),side:Pt=[-back[1],back[0]],start=path[0],out=unit(path[1],start),at=go(start,out,.38);
  const pen={fill:'none',stroke:ink.accent,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,...ink.pen(plain?1:1.3)};
  return <>
    <path d={way(path)+trace([go(go(end,back,.17),side,.11),end,go(go(end,back,.17),side,-.11)],false)} {...pen}/>
    <path d={ring(...start,.045)} fill={ink.accent}/>
    {!plain&&<text transform={`translate(${at[0]} ${at[1]}) scale(1 -1)`} y=".068" fontSize=".19" fontWeight="700" textAnchor="middle" letterSpacing=".012" fill={ink.accent} stroke={ink.halo} strokeWidth=".06" strokeLinejoin="round" paintOrder="stroke">{label}</text>}
  </>;
}
/** A flight that starts on this floor. `under` are the flights from below that show where this one is cut away. */
export function StairUp({flight,rise,ink,under,plain=false}:{flight:Flight;rise:number;ink:Ink;under:readonly Stair[];plain?:boolean}){
  if(flight.path.length<2)return null;
  const s=stairOf(flight,rise),cut=Math.max(1,s.treads.findIndex(t=>t.h>section)),low=s.treads.slice(0,cut),high=s.treads.slice(cut).filter(t=>!under.some(u=>u.holes.some(h=>inside(h,...middle(t.poly)))));
  const front=s.treads[cut]?.front;
  return <>
    <path d={low.map(t=>trace(t.poly)).join('')} fill={ink.floor} stroke={ink.line} strokeLinejoin="round" {...ink.pen(1)}/>
    {high.length>0&&<path d={high.map(t=>trace(t.poly)).join('')} fill="none" stroke={ink.soft} strokeLinejoin="round" {...ink.pen(.9,4,3)}/>}
    <Arrow path={flight.path.map((p,i)=>i?i===flight.path.length-1?go(p,unit(p,flight.path[i-1]),.06):p:go(p,unit(p,flight.path[1]),.1))} ink={ink} label="UP" plain={plain}/>
    {front&&!plain&&<Break a={front[0]} b={front[1]} v={s.treads[cut].v} ink={ink}/>}
  </>;
}
/** Where the section cuts through the flight. */
function Break({a,b,v,ink}:{a:Pt;b:Pt;v:Pt;ink:Ink}){
  const u=unit(a,b),l=dist(a,b),p=go(go(a,u,-.1),v,-.13),q=go(go(b,u,.1),v,.13),m=mid(p,q),n=unit(p,q),c:Pt=[-n[1],n[0]];
  const line=(k:number)=>trace([go(p,c,k),go(go(m,n,-l*.07),c,k),go(go(m,n,-l*.02),c,k+.11),go(go(m,n,l*.02),c,k-.11),go(go(m,n,l*.07),c,k),go(q,c,k)],false);
  return <><path d={line(0)} fill="none" stroke={ink.halo==='none'?ink.floor:ink.halo} {...ink.pen(5)}/><path d={line(.028)+line(-.028)} fill="none" stroke={ink.line} strokeLinejoin="round" {...ink.pen(1)}/></>;
}
/** A flight that arrives from below, seen through its well. */
export function StairDown({s,ink,plain=false}:{s:Stair;ink:Ink;plain?:boolean}){
  const open=(t:Stair['treads'][number])=>s.holes.some(h=>inside(h,...middle(t.poly))),treads=s.treads.filter(open);
  if(!treads.length)return null;
  // From the top down to where the slab hides the steps.
  const path:Pt[]=[],back=[...s.path].reverse();
  for(let i=0;i<back.length;i++){
    const p=back[i],from=path.at(-1);
    if(s.holes.some(h=>inside(h,...(i?p:go(p,unit(p,back[1]),.05))))){path.push(i?p:go(p,unit(p,back[1]),.1));continue;}
    if(!from)break;
    const n=Math.ceil(dist(from,p)/.05);
    let last=from;
    for(let k=1;k<=n;k++){const q=go(from,unit(from,p),dist(from,p)*k/n);if(!s.holes.some(h=>inside(h,...q)))break;last=q;}
    if(dist(last,from)>.1)path.push(last);
    break;
  }
  const edge=loops(outline(layAreas(s.holes.map(poly=>({poly,tag:1})))));
  return <>
    <path d={edge.map(p=>trace(p)).join('')} fill={ink.tint('void')} stroke={ink.line} fillRule="evenodd" {...ink.pen(1.1)}/>
    <path d={treads.map(t=>trace(t.poly)).join('')} fill="none" stroke={ink.soft} strokeLinejoin="round" {...ink.pen(.9)}/>
    {path.length>1&&<Arrow path={path} ink={ink} label="DN" plain={plain}/>}
  </>;
}
