import { useEffect,useMemo,useRef,useState,type PointerEvent,type ReactNode } from 'react';
import { ArrowUpRight,ImagePlus,LocateFixed,MapPin,Trash2 } from 'lucide-react';
import { gardenPlan } from '../../garden/compose';
import { boundaries,shrinkPhoto,type Boundary } from '../../garden/photos';
import { boundaryStop,type StopId } from '../../garden/stops';
import { YardMap } from '../../garden/YardMap';
import type { Site } from '../../house/model';
import { FinishSwitch,NumberField,PanelFrame,SwitchHeading } from '../controls';
import { Measure } from '../Measure';
import type { PanelProps } from './types';
import './toolSheet.css';
import './garden.css';
import './site.css';

const cities:readonly [name:string,latitude:number,longitude:number][]=[
  ['Tel Aviv',32.0853,34.7818],['Jerusalem',31.7683,35.2137],['Haifa',32.794,34.9896],['Beersheba',31.253,34.7915],['Eilat',29.5577,34.9519],
  ['Athens',37.9838,23.7275],['Berlin',52.52,13.405],['London',51.5074,-.1278],['Madrid',40.4168,-3.7038],['Paris',48.8566,2.3522],['Rome',41.9028,12.4964],['Stockholm',59.3293,18.0686],
  ['New York',40.7128,-74.006],['Chicago',41.8781,-87.6298],['Los Angeles',34.0522,-118.2437],['Toronto',43.6532,-79.3832],['Mexico City',19.4326,-99.1332],['São Paulo',-23.5505,-46.6333],['Buenos Aires',-34.6037,-58.3816],
  ['Dubai',25.2048,55.2708],['Delhi',28.6139,77.209],['Singapore',1.3521,103.8198],['Tokyo',35.6762,139.6503],['Sydney',-33.8688,151.2093],['Cape Town',-33.9249,18.4241],
];
const winds=['north','north-east','east','south-east','south','south-west','west','north-west'],windOf=(deg:number)=>winds[Math.round(((deg%360)+360)%360/45)%8];
const sideNames:Record<Boundary,string>={left:'Left side',right:'Right side',rear:'Far side'};
const views=[['front-street','Street','From the street'],['front-door','Front door','Front door'],['garden-terrace','Garden','Garden'],['garden-above','Above','Garden from above']] as const satisfies readonly (readonly [StopId,string,string])[];
const round=(v:number)=>Math.round(v*1e4)/1e4,whole=(deg:number)=>((Math.round(deg)%360)+360)%360,north=(deg:number)=>`Top of the plan looks ${windOf(deg)}`;

export default function SitePanel({house,state,tour,design,edit,visit,message,close,files}:PanelProps){
  const {site}=house,bearing=whole(site.bearing),[address,setAddress]=useState<string|null>(null),[asking,setAsking]=useState(false),stops=new Set(tour.model.site.stops.map(s=>s.id));
  const change=(next:Partial<Site>,note:string,gesture?:string)=>edit(h=>(Object.keys(next) as (keyof Site)[]).every(k=>h.site[k]===next[k])?h:{...h,site:{...h.site,...next}},note,gesture);
  const store=()=>{if(address!==null)change({address:address.replace(/\s+/g,' ').trim().slice(0,200)},'Address');setAddress(null);};
  const place=address??site.address,map=`https://www.google.com/maps/search/?${new URLSearchParams({api:'1',query:place.trim()||`${site.latitude},${site.longitude}`})}`;
  const city=cities.find(([,a,b])=>Math.abs(a-site.latitude)<.02&&Math.abs(b-site.longitude)<.02)?.[0]??'';
  function locate(){
    if(!navigator.geolocation){message('This browser cannot tell where you are. Choose a city or type the numbers.');return;}
    setAsking(true);
    navigator.geolocation.getCurrentPosition(p=>{
      setAsking(false);change({latitude:round(p.coords.latitude),longitude:round(p.coords.longitude)},'Location');
    },e=>{
      setAsking(false);message(e.code===e.PERMISSION_DENIED?'The browser may not tell where you are. Choose a city or type the numbers instead.':'Your location could not be found. Choose a city or type the numbers instead.');
    },{timeout:12000,maximumAge:600000});
  }
  return <PanelFrame id="site" className="toolSheet sitePanel" title="Site" close={close} detail={site.address?<span dir="auto">{site.address}</span>:'Place, direction and surroundings'}>
    <div className="stairViews outsideViews" role="group" aria-label="Viewpoints">
      {views.filter(([id])=>stops.has(id)).map(([id,label,title])=><button key={id} title={title} aria-pressed={state.stop===id} onClick={()=>visit(id)}>{label}<ArrowUpRight/></button>)}
    </div>
    <section className="toolCard" aria-label="Address">
      <label className="siteField"><span>Address</span>
        <input dir="auto" value={place} maxLength={200} placeholder="Street, number, town" autoComplete="off" onChange={e=>setAddress(e.currentTarget.value)} onBlur={store} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>
      <a className="siteLink" href={map} target="_blank" rel="noopener noreferrer"><MapPin/>{place.trim()?'Open in Google Maps':'Open the place below in Google Maps'}<ArrowUpRight/></a>
      <small>The map opens in a new tab. The address stays in your plan and is sent only when you open the link.</small>
    </section>
    <section className="toolCard" aria-label="Street and neighbours">
      <SwitchHeading label="Street and neighbours" on={site.street} toggle={()=>change({street:!site.street},site.street?'Street and neighbours hidden':'Street and neighbours')}><h3>Street and neighbours</h3></SwitchHeading>
      <small>{site.street?'A quiet street with ordinary houses, seen while walking. It is not your real street.':'Open grass around the plot.'}</small>
    </section>
    <section className="toolCard" aria-label="Sun and direction">
      <h3>Where is north?</h3>
      <small>Most drawings have an arrow that points north. Turn the ring until its N points the same way: the sun and its shadows follow it.</small>
      <Compass house={house} turn={v=>change({bearing:v},north(v),'bearing')}/>
      <p className="siteWinds" role="status">The top of the plan looks <b>{windOf(bearing)}</b>, the street side <b>{windOf(bearing+180)}</b>.</p>
      <FinishSwitch label="Top looks" value={bearing} options={[[0,'North'],[90,'East'],[180,'South'],[270,'West']]} select={v=>change({bearing:v},north(v))}/>
      <Measure label="Exact angle" name="Direction of the top of the plan, clockwise from north" value={bearing} min={0} max={359} unit="°" update={v=>change({bearing:v},north(v),'bearing')}/>
      <label className="siteField"><span>Nearest city</span>
        <select value={city} onChange={e=>{const c=cities.find(q=>q[0]===e.currentTarget.value);if(c)change({latitude:c[1],longitude:c[2]},`Location: ${c[0]}`);}}>
          {!city&&<option value="">Your own place</option>}{cities.map(([name])=><option key={name}>{name}</option>)}</select></label>
      <div className="siteNumbers">
        <NumberField label="Latitude" value={site.latitude} unit="°" step={.01} min={-89} max={89} update={v=>change({latitude:round(v)},'Location')}/>
        <NumberField label="Longitude" value={site.longitude} unit="°" step={.01} min={-180} max={180} update={v=>change({longitude:round(v)},'Location')}/>
      </div>
      <button className="siteButton" onClick={locate} disabled={asking}><LocateFixed/>{asking?'Looking…':'Use my location'}</button>
    </section>
    <section className="toolCard" aria-label="Your own photographs">
      <h3>Your own photographs</h3>
      <small>Show the real neighbours: a photograph stands along each side of the plot, from the ground up. Wide pictures taken from the middle of the plot look best.</small>
      {boundaries.map(side=><Photo key={side} side={side} id={house.design.photos?.[side]} files={files} message={message}
        choose={id=>design({photos:{...house.design.photos,[side]:id}},`Photograph: ${sideNames[side].toLowerCase()}`)}
        remove={()=>{const {[side]:_,...rest}=house.design.photos??{};design({photos:Object.keys(rest).length?rest:undefined},`Photograph removed: ${sideNames[side].toLowerCase()}`);}}
        see={()=>{
          const stop=boundaryStop(gardenPlan(house),house.ground,side,sideNames[side]);
          if(stop)tour.look(stop);else message('There is no open ground to see it from.');
        }}/>)}
    </section>
  </PanelFrame>;
}

/** The plot in a ring with the points of the compass. Drag the ring to turn north. */
function Compass({house,turn}:Pick<PanelProps,'house'>&{turn(bearing:number):void}){
  const ring=useRef<SVGSVGElement>(null),held=useRef<{id:number;from:number;bearing:number}|null>(null),{bearing}=house.site;
  const plan=useMemo(()=>gardenPlan(house),[house.floors,house.site,house.design.pergola]),{plot:p}=plan.survey,r=Math.hypot(p.X-p.x,p.Y-p.y)/2,k=68/r,at=(e:PointerEvent)=>{
    const b=ring.current!.getBoundingClientRect();
    return Math.atan2(e.clientX-b.left-b.width/2,b.top+b.height/2-e.clientY)*180/Math.PI;
  };
  const marks:ReactNode[]=[];
  for(let i=0;i<72;i++)marks.push(<path key={i} d={`M0 -${i%18?i%2?92:90:88}V-95`} transform={`rotate(${i*5})`}/>);
  return <svg ref={ring} className="compass" viewBox="-108 -108 216 216" role="slider" tabIndex={0} aria-label="Direction of north" aria-valuemin={0} aria-valuemax={359} aria-valuenow={whole(bearing)} aria-valuetext={`The top of the plan looks ${windOf(bearing)}`}
    onKeyDown={e=>{const by=e.key==='ArrowLeft'||e.key==='ArrowDown'?1:e.key==='ArrowRight'||e.key==='ArrowUp'?-1:0;if(by){e.preventDefault();e.stopPropagation();turn(whole(bearing+by*(e.shiftKey?15:1)));}}}
    onPointerDown={e=>{if(e.button!==0)return;e.currentTarget.setPointerCapture(e.pointerId);held.current={id:e.pointerId,from:at(e),bearing};}}
    onPointerMove={e=>{const q=held.current;if(q?.id===e.pointerId){const v=whole(q.bearing-(at(e)-q.from));if(v!==whole(bearing))turn(v);}}}
    onPointerUp={()=>{held.current=null;}} onPointerCancel={()=>{held.current=null;}}>
    <g transform={`scale(${k}) translate(${-(p.x+p.X)/2} ${(p.y+p.Y)/2})`}><YardMap plan={plan} bare/></g>
    <g className="compassRing" transform={`rotate(${-bearing})`}>
      <circle r="86"/>{marks}
      {['N','E','S','W'].map((t,i)=><g key={t} transform={`rotate(${i*90}) translate(0 -80)`}><text className={i?undefined:'compassNorth'} transform={`rotate(${bearing-i*90})`} dy="4.6">{t}</text></g>)}
      <path className="compassArrow" d="M0 -106L6.5 -95H-6.5Z"/>
    </g>
  </svg>;
}

function Photo({side,id,files,message,choose,remove,see}:{side:Boundary;id?:string;choose(id:string):void;remove():void;see():void}&Pick<PanelProps,'files'|'message'>){
  const [url,setUrl]=useState(''),[busy,setBusy]=useState(false),input=useRef<HTMLInputElement>(null),name=sideNames[side];
  useEffect(()=>{
    let made='',alive=true;
    setUrl('');
    if(id)files.get(id).then(data=>{if(alive)setUrl(made=URL.createObjectURL(data));},()=>{if(alive)message(`The photograph of the ${name.toLowerCase()} could not be opened.`);});
    return ()=>{alive=false;if(made)URL.revokeObjectURL(made);};
  },[id]);
  async function take(file:File|undefined){
    if(!file||busy)return;
    setBusy(true);
    let data:Blob|undefined;
    try{data=await shrinkPhoto(file);}
    catch{message('This picture cannot be read here. Save it as JPG or PNG and try again.');}
    if(data)try{choose(await files.put(data));}
    catch(e){message(`The photograph could not be stored: ${e instanceof Error?e.message:String(e)}`);}
    setBusy(false);
  }
  return <div className="sitePhoto">
    {url?<button className="sitePicture" onClick={see} title={`See it from the garden`} aria-label={`${name}: see the photograph from the garden`}><img src={url} alt=""/></button>:<span className="sitePicture" aria-hidden="true"/>}
    <div><b>{name}</b>
      <div>
        <button className="siteButton" disabled={busy} onClick={()=>input.current?.click()}><ImagePlus/>{busy?'Storing…':id?'Replace':'Add photograph'}</button>
        {id&&<button className="siteButton" aria-label={`Remove the photograph of the ${name.toLowerCase()}`} title="Remove" onClick={remove}><Trash2/></button>}
      </div>
    </div>
    <input ref={input} className="sr" type="file" accept="image/*" tabIndex={-1} aria-label={`Photograph of the ${name.toLowerCase()}`} onChange={e=>{void take(e.currentTarget.files?.[0]);e.currentTarget.value='';}}/>
  </div>;
}
