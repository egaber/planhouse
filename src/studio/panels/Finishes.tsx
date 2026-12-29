import { useEffect,useMemo,useRef,type PointerEvent,type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import type { MeshStandardMaterial } from 'three';
import { heightRanges } from '../../house/ceiling';
import type { Design,Room } from '../../house/model';
import { layoutOf } from '../../house/nav';
import { inTrap } from '../../house/regions';
import { floorInText,placesOf,targetsOf } from '../../house/scopes';
import { outdoor } from '../../house/shell';
import type { Stop } from '../../house/views';
import { catalogue,selected,type Category,type Styles } from '../../kit/designLibrary';
import { railColor,type RailFinish } from '../../kit/materials';
import { hearthWall,leastWall,screenFit } from '../../kit/media';
import { roofFloors,roofSize,roofStyle } from '../../kit/roofFloor';
import { pickOf,readStones,setStone,stoneById } from '../../kit/stones';
import { FinishSwitch,NumberField,PanelFrame } from '../controls';
import { askStone,askStyles } from '../finishes/askStyles';
import { restyle,settle } from '../finishes/settle';
import { stairWallAims,tvWalls,viewFor,viewOf,type TvWall } from '../finishes/sights';
import { StoneSwatch } from '../StoneSwatch';
import { StylePreview } from '../StylePreview';
import type { PanelProps } from './types';
import './finishes.css';

/** A few favourites of every kind, with names short enough for a small sample. The rest is in Styles. */
const favourites={
  wall:{label:'Walls',picks:[['putty','Putty'],['sage','Olive'],['micro','Cement'],['split','Stone']]},
  floor:{label:'Floors',picks:[['oat','Pale oak'],['parquet','Parquet'],['pearl','Porcelain'],['concrete','Concrete']]},
  ceiling:{label:'Ceilings',picks:[['oak','Oak'],['white','Shiplap'],['cast','Concrete'],['ink','Ink']]},
  exterior:{label:'Facade',picks:[['milk','Chalk'],['jerusalem','Ashlar'],['cedar','Cedar'],['belgian','Brick']]},
  kitchen:{label:'Kitchen fronts',picks:[['nordic','Chalk'],['farm','Sage'],['graphite','Graphite'],['oak','Oak']]},
  counter:{label:'Worktops',picks:[['calacatta','Calacatta'],['grey','Graphite'],['ivory','Travertine'],['oak','Oak']]},
} as const satisfies Partial<Record<Category,{label:string;picks:readonly (readonly [string,string])[]}>>;
type Quick=keyof typeof favourites;
const railNames:Record<string,string>={mesh:'Stair mesh',bars:'Stair bars',glass:'Glass fittings',iron:'Iron railing',slats:'Slat frame'};
const shortName=(name:string)=>name.split(/ · | & /)[0];

interface Tile {id:string;name:string;full?:string;picture:ReactNode;on:boolean;pick:()=>void;/** It opens another tool. */leads?:boolean}
/** Chromium can suppress the first click after a two-finger walk, so a finger counts as soon as it lifts. */
const tapped=(e:PointerEvent<HTMLElement>)=>e.pointerType==='touch'&&e.isPrimary&&document.elementFromPoint(e.clientX,e.clientY)?.closest('button')===e.currentTarget;
/** Finishes to choose from, each with a picture. The title leads to the place, the button beside it to all the others. */
function Tiles({label,name=label,detail,view,more,tiles,children}:{label:string;name?:ReactNode;detail?:ReactNode;view?:()=>void;more?:{text:string;label:string;run:()=>void};tiles:readonly Tile[];children?:ReactNode}){
  return <section className="finishGroup" aria-label={label}>
    <div className="finishHead">
      {view?<button className="finishView" aria-label={`View ${label}`} title={`View ${label}`} onClick={view}>{name}<ArrowUpRight/></button>:<h3>{name}</h3>}
      {detail&&<span>{detail}</span>}
      {more&&<button className="finishMore" aria-label={more.label} title={more.label} onClick={more.run}>{more.text}<ArrowUpRight/></button>}
    </div>
    <div className="finishTiles" role="group" aria-label={label}>
      {tiles.map(t=><button key={t.id} data-finish={t.id} aria-label={t.full??t.name} title={t.full??t.name} aria-pressed={t.on} onClick={t.pick}
        onPointerUp={e=>{if(!t.leads&&tapped(e))t.pick();}}>{t.picture}<span>{t.name}</span></button>)}
    </div>
    {children}
  </section>;
}
const WallSample=({of}:{of:'original'|'stone'|'concrete'})=><i className="wallSample" data-finish={of}/>;
/** The finish of the plan itself, cut from the picture that the model uses. A kitchen has its island in front. */
function PlanSwatch({material,island}:{material:MeshStandardMaterial;island?:MeshStandardMaterial}){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const g=ref.current!.getContext('2d')!;
    function tile({color,map}:MeshStandardMaterial,y:number,w:number,h:number){
      const image=map?.image as HTMLCanvasElement|undefined,cut=image?image.width*.6*w/160:0;
      g.globalCompositeOperation='source-over';g.fillStyle=`#${color.getHexString()}`;g.fillRect(0,y,w,h);
      if(image){g.globalCompositeOperation='multiply';g.drawImage(image,0,0,cut,cut*h/w,0,y,w,h);}
    }
    tile(material,0,160,88);
    if(island){g.globalCompositeOperation='source-over';g.fillStyle='#fff';g.fillRect(0,48,115,40);tile(island,52,112,36);}
  },[material,island]);
  return <canvas ref={ref} aria-hidden="true" width="160" height="88"/>;
}

/** How high the wall behind the television rises, and what then fits on it. */
function TvHeight({tvs,clear,height,design}:{tvs:readonly TvWall[];clear:readonly number[];height?:number;design:PanelProps['design']}){
  const [low,high]=heightRanges.tvHeight,top=Math.min(high,Math.round(Math.max(...clear)*100)),widest=Math.max(...tvs.map(t=>t.piece.w));
  const min=Math.min(top,Math.max(low,Math.ceil(leastWall(widest)*100))),cm=Math.max(min,Math.min(top,height??top));
  const {w}=tvs[0].piece,need=Math.ceil(hearthWall(w)*100),fits=screenFit(w,Math.min(cm/100,clear[0])).fire?'Television and fireplace':need<=clear[0]*100?`Television only. The fireplace needs ${need} cm`:'Television only. This ceiling is too low for the fireplace';
  function choose(v:number){
    const n=Math.round(Math.max(min,Math.min(top,v)));
    design({tvHeight:n>=top?undefined:n},`TV wall: ${n>=top?'full height':`${n} cm high`}`,'tvHeight');
  }
  if(top-min<5)return <small className="finishFits">{fits}</small>;
  return <div className="tvHeight">
    <NumberField label="TV wall height" value={cm} min={min} max={top} update={choose}/>
    <input type="range" min={min} max={top} step={1} aria-label="TV wall height" value={cm} aria-valuetext={`${cm===top?'Full height':`${cm} cm`}. ${fits}`} onChange={e=>choose(e.currentTarget.valueAsNumber)}/>
    <small>{cm===top?'Full height':`${cm} cm`}</small>
    <small className="finishFits" role="status">{fits}</small>
  </div>;
}

export default function FinishesPanel({house,state,tour,design,close,open}:PanelProps){
  const {design:d}=house,book:Styles=d.styles??{},stones=readStones(d.stones),{walk,p,terrace}=tour.model,places=placesOf(house),many=house.floors.length>1;
  const {level,mode}=state,floor=house.floors[level],plan=walk.plans[level],walking=mode==='walk';
  // On the threshold between two rooms, the one just left still counts.
  const last=useRef<Room>(undefined),there=walking?floor?.rooms.find(r=>r.id===state.roomId):undefined;
  const threshold=walking&&!there&&!!plan?.ground.some(t=>inTrap(t,state.x,state.y)),room=there??(threshold&&floor?.rooms.find(r=>r.id===last.current?.id)||undefined);
  useEffect(()=>{last.current=room;},[room]);
  const onStairs=walking&&!there&&!threshold&&state.spot==='On the stairs',outside=mode==='house'||walking&&!room&&!threshold&&!onStairs,onTerrace=!!room&&outdoor(room),indoors=!outside&&!onTerrace;
  /** Whether something of a floor and a room is where the visitor stands, or on the floor seen from above. */
  const here=(on:number,r?:Room)=>on===level&&(walking?!!room&&r?.id===room.id:mode==='cutaway');

  function set(c:Partial<Design>,note:string,gesture?:string){
    const next=settle(house,c);
    if((Object.keys(next) as (keyof Design)[]).some(k=>JSON.stringify(next[k])!==JSON.stringify(d[k])))design(next,note,gesture);
  }
  function go(stop:Stop|undefined){
    if(stop){tour.look(stop);tour.canvas.focus({preventScroll:true});}
  }

  /** A row of favourites for one surface. `scope` is the place it is for, or nothing for the whole house. */
  function row(key:Quick,scope?:string){
    const list=places[key].filter(q=>!scope||q.id===scope);
    if(!list.length)return null;
    const {label,picks}=favourites[key],clad=key==='exterior'&&stones.F&&list.some(q=>q.level===house.ground)?stoneById(stones.F.stone):undefined;
    const now=list.map(q=>selected(book,key,q.id)),mixed=now.some(c=>c!==now[0]),current=mixed||clad?undefined:now[0];
    const known=picks.some(([id])=>id===current?.id),shown=current&&!known?[...picks.slice(0,-1),[current.id,shortName(current.name)] as const]:picks;
    const material={wall:p.plaster,floor:p.oakFloor,ceiling:p.roof,exterior:p.plaster,kitchen:p.sage,counter:d.worktop==='marble'?p.marble:p.paleQuartz}[key];
    const where=scope?places[key].length>1?` · ${list[0].name}`:'':' · Whole house',scopes=scope?[scope]:targetsOf(house)[key];
    function put(id?:string){
      // Back to the plan also means without the stone that covers the facade.
      const bare=!id&&clad?setStone(stones,['F']):undefined;
      set({...restyle(house,key,scopes,id),...bare&&{stones:Object.keys(bare).length?bare:undefined}},`${label}: ${id?catalogue[key].find(c=>c.id===id)!.name:'as planned'}${where}`);
    }
    return <Tiles key={key} label={label} name={key==='exterior'&&where&&scope?<>{label} · <bdi>{list[0].name}</bdi></>:label} detail={clad?`${clad.name}, from Stone`:mixed?'Different finishes':current?.name??'As planned'}
      more={{text:`All ${catalogue[key].length}`,label:`All ${label.toLowerCase()} in Styles`,run:()=>{askStyles(key,scope??'');open('styles');}}}
      tiles={[{id:'plan',name:'As planned',on:!mixed&&!clad&&!current,picture:<PlanSwatch material={material} island={key==='kitchen'?p.brushedOak:undefined}/>,pick:()=>put()},
        ...shown.flatMap(([id,name]):Tile[]=>{const c=catalogue[key].find(o=>o.id===id);return c?[{id,name,full:c.name,on:current===c,picture:<StylePreview category={key} choice={c}/>,pick:()=>put(id)}]:[];})]}/>;
  }

  const tvs=useMemo(()=>tvWalls(house,walk,level,room?.id),[house,walk,level,room?.id]),tvHere=!!tvs[0]&&here(tvs[0].level,tvs[0].room),tvLabel=tvs.length>1?'TV walls':'TV wall';
  const tvWall=tvs.length>0&&<Tiles key="tv" label={tvLabel} view={()=>go(viewOf(walk,tvs.map(t=>t.aim),'finish:tv','TV wall'))} detail={stones.T?stoneById(stones.T.stone)?.name:undefined}
    tiles={[...([['original','Original'],['stone','Stone','Natural stone'],['concrete','Concrete','Exposed concrete']] as const).map(([id,name,full]):Tile=>({id,name,full,on:!stones.T&&(d.tvWall??'original')===id,picture:<WallSample of={id}/>,
      pick:()=>set({tvWall:id==='original'?undefined:id},`${tvLabel}: ${(full??name).toLowerCase()}`)})),
    {id:'catalogue',name:'Catalogue',full:'Choose from the stone catalogue',on:!!stones.T,picture:<StoneSwatch pick={stones.T??pickOf(stoneById('jerusalem-gold')!)}/>,pick:()=>{askStone(['T']);open('stone');},leads:true}]}>
    <TvHeight tvs={tvs} clear={tvs.map(t=>house.floors[t.level].clear)} height={d.tvHeight} design={design}/>
  </Tiles>;

  const beside=useMemo(()=>walk.plans.flatMap(stairWallAims).sort((a,b)=>Math.abs(a.level-level)-Math.abs(b.level-level)),[walk,level]),stairsHere=onStairs||beside.some(a=>here(a.level,a.room));
  const plain=beside[0]&&selected(book,'wall',house.floors[beside[0].level].id),stairLabel=places.stairs.length>1?'Stair walls':'Stair wall';
  const stairWall=beside.length>0&&<Tiles key="stairs" label={stairLabel} view={()=>go(viewOf(walk,beside,'finish:stairs','Stair wall'))} tiles={[
    {id:'plaster',name:'Like the other walls',on:d.stairWall!=='concrete',picture:plain?<StylePreview category="wall" choice={plain}/>:<PlanSwatch material={p.plaster}/>,pick:()=>set({stairWall:undefined},`${stairLabel}: like the other walls`)},
    {id:'concrete',name:'Exposed concrete',on:d.stairWall==='concrete',picture:<WallSample of="concrete"/>,pick:()=>set({stairWall:'concrete'},`${stairLabel}: exposed concrete`)}]}/>;

  const decks=house.floors.flatMap((f,on)=>on>house.ground?f.rooms.filter(r=>r.use==='terrace').map(r=>({r,on})):[])
    .sort((a,b)=>Number(b.r.id===room?.id)-Number(a.r.id===room?.id)||Math.abs(a.on-level)-Math.abs(b.on-level)),deck=decks[0];
  const paving=roofStyle(d.roofFloor??null),terraceHere=!!deck&&(mode==='house'||here(deck.on,deck.r));
  function toDeck(){
    const stop=tour.stops[deck.on]?.find(s=>s.id===deck.r.id);
    go(stop&&{...stop,id:'finish:terrace',pitch:-.34});
  }
  const terraceFloor=deck&&<Tiles key="terrace" label={decks.length>1?'Terrace floors':'Terrace floor'} detail={roofSize(paving)} view={toDeck}
    tiles={roofFloors.map((f):Tile=>({id:f.id,name:f.short,full:`${f.label}, ${roofSize(f)}`,on:paving.id===f.id,picture:<img alt="" src={terrace.samples.get(f.id)}/>,pick:()=>set({roofFloor:f.id==='silver'?undefined:f.id},`Terrace floor: ${f.label}`)}))}/>;

  const flight=places.stairs.find(s=>s.level===level)??places.stairs[0],railed=!!flight||house.floors.some(f=>f.rooms.some(r=>r.use==='void')),rail=(d.rail??'black') as RailFinish,color=railColor(rail),own=rail.startsWith('#');
  const metal=railed&&<FinishSwitch label={railNames[tour.model.rail(flight?.id)]??'Railing'} value={rail} options={[['black','Black'],['white','White']]} select={v=>set({rail:v==='black'?undefined:v},`Railing colour: ${v}`)}
    view={flight&&(()=>go(viewFor(house,walk,tour.stops,'stairs',flight,state.roomId)))}>
    <label className="railColor" data-custom={own} title={`Your own colour · ${color}`}>
      <input type="color" aria-label="Your own railing colour" value={color} onChange={e=>set({rail:e.currentTarget.value},'Railing colour','rail')}/>
      <span>{own?color.toUpperCase():'Custom'}</span>
    </label>
  </FinishSwitch>;
  const seated=floor&&mode!=='house'&&floor.pieces.some(q=>q.k==='armchair'&&q.style!==2&&!layoutOf(house)[q.id]?.gone);
  const chairs=seated&&<FinishSwitch label="Armchairs" options={[['upholstered','Upholstered'],['sling','Oak sling']]} value={selected(book,'seating',floor.id)?.chair??d.chairs??'upholstered'}
    select={v=>set({chairs:v==='upholstered'?undefined:v},`Armchairs: ${v==='sling'?'oak sling':'upholstered'}`)}/>;

  // Seen from above, the kitchen of the floor is meant, if there is only one.
  const kitchens=[...new Set([...places.kitchen,...places.counter].filter(q=>here(q.level,q.room)).map(q=>q.id))],kitchen=kitchens.length===1?kitchens[0]:undefined;
  const surfaces=indoors&&floor&&[row('wall',floor.id),row('floor',floor.id),row('ceiling',floor.id)].filter(Boolean);
  const far=[!tvHere&&tvWall,!stairsHere&&stairWall,!terraceHere&&terraceFloor].filter(Boolean);
  const title=mode==='house'?'The whole house, from outside':!floor?'No rooms yet':walking&&(room||outside||onStairs)?<><bdi>{room?.name??(onStairs?'On the stairs':'Outside')}</bdi>{many&&<> · <bdi>{floor.name}</bdi></>}</>:<bdi>{floor.name}</bdi>;
  return <PanelFrame id="finishes" className="finishesPanel" title="Finishes" detail={title} close={close}>
    {!floor||house.floors.every(f=>!f.rooms.length)?<p>Draw the first rooms in the Plan editor. Their finishes will be here.</p>:<>
      {walking&&terraceHere&&terraceFloor}
      {!indoors&&row('exterior',mode==='house'?undefined:floor.id)}
      {mode==='house'&&terraceFloor}
      {tvHere&&tvWall}{stairsHere&&stairWall}
      {kitchen&&<>{row('kitchen',kitchen)}{row('counter',kitchen)}</>}
      {surfaces&&surfaces.length>0&&<div className="finishFloor" role="group" aria-labelledby="finish-floor">
        <p id="finish-floor">{many?<>In all rooms of <bdi>{floorInText(floor.name)}</bdi></>:'In all rooms'}</p>
        {surfaces}
      </div>}
      {mode==='cutaway'&&terraceHere&&terraceFloor}
      {!tvs.length&&room?.use==='living'&&<p>For stone or concrete behind the television, choose TV & fireplace in <button onClick={()=>open('living')}>Living<ArrowUpRight/></button></p>}
      {far.length>0&&<><h3 className="finishFar">Elsewhere in the house</h3>{far}</>}
      {(metal||chairs)&&<div className="finishFittings">{metal}{chairs}</div>}
    </>}
  </PanelFrame>;
}
