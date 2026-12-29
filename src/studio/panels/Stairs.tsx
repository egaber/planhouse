import { useEffect,useMemo,useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { railColor,type RailFinish } from '../../kit/materials';
import { flightLook } from '../../kit/flights';
import { FinishSwitch,PanelFrame,Views } from '../controls';
import { askStyles } from '../finishes/askStyles';
import { RoomIcon } from '../icons';
import { Measure } from '../Measure';
import { sees } from '../sees';
import { useTrial } from '../useTrial';
import { build,comfort,deadEnds,doubts,factsOf,flightsOf,goings,plain,railings,setPath,setWidth,widthRange,type FlightAt } from '../stairs/flights';
import { stairViews,type StairView } from '../stairs/views';
import type { PanelProps } from './types';
import './toolSheet.css';
import './stairs.css';

const types=[['original','Original'],['steel','Steel & oak']] as const;
const about={
  original:'Oak treads and risers on a closed plaster flight.',steel:'Solid oak treads on black steel, open in between.',
  mesh:'',bars:'',glass:' Glass without a frame; the metal finish is that of its fittings.',iron:' Slim iron bars between tall, rounded loops.',slats:' Oak slats in a metal frame. The finish changes the frame, not the oak.',
} as const;

export default function StairsPanel({house,state,tour,design,edit,close,open}:PanelProps){
  const [tried,attempt]=useTrial(house,edit),{walk}=tour.model,flights=useMemo(()=>flightsOf(house),[house.floors,house.ground]);
  const [picked,setPicked]=useState<string>('all'),one=flights.length===1?flights[0]:flights.find(f=>f.flight.id===picked),shown=one?[one]:flights,ids=shown.map(f=>f.flight.id);
  const views=useMemo(()=>new Map(flights.map(f=>[f.flight.id,stairViews(house,walk,f.stair,f.level,`Stairs · ${f.tag}`)])),[flights,walk]);
  const go=(list:readonly StairView[]|undefined,key:StairView['key']='front')=>{const v=list?.find(q=>q.key===key)??list?.[0];if(v)tour.look(v.stop);};
  useEffect(()=>{
    // Go to the nearest flight, unless one is in sight.
    const near=[...flights].sort((a,b)=>Math.abs(a.level-state.level)-Math.abs(b.level-state.level))[0];
    if(near&&state.mode!=='cutaway'&&!flights.some(f=>(f.level===state.level||f.level+1===state.level)&&sees(walk,state,state.level,f.stair.treads[f.stair.treads.length>>1].poly[0])))go(views.get(near.flight.id));
  },[]);

  if(!flights.length)return <PanelFrame id="stairs" className="toolSheet" title="Stairs" close={close}>
    <div className="toolEmpty"><RoomIcon room="stairs"/><p>{house.floors.length<2?'This house has one floor, so there are no stairs in it.':deadEnds(house)?'The stairs start on the top floor and lead nowhere.':'No stairs join the floors of this house yet.'}</p>
      <small>{house.floors.length<2?'Add a floor and draw the stairs in the Plan editor.':'Draw them in the Plan editor, on the floor where they start.'}</small></div>
  </PanelFrame>;

  const {design:d}=house,looks=ids.map(id=>flightLook(d,id)),same=<T,>(list:readonly T[])=>list.every(v=>v===list[0])?list[0]:undefined;
  const stairs=same(looks.map(l=>l.stairs)),railing=same(looks.map(l=>l.railing)),styled=looks.filter(l=>l.style),style=styled.length===looks.length?same(styled.map(l=>l.style)):undefined;
  const where=one&&flights.length>1?` (${one.tag})`:'',rail=(tried.design.rail??'black') as RailFinish,color=railColor(rail),own=rail.startsWith('#');
  const see=(key:StairView['key'])=>go(views.get((one??[...flights].sort((a,b)=>Math.abs(a.level-state.level)-Math.abs(b.level-state.level))[0]).flight.id),key);
  return <PanelFrame id="stairs" className="toolSheet stairTool" title="Stairs" detail={flights.length===1?flights[0].name:`${flights.length} flights`} close={close}>
    {flights.length>1&&(flights.length<5?<div className="seg stairPick" role="group" aria-label="Which stairs">
      {[{id:'all',tag:'All',name:'All stairs'},...flights.map(f=>({id:f.flight.id,tag:f.tag,name:f.name}))].map(f=><button key={f.id} aria-pressed={(one?.flight.id??'all')===f.id} aria-label={f.name} title={f.name}
        onClick={()=>{setPicked(f.id);if(f.id!=='all'&&f.id!==one?.flight.id)go(views.get(f.id));}}>{f.tag}</button>)}
    </div>:<label className="stairPicker"><span>Stairs</span><select value={one?.flight.id??'all'} onChange={e=>{setPicked(e.currentTarget.value);go(views.get(e.currentTarget.value));}}>
      <option value="all">All stairs</option>{flights.map(f=><option key={f.flight.id} value={f.flight.id}>{f.name}</option>)}</select></label>)}
    {styled.length>0&&<div className="stairLook"><span>{style?<>From Styles: <b>{style.name}</b></>:'Looks from Styles on some of these stairs'}</span>
      <button onClick={()=>edit(h=>plain(h,ids),`Stairs${where}: without the look from Styles`)}>Take off</button></div>}
    <div className="kitchenFinishes">
      <FinishSwitch label="Stair type" view={()=>see('front')} value={stairs} options={types} select={v=>edit(h=>build(h,ids,{stairs:v}),`Stairs${where}: ${v==='steel'?'steel and oak':'original'}`)}/>
      <FinishSwitch label="Railing" view={()=>see('side')} value={railing} options={railings} select={v=>edit(h=>build(h,ids,{railing:v}),`Railing${where}: ${v}`)}/>
      <FinishSwitch label="Metal finish" view={()=>see('above')} value={rail} options={[['black','Black'],['white','White']]} select={v=>design({rail:v==='black'?undefined:v},`Railing colour: ${v}`)}>
        <label className="railColor" data-custom={own} title={`Your own colour · ${color}`}>
          <input type="color" aria-label="Your own railing colour" value={color} onChange={e=>{const rail=e.currentTarget.value;attempt(h=>({...h,design:{...h.design,rail}}),'Railing colour','rail');}}/>
          <span>{own?color.toUpperCase():'Custom'}</span>
        </label>
      </FinishSwitch>
    </div>
    <p className="stairNote">{stairs?about[stairs]:'These stairs are built in different ways.'}{railing&&about[railing]}{flights.length>1&&' The metal finish is the same for the whole house.'} <button className="toolLink" onClick={()=>{askStyles('stairs',one?.flight.id??'');open('styles');}}>More looks in Styles</button></p>
    {shown.map(f=><FlightCard key={f.flight.id} {...{house,edit,open,f}} heading={flights.length>1} alone={!!one} views={views.get(f.flight.id)??[]} show={v=>tour.look(v.stop)}/>)}
  </PanelFrame>;
}

/** What a flight measures, what is uncomfortable about it, and what can be done about it here. */
function FlightCard({house,edit,open,f:built,heading,alone,views,show}:Pick<PanelProps,'house'|'edit'|'open'>&{f:FlightAt;heading:boolean;alone:boolean;views:readonly StairView[];show:(v:StairView)=>void}){
  const find=(h:PanelProps['house'])=>flightsOf(h).find(q=>q.flight.id===built.flight.id),[shown,attempt]=useTrial(house,edit),f=useMemo(()=>shown===house?built:find(shown)??built,[shown,house,built]);
  const facts=useMemo(()=>factsOf(shown,f),[shown.floors,f]),range=useMemo(()=>alone?widthRange(house,built):undefined,[house.floors,built,alone]),deep=useMemo(()=>alone?goings(house,built):undefined,[house.floors,built,alone]);
  const worries=doubts(facts),cm=(m:number)=>(Math.round(m*1000)/10).toString(),now=Math.round(facts.going*100),depths=deep?[...deep.keys()]:[],bad=(v:boolean)=>v||undefined;
  return <section className="toolCard" aria-label={f.name}>
    {heading&&<h3>{f.name}</h3>}
    <dl className="stairFacts">
      <div><dt>Steps</dt><dd>{facts.risers}</dd></div>
      <div data-doubt={bad(facts.riser>comfort.riser+.0005)}><dt>Step height</dt><dd>{cm(facts.riser)} cm</dd></div>
      <div data-doubt={bad(facts.going<comfort.going-.0005)}><dt>Tread depth</dt><dd>{cm(facts.going)} cm</dd></div>
      <div data-doubt={bad(facts.width<comfort.width-.0005)}><dt>Width</dt><dd>{cm(facts.width)} cm</dd></div>
      <div data-doubt={bad(facts.headroom<comfort.headroom-.0005)}><dt>Headroom</dt><dd>{Number.isFinite(facts.headroom)?`${facts.headroom.toFixed(2)} m`:'Open'}</dd></div>
      <div><dt>Climbs</dt><dd>{f.stair.total.toFixed(2)} m</dd></div>
    </dl>
    {worries.map(w=><p key={w} className="toolWarn"><TriangleAlert aria-hidden="true"/><span>{w}</span></p>)}
    {alone&&range&&<div className="stairSizes">
      <Measure label="Width" name="Width of the stairs" value={Math.round(f.flight.w*100)} min={range[0]} max={range[1]} update={v=>attempt(h=>{const q=find(h);return q?setWidth(h,q,v):h;},'Stairs: width',`stair-width-${f.flight.id}`)}/>
      {depths.length>1?<Measure label="Tread depth" value={now} min={Math.min(now,depths[0])} max={Math.max(now,depths.at(-1)!)} update={v=>{
        const nearest=depths.reduce((a,b)=>Math.abs(b-v)<Math.abs(a-v)?b:a),path=deep!.get(nearest);
        if(path&&nearest!==now)attempt(h=>{const q=find(h);return q?setPath(h,q,path):h;},'Stairs: tread depth',`stair-tread-${f.flight.id}`);
      }}/>:<small>{f.flight.path.length>4?'The treads of a curved flight follow from its curve. Change it in the Plan editor.':'There is no room here for deeper or shorter treads.'}</small>}
      <small>{depths.length>1&&'Deeper treads move the first step; the top stays where it is. '}The height from floor to floor is under <button className="toolLink" onClick={()=>open('heights')}>Heights</button>.</small>
    </div>}
    <Views label={heading?undefined:'Look from'} views={views.map(v=>({name:v.name,show:()=>show(v)}))}/>
  </section>;
}
