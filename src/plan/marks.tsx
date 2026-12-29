import { memo } from 'react';
import type { Floor,House,Pt,Wall } from '../house/model';
import { dist,mid,unit,wallQuad,type Rect } from '../house/geometry';
import { stairOf } from '../house/stairs';
import { carAsPiece,type Handle,type Live } from './gestures';
import { cornersOf,findOpening,type Picked } from './edit';
import { trace,type Ink } from './ink';
import { go } from './joints';
import type { Viewing } from './useView';

/** The outline of a picked thing, a little larger than itself. */
function outlineFor(h:House,f:Floor,{kind,id}:Picked,px:number):string{
  if(kind==='wall'){const w=f.walls.find(q=>q.id===id);return w?trace(wallQuad(w,1.5*px)):'';}
  if(kind==='opening'){const o=findOpening(f,id);return o?trace(wallQuad(o.wall,5*px,o.opening.at,o.opening.at+o.opening.w)):'';}
  if(kind==='room')return trace(f.rooms.find(r=>r.id===id)?.poly??[]);
  if(kind==='flight'){const s=f.flights.find(q=>q.id===id);return s&&s.path.length>1?stairOf(s,f.rise).treads.map(t=>trace(t.poly)).join(''):'';}
  const p=kind==='car'?carAsPiece(h,id):f.pieces.find(q=>q.id===id);
  return p?trace(cornersOf({...p,w:Math.max(p.w,20*px)+4*px,d:Math.max(p.d,20*px)+4*px})):'';
}
export function Outline({h,f,pick,px,hover}:{h:House;f:Floor;pick:Picked;px:number;hover?:boolean}){
  return <path className={`pe-mark ${pick.kind}${hover?' hover':''}`} d={outlineFor(h,f,pick,px)}/>;
}
export function Handles({handles,px,large}:{handles:readonly Handle[];px:number;large:boolean}){
  const r=(large?7.5:5.5)*px;
  return <g className="pe-handles">{handles.map(({key,at:[x,y],shape})=>shape==='square'?<rect key={key} x={x-r} y={y-r} width={2*r} height={2*r} rx={1.5*px}/>:
    <g key={key} className={shape}><circle cx={x} cy={y} r={shape==='add'?r*.8:r*1.15}/>{shape==='add'?<path d={trace([[x-r*.42,y],[x+r*.42,y]],false)+trace([[x,y-r*.42],[x,y+r*.42]],false)}/>:
      <path d={`M${x-r*.5} ${y-r*.05}a${r*.52} ${r*.52} 0 1 0 ${r*.3} ${-r*.42}`}/>}</g>)}</g>;
}
/** Dimensions of the selection. The tags are buttons: a number that is typed there moves or resizes it. */
export function LiveDims({dims,px,ink,edit}:{dims:readonly Live[];px:number;ink:Ink;edit?:(i:number)=>void}){
  const s=4.5*px,taken:Rect[]=[];
  // A tag wider than its line moves off to the side, and further if another one is already there.
  const tags=dims.map(({a,b,off,text})=>{
    const [x,y]=go(mid(a,b),off),w=(text.length*7.2+13)*px,h=19*px,n=unit(a,b),flat=Math.abs(n[0])>Math.abs(n[1]),out:Pt=flat?[0,off[1]<0?-1:1]:[off[0]<0?-1:1,0];
    const around=([x,y]:Pt):Rect=>({x:x-w/2,y:y-h/2,X:x+w/2,Y:y+h/2});
    let at=dist(a,b)<w+10*px?go([x,y],out,flat?15*px:w/2+7*px):[x,y] as Pt,box=around(at);
    for(let i=0;i<4&&taken.some(q=>q.x<box.X&&q.X>box.x&&q.y<box.Y&&q.Y>box.y);i++){at=go(at,out,flat?h+2*px:w+3*px);box=around(at);}
    taken.push(box);
    return {at,w,h};
  });
  return <g className="pe-dims">
    <path d={dims.map(({a,b,off})=>{
      const p=go(a,off),q=go(b,off),u=unit(a,b),n:Pt=[-u[1]*s,u[0]*s],far=Math.hypot(...off)>4*px;
      return trace([p,q],false)+[p,q].map(c=>trace([go(c,n),go(c,n,-1)],false)).join('')+(far?trace([a,p],false)+trace([b,q],false):'');
    }).join('')} fill="none" stroke={ink.accent} {...ink.pen(1)}/>
    {dims.map(({text,set},i)=>{
      const {at:[x,y],w,h}=tags[i];
      return <g key={i} className={set&&edit?'tag':undefined} transform={`translate(${x} ${y}) scale(1 -1)`} onPointerDown={set&&edit?e=>{e.stopPropagation();e.preventDefault();}:undefined} onClick={set&&edit?e=>{e.stopPropagation();edit(i);}:undefined}>
        <rect x={-w/2} y={-h/2} width={w} height={h} rx={5*px}/><text y={4.3*px} fontSize={12*px}>{text}</text></g>;
    })}
  </g>;
}
/** The wall that is being drawn. */
export function DraftWall({a,b,t}:{a:Pt;b:Pt;t:number}){
  return dist(a,b)>.01?<path className="pe-draft" d={trace(wallQuad({a,b,t} as Wall))}/>:null;
}
export const Grid=memo(function Grid({view}:{view:Viewing['shown']&{k:number}}){
  const {x,y,X,Y,k}=view,minor=[.1,.5,1,5].find(m=>m*k>=9)??10,major=minor<1?1:minor*5,lines=(step:number,skip:number)=>{
    let out='';
    for(let i=Math.ceil(x/step);i*step<=X;i++)if(!skip||Math.abs(Math.round(i*step/skip)*skip-i*step)>1e-6)out+=`M${i*step} ${y}V${Y}`;
    for(let i=Math.ceil(y/step);i*step<=Y;i++)if(!skip||Math.abs(Math.round(i*step/skip)*skip-i*step)>1e-6)out+=`M${x} ${i*step}H${X}`;
    return out;
  };
  return <g className="pe-grid"><path d={lines(minor,major)}/><path className="major" d={lines(major,0)}/></g>;
},(a,b)=>a.view.x===b.view.x&&a.view.y===b.view.y&&a.view.k===b.view.k&&a.view.X===b.view.X&&a.view.Y===b.view.Y);
