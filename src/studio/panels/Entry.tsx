import { useEffect,useRef,useState,type CSSProperties } from 'react';
import { DoorOpen,Plus } from 'lucide-react';
import type { DoorStyle,House } from '../../house/model';
import { entryDepths,entryRoom,oakEnd } from '../../house/entryUnit';
import { openingCentre,toWorld } from '../../house/geometry';
import { doorFinishes,doorHex,doorRanges,doorStyles,readDoorColor,woodFinishes,type DoorFinish } from '../../kit/frontDoor';
import { editOpening } from '../../plan/openings';
import { FinishSwitch,PanelFrame,Views } from '../controls';
import { addEntrance,dress,entrancesOf,leafOf,leastPair,ownLeaf,pairOf,resize,roomFor,sizeOf,turn,turnOf,type DoorSize,type Entrance } from '../entry/doors';
import { DoorDrawing } from '../entry/DoorDrawing';
import { addWardrobe,asPlanned,benchAt,depthFits,isPlain,moveBench,setDepth,setOak,sizesOf,unitFor,wardrobesOf,type BenchPlace,type Wardrobe } from '../entry/wardrobe';
import { WardrobeSketch } from '../entry/WardrobeSketch';
import { askStyles } from '../finishes/askStyles';
import { viewOf,type Aim } from '../finishes/sights';
import { Measure } from '../Measure';
import { sees } from '../sees';
import { useTrial } from '../useTrial';
import type { PanelProps } from './types';
import './toolSheet.css';
import './entry.css';

const icons:Record<DoorStyle,string>={
  paneled:'M3 2h16v28H3zM6 5h10v13H6zM6 21h10v6H6zM14 9v9',
  rustic:'M3 2h16v28H3zM6 5h10v10H6zM11 5v10M6 10h10M6 18v9M9.3 18v9M12.6 18v9M16 18v9',
  modern:'M3 2h16v28H3zM3 8h16M3 14h16M3 20h16M3 26h16M15 6v19',
  glazed:'M4 2h14v28H4zM6.5 4.5h9v11h-9zM6.5 17h9v9.5h-9zM11 4.5v22M6.5 10h9',
};
const lower=(s:string)=>s[0].toLowerCase()+s.slice(1);
/** The door from one side of its wall. */
function doorAim(e:Entrance,inside:boolean):Aim{
  const {frame:f}=e.plan,o=e.opening,side=inside?-e.out:e.out;
  return {level:e.level,at:toWorld(f,f.lo+o.at+o.w/2,side*(e.wall.t/2+.03)),height:o.h*.5,width:o.w+1,front:[-f.s*side,f.c*side],clear:.1,...(inside?{room:e.room}:{})};
}
function wardrobeAim(h:House,w:Wardrobe,bench:boolean):Aim{
  const {piece:p}=w,a=p.a*Math.PI/180,k=p.scale??1,u=bench?unitFor(h,w,h.design).seat:0;
  return {level:w.level,at:[p.x+(Math.cos(a)*u+Math.sin(a)*p.d/2)*k,p.y+(Math.sin(a)*u-Math.cos(a)*p.d/2)*k],height:1.15,width:bench?1.3:p.w*k+.4,front:[Math.sin(a),-Math.cos(a)],room:w.room};
}

export default function EntryPanel(props:PanelProps){
  const {house,state,tour,edit,message,close}=props,{walk}=tour.model,entrances=entrancesOf(house),wardrobes=wardrobesOf(house,state.level,entrances);
  const away=(q:Entrance)=>{const [x,y]=openingCentre(q.wall,q.opening);return Math.hypot(x-state.x,y-state.y);};
  const [tab,setTab]=useState<'door'|'wardrobe'>('door'),[unit,setUnit]=useState<string>();
  const [door,setDoor]=useState(()=>state.mode==='walk'?entrances.filter(q=>q.level===state.level&&away(q)<5).sort((a,b)=>away(a)-away(b))[0]?.id:undefined);
  const e=entrances.find(q=>q.id===door)??entrances[0],w=wardrobes.find(q=>q.id===unit)??wardrobes[0],atDoor=tab==='door';
  function show(aims:readonly Aim[],id:string,name:string){
    const stop=viewOf(walk,aims,id,name);
    if(stop)tour.look(stop);
    else message('There is no free spot to see it from. Move some furniture out of the way first.');
  }
  const seeDoor=(q:Entrance,inside=q.level!==house.ground)=>show([doorAim(q,inside),doorAim(q,!inside)],`entry:${q.id}${inside?':in':''}`,q.name);
  const seeWardrobe=(q:Wardrobe,bench=false)=>show([wardrobeAim(house,q,bench),wardrobeAim(house,q,false)],`entry:${q.id}${bench?':bench':''}`,bench?'Entry bench':'Entry wardrobe');
  useEffect(()=>{
    // Go to the front door, unless it is already in sight.
    if(e&&state.mode!=='cutaway'&&!sees(walk,state,e.level,openingCentre(e.wall,e.opening)))seeDoor(e);
  },[]);
  // Something new can be visited as soon as it is built.
  const added=useRef('');
  useEffect(()=>{
    if(!added.current||tour.model.house!==house)return;
    const q=entrances.find(p=>p.id===added.current),r=wardrobes.find(p=>p.id===added.current);
    added.current='';
    if(q)seeDoor(q);else if(r)seeWardrobe(r);
  });

  const pick=(list:readonly {id:string;name:string}[],value:string,label:string,choose:(id:string)=>void)=>list.length>1&&<label className="entryPick"><span>{label}</span>
    <select value={value} onChange={q=>choose(q.currentTarget.value)}>{list.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select></label>;
  const names=wardrobes.map((q,i)=>{const name=q.room?.name??house.floors[q.level].name;return {id:q.id,name:wardrobes.some(p=>p!==q&&(p.room?.name??house.floors[p.level].name)===name)?`${name} ${i+1}`:name};});
  const now=(h:House)=>entrancesOf(h).find(q=>q.id===e?.id);
  const reset=atDoor?e&&{label:'Reset the door',disabled:!e.opening.leaf&&!leafOf(house,e.opening).look,run:()=>edit(h=>{
    const q=now(h);
    return q?editOpening(resize(ownLeaf(h,q),q,{half:0}),h.floors[q.level].id,q.id,{leaf:undefined}):h;
  },'Front door: reset')}:w&&{label:'Reset the wardrobe',disabled:isPlain(w,house.design),run:()=>edit(h=>{
    const q=wardrobesOf(h,w.level,entrancesOf(h)).find(p=>p.id===w.id);
    return q?asPlanned(h,q):h;
  },'Entry wardrobe: reset')};
  const title=atDoor?e&&<><bdi>{e.name}</bdi> · <bdi>{house.floors[e.level].name}</bdi></>:w&&<><bdi>{w.room?.name??'Wardrobe'}</bdi> · <bdi>{house.floors[w.level].name}</bdi></>;
  return <PanelFrame id="entry" className="toolSheet entryPanel entryTool" title="Entry" detail={title} close={close} reset={reset}>
    <div className="seg entryTabs" role="group" aria-label="Entry settings">
      <button aria-pressed={atDoor} onClick={()=>{if(atDoor)return;setTab('door');if(e)seeDoor(e);}}>Front door</button>
      <button aria-pressed={!atDoor} onClick={()=>{if(!atDoor)return;setTab('wardrobe');if(w)seeWardrobe(w);}}>Wardrobe &amp; bench</button>
    </div>
    {atDoor?e?<>
      {pick(entrances,e.id,'Entrance',id=>{setDoor(id);const q=entrances.find(p=>p.id===id);if(q)seeDoor(q);})}
      <Door {...props} e={e} see={inside=>seeDoor(e,inside)}/>
    </>:<Missing text="This house has no front door yet." button="Add a front door" note="It leads from the street into the hall or the living room. You can move it in the Plan editor." add={()=>{
      const made=addEntrance(house);
      if(!made){message('No outer wall has room for a front door. Draw the ground floor in the Plan editor, or place the door there yourself.');return;}
      edit(()=>made.house,'Front door added');setDoor(made.id);added.current=made.id;
    }}/>:w?<>
      {pick(names,w.id,'Wardrobe in',id=>{setUnit(id);const q=wardrobes.find(p=>p.id===id);if(q)seeWardrobe(q);})}
      <Storage {...props} w={w} entrances={entrances} see={bench=>seeWardrobe(w,bench)}/>
    </>:<Missing text={e?'There is no wardrobe by the front door yet.':'A wardrobe by the entrance needs a front door first.'} button={e&&'Add a wardrobe with a bench'}
      note={e?'It takes the best free wall near the door. You can move and resize it in Furniture.':'Add the door on the other tab.'} add={()=>{
        const made=e&&addWardrobe(house,e);
        if(!made){message('There is no free wall of a metre and a half near the door. Make room in Furniture, or place “Entry storage & bench” yourself in the Plan editor.');return;}
        edit(()=>made.house,'Entry wardrobe added');setUnit(made.id);added.current=made.id;
      }}/>}
  </PanelFrame>;
}
function Missing({text,note,button,add}:{text:string;note:string;button?:string;add:()=>void}){
  return <div className="entryMissing"><DoorOpen aria-hidden="true"/><p>{text}</p>{button&&<button className="primary" onClick={add}><Plus/>{button}</button>}<small>{note}</small></div>;
}

function Door({house,edit,open,e:built,see}:PanelProps&{e:Entrance;see:(inside:boolean)=>void}){
  const [shown,attempt]=useTrial(house,edit),e=entrancesOf(shown).find(q=>q.id===built.id)??built;
  const size=sizeOf(e.opening),room=roomFor(shown,e),{leaf,look}=leafOf(shown,e.opening),swing=turnOf(e),pair=size.half>0,{width,half,height}=doorRanges;
  const here=(change:(h:House,q:Entrance)=>House)=>(h:House)=>{const q=entrancesOf(h).find(p=>p.id===e.id);return q?change(h,q):h;};
  const on=(change:(h:House,q:Entrance)=>House,note:string)=>edit(here(change),`Front door: ${note}`);
  const fit=(change:Partial<DoorSize>,note:string,gesture:string)=>attempt(here((h,q)=>resize(h,q,change)),`Front door: ${note}`,gesture);
  const custom=leaf.color.startsWith('#'),hex=doorHex(leaf.color),name=custom?hex.toUpperCase():(doorFinishes[leaf.color as DoorFinish]??doorFinishes.charred)[0];
  const range=([lo,hi]:readonly [number,number],value:number,most:number)=>({value,min:Math.min(lo,value,most),max:Math.max(value,Math.min(hi,most))});
  return <div className="doorOptions">
    <div role="group" aria-label="Door style" className="coverTypes doorStyles">
      {doorStyles.map(([id,label,title])=><button key={id} aria-pressed={leaf.style===id} title={title} onClick={()=>on((h,q)=>dress(h,q,{style:id}),lower(label))}>
        <svg viewBox="0 0 22 32" aria-hidden="true"><path d={icons[id]}/></svg>{label}</button>)}
    </div>
    {look&&<p className="entryLook"><span>From Styles: <b>{look.name}</b></span><button onClick={()=>on(ownLeaf,'its own look again')}>Use its own look</button></p>}
    <DoorDrawing size={size} leaf={leaf} turn={swing}/>
    <div className="seg" role="group" aria-label="Leaves"><span className="eyebrow">Leaves</span>
      <button aria-pressed={!pair} onClick={()=>{if(pair)on((h,q)=>resize(h,q,{half:0}),'one leaf');}}>Single</button>
      <button aria-pressed={pair} disabled={!pair&&room.width<leastPair} title={room.width<leastPair?`A half leaf needs an opening of ${leastPair} cm. The wall has room for ${room.width} cm here.`:undefined}
        onClick={()=>{if(!pair)on((h,q)=>resize(h,q,pairOf(sizeOf(q.opening),roomFor(h,q).width)),'leaf and a half');}}>Leaf and a half</button>
    </div>
    <div className="doorSize">
      <Measure label={pair?'Main leaf':'Width'} name={pair?'Width of the main leaf':'Door width'} {...range(width,size.width,room.width-size.half)} update={v=>fit({width:v},'width','door-width')}/>
      {pair&&<Measure label="Half leaf" name="Width of the half leaf" {...range(half,size.half,room.width-size.width)} update={v=>fit({half:v},'half leaf','door-half')}/>}
      <Measure label="Height" name="Door height" {...range(height,size.height,room.height)} update={v=>fit({height:v},'height','door-height')}/>
      {room.width<width[1]+half[1]&&<small>The wall has room for a door of {room.width} cm here.</small>}
    </div>
    <div className="doorColors" role="group" aria-label="Door colour">
      <span className="eyebrow">Colour <b>{name}</b></span>
      {(Object.entries(doorFinishes) as [DoorFinish,readonly [string,string]][]).map(([id,[label,swatch]])=>
        <button key={id} className="doorSwatch" aria-label={label} title={label} aria-pressed={leaf.color===id} data-wood={woodFinishes.includes(id)||undefined}
          style={{'--swatch':swatch} as CSSProperties} onClick={()=>on((h,q)=>dress(h,q,{color:id}),lower(label))}/>)}
      <label className="railColor" data-custom={custom} title={`Your own colour · ${hex}`}>
        <input type="color" aria-label="Your own door colour" value={hex} onChange={q=>{const c=readDoorColor(q.currentTarget.value);if(c)attempt(here((h,p)=>dress(h,p,{color:c})),'Front door: colour','door-color');}}/>
        <span>{custom?hex.toUpperCase():'Custom'}</span>
      </label>
    </div>
    <div className="doorTurn">
      <FinishSwitch label="Hinges" options={[['left','Left'],['right','Right']]} value={swing.hinge} select={hinge=>on((h,q)=>turn(h,q,{hinge}),`hinges on the ${hinge}`)}/>
      <FinishSwitch label="Opens" options={[['in','Inwards'],['out','Outwards']]} value={swing.opens} select={opens=>on((h,q)=>turn(h,q,{opens}),`opens ${opens}wards`)}/>
    </div>
    <Views views={[...e.level===house.ground?[{name:'Outside',show:()=>see(false)}]:[],{name:'Inside',show:()=>see(true)}]}/>
    <p className="stairNote doorNote">Left and right are as you see the door from outside.{pair&&' The half leaf stays bolted, the main leaf opens.'} <button className="entryLink" onClick={()=>{askStyles('entry',e.id);open('styles');}}>More looks in Styles</button></p>
  </div>;
}

const places:Record<BenchPlace,string>={door:'By the door',after:'60 cm in',far:'Far end'};
const stores=[['all','Full run'],['bench-plus','Bench + 1'],['bench','Bench only']] as const;
function Storage({house,edit,design,w,entrances,see}:PanelProps&{w:Wardrobe;entrances:readonly Entrance[];see:(bench:boolean)=>void}){
  const {design:d}=house,storage=d.entryStorage??'all',place=benchAt(w,d),size=sizesOf(house,w),room=entryRoom(w.piece.w,storage,place==='after'),oak=oakEnd(w.piece.style)&&room.oak;
  const on=(change:(h:House,q:Wardrobe)=>House,note:string,gesture?:string)=>edit(h=>{const q=wardrobesOf(h,w.level,entrancesOf(h)).find(p=>p.id===w.id);return q?change(h,q):h;},note,gesture);
  const choices:readonly BenchPlace[]=room.after?['door','after','far']:['door','far'],move=(p:BenchPlace)=>on((h,q)=>moveBench(h,q,p),`Bench: ${lower(places[p])}`,'entry-bench');
  return <>
    <div className="kitchenFinishes">
      <div className="wallChoice entryDepth"><span className="eyebrow">Depth <small>(cm)</small></span>
        <div className="seg" role="group" aria-label="Depth in centimetres">{entryDepths.map(n=>{
          const fits=n===size.depth||depthFits(house,w,n);
          return <button key={n} aria-label={`${n} cm`} aria-pressed={size.depth===n} disabled={!fits} title={fits?undefined:'Something stands in the way'} onClick={()=>edit(h=>setDepth(h,n),`Entry wardrobe: ${n} cm deep`)}>{n}</button>;
        })}</div></div>
      <FinishSwitch label="Storage" view={()=>see(false)} value={storage} options={stores} select={s=>design({entryStorage:s==='all'?undefined:s},`Entry wardrobe: ${lower(stores.find(([k])=>k===s)![1])}`)}/>
      <FinishSwitch label="Bench" view={()=>see(true)} value={place} options={choices.map(p=>[p,places[p]] as const)} select={move}/>
      <div className="wallChoice"><span className="eyebrow">End unit</span>
        <div className="seg" role="group" aria-label="End unit">
          <button aria-pressed={!oak} onClick={()=>on((h,q)=>setOak(h,q,false),'Entry wardrobe: no oak shelves')}>{storage==='all'?'White cupboard':'None'}</button>
          <button aria-pressed={oak} disabled={!room.oak} title={room.oak?undefined:'The wall is too short for shelves beside the bench'} onClick={()=>on((h,q)=>setOak(h,q,true),'Entry wardrobe: oak shelves')}>Oak shelves</button>
        </div></div>
    </div>
    <div className="entryResult">
      <WardrobeSketch house={house} wardrobe={w} places={choices} move={move}/>
      <div className="entryStats" aria-live="polite" aria-atomic="true">
        <div className="pullLabel">Bench unit <span>{size.width} × {size.depth} cm</span></div>
        {size.oak&&<div className="pullLabel">Oak shelves <span>{size.oak} × {size.depth} cm</span></div>}
        <div className="pullLabel">Floor freed<span className="entryBaseline"> to a full run of 60 cm</span> <span>{size.freed.toFixed(2)} m²</span></div>
      </div>
    </div>
    <Views views={[{name:'Overview',show:()=>see(false)},{name:'Bench',show:()=>see(true)}]}/>
    <p className="stairNote">{storage==='bench-plus'?'One cupboard of 60 cm stays beside the bench.':storage==='bench'?place==='after'?'The first 60 cm by the door stay free.':'The bench keeps its drawers and the cupboards above it.':`The run is ${w.piece.w.toFixed(2)} m long.`} {!entrances.some(e=>e.level===w.level)&&'There is no front door on this floor. '}Move and resize it in Furniture.</p>
  </>;
}
