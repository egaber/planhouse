import { useEffect,useState } from 'react';
import { ArrowUpRight,TriangleAlert } from 'lucide-react';
import { heightDefaults,heightRanges,minCurtainGap,minLedGap } from '../../house/ceiling';
import { eyeHeight } from '../../house/nav';
import { floorInText } from '../../house/scopes';
import { PanelFrame,SwitchHeading } from '../controls';
import { viewOf } from '../finishes/sights';
import { apart,asBefore,ceilingOf,clearRange,gardenAims,heightsOf,matchGlass,riseRange,roomDoubt,setClear,setRise,untouched } from '../heights/heights';
import { SectionDrawing } from '../heights/SectionDrawing';
import { RoomIcon } from '../icons';
import { Measure } from '../Measure';
import { useTrial } from '../useTrial';
import type { PanelProps } from './types';
import './toolSheet.css';
import './heights.css';

const metres=(m:number)=>`${m.toFixed(2)} m`,range=([min,max]:readonly [number,number],value:number)=>({value,min:Math.min(min,value),max:Math.max(max,value)});
export default function HeightsPanel({house,state,tour,design,edit,message,close,open}:PanelProps){
  const [shown,attempt]=useTrial(house,edit),[level,setLevel]=useState(state.level);
  const garden=()=>{
    const stop=viewOf(tour.model.walk,gardenAims(house),'heights:garden','Facing the garden');
    if(stop)tour.look(stop);else message('There is no full-height window on the ground floor to look through. Add one in Windows or in the Plan editor.');
  };
  // Ceilings are only seen from inside.
  useEffect(()=>{if(house.floors.length&&state.mode==='house')garden();},[]);
  if(!house.floors.length)return <PanelFrame id="heights" className="toolSheet" title="Heights" close={close}><div className="toolEmpty"><RoomIcon room="heights"/><p>This house has no floors yet.</p><small>Draw the first one in the Plan editor.</small></div></PanelFrame>;

  const {design:d}=shown,at=house.floors[level]?level:house.ground,floor=shown.floors[at],c=ceilingOf(shown),h=heightsOf(shown,at),doubt=roomDoubt(h.clear),off=apart(c),person=d.personHeight??heightDefaults.personHeight,drop=d.glazingDrop??0;
  const toNext=h.top?'Floor to roof':'Floor to floor',inRoom=h.open?'Wall height':'Clear height';
  const set=(change:Parameters<typeof design>[0],note:string)=>{setLevel(house.ground);design(change,note);};
  const slide=(key:'personHeight'|'glazingDrop'|'gypsumDrop'|'gypsumGap',v:number,note:string)=>{if(key!=='personHeight')setLevel(house.ground);attempt(q=>({...q,design:{...q.design,[key]:v}}),note,`heights-${key}`);};
  const already=c.glass?Math.round((c.bare-c.glass.drawn)*100):0;
  return <PanelFrame id="heights" className="toolSheet heightsTool" title="Heights" detail="Walking, floors, glass and ceiling" close={close}
    reset={{label:'Reset heights. The floors keep theirs',disabled:untouched(house.design),run:()=>design(asBefore,'Heights: reset')}}>
    <section className="toolCard">
      <div className="wallHeading"><h3>Walk</h3><small>Eyes at {metres(eyeHeight(person))}</small></div>
      <Measure label="Person" name="Person height" {...range(heightRanges.personHeight,person)} update={v=>slide('personHeight',v,'Person height')}/>
      <SwitchHeading label="Third-person walk" on={!!d.thirdPerson} toggle={()=>design({thirdPerson:d.thirdPerson?undefined:true},`Third-person walk: ${d.thirdPerson?'off':'on'}`)}><b>Third-person walk</b></SwitchHeading>
      <small>{d.thirdPerson?'Follow Noam from behind, walking, sitting or lying down. V changes the view. Tight spaces return you to eye level.':'See through the person’s eyes. V changes the view.'}</small>
    </section>

    <section className="toolCard">
      <div className="wallHeading"><h3>Floors</h3>{!h.open&&<small>Slab {h.slab} cm</small>}</div>
      {house.floors.length>1&&<div className="seg heightFloors" role="group" aria-label="Floor">{house.floors.map((f,i)=><button key={f.id} aria-pressed={i===at} aria-label={f.name} title={f.name} onClick={()=>setLevel(i)}>{f.tag}</button>)}</div>}
      <SectionDrawing house={shown} level={at} ceiling={c}/>
      {!h.open&&<Measure label={toNext} name={`${toNext}, ${floor.name}`} {...range(riseRange,h.rise)} update={v=>attempt(q=>setRise(q,at,v),`${floor.name}: ${toNext.toLowerCase()}`,`rise-${floor.id}`)}/>}
      <Measure label={inRoom} name={`${inRoom}, ${floor.name}`} {...range(clearRange,h.clear)} update={v=>attempt(q=>setClear(q,at,v),`${floor.name}: ${inRoom.toLowerCase()}`,`clear-${floor.id}`)}/>
      {h.open&&<small>The rafters start at this height at the outer walls. The rooms are open up to them.</small>}
      {h.steps&&<small>The stairs climb it in {h.steps.count} steps of {h.steps.height} cm.</small>}
      {doubt&&<p className="toolWarn"><TriangleAlert aria-hidden="true"/><span>{doubt}</span></p>}
      {h.cut>0&&<small>{h.cut===1?'One opening is':`${h.cut} openings are`} higher than {h.open?'these walls':'this ceiling'} and end{h.cut===1?'s':''} there.</small>}
    </section>

    <section className="toolCard">
      <div className="wallHeading"><h3>Glass on {floorInText(house.floors[house.ground].name)}</h3><button className="wallJump eyebrow" onClick={garden}>Garden view<ArrowUpRight/></button></div>
      {c.glass?<>
        <Measure label="Lower by" name="Lower the full-height glass" {...range(heightRanges.glazingDrop,drop)} update={v=>slide('glazingDrop',v,'Full-height glass: lowered')}/>
        <div className="wallHeading"><span>Top of the glass</span><output>{metres(c.glass.top)}</output></div>
        {drop>0&&drop<=already&&<small>The glass already ends {already} cm below the bare ceiling. It comes down from there.</small>}
      </>:<small>There is no full-height glass on this floor. Windows with a sill have their own heights in Windows.</small>}
    </section>

    <section className="toolCard">
      <SwitchHeading label="Gypsum ceiling" on={c.on} disabled={c.open} toggle={()=>set({ceiling:c.on?undefined:'ground'},`Gypsum ceiling: ${c.on?'off':'on'}`)}><h3>Gypsum ceiling</h3></SwitchHeading>
      {c.open?<small>The rafters are in view here, so there is no ceiling to lower. <button className="toolLink" onClick={()=>open('roof')}>Change that in Roof</button></small>:<>
        <Measure label="Drop" name="Gypsum drop" {...range(heightRanges.gypsumDrop,c.drop)} disabled={!c.on} update={v=>slide('gypsumDrop',v,'Gypsum ceiling: drop')}/>
        <div className="wallHeading"><span>Finished ceiling</span><output>{metres(c.finished)}</output></div>
        <Measure label="Wall gap" name="Gap between the gypsum and the wall" {...range(heightRanges.gypsumGap,c.gap)} disabled={!c.on} update={v=>slide('gypsumGap',v,'Gypsum ceiling: wall gap')}/>
        <SwitchHeading label="Perimeter LEDs" on={c.led.on} disabled={!c.led.can} toggle={()=>set({perimeterLed:c.led.on?false:undefined},`Perimeter LEDs: ${c.led.on?'off':'on'}`)}><b>Perimeter LEDs</b></SwitchHeading>
        <SwitchHeading label="Concealed curtains" on={c.curtains.on} disabled={!c.curtains.can} toggle={()=>set({curtains:c.curtains.on?undefined:true},`Concealed curtains: ${c.curtains.on?'off':'on'}`)}><b>Concealed curtains</b></SwitchHeading>
        <small>{!c.on?'Turn the gypsum ceiling on to light its edge and hide curtains behind it.':!c.curtains.can?`LEDs need a gap of ${minLedGap} cm, curtain tracks ${minCurtainGap} cm.`:'Curtains hang in the gap, at the full-height glass.'}</small>
      </>}
    </section>

    {c.glass&&!c.open&&<section className="toolCard heightMatch">
      <small aria-live="polite">{off?`The glass ends ${Math.abs(off)} cm ${off>0?'above':'below'} the finished ceiling.`:'The glass ends at the finished ceiling.'}</small>
      <button disabled={!off} onClick={()=>{setLevel(house.ground);edit(matchGlass,'Glass matched to the ceiling');}}>Match glass to ceiling</button>
    </section>}
  </PanelFrame>;
}
