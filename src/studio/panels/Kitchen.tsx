import { useEffect,useMemo,useState,type ReactNode } from 'react';
import { ArrowLeftRight,Check,CookingPot,Plus } from 'lucide-react';
import { CounterView } from '../../arrange/CounterView';
import { addIsland,aroundEnd,atGap,counterGap,findIsland,gapRange,islandSpace,pullRoom,pullsOf,pullTo,putIsland,removeIsland,restoreIsland,setSeating,setStools,slideIsland,slotsOf,walkway,walkways,wayHint } from '../../arrange/island';
import { arrive,seeFrom } from '../../arrange/look';
import { asPlanned,keeping,movedFrom,trialOf } from '../../arrange/moves';
import { Advice,Choice,Count,Missing,RoomMap,Span,Tabs,Trial,useSpot,Which } from '../../arrange/parts';
import { furnishRoom,roomsFor,spotsWith } from '../../arrange/places';
import { addUnit,behind,builtParts,lightOf,partKinds,partNames,runHint,setParts,swapSides,tallUnit,type RunPart,type RunPlace } from '../../arrange/run';
import type { Aim } from '../../arrange/sight';
import { move,outlineOf,seatsAround,shownPieces,type Place } from '../../arrange/space';
import { boundsOf,rotate } from '../../house/geometry';
import type { Design,House,PieceKind,Pt,Room } from '../../house/model';
import type { Placed } from '../../house/nav';
import { kitchenScope } from '../../house/scopes';
import { selected } from '../../kit/designLibrary';
import { maxPull,mostStools } from '../../kit/kitchenFit';
import { PieceMark } from '../../plan/PieceMark';
import { PanelFrame,Views } from '../controls';
import { settle } from '../finishes/settle';
import type { PanelProps } from './types';
import './kitchen.css';

const kinds:readonly PieceKind[]=['kitchen','island','fridge'],cm=(m:number)=>Math.round(m*100);
const capital=(s:string)=>s[0].toUpperCase()+s.slice(1);
type Tab='island'|'counter'|'finishes';
type Change=(change:(h:House)=>House,note:string,gesture?:string)=>void;

export default function KitchenPanel(props:PanelProps){
  const {house,state,edit,close}=props,list=useMemo(()=>spotsWith(house,kinds,{level:state.level,room:state.roomId}).filter(s=>s.pieces.some(p=>p.k!=='fridge')),[house.floors,house.layouts,state.level,state.roomId]);
  const [spot,choose]=useSpot(list,state.roomId),empty=useMemo(()=>list.length?[]:roomsFor(house,'kitchen','kitchen',kinds),[house.floors,list.length]);
  if(spot)return <KitchenTool key={spot.id} {...props} level={spot.level} room={spot.room} pieces={spot.pieces} shared={list.length>1} which={<Which label="Kitchen" list={list} value={spot.id} choose={choose}/>}/>;
  return <PanelFrame id="kitchen" className="arrTool" title="Kitchen" close={close}>
    <Missing icon={<CookingPot/>} title="There is no kitchen in the house yet.">
      {empty.length?<><small>A counter with sink, hob, fridge and ovens, and an island where there is room to walk around it.</small>
        {empty.map(({level,room},i)=><button key={room.id} className={i?'arrPlain':'primary'} onClick={()=>edit(h=>furnishRoom(h,level,room,'kitchen',kinds),`Kitchen in ${room.name}`)}><span dir="auto">Put a kitchen in {room.name}</span></button>)}</>
        :<small>No room has a free wall for a counter. Make room in Furniture, or draw a larger room in the plan editor.</small>}
    </Missing>
  </PanelFrame>;
}

function KitchenTool({house,state,tour,design,edit,message,close,open,level,room,pieces,which,shared}:PanelProps&{level:number;room:Room;pieces:readonly Placed[];which:ReactNode;/** There are more kitchens. */shared:boolean}){
  const {active}=house.layouts,key=`${room.id}-kitchen`,floor=house.floors[level],runs=pieces.filter(p=>p.k==='kitchen').sort((a,b)=>b.w-a.w),islands=pieces.filter(p=>p.k==='island').sort((a,b)=>b.w-a.w);
  const [tab,setTab]=useState<Tab>(islands.length||!runs.length?'island':'counter'),[one,setOne]=useState<string>(),[two,setTwo]=useState<string>(),island=islands.find(p=>p.id===one)??islands[0],run=runs.find(p=>p.id===two)??runs[0];
  const change:Change=(f,note,gesture)=>edit(h=>keeping(h,level,key,f),note,gesture);
  const ids=pieces.map(p=>p.id),hidden=active==='original'?[]:floor.pieces.filter(p=>p.k==='island'&&house.layouts[active][p.id]?.gone),pulled=islands.some(p=>house.design.stools?.[p.id]);

  // ---- Where one sees it from
  const show=(id:string,name:string,aim:Omit<Aim,'id'|'name'>)=>{if(!seeFrom(tour,house,level,room,{id:`${id}/${key}`,name,...aim}))message('There is no free spot to see it from. Move some furniture out of the way first.');};
  const all=boundsOf(pieces.map((p):Pt=>[p.x,p.y])),middle:Pt=[(all.x+all.X)/2,(all.y+all.Y)/2],lead=island??run;
  const views={
    room:()=>show('room',room.name,{at:middle,height:.8,far:Math.max(3,Math.min(5,Math.max(all.X-all.x,all.Y-all.y)+2)),also:pieces.map((p):Pt=>[p.x,p.y]),...(lead?{from:lead.a,spread:120}:{}),fov:88}),
    island:()=>island&&show('island','Kitchen island',{at:[island.x,island.y],height:.75,far:2.7+island.w*.25,from:island.a,spread:100,fov:78}),
    counter:()=>run&&show('counter','Kitchen counter',{at:[run.x,run.y],height:1.05,far:Math.max(1.9,run.w*.72),from:run.a,spread:70,fov:84}),
  };
  useEffect(()=>{if(lead)arrive(tour,state,level,[lead.x,lead.y],views.room);},[]);

  const scope=lead&&kitchenScope(floor,lead),book=house.design.styles??{},fronts=scope&&selected(book,'kitchen',scope),counter=scope&&selected(book,'counter',scope);
  const pick=(c:Partial<Design>,note:string)=>design(settle(house,c),note);
  const reset=()=>edit(h=>{
    let next=hidden.reduce((q,p)=>restoreIsland(q,p.id),asPlanned(h,level,key,ids));
    for(const p of next.floors[level].pieces)if(p.k==='island'&&(ids.includes(p.id)||hidden.includes(p)))next=pullTo(next,p.id,[0,1,2,3,4,5],0);
    return next;
  },'Kitchen as planned');
  return <PanelFrame id="kitchen" className="arrTool kitchenTool" title="Kitchen" close={close} detail={<span dir="auto">{active==='original'?room.name:`${room.name} · Layout ${active}`}</span>}
    reset={{label:'Put the kitchen back as planned',disabled:!pulled&&!hidden.length&&!movedFrom(house,level,key,ids),run:reset}}>
    {which}
    <Tabs label="Part of the kitchen" tabs={[['island','Island'],['counter','Counter'],['finishes','Finishes']]} value={tab} choose={setTab}/>
    {tab==='island'&&(island?<>
      <Which label="Island" list={islands.map((p,i)=>({id:p.id,name:`Island ${i+1}, ${p.w.toFixed(2)} m`}))} value={island.id} choose={setOne}/>
      <IslandTool key={island.id} {...{house,tour,message,level,room,p:island,runs,change}} edit={edit}/>
    </>:<NoIsland {...{house,level,room,runs,change,hidden}} edit={edit}/>)}
    {tab==='counter'&&(run?<>
      <Which label="Counter" list={runs.map((p,i)=>({id:p.id,name:`Counter ${i+1}, ${p.w.toFixed(2)} m`}))} value={run.id} choose={setTwo}/>
      <CounterTool key={run.id} {...{house,message,level,run,change}}/>
    </>:<p className="stairNote">This kitchen is an island only. Add a counter in Furniture.</p>)}
    {tab==='finishes'&&<div className="arrRows">
      <Choice label="Worktop" view={run?views.counter:views.island} options={[{key:'quartz',text:'Milk quartz'},{key:'marble',text:'Veined marble'}]} value={counter?undefined:house.design.worktop??'quartz'} select={v=>pick({worktop:v},`Worktop: ${v}`)}/>
      {counter&&<small className="arrOwn">Now {counter.name}, from Styles. A choice here replaces it.</small>}
      {island&&<><Choice label="Island ends" view={views.island} options={[{key:'waterfall',text:'Waterfall'},{key:'oak',text:fronts?'Plain':'Plain oak'},{key:'fluted',text:fronts?'Fluted':'Fluted oak'}]} value={house.design.islandEnd??'waterfall'} select={v=>pick({islandEnd:v},`Island ends: ${v==='oak'?'plain':v}`)}/>
      <Choice label="Island front" view={views.island} options={[{key:'oak',text:fronts?'Solid':'Oak'},{key:'glass',text:'Glass display'}]} value={house.design.islandFront??'oak'} select={v=>pick({islandFront:v},`Island front: ${v==='glass'?'glass display':'solid'}`)}/></>}
      <p className="stairNote">{shared&&'All kitchens of the house share these. Styles can change just one. '}{fronts?`The fronts are ${fronts.name}. `:''}More fronts and stones are in <button className="arrLink" onClick={()=>open('styles')}>Styles</button>.</p>
    </div>}
    <Views views={[...island?[{name:'Island',show:()=>void views.island()}]:[],...run?[{name:'Counter',show:()=>void views.counter()}]:[],{name:'Whole room',show:views.room}]}/>
    {active!=='original'&&<p className="stairNote">Moves count for layout {active} only. The original stays as it is.</p>}
  </PanelFrame>;
}

function NoIsland({house,level,room,runs,hidden,change,edit}:{house:House;level:number;room:Room;runs:readonly Placed[];hidden:readonly {id:string}[];change:Change;edit:PanelProps['edit']}){
  const own=house.layouts.active==='original',place=useMemo(()=>own?findIsland(house,level,room,runs):undefined,[house.floors,house.layouts]);
  if(!own)return hidden.length?<Missing icon={<Plus/>} title="This layout does without the island.">
    <button className="primary" onClick={()=>edit(h=>restoreIsland(h,hidden[0].id),'Island back in place')}>Bring it back</button></Missing>
    :<Missing icon={<Plus/>} title="This kitchen has no island."><small>A layout moves only what is there. Choose the original layout to add one.</small></Missing>;
  return place?<Missing icon={<Plus/>} title="There is room for an island.">
    <small>{place.w.toFixed(2)} × {place.d.toFixed(2)} m, with at least {cm(walkway)} cm to walk on every side.</small>
    <button className="primary" onClick={()=>change(h=>addIsland(h,level,place),'Kitchen island added')}>Add an island</button></Missing>
    :<Missing icon={<Plus/>} title="An island does not fit here."><small>It needs a counter to stand in front of, and {cm(walkway)} cm of free floor all around. Move furniture out of the way, or make the room larger.</small></Missing>;
}

function IslandTool({house,tour,message,level,room,p,runs,change,edit}:Pick<PanelProps,'house'|'tour'|'message'|'edit'>&{level:number;room:Room;p:Placed;runs:readonly Placed[];change:Change}){
  const floor=house.floors[level],pulls=pullsOf(house,p.id),slots=slotsOf(p),facts=[house.floors,house.layouts,p.id],s=useMemo(()=>islandSpace(house,level,room,p.id),facts);
  const fixed=useMemo(()=>shownPieces(house,level).filter(q=>q.id!==p.id&&q.k!=='pendant'),facts),[at,setAt]=useState<Place>(),[out,setOut]=useState<number>(),[pick,setPick]=useState<number>();
  const chosen=pick!==undefined&&slots.includes(pick)?[pick]:slots,rooms=useMemo(()=>new Map(slots.map(k=>[k,pullRoom(s,p,k,maxPull)])),[s,p]),most=Math.max(0,...chosen.map(k=>rooms.get(k)??0));
  const drawnAt=(n:number)=>pulls.map((v,i)=>chosen.includes(i)?Math.min(n,rooms.get(i)??0):v),drawn=out===undefined?pulls:drawnAt(out),shown:Placed=at?{...p,...at}:p,ways=walkways(s,shown,drawn),hint=wayHint(ways);
  const values=[...new Set(chosen.map(k=>pulls[k]??0))],now=Math.max(...values,0);
  const pull=(n:number,note:string)=>{setOut(undefined);edit(h=>chosen.reduce((q,k)=>pullTo(q,p.id,[k],Math.min(n,rooms.get(k)??0)),h),note,'stools');};
  const tryPull=(n:number|undefined)=>{setOut(n);tour.preview(undefined,n===undefined?undefined:{...house.design.stools,[p.id]:drawnAt(n)});};

  // ---- Where the island stands
  const gap=counterGap(s,p),range=useMemo(()=>gapRange(s,p,pulls),[s,p,pulls]),put=(to:Place,note:string,gesture?:string)=>change(h=>putIsland(h,level,p.id,to),note,gesture);
  const tryAt=(to:Place|undefined)=>{setAt(to&&{x:to.x,y:to.y,a:to.a});tour.preview(to&&trialOf(house,level,new Map([[p.id,to]])));};
  const nudge=(dx:number,dy:number,by:number)=>{const to=slideIsland(s,p,[p.x+dx*by,p.y+dy*by],pulls);if(Math.hypot(to.x-p.x,to.y-p.y)<.0005)message('It cannot go further that way.');else put(to,'Kitchen island moved','island');};
  // The counter is above, as one sees it from the stools.
  const turned=(q:Pt)=>rotate(q,-p.a),near=boundsOf([...outlineOf(p,1.55),...runs.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<3.2).flatMap(q=>outlineOf(q))].map(turned)),walls=boundsOf(room.poly.map(turned)),mine=boundsOf(outlineOf(p,1.9).map(turned));
  const frame={x:Math.max(walls.x-.2,near.x,mine.x),y:Math.max(walls.y-.2,near.y),X:Math.min(walls.X+.2,near.X,mine.X),Y:Math.min(walls.Y+.2,near.Y)};
  const around=useMemo(()=>aroundEnd(s,p),[s,p]),row=p.style===1||p.fit==='pine',full=mostStools(p),wide=useMemo(()=>row?around:undefined,[row,around]);
  return <>
    <RoomMap className="islandMap" floor={floor} pieces={fixed} frame={frame} turn={p.a} label="Plan of the island, the counter above. Drag it, or move it with the arrow keys." arrow={(dx,dy,e)=>nudge(dx,dy,e.shiftKey?.1:.05)}
      grab={from=>{
        const c=rotate([from[0]-p.x,from[1]-p.y],-p.a);
        if(Math.abs(c[0])>p.w/2||Math.abs(c[1])>p.d/2)return;
        let to:Place=p;
        return {move(q){to=slideIsland(s,{...p,...to},[p.x+q[0]-from[0],p.y+q[1]-from[1]],pulls);tryAt(to);},end(keep){setAt(undefined);if(keep&&Math.hypot(to.x-p.x,to.y-p.y)>.001)put(to,'Kitchen island moved');else tour.preview(undefined);}};
      }}>
      {({px,on,plan})=><>
        <g transform={plan} className="handled" data-held={!!at}><PieceMark piece={{...shown,stools:0}}/></g>
        {ways.map(w=><Span key={w.side} a={on(move(w.from,w.dir,w.distance-w.way))} b={on(w.to)} px={px} text={`${cm(w.way)}`} tight={w.way<walkway-.005}/>)}
        {seatsAround(shown,drawn).map((q,i)=>{
          const [x,y]=on([q.x,q.y]),k=slots[i],on1=pick===undefined||pick===k,toggle=()=>setPick(pick===k?undefined:k);
          return <g key={k} className="stool" role="button" tabIndex={0} aria-pressed={on1} aria-label={`Stool ${i+1}, ${Math.round(drawn[k]??0)} cm out`} transform={`translate(${x} ${y})`} onPointerDown={e=>e.stopPropagation()} onClick={toggle}
            onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();toggle();}}}><circle r={Math.max(11.5*px,.2)}/><text dy=".35em" fontSize={11*px}>{i+1}</text></g>;
        })}
      </>}
    </RoomMap>
    <dl className="tableGaps" aria-label="Walkways around the island">{ways.map(w=><div key={w.side} data-tight={w.way<walkway-.005}><dt>{w.stools?'Stools to '+w.name:capital(w.name)}</dt><dd>{cm(w.way)} cm</dd></div>)}</dl>
    <Advice hint={hint} fine={`At least ${cm(walkway)} cm to walk on every side.`}/>
    <div className="arrRows">
      {gap!==undefined&&range&&range[1]-range[0]>.02&&<Trial label="Distance to the counter" value={cm(gap)} min={cm(range[0])} max={cm(range[1])} preview={n=>tryAt(n===undefined?undefined:atGap(s,p,n/100))} commit={n=>{setAt(undefined);put(atGap(s,p,n/100),`Island ${n} cm from the counter`,'gap');}}/>}
      {slots.length>0&&<div className="stoolRow">
        <Trial label={pick===undefined?'Stools pulled out':`Stool ${slots.indexOf(pick)+1} pulled out`} value={now} min={0} max={Math.max(1,most)} text={values.length>1&&out===undefined?'Mixed':undefined} disabled={most<1} preview={tryPull} commit={n=>pull(n,n?'Stools pulled out':'Stools tucked in')}/>
        <div className="stoolKeys"><button className="arrPlain" aria-pressed={pick===undefined} onClick={()=>setPick(undefined)}>All {slots.length}</button>
          <button className="arrPlain" disabled={values.every(v=>!v)} onClick={()=>pull(0,'Stools tucked in')}>Tuck in</button><button className="arrPlain" disabled={most<1||now>=most&&values.length<2} onClick={()=>pull(most,'Stools pulled out')}>Pull out</button></div>
      </div>}
      <Count label="Stools" value={slots.length} least={0} most={full} note={`${full} fit on this island`} set={n=>{setPick(undefined);change(h=>setStools(h,level,p,n),`${n} stools at the island`,'count');}}/>
      {p.fit!=='pine'&&(row?wide:true)&&<Choice label="Seats" options={[{key:'row',text:'Along the front'},{key:'end',text:'Around the end'}]} value={row?'row':'end'}
        select={k=>{if((k==='row')!==row)change(h=>setSeating(h,level,p.id,k==='row'?{style:1}:wide!),k==='row'?'Stools along the front':'Stools around the end');}}/>}
    </div>
    <div className="islandEnd"><span>{p.w.toFixed(2)} × {p.d.toFixed(2)} m</span><button className="arrPlain" onClick={()=>change(h=>removeIsland(h,level,p.id),'Kitchen island removed')}>Remove the island</button></div>
  </>;
}

function CounterTool({house,message,level,run,change}:Pick<PanelProps,'house'|'message'>&{level:number;run:Placed;change:Change}){
  const open=useMemo(()=>behind(house,level,run),[house.floors,house.layouts,run.id]),light=lightOf(open),parts=useMemo(()=>builtParts(run),[run]),hint=runHint({w:run.w,parts},open),tall=parts.filter(p=>tallUnit(p.k));
  const [kept,setKept]=useState<readonly RunPlace[]>([{k:'fridge',at:run.w},{k:'oven',at:run.w}]);
  const set=(next:readonly RunPlace[],note:string,gesture?:string)=>change(h=>setParts(h,level,run.id,next),note,gesture);
  const add=(list:readonly RunPlace[],k:RunPart)=>addUnit(list,run.w,light,k);
  function toggle(k:RunPart){
    if(parts.some(p=>p.k===k)){set(parts.filter(p=>p.k!==k),`${partNames[k]} taken out`);return;}
    const next=add(parts,k);
    if(next)set(next,`${partNames[k]} added`);else message('There is no room for it on this counter. Take something else out first.');
  }
  function storage(){
    if(tall.length){setKept(tall);set(parts.filter(p=>!tallUnit(p.k)),'Tall units off');return;}
    // They come back where they were, or as many of them as fit.
    let next:readonly RunPlace[]=parts;
    for(const p of kept)next=add(next,p.k)??next;
    if(next===parts)message('There is no room for tall units on this counter.');else set(next,'Tall units on');
  }
  return <>
    <CounterView w={run.w} clear={house.floors[level].clear} parts={parts} open={open} label="The counter from the front. Drag a unit, or move it with the arrow keys." change={(next,k)=>set(next,`${partNames[k]} moved`,`unit:${k}`)} refuse={()=>message('It cannot go further that way.')}/>
    <Advice hint={hint} fine="Enough worktop to prepare on, and the windows are free."/>
    <div className="arrChips" role="group" aria-label="What stands on this counter">{partKinds.map(k=>{
      const on=parts.some(p=>p.k===k);
      return <button key={k} aria-pressed={on} title={partNames[k]} onClick={()=>toggle(k)}>{on?<Check/>:<Plus/>}{k==='coffee'?'Coffee':partNames[k]}</button>;
    })}</div>
    <div className="counterRow">
      <button role="switch" className="arrSwitch" aria-checked={tall.length>0} onClick={storage}><i aria-hidden="true"/>Tall units</button>
      <button className="arrPlain" disabled={parts.length<1} onClick={()=>{const next=swapSides(parts,run.w,light);if(next)set(next,'Kitchen sides swapped');else message('The tall units would cover the window on the other side.');}}><ArrowLeftRight/>Swap sides</button>
    </div>
    <p className="stairNote">{run.w.toFixed(2)} m long. The numbers are free worktop in centimetres.{open.some(o=>!o.door)?' Tall units keep clear of the window.':''}</p>
  </>;
}