import { useRef,useState } from 'react';
import { useScale } from './parts';
import { baysOf,moveUnit,partNames,runFit,tallUnit,unitWidth,worktops,type Behind,type RunPart,type RunPlace } from './run';

const plinth=.1,desk=.86,top=.9,tallTop=2.16,hang=1.45;
const box=(lo:number,hi:number,z:number,Z:number)=>({x:lo,y:-Z,width:Math.max(0,hi-lo),height:Math.max(0,Z-z)});
/** What a unit looks like from the front, about its middle. */
function Face({k,w,oven}:{k:RunPart;w:number;oven:boolean}){
  const x=w/2,inset=.025,panel=(lo:number,hi:number)=><rect className="front" {...box(-x+inset,x-inset,lo,hi)}/>;
  switch(k){
    case 'sink':return <><rect className="steel" {...box(-.24,.24,top-.05,top)}/><path d={`M0 ${-top}V${-top-.24}q0 -.07 .07 -.07t.07 .07v.04`}/>{panel(plinth+.02,desk-.02)}<path d={`M0 ${-plinth-.02}V${-desk+.02}`}/></>;
    case 'hob':return <><rect className="steel" {...box(-.27,.27,top,top+.02)}/><path d={`M-.2 ${-top-.03}h.13v-.1h-.13zM.06 ${-top-.03}h.15v-.07h-.15z`}/>{panel(plinth+.02,desk-.02)}
      {oven?<><rect className="glass" {...box(-x+.09,x-.09,.24,.6)}/><path d={`M${-x+.1} -.68H${x-.1}`}/></>:<path d={`M${-x+inset} -.46H${x-inset}`}/>}</>;
    case 'fridge':return <>{panel(plinth,1.02)}{panel(1.04,tallTop-.02)}<path d={`M${-x+.09} -.72v-.22M${-x+.09} -1.14v-.4`}/></>;
    case 'oven':return <>{panel(plinth,.72)}<rect className="glass" {...box(-x+.07,x-.07,.8,1.2)}/><rect className="glass" {...box(-x+.07,x-.07,1.32,1.64)}/>{panel(1.72,tallTop-.02)}<path d={`M${-x+.1} -1.24H${x-.1}M${-x+.1} -1.68H${x-.1}`}/></>;
    case 'pantry':return <>{panel(plinth,tallTop-.02)}<path d={`M${x-.08} -.95v-.35`}/></>;
    case 'coffee':return <>{panel(plinth,desk-.02)}{panel(1.52,tallTop-.02)}<path d={`M0 ${-plinth}V${-desk+.02}M0 -1.52V${-tallTop+.02}`}/><rect className="steel" {...box(-.3,-.02,top,top+.32)}/><path d={`M.14 ${-top}h.1v-.1h-.1zM.28 ${-top}h.1v-.1h-.1z`}/></>;
  }
}
/** A counter from the front, to scale. Its units move along it by hand or with the arrow keys. */
export function CounterView({w,clear,parts,open,label,change,refuse}:{
  w:number;clear:number;parts:readonly RunPlace[];open:readonly Behind[];label:string;
  /** The units in new places. */
  change:(parts:RunPlace[],moved:RunPart)=>void;refuse:()=>void;
}){
  const H=Math.min(2.5,Math.max(2.3,clear)),under=.2+w*.026,side=.1,[svg,px]=useScale(w+2*side,H+under+.06),[draft,setDraft]=useState<{i:number;parts:RunPlace[]}>(),held=useRef<{id:number;i:number;from:number;at:number}|null>(null);
  const shown=draft?.parts??parts,run={w,parts:shown},fit=runFit(run),light=open.map(o=>[o.lo,o.hi] as const),half=w/2,cooks=shown.some(p=>p.k==='oven');
  const along=(x:number)=>{const m=svg.current!.getScreenCTM()!.inverse();return m.a*x+m.e;};
  const free=fit.bases.flatMap(b=>open.reduce<[number,number][]>((list,o)=>o.top<hang+.05?list:list.flatMap(([p,q]):[number,number][]=>o.hi+.05<=p||o.lo-.05>=q?[[p,q]]:[[p,o.lo-.05],[o.hi+.05,q]]),[[b.lo+half,b.hi+half]])).filter(([p,q])=>q-p>.3);
  const go=(i:number,at:number)=>{const next=moveUnit(parts,w,light,i,at);if(!next||Math.abs(next[i].at-parts[i].at)<.004)refuse();else change(next,parts[i].k);};
  const end=(id:number,keep:boolean)=>{
    const q=held.current;
    if(q?.id!==id)return;
    held.current=null;setDraft(undefined);
    if(keep&&draft&&Math.abs(draft.parts[q.i].at-parts[q.i].at)>.004)change(draft.parts,parts[q.i].k);
  };
  return <svg ref={svg} className="arrMap counterView" viewBox={`${-side} ${-H-.06} ${w+2*side} ${H+under+.06}`} style={{aspectRatio:`${w+2*side}/${H+under+.06}`}} role="group" aria-label={label}>
    <rect className="wall" {...box(0,w,0,H)}/>
    {open.map((o,i)=>{const lo=Math.max(0,o.lo),hi=Math.min(w,o.hi),Z=Math.min(o.top,H);return <g key={i} className="window" data-door={o.door}><rect {...box(lo,hi,o.sill,Z)}/>{hi-lo>.7&&<path d={`M${(lo+hi)/2} ${-o.sill}V${-Z}`}/>}</g>;})}
    {free.map(([p,q],i)=><g key={i} className="cupboards"><rect {...box(p,q,hang,tallTop)}/>{Array.from({length:Math.max(1,Math.round((q-p)/.6))-1},(_,j,n=Math.max(1,Math.round((q-p)/.6)))=><path key={j} d={`M${p+(q-p)*(j+1)/n} ${-hang}V${-tallTop}`}/>)}</g>)}
    {fit.bases.map((b,i)=><g key={i} className="base">
      <rect className="plinth" {...box(b.lo+half+.02,b.hi+half-.02,0,plinth)}/><rect {...box(b.lo+half,b.hi+half,plinth,desk)}/>
      {baysOf(b,fit).filter(q=>q.kind==='drawers'||q.kind==='door').map((q,j)=><path key={j} d={`M${q.lo+half} ${-plinth}V${-desk}M${q.hi+half} ${-plinth}V${-desk}${q.kind==='drawers'?`M${q.lo+half} -.36H${q.hi+half}M${q.lo+half} -.62H${q.hi+half}`:''}`}/>)}
      <rect className="desk" {...box(b.lo+half,b.hi+half,desk,top)}/>
    </g>)}
    {worktops(run).filter(t=>t.hi-t.lo>36*px).map((t,i)=><text key={i} className="free" x={(t.lo+t.hi)/2} y={-top-9*px} fontSize={10.5*px} strokeWidth={3*px}>{Math.round((t.hi-t.lo)*100)}</text>)}
    <path className="floor" d={`M${-side} 0H${w+side}`}/>
    {shown.map((p,i)=>{
      const u=Math.min(w,unitWidth[p.k]),tall=tallUnit(p.k);
      return <g key={`${p.k}${i}`} className="unit" data-held={draft?.i===i} transform={`translate(${p.at} 0)`} role="slider" tabIndex={0} aria-label={partNames[p.k]} aria-orientation="horizontal"
        aria-valuemin={Math.round(u*50)} aria-valuemax={Math.round((w-u/2)*100)} aria-valuenow={Math.round(p.at*100)} aria-valuetext={`${Math.round((p.at-u/2)*100)} cm from the left`}
        onKeyDown={e=>{
          const by=({ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1} as Partial<Record<string,number>>)[e.key],to=by?p.at+by*(e.shiftKey?.2:.05):e.key==='Home'?0:e.key==='End'?w:undefined;
          if(to===undefined)return;
          e.preventDefault();e.stopPropagation();go(i,to);
        }}
        onPointerDown={e=>{
          if(e.button||held.current)return;
          held.current={id:e.pointerId,i,from:along(e.clientX),at:p.at};e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={e=>{
          const q=held.current;
          if(q?.id!==e.pointerId)return;
          const next=moveUnit(parts,w,light,q.i,q.at+along(e.clientX)-q.from);
          if(next)setDraft({i:q.i,parts:next});
        }} onPointerUp={e=>end(e.pointerId,true)} onPointerCancel={e=>end(e.pointerId,false)}>
        <rect className="body" {...box(-u/2,u/2,0,tall?tallTop:top+.3)}/>{tall&&<rect className="case" {...box(-u/2,u/2,plinth-.04,tallTop)}/>}
        <Face k={p.k} w={u} oven={!cooks}/>
        <text x={0} y={12*px} dy=".35em" fontSize={10*px} strokeWidth={3*px}>{p.k==='coffee'?'Coffee':partNames[p.k]}</text>
      </g>;
    })}
  </svg>;
}