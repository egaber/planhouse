import type { ReactNode } from 'react';
import type { CarSpot,Piece,Pt } from '../house/model';
import { clamp } from '../house/geometry';
import { chairsAt } from '../kit/diningFit';
import { frontBody,hobZones,islandLayout,islandSeats,runFit,wallFit } from '../kit/kitchenFit';
import { showerScreen } from '../kit/plan';
import { carSize,pieceName } from './catalog';
import { bar,inkFor,ring,soft,trace,type Ink } from './ink';

/** A piece where a layout puts it. */
export type Shown=Piece&{scale?:number;gone?:boolean};
const degrees=Math.PI/180;
export const pieceTransform=({x,y,a,scale=1}:{x:number;y:number;a:number;scale?:number})=>`translate(${x} ${y}) rotate(${a})${scale===1?'':` scale(${scale})`}`;

/** Places around a table, about its own centre. */
export const placesAt=chairsAt;
const lines=(...pairs:[number,number,number,number][])=>pairs.map(([x,y,X,Y])=>trace([[x,y],[X,Y]],false)).join('');
const leafAt=(deg:number,long:number,wide:number,from=0)=>{
  const c=Math.cos(deg*degrees),s=Math.sin(deg*degrees),p=(u:number,v:number)=>`${(c*u-s*v).toFixed(3)} ${(s*u+c*v).toFixed(3)}`;
  return `M${p(from,0)}Q${p((from+long)/2,wide)} ${p(long,0)}Q${p((from+long)/2,-wide)} ${p(from,0)}Z`;
};

/** What a piece looks like from above, about its own centre: the back at +d/2, the front at -d/2. */
function symbol(p:Shown,ink:Ink,plain:boolean):ReactNode{
  const {w,d,k,style}=p,x=w/2,y=d/2;
  const body={fill:ink.floor,stroke:ink.line,strokeLinejoin:'round' as const,...ink.pen(1)},fine={fill:'none',stroke:ink.soft,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,...ink.pen(.8)};
  const Body=({d:path,fill}:{d:string;fill?:string})=><path d={path} {...body} fill={fill??body.fill}/>;
  const Fine=({d:path,fill,dash}:{d:string;fill?:string;dash?:number[]})=>plain?null:<path d={path} {...fine} fill={fill??'none'} {...dash?ink.pen(.8,...dash):{}}/>;
  const Dark=({d:path}:{d:string})=><path d={path} fill={ink.line} stroke={ink.line} {...ink.pen(.8)}/>;
  const Chair=({at,small=.44}:{at:{x:number;y:number;a:number};small?:number})=>{
    const h=small/2;
    return <g transform={pieceTransform(at)}><Body d={soft(-h,-h,h,h*.86,.07)}/><Fine d={`M${-h*.86} ${h*.62}Q0 ${h*1.12} ${h*.86} ${h*.62}`}/></g>;
  };
  const Sink=({u,v,sw,sd}:{u:number;v:number;sw:number;sd:number})=><>
    <Body d={soft(u-sw/2,v-sd/2,u+sw/2,v+sd/2,.05)}/>
    <Fine fill={ink.water} d={soft(u-sw/2+.035,v-sd/2+.035,u+sw/2-.035,v+sd/2-.07,.04)}/>
    <Fine d={ring(u,v-.02,.022)+lines([u,v+sd/2+.015,u,v+sd*.12])}/>
  </>;
  const Hob=({u,v,hw,hd}:{u:number;v:number;hw:number;hd:number})=><>
    <Body d={soft(u-hw/2,v-hd/2,u+hw/2,v+hd/2,.03)}/>
    <Fine d={hobZones({x:u,y:v,w:hw,d:hd}).map(z=>ring(z.x,z.y,z.rad)+ring(z.x,z.y,z.rad*.5)).join('')}/>
  </>;
  const Hangers=({from,to}:{from:number;to:number})=>{
    const n=Math.max(1,Math.floor((to-from-.08)/.11)),at=(i:number)=>from+(to-from)*(i+.5)/n;
    return <Fine d={lines([from+.03,.01,to-.03,.01],...Array.from({length:n},(_,i):[number,number,number,number]=>[at(i)-.018*((i*7)%3-1),-d*.27,at(i)+.018*((i*5)%3-1),d*.29]))}/>;
  };
  switch(k){
    case 'sofa':case 'patioSeat':{
      const garden=k==='patioSeat',n=garden?w>1?3:1:w>2.3||style===3?3:w>1.25?2:1,arm=garden?.07:Math.min(.2,w*.1+.03),back=garden?.2:Math.min(.24,d*.26),span=(w-2*arm)/n;
      return <><Body d={soft(-x,-y,x,y,garden?.05:.11)}/>
        {Array.from({length:n},(_,i)=>{const a=-x+arm+i*span,b=a+span;return <Fine key={i} d={soft(a+.012,-y+.035,b-.012,y-back,.07)+soft(a+.012,y-back+.015,b-.012,y-.035,.06)}/>;})}
        {garden&&<Fine d={lines([-x+arm,-y+.02,-x+arm,y-.02],[x-arm,-y+.02,x-arm,y-.02])}/>}</>;
    }
    case 'lounge':return <><Body d={soft(-x+.07,-y+.03,x-.07,y-.02,.08)}/><Body d={soft(-x,-y+.1,-x+.075,y-.12,.035)+soft(x-.075,-y+.1,x,y-.12,.035)}/>
      <Fine d={soft(-x+.12,-y+.08,x-.12,y-.2,.06)+soft(-x+.12,y-.17,x-.12,y-.06,.05)}/></>;
    case 'armchair':return <><Body d={soft(-x,-y,x,y,style===2?.3:.16)}/><Fine d={soft(-x+.15,-y+.05,x-.15,y-.22,style===2?.16:.08)+`M${-x+.1} ${-y+.16}V${y-.27}Q${-x+.12} ${y-.09} ${-x+.3} ${y-.08}H${x-.3}Q${x-.12} ${y-.09} ${x-.1} ${y-.27}V${-y+.16}`}/></>;
    case 'coffee':return <><Body d={ring(0,0,x,y)}/><Fine d={style===2?ring(0,0,x*.32):ring(0,0,x*.86,y*.84)}/></>;
    case 'patioTable':return <><Body d={ring(0,0,x,y)}/><Fine d={ring(0,0,x*.86,y*.84)+ring(-w*.25,0,.07)}/></>;
    case 'hamper':return <><Body d={ring(0,0,x,y)}/><Fine d={ring(0,0,x*.8,y*.8)+[0,45,90,135].map(a=>{const c=Math.cos(a*degrees)*x*.8,s=Math.sin(a*degrees)*y*.8;return trace([[-c,-s],[c,s]],false);}).join('')}/></>;
    case 'bed':{
      const n=w>1.4?2:1,span=(w-.12)/n,fold=y-.64;
      return <><Body d={soft(-x,-y,x,y-.05,.06)}/><Body d={soft(-x-.02,y-.08,x+.02,y,.02)}/>
        {Array.from({length:n},(_,i)=>{const c=(i-(n-1)/2)*span;return <Fine key={i} fill={ink.floor} d={soft(c-span/2+.05,y-.52,c+span/2-.05,y-.14,.1)}/>;})}
        <Fine d={lines([-x,fold,x-.42,fold],[-x,fold-.16,x-.31,fold-.16],[-x,-y+.42,x,-y+.42])+`M${x} ${fold-.42}L${x-.42} ${fold}Q${x-.36} ${fold-.3} ${x} ${fold-.42}Z`}/></>;
    }
    case 'nightstand':return <><Body d={soft(-x,-y,x,y,.02)}/><Fine d={ring(0,.01,Math.min(w,d)*.3)+ring(0,.01,Math.min(w,d)*.1)}/></>;
    case 'desk':return <><Chair at={{x:0,y:-d*.56,a:180}} small={.46}/><Body d={soft(-x,-y,x,y,.02)}/><Fine d={soft(-.27,y-.17,.27,y-.12,.02)+lines([0,y-.12,0,y-.07])+soft(-.2,-y+.1,.2,-y+.2,.02)+ring(x-.2,y-.2,.07)}/></>;
    case 'closet':return <><Body d={bar(-x,-y,x,y)}/><Hangers from={-x} to={x}/>{style===1&&<Fine d={lines([-x,-y+.035,x,-y+.035],...Array.from({length:Math.max(0,Math.round(w/.53)-1)},(_,i):[number,number,number,number]=>{const u=-x+w*(i+1)/Math.max(1,Math.round(w/.53));return [u,-y,u,-y+.035];}))}/>}</>;
    case 'entryCloset':{
      const bench=w>2.2?1.2:w*.45,s=style===1?-1:1,a=s===1?x-bench:-x,b=a+bench;
      return <><Body d={bar(-x,-y,x,y)}/><Hangers from={s===1?-x:b} to={s===1?a:x}/><Fine d={lines([s===1?a:b,-y,s===1?a:b,y])+soft(a+.04,-y+.05,b-.04,y-.05,.06)+soft(b-.44*(s===1?1:0)-(s===1?0:bench-.06),y-.2,b-.44*(s===1?1:0)-(s===1?0:bench-.06)+.38,y-.07,.05)}/></>;
    }
    case 'dining':{
      const table=Math.abs(w-d)<.06;
      return <>{placesAt(p).map((c,i)=><Chair key={i} at={c}/>)}<Body d={table?ring(0,0,x):soft(-x,-y,x,y,.06)}/><Fine d={table?ring(0,0,x*.86)+ring(0,0,.1):soft(-x+.06,-y+.06,x-.06,y-.06,.03)}/></>;
    }
    case 'rug':{
      if(style)return <><path d={ring(0,0,x,y)} fill={ink.weave} stroke={ink.soft} {...ink.pen(.8)}/><Fine d={[.82,.62,.4,.18].slice(0,style===2?4:1).map(q=>ring(0,0,x*q,y*q)).join('')}/></>;
      const n=Math.floor(w/.07);
      return <><path d={bar(-x,-y,x,y)} fill={ink.weave} stroke={ink.soft} {...ink.pen(.8)}/><Fine d={bar(-x+.09,-y+.09,x-.09,y-.09)+lines(...Array.from({length:n},(_,i)=>-x+w*(i+.5)/n).flatMap((u):[number,number,number,number][]=>[[u,y,u,y+.05],[u,-y,u,-y-.05]]))}/></>;
    }
    case 'media':return style===1?<><path d={bar(-x,-y,x,y)} fill={ink.low} stroke={ink.line} {...ink.pen(1)}/><Body d={bar(-w*.36,-y,w*.36,-y+Math.min(.16,d*.4))}/>
        <Fine d={Array.from({length:7},(_,i)=>{const u=w*(.1*i-.32);return trace([[u,-y+.02],[u+.02,-y+.09],[u+.05,-y+.02]],false);}).join('')}/></>:
      <><Body d={bar(-x,-y,x,y)}/><Dark d={bar(-w*.36,y-.13,w*.36,y-.09)}/><Fine d={lines([-w/6,-y,-w/6,-y+.06],[w/6,-y,w/6,-y+.06])}/></>;
    case 'wallTv':return <Dark d={bar(-x,-y,x,y)}/>;
    case 'vanity':return <><Body d={bar(-x,-y,x,y)}/><Fine fill={ink.water} d={soft(-w*.36,-d*.4,w*.36,d*.28,.1)}/><Fine d={ring(0,-d*.05,.022)+ring(0,d*.38,.02)+lines([0,d*.36,0,d*.14])}/></>;
    case 'shower':{
      const {length,center}=showerScreen(d,style);
      return <><Body d={bar(-x,-y,x,y)}/><Fine d={lines([-x,-y,-.05,-.05],[x,-y,.05,-.05],[x,y,.05,.05],[-x,y,-.05,.05])+ring(0,0,.05)}/><Fine dash={[2,2]} d={ring(0,d*.2,.1)}/>
        <path d={bar(-x,center-length/2,-x+.03,center+length/2)} fill={ink.glass} stroke={ink.glass} {...ink.pen(.6)}/></>;
    }
    case 'bath':return <><Body d={soft(-x,-y,x,y,.03)}/><Fine fill={ink.water} d={`M${-x+.1} ${-y+.09}H${x-d*.42}A${d*.36} ${y-.09} 0 0 1 ${x-d*.42} ${y-.09}H${-x+.1}A.05 .05 0 0 1 ${-x+.05} ${y-.14}V${-y+.14}A.05 .05 0 0 1 ${-x+.1} ${-y+.09}Z`}/>
      <Fine d={ring(-w*.36,0,.028)+ring(-x+.09,d*.17,.018)+lines([-x+.1,d*.17,-x+.24,d*.1])}/></>;
    case 'toilet':return <><Body d={soft(-w*.43,y-d*.26,w*.43,y,.04)}/><Body d={`M${-w*.36} ${y-d*.28}C${-w*.62} ${-d*.06} ${-w*.42} ${-y} 0 ${-y}S${w*.62} ${-d*.06} ${w*.36} ${y-d*.28}Z`}/>
      <Fine d={`M${-w*.24} ${y-d*.36}C${-w*.42} ${-d*.06} ${-w*.28} ${-y+.05} 0 ${-y+.05}S${w*.42} ${-d*.06} ${w*.24} ${y-d*.36}Z`}/></>;
    case 'plant':{
      const n=style===2?7:9,r=Math.min(x,y);
      return <><path d={Array.from({length:n},(_,i)=>leafAt(i*360/n+(i%2)*9,r*(i%2?.82:1),r*(style===2?.42:.3),r*.08)).join('')} fill={ink.tint('terrace')} stroke={ink.line} strokeLinejoin="round" {...ink.pen(.8)}/>
        <Fine d={Array.from({length:n},(_,i)=>{const a=(i*360/n+(i%2)*9)*degrees,l=r*(i%2?.62:.78);return trace([[0,0],[Math.cos(a)*l,Math.sin(a)*l]],false);}).join('')}/></>;
    }
    case 'art':return <Dark d={bar(-x,-y,x,y)}/>;
    case 'shelf':{
      const n=Math.max(1,Math.round(w/.5));
      return <><Body d={bar(-x,-y,x,y)}/><Fine d={lines([-x,y-.04,x,y-.04],...Array.from({length:n-1},(_,i):[number,number,number,number]=>{const u=-x+w*(i+1)/n;return [u,-y,u,y];}),
        ...Array.from({length:n},(_,i)=>i).flatMap(i=>Array.from({length:5},(_,j):[number,number,number,number]=>{const u=-x+w*i/n+.06+j*.045;return [u,-d*.2,u,d*.3];})))}/></>;
    }
    case 'lamp':{
      const r=style===1?.13:Math.min(x,y);
      return <>{style===1&&<Body d={soft(-x,-.04,x,.04,.03)}/>}<Body d={ring(0,0,r)}/><Fine d={ring(0,0,r*.35)+lines([-r,0,-r*.35,0],[r*.35,0,r,0],[0,-r,0,-r*.35],[0,r*.35,0,r])}/></>;
    }
    case 'washer':{
      const r=Math.min(w,d)*.34;
      return <><Body d={soft(-x,-y,x,y,.04)}/><Fine d={ring(0,-.02,r)+ring(0,-.02,r*.72)+lines([-x,y-.09,x,y-.09])+ring(-x+.08,y-.045,.016)+(style===1?lines([-r*.71,-r*.71-.02,r*.71,r*.71-.02]):'')}/></>;
    }
    case 'lift':return <><path d={bar(-x,-y,x,y)} fill={ink.floor} stroke={ink.line} {...ink.pen(1.6)}/><Fine d={bar(-x+.08,-y+.08,x-.08,y-.08)+lines([-x+.08,-y+.08,x-.08,y-.08],[-x+.08,y-.08,x-.08,-y+.08])}/>
      <Dark d={bar(-w*.38,-y-.045,-.006,-y-.01)+bar(.006,-y-.045,w*.38,-y-.01)}/></>;
    case 'cinema':{
      const far=y-.09-clamp(w*1.5,2.2,4.6),half=(w-.18)/2;
      return <><Body d={bar(-x,y-.153,x,y-.027)}/><path d={trace([[-half,y-.17],[half,y-.17]],false)} stroke={ink.accent} {...ink.pen(2)}/>
        <Fine dash={[5,4]} d={lines([-.03,far+.16,-half,y-.2],[.03,far+.16,half,y-.2])}/><Body d={soft(-.2,far-.15,.2,far+.15,.03)}/><Fine d={ring(0,far+.09,.05)}/></>;
    }
    case 'shoeBench':return <><Body d={bar(-x,-y,x,y)}/><Fine d={soft(-x+.03,-y+.03,x-.38,y-.03,.05)}/><path d={Array.from({length:6},(_,i)=>leafAt(i*60,.13,.05,.01)).join('')} transform={`translate(${x-.18} 0)`} fill={ink.tint('terrace')} stroke={ink.line} {...ink.pen(.7)}/></>;
    case 'outdoorKitchen':return <><Body d={bar(-x,-y,x,y)}/><Sink u={.66} v={0} sw={.42} sd={Math.min(.4,d-.2)}/><Hob u={-.66} v={0} hw={.34} hd={Math.min(.46,d-.16)}/></>;
    case 'kitchen':return <><Body d={bar(-x,-y,x,y)}/><Run p={p} Sink={Sink} Hob={Hob} Body={Body} Fine={Fine}/></>;
    case 'island':{
      const hob=p.fit==='pine'?frontBody(p).hob:islandLayout(p).hob;
      return <>{islandSeats(p).map((s,i)=><Chair key={i} at={s} small={.4}/>)}<Body d={soft(-x,-y,x,y,.03)}/><Fine d={soft(-x+.04,-y+.04,x-.04,y-.04,.02)}/><Hob u={hob.x} v={hob.y} hw={hob.w} hd={hob.d}/></>;
    }
    case 'fridge':return <><Body d={bar(-x,-y+.05,x,y)}/><Body d={w>.75?bar(-x+.01,-y,-.005,-y+.05)+bar(.005,-y,x-.01,-y+.05):bar(-x+.01,-y,x-.01,-y+.05)}/><Fine d={lines([-x,-y+.05,x,y],[-x,y,x,-y+.05])}/></>;
    case 'gypsum':return <path d={bar(-x,-y,x,y)} fill={ink.pane} fillOpacity=".6" stroke={ink.accent} {...ink.pen(1.1,6,4)}/>;
    case 'downlight':return <Device ink={ink} d="M-.08 -.08L.08 .08M.08 -.08L-.08 .08"/>;
    case 'speaker':return <Device ink={ink} d={ring(0,0,.06)}/>;
    case 'pendant':return <Device ink={ink} d="M0 -.065L.065 0 0 .065 -.065 0Z" solid/>;
    case 'outlet':return <path d={`M-.11 ${y}H.11V${y-.06}A.11 .11 0 0 0 -.11 ${y-.06}ZM-.04 ${y}V${y-.09}M.04 ${y}V${y-.09}`} stroke={ink.accent} fill={ink.floor} {...ink.pen(1.2)}/>;
  }
}
const Device=({ink,d,solid=false}:{ink:Ink;d:string;solid?:boolean})=><><path d={ring(0,0,.115)} stroke={ink.accent} fill={ink.floor} {...ink.pen(1.2)}/><path d={d} stroke={ink.accent} fill={solid?ink.accent:'none'} {...ink.pen(1.2)}/></>;

interface Tools {
  Sink:(p:{u:number;v:number;sw:number;sd:number})=>ReactNode;
  Hob:(p:{u:number;v:number;hw:number;hd:number})=>ReactNode;
  Body:(p:{d:string})=>ReactNode;
  Fine:(p:{d:string;dash?:number[]})=>ReactNode;
}
/** What stands in a kitchen run: the same places as in the 3D model. */
function Run({p,Sink,Hob,Body,Fine}:{p:Shown}&Tools){
  const {w,d}=p,x=w/2,y=d/2,sd=Math.min(.42,d-.16);
  if(p.fit==='run'||!p.fit){
    const {tall,bases,sink,hob}=runFit(p),mid=(u:{lo:number;hi:number})=>(u.lo+u.hi)/2;
    return <>
      {bases.map((b,i)=><Fine key={i} dash={[5,3]} d={lines([b.lo+.02,y-.35,b.hi-.02,y-.35])}/>)}
      {tall.map((t,i)=><g key={i}><Body d={bar(t.lo,-y,t.hi,y)}/><Fine d={t.kind==='fridge'?lines([t.lo,-y+.05,t.hi,-y+.05],[t.lo,-y+.05,t.hi,y],[t.lo,y,t.hi,-y+.05],[mid(t),-y,mid(t),-y+.05]):
        t.kind==='oven'?soft(t.lo+.06,-y+.09,t.hi-.06,y-.12,.03)+lines([t.lo,-y+.04,t.hi,-y+.04]):
        // An espresso machine with two cups.
        t.kind==='coffee'?soft(mid(t)-.15,y-.42,mid(t)+.15,y-.06,.04)+lines([mid(t)-.15,y-.2,mid(t)+.15,y-.2])+ring(mid(t)-.06,y-.31,.034)+ring(mid(t)+.06,y-.31,.034):lines([t.lo,y,t.hi,-y])}/></g>)}
      {sink&&<Sink u={mid(sink)} v={-.01} sw={Math.min(.54,sink.hi-sink.lo-.05)} sd={sd}/>}
      {hob&&<Hob u={mid(hob)} v={0} hw={Math.min(.58,hob.hi-hob.lo-.02)} hd={Math.min(.5,d-.1)}/>}
    </>;
  }
  const garden=p.fit!=='window-run'||p.style===2,{l,r,workLeft,workRight,sinkX,sinkW,hob}=wallFit(p,garden);
  if(p.fit==='return')return <Fine d={lines([l,-y+.04,r,-y+.04])}/>;
  return <>
    {workLeft>l+.01&&<><Body d={bar(l,-y,workLeft,y)}/><Fine d={lines([l,y,workLeft,-y])}/></>}
    {workRight<r-.01&&<><Body d={bar(workRight,-y,r,y)}/><Fine d={lines([workRight,y,r,-y])}/></>}
    <Fine dash={[5,3]} d={lines([Math.max(-x,workLeft)+.02,y-.35,Math.min(x,workRight)-.02,y-.35])}/>
    <Sink u={sinkX} v={-.01} sw={sinkW} sd={sd}/>
    {hob&&<Hob u={hob.x} v={hob.y} hw={hob.w} hd={hob.d}/>}
  </>;
}

/** The plan symbol of a piece at its place on the floor. */
export function PieceMark({piece,ink=inkFor('paper'),plain=false,title=false}:{piece:Shown;ink?:Ink;/** Only the outline, for small pictures. */plain?:boolean;title?:boolean}){
  if(piece.gone)return null;
  const {w,d,scale=1}=piece;
  return <g transform={pieceTransform(piece)}>
    {title&&<title>{`${pieceName(piece)} · ${Math.round(w*scale*100)} × ${Math.round(d*scale*100)} cm`}</title>}
    {symbol(piece,ink,plain)}
  </g>;
}
/** A parked car. At angle 0 it faces up the sheet. */
export function CarMark({car,ink=inkFor('paper')}:{car:CarSpot;ink?:Ink}){
  const {w,d}=carSize(car.model),x=w/2,y=d/2,body={fill:ink.floor,stroke:ink.line,...ink.pen(1)},fine={fill:'none',stroke:ink.soft,...ink.pen(.8)};
  const hull:Pt[]=[[-x+.06,-y+.2],[-x,-y*.45],[-x,y*.5],[-x+.1,y-.22]],mirrored=[...hull].reverse().map(([a,b]):Pt=>[-a,b]);
  const path=`M${hull.map(p=>p.join(' ')).join('L')}Q${-x+.2} ${y} 0 ${y}Q${x-.2} ${y} ${mirrored[0].join(' ')}L${mirrored.slice(1).map(p=>p.join(' ')).join('L')}Q${x-.12} ${-y} ${x-.4} ${-y}H${-x+.4}Q${-x+.12} ${-y} ${hull[0].join(' ')}Z`;
  return <g transform={pieceTransform(car)}>
    <path d={soft(-x-.09,y*.32,-x+.05,y*.42,.04)+soft(x-.05,y*.32,x+.09,y*.42,.04)} {...body}/>
    <path d={path} {...body} strokeLinejoin="round"/>
    <path d={`M${-x+.17} ${y*.42}Q0 ${y*.58} ${x-.17} ${y*.42}L${x-.27} ${y*.16}Q0 ${y*.25} ${-x+.27} ${y*.16}Z`} {...fine} fill={ink.pane}/>
    <path d={`M${-x+.2} ${-y*.72}Q0 ${-y*.82} ${x-.2} ${-y*.72}L${x-.28} ${-y*.52}Q0 ${-y*.58} ${-x+.28} ${-y*.52}Z`} {...fine} fill={ink.pane}/>
    <path d={trace([[-x+.27,y*.16],[-x+.28,-y*.52]],false)+trace([[x-.27,y*.16],[x-.28,-y*.52]],false)+trace([[-x+.13,y*.4],[-x+.12,-y*.7]],false)+trace([[x-.13,y*.4],[x-.12,-y*.7]],false)} {...fine}/>
  </g>;
}
