import { useEffect,useMemo,useRef,useState } from 'react';
import { MapPin,Pause,Play } from 'lucide-react';
import type { Design } from '../../house/model';
import { clock,placeOf,sunAt,type SunPosition } from '../../kit/solar';
import { PanelFrame,Views } from '../controls';
import { windOf } from '../furniture/apertures';
import { Measure } from '../Measure';
import { clocksAt,dayName,elsewhere,filmOf,positionOf,seasonsAt,sunAfter,utcName } from '../solar/day';
import { SunDial } from '../solar/SunDial';
import { useTrial } from '../useTrial';
import type { PanelProps } from './types';
import './toolSheet.css';
import './solar.css';

/** Minutes of the day in a millisecond of the film. A summer day takes about twenty seconds. */
const pace=.042;
const towards=(azimuth:number)=>{const a=azimuth*Math.PI/180;return windOf([Math.sin(a),Math.cos(a)],0);};
export default function SolarPanel({house,state,tour,design,edit,visit,close,open}:PanelProps){
  const [shown,attempt]=useTrial(house,edit),{site}=shown,sun=state.solar,place=useMemo(()=>placeOf(site),[site.latitude,site.longitude]);
  const [problem,setProblem]=useState(false),[playing,setPlaying]=useState(false),next=useRef<NonNullable<Design['sun']>>(undefined),timer=useRef<ReturnType<typeof setTimeout>>(undefined),write=useRef(edit);
  write.current=edit;
  function store(){
    clearTimeout(timer.current);
    const at=next.current;
    next.current=undefined;
    // The sun may have been put away in the meantime.
    if(at)write.current(h=>h.design.sun&&(h.design.sun.date!==at.date||h.design.sun.minute!==at.minute)?{...h,design:{...h.design,sun:at}}:h,'Sun & shadow','sun');
  }
  /** The picture follows at once, the plan when the hand rests. */
  function show({date,minute}:SunPosition){
    next.current={date,minute};tour.light(next.current);
    clearTimeout(timer.current);timer.current=setTimeout(store,250);
  }
  function update(change:Partial<NonNullable<Design['sun']>>,sliding=false){
    if(!sun)return;
    setPlaying(false);
    const to=sunAfter({...sun,...next.current},change,place,sliding);
    setProblem(!to);
    if(to)show(to);
  }
  useEffect(()=>{
    if(!house.design.sun)design({sun:{date:`${new Date().getFullYear()}-${seasonsAt(site.latitude)[1][1]}`,minute:17*60}},'Sun & shadow');
    return store;
  },[]);
  useEffect(()=>{
    if(!playing||!sun)return;
    const [first,end]=filmOf(sun),{date,bearing}=sun;
    let frame=0,began=0,drawn=0;
    const tick=(now:number)=>{
      began||=now;
      const minute=Math.min(end,Math.round(first+(now-began)*pace)),done=minute===end;
      if(done||now-drawn>45){
        const at=sunAt({date,minute,bearing},place);
        drawn=now;
        if(at)show(at);
      }
      if(done)setPlaying(false);else frame=requestAnimationFrame(tick);
    };
    frame=requestAnimationFrame(tick);
    return ()=>cancelAnimationFrame(frame);
  },[playing]);

  const stops=tour.stops[house.ground]??[],inside=stops.find(s=>s.kind!=='outside'&&s.kind!=='above'),has=(id:string)=>stops.some(s=>s.id===id);
  const views=<Views views={[...has('garden-terrace')?[{name:'Garden',show:()=>visit('garden-terrace')}]:[],...has('garden-above')?[{name:'Above',title:'Garden from above',show:()=>visit('garden-above')}]:[],{name:'Exterior',show:()=>tour.mode('house')},...inside?[{name:'Inside',title:inside.name,show:()=>visit(inside.id)}]:[]]}/>;
  if(!sun)return <PanelFrame id="solar" className="toolSheet solarPanel" title="Sun & shadow" close={close}>{views}</PanelFrame>;
  const clocks=clocksAt(place,sun.date),time=clock(sun.minute),long=1/Math.tan(sun.elevation*Math.PI/180);
  const turn=(bearing:number)=>attempt(h=>h.site.bearing===bearing?h:{...h,site:{...h.site,bearing}},'Direction of north','bearing');
  return <PanelFrame id="solar" className="toolSheet solarPanel sunTool" title="Sun & shadow" detail={`${clocks.name} (${utcName(sun.offset)})`} close={close}>
    {views}
    {state.mode==='cutaway'&&<p>The cutaway takes roofs and walls away. Choose Above or Inside to see the whole shadow of the house.</p>}
    <section className="toolCard" aria-label="Day and time">
      <div className="seg" role="group" aria-label="Season">
        {seasonsAt(site.latitude).map(([name,day])=><button key={name} title={dayName(`${sun.date.slice(0,4)}-${day}`)} aria-pressed={sun.date.endsWith(day)} onClick={()=>update({date:`${sun.date.slice(0,4)}-${day}`})}>{name}</button>)}
      </div>
      <div className="solarWhen">
        <input type="date" aria-label="Date" required min="2000-01-01" max="2099-12-31" value={sun.date} onChange={e=>update({date:e.currentTarget.value})}/>
        <input type="time" aria-label={`Time, ${clocks.name}`} required value={time} onChange={e=>update({minute:e.currentTarget.valueAsNumber/60000})}/>
      </div>
      <div className="sunFilm">
        <button className="iconButton" aria-label={playing?'Pause':'Play the day'} title={playing?'Pause':'Watch the sun go round, from morning to evening'} onClick={()=>setPlaying(!playing)}>{playing?<Pause/>:<Play/>}</button>
        <div className="solarDay">
          <div className="sunTrack" aria-hidden="true"><span style={{left:`${100*sun.sunrise/1439}%`,width:`${100*(sun.sunset-sun.sunrise)/1439}%`}}/></div>
          <input type="range" min="0" max="1439" value={sun.minute} aria-label="Time of day" aria-valuetext={`${time}, ${clocks.name}`} onChange={e=>update({minute:e.currentTarget.valueAsNumber},true)}/>
        </div>
      </div>
      <div className="sunTimes">
        <span>Sunrise<b>{clock(sun.sunrise)}</b></span>
        <button onClick={()=>update({minute:sun.noon},true)} title="Go to the time when the sun is highest">Solar noon<b>{clock(sun.noon)}</b></button>
        <span>Sunset<b>{clock(sun.sunset)}</b></span>
      </div>
      {problem&&<p role="alert">Choose a day from 2000 to 2099 and a time. In spring one hour of the night is skipped when the clocks go forward.</p>}
      <small>{place.by==='device'?'No city is near, so the clock of this device is used.':place.by==='longitude'?'No city is near, so the time follows the longitude, without daylight saving.':
        `${elsewhere(place,sun.date)?'These are the clocks at the house, not those of this device':'These are the clocks at the house'}${clocks.summer?', with daylight-saving time':''}.`}</small>
    </section>

    <section className="toolCard" aria-label="Sun and north">
      <div className="sunNow">
        <SunDial {...{house:shown,sun,place,turn}}/>
        <dl>{sun.elevation>0?<>
          <dt>Sun</dt><dd>{Math.round(sun.azimuth)%360}° {towards(sun.azimuth)}</dd>
          <dt>Height</dt><dd>{sun.elevation.toFixed(1)}°</dd>
          <dt>Shadows</dt><dd>{towards(sun.azimuth+180)}</dd>
          <dt>Length</dt><dd>{long>10?'over 10':long.toFixed(1)} × height</dd>
        </>:<dd className="noSun">The sun is down</dd>}</dl>
      </div>
      <Measure label="Top faces" name="Direction of the top of the plan, clockwise from north" value={Math.round(site.bearing)} min={0} max={359} unit="°" update={turn}/>
      <small>The top of the plan looks {windOf([0,1],site.bearing)}. Turn the ring until its N points the way it does on your drawing.</small>
    </section>
    <button className="sunPlace" onClick={()=>open('site')}><MapPin aria-hidden="true"/><span>{site.address?<bdi>{site.address}</bdi>:positionOf(site)}</span><b>Change in Site</b></button>
  </PanelFrame>;
}
