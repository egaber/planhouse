import { useEffect,useState } from 'react';
import { ArrowUpRight,EyeOff,Fence,Plus } from 'lucide-react';
import { gardenPlan } from '../../garden/compose';
import { leanOf,onSheet,type Lean } from '../../garden/lean';
import type { House,PergolaChoice,Pt } from '../../house/model';
import { railColor,type RailFinish } from '../../kit/materials';
import { pergolaColor } from '../../kit/pergola';
import { defaultPergola,pergolaLayout,pergolaOf,pergolaRanges,type PergolaMaterial,type PergolaMeasure } from '../../kit/pergolaDesign';
import { FinishSwitch,PanelFrame } from '../controls';
import { Measure } from '../Measure';
import { usePatient } from './patient';
import type { PanelProps } from './types';
import './toolSheet.css';
import './garden.css';
import './pergola.css';

const covers=[
  ['slats','Slats','M2 16H42M6 4V16M14 4V16M22 4V16M30 4V16M38 4V16'],
  ['louvers','Louvers','M2 16H42M3 13L9 4M11 13L17 4M19 13L25 4M27 13L33 4M35 13L41 4'],
  ['fabric','Fabric','M2 5H42M2 5Q7 23 12 5Q17 23 22 5Q27 23 32 5Q37 23 42 5'],
] as const;
const adjust={slats:'gap',louvers:'angle',fabric:'extension'} as const;
const fields:Record<PergolaMeasure,readonly [string,string]>={width:['Width','cm'],depth:['Depth','cm'],height:['Roof height','cm'],gap:['Slat gap','cm'],angle:['Blade angle','°'],extension:['Extension','%']};
const sections=['Roof','Materials','Size'] as const;

function Finish({name,material,finish,onMaterial,onColor}:{name:string;material:PergolaMaterial|'fabric';finish:string;onMaterial:(v:PergolaMaterial)=>void;onColor:(v:string,gesture?:string)=>void}){
  const color=pergolaColor(material,finish);
  return <div className="pergolaFinish">
    {material==='fabric'?<div className="pergolaCloth"><span className="eyebrow">{name}</span>Woven fabric</div>:<FinishSwitch label={name} options={[['aluminum','Aluminum'],['oak','Oak']]} value={material} select={onMaterial}/>}
    <FinishSwitch label={`${name} color`} options={[['natural','Natural'],['black','Black'],['white','White']]} value={finish} select={v=>onColor(v)}>
      <label className="railColor" data-custom={finish.startsWith('#')} title={`Custom ${name.toLowerCase()} color · ${color}`}>
        <input type="color" aria-label={`Custom ${name.toLowerCase()} color`} value={color} onChange={e=>onColor(e.currentTarget.value,`pergola-${name}`)}/></label>
    </FinishSwitch>
  </div>;
}

export default function PergolaPanel(props:PanelProps){
  const lean=leanOf(props.house),{close,open}=props;
  return lean?<Settings {...props} lean={lean}/>:<PanelFrame id="pergola" className="toolSheet pergolaPanel" title="Pergola" close={close}>
    <div className="toolEmpty"><Fence/><p>There is no straight wall towards the garden for a pergola to lean on.</p>
      <small>It needs about two metres of wall with two metres of open ground before it. Give the plot more room in Garden, or change the walls in the Plan editor.</small>
      <button className="primary" onClick={()=>open('garden')}>Set the size of the plot</button></div>
  </PanelFrame>;
}
function Settings({house,state,tour,design,message,close,lean}:PanelProps&{lean:Lean}){
  const [section,setSection]=useState<typeof sections[number]>('Roof'),saved=house.design.pergola,stored=pergolaOf(saved,lean.at);
  const select=(change:Partial<PergolaChoice>,note:string,gesture?:string)=>design({pergola:{...saved,...change}},note,gesture),size=(field:PergolaMeasure)=>(v:number)=>select({[field]:v},`Pergola: ${fields[field][0].toLowerCase()} ${v} ${fields[field][1]}`,`pergola-${field}`);
  // The furniture makes way for the feet, which takes a moment.
  const [wideNow,setWide]=usePatient(stored.width,size('width')),[deepNow,setDeep]=usePatient(stored.depth,size('depth')),d={...stored,width:wideNow,depth:deepNow},set:Partial<Record<PergolaMeasure,(v:number)=>void>>={width:setWide,depth:setDeep};
  // Go to where it stands, unless it is in the picture already.
  useEffect(()=>{
    if(!(state.mode==='cutaway'&&state.level===house.ground)&&!/^(garden|pergola)-/.test(state.stop)&&!seeFrom(tour,house,lean,'garden'))seeFrom(tour,house,lean,'above');
  },[]);
  const {width,depth,height,clear}=pergolaLayout(d,lean.at),wide=Math.floor(lean.at.width*100),deep=Math.floor(lean.at.depth*100),{under}=lean.at,high=Math.round((under??9)*100);
  const limits=(field:PergolaMeasure):readonly [number,number]=>{const [lo,hi]=pergolaRanges[field];return field==='width'?[Math.min(lo,wide),Math.min(hi,wide)]:field==='depth'?[Math.min(lo,deep),Math.min(hi,deep)]:field==='height'?[Math.min(lo,high),Math.min(hi,high)]:[lo,hi];};
  const measure=(field:PergolaMeasure)=>{const [label,unit]=fields[field],[min,max]=limits(field);return <Measure key={field} label={label} name={`Pergola: ${label.toLowerCase()}`} value={d[field]} min={min} max={max} unit={unit} update={set[field]??size(field)}/>;};
  const views:readonly [id:string,name:string,title:string,show:()=>void][]=[
    ['pergola-garden','Garden','Under the pergola, from the garden',()=>{if(!seeFrom(tour,house,lean,'garden'))message('There is no free spot in the garden to see it from.');}],
    ['pergola-above','Above','From above the garden',()=>{seeFrom(tour,house,lean,'above');}],
    ['pergola-inside','Inside','Through the glass, from inside',()=>{if(!seeFrom(tour,house,lean,'inside'))message('There is no free spot behind this wall.');}],
  ];
  return <PanelFrame id="pergola" className="toolSheet pergolaPanel pergolaTool" title="Pergola" close={close} detail={`${lean.at.width.toFixed(2)} m of wall towards the garden`}
    tools={d.on?<button className="hidePergola" aria-label="Hide the pergola" title="Hide it and keep its settings" onClick={()=>select({on:false},'Pergola hidden')}><EyeOff/>Hide</button>:undefined}
    reset={d.on?{label:'Back to the first settings',disabled:JSON.stringify({...defaultPergola,...saved,on:true})===JSON.stringify({...defaultPergola,on:true}),run:()=>design({pergola:{on:true}},'Pergola: first settings')}:undefined}>
    <div className="pergolaStats"><span>{width.toFixed(2)} × {depth.toFixed(2)} × {height.toFixed(2)} m</span><strong>{(width*depth).toFixed(2)} m²</strong></div>
    <PergolaMap house={house} lean={lean} choice={d}/>
    {!d.on&&<div className="pergolaStart">
      <p>Add shade outside the garden windows. Compare fixed slats, tilting louvers and retractable fabric.</p>
      <button className="primary" onClick={()=>select({on:true},'Pergola')}><Plus/>{saved?'Show the pergola':'Add a pergola'}</button>
    </div>}
    <div className="stairViews outsideViews" role="group" aria-label="Viewpoints">{views.map(([id,name,title,show])=><button key={id} title={title} aria-pressed={state.stop===id} onClick={show}>{name}<ArrowUpRight/></button>)}</div>
    {d.on&&<>
      <div className="seg compactTabs" role="group" aria-label="Pergola settings">{sections.map(name=><button key={name} aria-pressed={name===section} onClick={()=>setSection(name)}>{name}</button>)}</div>
      <div className="pergolaCover" data-shown={section==='Roof'}>
        <div role="group" aria-label="Roof type" className="coverTypes">
          {covers.map(([key,label,path])=><button key={key} aria-pressed={d.type===key} onClick={()=>select({type:key},`Pergola: ${label.toLowerCase()}`)}><svg viewBox="0 0 44 20" aria-hidden="true"><path d={path}/></svg>{label}</button>)}
        </div>
        {measure(adjust[d.type])}
      </div>
      <div className="pergolaMaterials" data-shown={section==='Materials'}>
        <Finish name="Frame" material={d.frame} finish={d.frameColor} onMaterial={v=>select({frame:v},`Pergola frame: ${v}`)} onColor={(v,gesture)=>select({frameColor:colorOf(v)},'Pergola frame color',gesture)}/>
        <Finish name="Roof" material={d.type==='fabric'?'fabric':d.roof} finish={d.roofColor} onMaterial={v=>select({roof:v},`Pergola roof: ${v}`)} onColor={(v,gesture)=>select({roofColor:colorOf(v)},'Pergola roof color',gesture)}/>
      </div>
      <div className="pergolaSize" data-shown={section==='Size'}>
        {measure('width')}{measure('depth')}{measure('height')}
        <FinishSwitch label="Position" value={d.align} select={align=>select({align},'Pergola position')} options={[['west','Left'],['center','Center'],['east','Right']]}/>
        <p>Clear height under the beams: <b>{clear.toFixed(2)} m</b>.{under!==undefined&&' The floor above reaches out over it, so it cannot be higher.'}</p>
      </div>
    </>}
  </PanelFrame>;
}
/** A colour of one's own, always as #rrggbb. */
const colorOf=(v:string)=>v.startsWith('#')?railColor(v.toLowerCase() as RailFinish):v;

/** Stand before the pergola, behind the glass it leans on, or high above the garden. False if there is no room to stand. */
function seeFrom(tour:PanelProps['tour'],house:House,lean:Lean,where:'garden'|'inside'|'above'){
  const {walk}=tour.model,level=house.ground,d=pergolaOf(house.design.pergola,lean.at),{bounds:r}=pergolaLayout(d,lean.at),mid=(r.x+r.X)/2,out=onSheet(lean,mid,r.Y+2.4),wall=onSheet(lean,mid,0),within=onSheet(lean,mid,-2.6);
  if(where==='above'){
    const k=Math.max(.8,(r.X-r.x)/8);
    tour.look({id:'pergola-above',name:'Pergola from above',level,pos:onSheet(lean,mid+4.2*k,r.Y/2+11*k),look:onSheet(lean,mid,r.Y/2),pitch:-.6,fov:60,kind:'above',high:8.8*k});
    return true;
  }
  const pos=where==='garden'?walk.near(level,...out,4):walk.near(level,...within,2.2),ahead:Pt=onSheet(lean,mid,9);
  if(pos)tour.look({id:`pergola-${where}`,name:where==='garden'?'Pergola':'Pergola from inside',level,pos,look:where==='garden'?wall:ahead,pitch:where==='garden'?.07:.02,fov:where==='garden'?94:84,kind:'outside'});
  return !!pos;
}
/** The house, the garden and the shade over it, seen from above. */
function PergolaMap({house,lean,choice}:{house:House;lean:Lean;choice:PergolaChoice}){
  const plan=gardenPlan(house),{survey:s}=plan,{bounds:r,posts}=pergolaLayout(choice,lean.at),at=(u:number,v:number)=>{const [x,y]=onSheet(lean,u,v);return [x,-y];},m=1.1,W=lean.at.width+2*m,H=lean.at.depth+1.5+m;
  const trace=(p:readonly (readonly number[])[])=>`M${p.map(q=>q.join(' ')).join('L')}Z`,box=(x:number,y:number,X:number,Y:number)=>trace([at(x,y),at(X,y),at(X,Y),at(x,Y)]);
  const slats=choice.type==='slats'?Math.floor(choice.width/22):0;
  // The wall lies at the bottom of the picture, whichever way the garden is.
  return <svg className="pergolaMap" viewBox={`${-m} ${-lean.at.depth-m} ${W} ${H}`} role="img" aria-label={`Pergola of ${(choice.width/100).toFixed(2)} by ${(choice.depth/100).toFixed(2)} metres on a wall of ${lean.at.width.toFixed(2)} metres`}>
    <g transform={`rotate(${lean.deg}) translate(${-lean.x} ${lean.y})`}>
      <path className="pergolaGround" d={plan.paving.map(p=>trace(p.shape.map(([x,y])=>[x,-y]))).join('')}/>
      {plan.pool&&<path className="pergolaWater" d={trace([[plan.pool.water.x,-plan.pool.water.y],[plan.pool.water.X,-plan.pool.water.y],[plan.pool.water.X,-plan.pool.water.Y],[plan.pool.water.x,-plan.pool.water.Y]])}/>}
      <path className="pergolaHouse" d={s.built.map(p=>trace(p.map(([x,y])=>[x,-y]))).join('')}/>
      <path className="pergolaGround" d={s.terraces.map(r=>trace(r.poly.map(([x,y])=>[x,-y]))).join('')}/>
      <path className="pergolaWalls" d={s.walls.map(p=>trace(p.map(([x,y])=>[x,-y]))).join('')}/>
      <g className="pergolaShade" data-on={choice.on}>
        <path d={box(r.x,r.y,r.X,r.Y)}/>
        {Array.from({length:slats},(_,i)=>{const u=r.x+(r.X-r.x)*(i+.5)/slats,[x,y]=at(u,r.y),[X,Y]=at(u,r.Y);return <path key={i} className="pergolaSlat" d={`M${x} ${y}L${X} ${Y}`}/>;})}
        {posts.map((q,i)=><path key={i} className="pergolaPost" d={box(q.x-.03,q.y-.03,q.X+.03,q.Y+.03)}/>)}
      </g>
    </g>
  </svg>;
}
