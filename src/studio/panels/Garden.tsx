import { useEffect,useMemo,useState } from 'react';
import { ArrowUpRight,Check,Eye,EyeOff,Minus,Pause,Plus,Wind } from 'lucide-react';
import { gardenPlan,type GardenPlan } from '../../garden/compose';
import { factsOf,sunDays,sunHours } from '../../garden/facts';
import { layoutOf,layouts } from '../../garden/layouts';
import { leanOf } from '../../garden/lean';
import type { StopId } from '../../garden/stops';
import { surveyOf } from '../../garden/survey';
import { poolSize,YardMap } from '../../garden/YardMap';
import type { House,YardLayout } from '../../house/model';
import { pergolaOf } from '../../kit/pergolaDesign';
import { PanelFrame } from '../controls';
import { Measure } from '../Measure';
import { usePatient } from './patient';
import type { PanelProps } from './types';
import './toolSheet.css';
import './garden.css';

const views=[['garden-above','Above','Garden from above'],['garden-terrace','Terrace','From the terrace'],['garden-pool','Pool','Across the water'],['garden-far','Far end','Back to the house']] as const satisfies readonly (readonly [StopId,string,string])[];
const where={rear:'behind the house',left:'left of the house',right:'right of the house',front:'before the house'} as const,roofs={slats:'Slats',louvers:'Louvers',fabric:'Fabric'} as const;
const sides=[['front','Street side'],['rear','Far side'],['left','Left'],['right','Right']] as const;
type Side=typeof sides[number][0];
const area=(v:number)=>v<.05?'None':`${v.toFixed(v<10?1:0)} m²`,hours=(v:number)=>`${(Math.round(v*2)/2).toFixed(1).replace('.0','')} h`;

/** Plans of all layouts on this plot: the chosen one at once, the rest one by one while nothing else is going on. */
function useGardens(house:House):ReadonlyMap<YardLayout,GardenPlan>{
  const {floors,ground,site:{front,rear,left,right,cars,yard},design:{pergola}}=house,[plans,setPlans]=useState<ReadonlyMap<YardLayout,GardenPlan>>(()=>new Map());
  const current=useMemo(()=>gardenPlan(house),[floors,ground,front,rear,left,right,cars,yard,pergola]);
  useEffect(()=>{
    const waiting=layouts.map(l=>l.id);
    const next=()=>{
      const id=waiting.shift();
      if(!id)return;
      const plan=gardenPlan(house,id);
      setPlans(known=>new Map(known).set(id,plan));timer=window.setTimeout(next,40);
    };
    let timer=window.setTimeout(next,260);
    return ()=>window.clearTimeout(timer);
  },[floors,ground,front,rear,left,right,cars,pergola]);
  return useMemo(()=>new Map(plans).set(yard,current),[plans,current]);
}
function Margin({side,label,value,edit}:{side:Side;label:string;value:number}&Pick<PanelProps,'edit'>){
  const [shown,set]=usePatient(value,v=>edit(h=>h.site[side]===v?h:{...h,site:{...h.site,[side]:v}},`Plot: ${label.toLowerCase()} ${v} m`,`plot-${side}`));
  return <Measure label={label} name={`Open ground, ${label.toLowerCase()}`} value={shown} min={0} max={40} step={.1} unit="m" update={set}/>;
}

export default function GardenPanel({house,state,tour,design,edit,visit,close,open}:PanelProps){
  const [comparing,setComparing]=useState(false),plans=useGardens(house),{site}=house,layout=layoutOf(site.yard),plan=plans.get(site.yard)!;
  const facts=factsOf(plan),sun=useMemo(()=>sunHours(plan,house),[plan,house.roof,site.latitude,site.longitude,site.bearing]),{plot}=surveyOf(house);
  const stops=new Set(tour.model.site.stops.map(s=>s.id)),shown=views.filter(([id])=>stops.has(id)),lean=leanOf(house),{pergola}=house.design,cover=lean&&pergola?.on?pergolaOf(pergola,lean.at):undefined;
  const w=plot.X-plot.x,d=plot.Y-plot.y;
  // Go to the garden, unless it is in the picture already.
  useEffect(()=>{
    const id=stops.has('garden-above')?'garden-above':'garden-terrace',strolling=state.mode==='walk'&&state.stop==='free'&&state.level===house.ground&&!state.roomId;
    if(!strolling&&!/^(garden|pergola|boundary)-/.test(state.stop)&&stops.has(id))visit(id);
  },[]);
  return <PanelFrame id="garden" className="toolSheet gardenPanel" title="Garden & pool" close={close} detail={`${w.toFixed(1)} × ${d.toFixed(1)} m · garden ${where[plan.aim.side]}`}>
    {shown.length>0&&<div className="stairViews outsideViews" role="group" aria-label="Garden views">
      {shown.map(([id,label,title])=><button key={id} title={title} aria-pressed={state.stop===id} onClick={()=>visit(id)}>{label}<ArrowUpRight/></button>)}
    </div>}
    <div className="yardCards" role="group" aria-label="Garden layout">
      {layouts.map(l=>{
        const p=plans.get(l.id),on=l.id===layout.id;
        return <button key={l.id} className="yardCard" data-yard-choice={l.id} aria-pressed={on} title={l.note} onClick={()=>edit(h=>h.site.yard===l.id?h:{...h,site:{...h.site,yard:l.id}},`Garden: ${l.name}`)}>
          <span className="yardPicture">{p?<YardMap plan={p} garden/>:<span className="yardWait"/>}{p?.dry&&<em>No room for a pool</em>}</span>
          <span className="yardName"><b>{l.name}</b>{on&&<Check aria-hidden="true"/>}</span>
        </button>;
      })}
    </div>
    <section className="yardDetail" aria-live="polite" aria-label={`${layout.name} details`}>
      <h3>{layout.name}</h3>
      <p>{layout.note}</p>
      {plan.dry?<p><b>There is no room for the pool of this layout, so it is left out.</b> Another layout, or more open ground below, may bring one back.</p>:<ul>
        {layout.pros.map(t=><li key={t} data-good=""><Plus aria-hidden="true"/>{t}</li>)}
        {layout.cons.map(t=><li key={t}><Minus aria-hidden="true"/>{t}</li>)}
      </ul>}
      <dl className="yardFacts">
        <div><dt>Pool</dt><dd>{poolSize(plan)||'None'}</dd></div>
        <div><dt>Water</dt><dd>{area(facts.water)}</dd></div>
        <div><dt>Lawn</dt><dd>{area(facts.lawn)}</dd></div>
        <div><dt>Paving</dt><dd>{area(facts.paving)}</dd></div>
        <div><dt>Wooden deck</dt><dd>{area(facts.deck)}</dd></div>
        <div><dt>Planting</dt><dd>{area(facts.planting)}</dd></div>
      </dl>
      <div className="yardSun">
        <span>Direct sun on the {plan.pool?'water':plan.lawns.length?'lawn':'garden'}</span>
        {sunDays.map(([day,label],i)=><div key={day}><i style={{height:`${Math.max(4,sun[i]/14*100)}%`}}/><b>{hours(sun[i])}</b>{label}</div>)}
      </div>
      {facts.distance!==undefined&&<p>{facts.distance.toFixed(1)} m from the nearest glass door to the water.</p>}
    </section>
    <section className="toolCard plotCard" aria-label="Size of the plot">
      <h3>Open ground around the house</h3>
      <PlotMap plan={plan}/>
      {sides.map(([side,label])=><Margin key={side} side={side} label={label} value={site[side]} edit={edit}/>)}
      <small>{(w*d).toFixed(0)} m² in all. With 0 m on a side, the house stands wall to wall with its neighbour.</small>
    </section>
    <div className="yardCover">
      <div><b>Pergola</b><span>{cover?`${(cover.width/100).toFixed(2)} × ${(cover.depth/100).toFixed(2)} m · ${roofs[cover.type]}`:lean?'Shade over the terrace':'Needs a straight wall towards the garden'}</span></div>
      {lean&&<button aria-pressed={!!cover} onClick={()=>design({pergola:{...pergola,on:!cover}},cover?'Pergola hidden':'Pergola')}>{cover?<><EyeOff/>Hide</>:<><Eye/>Show</>}</button>}
      <button aria-label="Edit the pergola" onClick={()=>open('pergola')}>Edit</button>
    </div>
    <div className="yardCover">
      <div><b>Breeze</b><span>{state.breeze?'Leaves, grass and water move while in view':'Still air and water'}</span></div>
      <button aria-label={state.breeze?'Pause the breeze':'Play the breeze'} aria-pressed={state.breeze} onClick={()=>tour.setBreeze(!state.breeze)}>{state.breeze?<><Pause/>Pause</>:<><Wind/>Play</>}</button>
    </div>
    <details className="yardMore" onToggle={e=>setComparing(e.currentTarget.open)}>
      <summary>Compare all six layouts</summary>
      {comparing&&<Comparison house={house} plans={plans} current={site.yard}/>}
      <p>Hours of sun are for a clear day at the place set in Site, averaged over the water or the lawn. They count the shade of this house, but not of neighbours, trees or the pergola.</p>
    </details>
    <p className="yardNote">These gardens are ideas. Check pool distances, fencing, structure and drainage with your architect and the pool builder.</p>
  </PanelFrame>;
}

/** The whole plot with the open ground on each side written on it. */
function PlotMap({plan}:{plan:GardenPlan}){
  const {plot:p,house:h}=plan.survey,size=Math.max(p.X-p.x,(p.Y-p.y)*1.25)/19,m=.7*size,metres=(v:number)=>v.toFixed(1),[x,y]=[(h.x+h.X)/2,(h.y+h.Y)/2],low=y-size*.85;
  const gaps:[number,number,number,boolean][]=[[x,(p.y+h.y)/2,h.y-p.y,true],[x,(h.Y+p.Y)/2,p.Y-h.Y,true],[(p.x+h.x)/2,low,h.x-p.x,false],[(h.X+p.X)/2,low,p.X-h.X,false]];
  return <svg className="yardMap plotMap" viewBox={`${p.x-m} ${-p.Y-m} ${p.X-p.x+2*m} ${p.Y-p.y+2*m+size*1.4}`} role="img" aria-label={`Plan of the plot, ${metres(p.X-p.x)} by ${metres(p.Y-p.y)} metres`}>
    <YardMap plan={plan} bare/>
    <text className="plotHouse" x={x} y={-y-size*.5} fontSize={Math.min(size,(h.X-h.x)/5.8)}>{metres(h.X-h.x)} × {metres(h.Y-h.y)}</text>
    {gaps.map(([u,v,gap,upright],i)=>gap>.05&&<g key={i} className="plotGap">
      <path d={upright?`M${u} ${-v-gap/2}V${-v+gap/2}`:`M${u-gap/2} ${-v}H${u+gap/2}`} strokeWidth={size*.09}/>
      <rect x={u-size*1.05} y={-v-size*.62} width={size*2.1} height={size*1.24} rx={size*.3}/><text x={u} y={-v+size*.32} fontSize={size*.9}>{metres(gap)}</text>
    </g>)}
    <text className="plotStreet" x={(p.x+p.X)/2} y={-p.y+m+size*.8} fontSize={size*.85}>Street</text>
  </svg>;
}
function Comparison({house,plans,current}:{house:House;plans:ReadonlyMap<YardLayout,GardenPlan>;current:YardLayout}){
  const list=layouts.flatMap(l=>{const p=plans.get(l.id);return p?[{l,p,f:factsOf(p),sun:sunHours(p,house)}]:[];});
  const rows:[string,(i:typeof list[number])=>string][]=[
    ['Pool',({p})=>poolSize(p).replace(' m','')||'None'],['Water',({f})=>area(f.water)],['Lawn',({f})=>area(f.lawn)],['Paving',({f})=>area(f.paving)],['Deck',({f})=>area(f.deck)],['Planting',({f})=>area(f.planting)],
    ['To the glass',({f})=>f.distance===undefined?'–':`${f.distance.toFixed(1)} m`],...sunDays.map(([,label],i)=>[`Sun ${label}`,({sun}:typeof list[number])=>hours(sun[i])] as [string,(i:typeof list[number])=>string]),
  ];
  return <div className="yardTable"><table>
    <thead><tr><th scope="col">Layout</th>{list.map(({l})=><th key={l.id} scope="col" data-current={l.id===current}>{l.name}</th>)}</tr></thead>
    <tbody>{rows.map(([label,value])=><tr key={label}><th scope="row">{label}</th>{list.map(i=><td key={i.l.id} data-current={i.l.id===current}>{value(i)}</td>)}</tr>)}</tbody>
  </table></div>;
}
