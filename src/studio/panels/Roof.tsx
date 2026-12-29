import { useEffect,useMemo,useState } from 'react';
import { ArrowUpRight,RotateCw,TriangleAlert } from 'lucide-react';
import { Vector3 } from 'three';
import { defaultRoof,type Pt,type Roof } from '../../house/model';
import { roofPlan } from '../../house/roof';
import { PanelFrame,SwitchHeading,Views } from '../controls';
import { windOf } from '../furniture/apertures';
import { RoomIcon } from '../icons';
import { Measure } from '../Measure';
import { ElevationDrawing,KindSketch,RidgeSketch } from '../roof/drawings';
import { angleOf,elevation,ridgeWays,sidesOf } from '../roof/elevation';
import { useTrial } from '../useTrial';
import type { PanelProps } from './types';
import './toolSheet.css';
import './roof.css';

const kinds=[['flat','Flat'],['gable','Gable'],['hip','Hip']] as const,wayNames={auto:'Automatic',x:'Left to right',y:'Front to back'} as const;
/** Percent, and centimetres. */
const pitches=[10,120] as const,overhangs=[0,100] as const,/** Clay tiles on a flatter roof let driving rain in. */leastTiles=30;
const metres=(m:number)=>`${m.toFixed(2)} m`,range=([min,max]:readonly [number,number],value:number)=>({value,min:Math.min(min,value),max:Math.max(max,value)});
const same=(a:Roof,b:Roof)=>(Object.keys(b) as (keyof Roof)[]).every(k=>a[k]===b[k]);

export default function RoofPanel({house,state,tour,edit,close,open}:PanelProps){
  const [shown,attempt]=useTrial(house,edit),[turn,setTurn]=useState(0),built=house.floors.length>0,last=house.floors.length-1;
  const sides=useMemo(()=>built?sidesOf(house):[],[house.floors]),out=sides[turn%4] as Pt|undefined,ways=useMemo(()=>ridgeWays(house),[house.floors]);
  const drawn=useMemo(()=>out&&elevation(shown,out),[shown.floors,shown.roof,out]);
  /** The whole house, from a side or from above. */
  const look=(from?:Pt)=>{
    const {site,levels}=tour.model,{house:b}=site,high=levels[last].plan.z+levels[last].plan.floor.rise,size=Math.max(b.X-b.x,b.Y-b.y,high*1.5)*Math.max(1,1.04*tour.canvas.clientHeight/Math.max(1,tour.canvas.clientWidth))*2.2;
    tour.mode('house');
    tour.aimAt(new Vector3((b.x+b.X)/2,high*.5,-(b.y+b.Y)/2),(from?new Vector3(from[0]*.93,.34,-from[1]*.93):new Vector3(0,1,.02)).multiplyScalar(size));
  };
  const under=()=>{const stop=tour.stops[last]?.[0];if(stop)tour.look({...stop,id:'roof:rafters',name:'Under the rafters',pitch:.2});};
  useEffect(()=>{if(built&&state.mode!=='house')tour.mode('house');},[]);
  if(!built||!drawn||!out)return <PanelFrame id="roof" className="toolSheet" title="Roof" close={close}><div className="toolEmpty"><RoomIcon room="roof"/><p>There is nothing to put a roof on yet.</p><small>Draw the first floor in the Plan editor.</small></div></PanelFrame>;

  const {roof}=shown,plan=roofPlan(shown),pitched=roof.kind!=='flat',side=`Seen from the ${windOf(out,house.site.bearing)}`,over=Math.round(roof.eaves*100),room=plan?Math.floor(plan.eaves*100+1e-6):over;
  const change=(next:Partial<Roof>,note:string)=>edit(h=>({...h,roof:{...h.roof,...next}}),note);
  const slide=(next:Partial<Roof>,note:string,key:string)=>attempt(h=>({...h,roof:{...h.roof,...next}}),note,`roof-${key}`);
  const choice=new Set(ways.map(w=>JSON.stringify(w.lines.map(l=>[l.kind,l.a,l.b])))).size>1;
  return <PanelFrame id="roof" className="toolSheet roofTool" title="Roof" detail={pitched?`${roof.kind==='gable'?'Gable':'Hip'} roof · ${roof.pitch}%`:'Flat roof'} close={close}
    reset={{label:'Reset the roof',disabled:same(house.roof,defaultRoof),run:()=>edit(h=>({...h,roof:defaultRoof}),'Roof: reset')}}>
    <div className="seg roofKinds" role="group" aria-label="Kind of roof">
      {kinds.map(([kind,name])=><button key={kind} aria-pressed={roof.kind===kind} onClick={()=>{if(roof.kind!==kind)change({kind},`Roof: ${name.toLowerCase()}`);}}><KindSketch kind={kind}/>{name}</button>)}
    </div>
    <section className="toolCard" aria-label="The house from the side">
      <div className="wallHeading"><button className="wallJump eyebrow" title="See the house from this side" onClick={()=>look(out)}>{side}<ArrowUpRight/></button>
        <button className="iconButton" aria-label="Turn the drawing to the next side" title="Next side" onClick={()=>setTurn((turn+1)%4)}><RotateCw/></button></div>
      <ElevationDrawing e={drawn} title={side}/>
      <div className="wallHeading"><span>{pitched&&plan?'Ridge above the ground':'Top of the roof above the ground'}</span><output>{metres(drawn.top)}</output></div>
      {pitched&&!plan&&<small>The top floor has no closed rooms, so there is nothing to put a pitched roof on.</small>}
      {!pitched&&<small>A flat roof with a low wall around it. Choose gable or hip for a roof with tiles.</small>}
    </section>

    {pitched&&<section className="toolCard" aria-label="Slope">
      <Measure label="Pitch" name="Pitch of the roof" unit="%" {...range(pitches,roof.pitch)} update={v=>slide({pitch:v},'Roof: pitch','pitch')}/>
      <div className="wallHeading"><span>Angle</span><output>{angleOf(roof.pitch).toFixed(1)}°</output></div>
      {roof.pitch<leastTiles&&<p className="toolWarn"><TriangleAlert aria-hidden="true"/><span>Clay tiles need about {leastTiles}% to keep driving rain out.</span></p>}
      <Measure label="Overhang" name="Overhang of the roof" {...range(overhangs,over)} update={v=>slide({eaves:v/100},'Roof: overhang','eaves')}/>
      {room<over&&<small>A narrow niche or courtyard leaves room for {room} cm.</small>}
    </section>}

    {roof.kind==='gable'&&choice&&<section className="toolCard" aria-label="Direction of the ridge">
      <h3>Ridge</h3>
      <div className="seg ridgeWays" role="group" aria-label="Direction of the ridge">
        {ways.map(({way,rings,lines})=><button key={way} aria-pressed={roof.ridge===way} onClick={()=>{if(roof.ridge!==way)change({ridge:way},`Roof: ridge ${way==='auto'?'as it fits best':wayNames[way].toLowerCase()}`);}}><RidgeSketch {...{rings,lines}}/>{wayNames[way]}</button>)}
      </div>
      <small>The roof from above, the front of the plan at the bottom. The thick line is the ridge.</small>
    </section>}

    {pitched&&<section className="toolCard" aria-label="Under the roof">
      <SwitchHeading label="Visible rafters" on={roof.vaulted} toggle={()=>change({vaulted:!roof.vaulted},`Visible rafters: ${roof.vaulted?'off':'on'}`)}><h3>Visible rafters</h3></SwitchHeading>
      <small>{roof.vaulted?'The rooms of the top floor are open up to the timber of the roof.':'The top floor has a flat ceiling under the roof.'} <button className="toolLink" onClick={()=>open('heights')}>Its height is in Heights</button></small>
    </section>}

    <Views views={[{name:'Exterior',show:()=>tour.mode('house')},{name:'From above',title:'The roof from above',show:()=>look()},...roof.vaulted&&plan?[{name:'Rafters',title:'Under the rafters',show:under}]:[]]}/>
  </PanelFrame>;
}
