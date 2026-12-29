import { useEffect,useMemo,useRef,useState } from 'react';
import { ArrowUpRight,Check,Search,Undo2 } from 'lucide-react';
import type { Design } from '../../house/model';
import { placesOf } from '../../house/scopes';
import { dressings,layings,type Dressing,type Laying } from '../../kit/stoneMaps';
import { builtFacades,changeStone,describePick,dressingPhotos,findStones,finishesFor,layingsFor,pageUrl,photoUrl,pickOf,readStones,
  samePick,setStone,stoneById,stones,stoneTypes,suppliers,type Stone,type StonePick,type StonePicks,type StoneType,type StoneWall,type SupplierId } from '../../kit/stones';
import { PanelFrame } from '../controls';
import { askedStone,stoneAnswered } from '../finishes/askStyles';
import { facadeAims,tvStop,tvWalls,viewOf } from '../finishes/sights';
import { StoneSwatch } from '../StoneSwatch';
import type { PanelProps } from './types';
import './stone.css';

const links={target:'_blank',rel:'noopener noreferrer'};
const images=(query:string)=>`https://www.google.com/search?udm=2&q=${encodeURIComponent(query)}`;
const counts=Object.fromEntries((Object.keys(stoneTypes) as StoneType[]).map(t=>[t,stones.filter(s=>s.type===t).length])) as Record<StoneType,number>;
const makers=(Object.keys(suppliers) as SupplierId[]).map(by=>({by,...suppliers[by],count:stones.filter(s=>s.sources.some(v=>v.by===by)).length}));

function Options<T extends string>({label,value,options,names,choose,pick,change}:{
  label:string;value:T;options:readonly T[];names:Readonly<Record<T,{name:string;he:string}>>;choose:(v:T)=>void;pick:StonePick;change:(v:T)=>StonePick;
}){
  const strip=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    // Keep the active choice in sight without moving the panel itself.
    const box=strip.current,on=box?.querySelector<HTMLElement>('[aria-pressed=true]');
    if(box&&on)box.scrollLeft=on.offsetLeft-box.offsetLeft-(box.clientWidth-on.offsetWidth)/2;
  },[pick.stone]);
  return <div className="stoneOptions">
    <span className="eyebrow">{label}<b>{names[value].name} · <bdi lang="he">{names[value].he}</bdi></b></span>
    <div ref={strip} role="group" aria-label={label}>
      {options.map(v=><button key={v} data-stone-option={v} aria-pressed={v===value} title={`${names[v].name} · ${names[v].he}`} onClick={()=>choose(v)}>
        <StoneSwatch pick={change(v)}/><span>{names[v].name}</span>
      </button>)}
    </div>
  </div>;
}

function Current({pick,change,clear}:{pick:StonePick;change:(p:StonePick,note:string)=>void;clear:()=>void}){
  const stone=stoneById(pick.stone)!;
  return <section className="stoneCurrent" aria-label="Selected stone">
    <StoneSwatch pick={pick} wide alt={`${describePick(pick)}, as it looks in the model`}/>
    <div className="stoneName">
      <h3>{stone.name}{stone.he&&<bdi lang="he">{stone.he}</bdi>}</h3>
      <button onClick={clear}>Remove</button>
    </div>
    <div className="stoneSources">
      {stone.sources.map(s=><div key={s.by}>
        <a {...links} href={pageUrl(s)}>{suppliers[s.by].name} catalogue<ArrowUpRight/></a>
        {s.photos.map((p,j)=><a key={j} {...links} href={photoUrl(s.by,p)} aria-label={`${stone.name}, photograph ${j+1} by ${suppliers[s.by].name}`}>Photograph{s.photos.length>1&&` ${j+1}`}<ArrowUpRight/></a>)}
      </div>)}
      <a {...links} href={images(`${stone.he||stone.name} אבן חיפוי קיר חוץ`)}>More photographs<ArrowUpRight/></a>
    </div>
    <Options<Dressing> label="Finish" names={dressings} value={pick.finish} options={finishesFor(stone)} pick={pick} change={finish=>({...pick,finish})} choose={finish=>change({...pick,finish},`Stone finish: ${dressings[finish].name}`)}/>
    <Options<Laying> label="Laying" names={layings} value={pick.laying} options={layingsFor(stone)} pick={pick} change={laying=>({...pick,laying})} choose={laying=>change({...pick,laying},`Stone laying: ${layings[laying].name}`)}/>
  </section>;
}

function Card({stone,current,choose}:{stone:Stone;current:boolean;choose:(s:Stone)=>void}){
  const by=stone.sources.map(s=>suppliers[s.by].name);
  return <button className="stoneCard" data-stone={stone.id} aria-pressed={current} aria-label={stone.name}
    title={`${stone.name}${stone.he?` · ${stone.he}`:''} · ${by.join(', ')}`} onClick={()=>choose(stone)}>
    <StoneSwatch pick={pickOf(stone)}/>
    <b>{stone.name}</b>{stone.he&&<bdi lang="he" dir="rtl">{stone.he}</bdi>}
    <small>{by.join(' · ')}</small><Check aria-hidden="true"/>
  </button>;
}

const wiki='https://he.wikipedia.org/wiki/קובץ:';
/** Photographs of the traditional dressings on real walls, with their authors. */
const dressedWalls:readonly {name:string;he:string;finish:Dressing;laying:Laying;page:string;credit:string}[]=[
  {name:'Tubze',he:'טובזה',finish:'rock',laying:'courses',page:`${wiki}Tubze.JPG`,credit:'Ranbar · CC BY-SA 4.0'},
  {name:'Taltish',he:'תלטיש',finish:'point',laying:'courses',page:`${wiki}P6100225.JPG`,credit:'Ranbar · CC BY-SA 4.0'},
  {name:'Garden wall',he:'טיליאני, גדר',finish:'split',laying:'mixed',page:`${wiki}P6100222.JPG`,credit:'Ranbar · CC BY-SA 4.0'},
  {name:'Sawn stone',he:'אבן נסורה',finish:'honed',laying:'courses',page:`${wiki}P6100223.JPG`,credit:'Ranbar · CC BY-SA 4.0'},
  {name:'Sawn stone building',he:'חיפוי באבן נסורה',finish:'sand',laying:'tiles',page:`${wiki}P6100224.JPG`,credit:'Ranbar · CC BY-SA 4.0'},
  {name:'Mamilla, Jerusalem',he:'ממילא, ירושלים',finish:'fine',laying:'courses',page:'https://commons.wikimedia.org/wiki/File:JerusalemgardesMamila2.JPG',credit:'Drall · Public domain'},
];
function Gallery(){
  const stone=stoneById('jerusalem-cream')!,figure=(key:string,name:string,he:string,credit:string,href:string,finish:Dressing,laying:Laying=stone.laying)=>
    <a key={key} className="stoneFigure" {...links} href={href}><StoneSwatch pick={{stone:stone.id,finish,laying}}/><b>{name}</b><bdi lang="he" dir="rtl">{he}</bdi><small>{credit}<ArrowUpRight/></small></a>;
  return <>
    <p>The samples are drawn. Each opens a photograph on the website of its owner: the dressings on real walls, then the finishes as Grebelsky shows them, and houses clad by BraveStone.</p>
    <div className="stoneFigures">
      {dressedWalls.map(f=>figure(f.name,f.name,f.he,f.credit,f.page,f.finish,f.laying))}
      {(Object.keys(dressingPhotos) as Dressing[]).map(k=>{const s=dressingPhotos[k]!;return figure(k,dressings[k].name,dressings[k].he,'Grebelsky',photoUrl(s.by,s.photos[0]),k);})}
    </div>
    <div className="stoneSources"><div>{builtFacades.map(f=><a key={f.name} {...links} href={photoUrl('brave',f.photo)}>{f.name}<ArrowUpRight/></a>)}</div></div>
  </>;
}

export default function StonePanel({house,state,tour,design,visit,close,open}:PanelProps){
  const {design:d}=house,book=readStones(d.stones),tvs=tvWalls(house,tour.model.walk,state.level,state.roomId),ground=tour.model.walk.plans[house.ground];
  const walls:StoneWall[]=[...placesOf(house).exterior.some(p=>p.level===house.ground)?['F' as const]:[],...tvs.length?['T' as const]:[]];
  const names:Record<StoneWall,string>={F:'Ground-floor facade',T:tvs.length>1?'All TV walls':'TV wall'};
  const [wanted,setWanted]=useState<readonly StoneWall[]>(()=>{const used=walls.filter(w=>book[w]);return askedStone()??(used.length?used:walls);});
  useEffect(stoneAnswered,[]);
  const [query,setQuery]=useState(''),[type,setType]=useState<StoneType|'all'>('all'),[by,setBy]=useState<SupplierId|'all'>('all');
  const [previous,setPrevious]=useState<Pick<Design,'stones'>>(),[gallery,setGallery]=useState(false);
  const chosen=walls.filter(w=>wanted.includes(w)),active=chosen.length?chosen:walls;
  const picks=active.map(w=>book[w]),pick=picks.every(p=>samePick(p,picks[0]))?picks[0]:undefined,mixed=!pick&&picks.some(Boolean);
  const hits=useMemo(()=>findStones(query,type,by),[query,type,by]),list=useRef<HTMLDivElement>(null);
  const where=active.map(w=>names[w]).join(' and ');

  function apply(next:StonePicks,note:string){
    if(walls.every(w=>samePick(next[w],book[w])))return;
    setPrevious({stones:d.stones});
    design({stones:Object.keys(next).length?next:undefined},note);
  }
  const put=(p:StonePick|undefined,note:string)=>apply(setStone(book,active,p),note);
  function compare(){
    if(!previous)return;
    setPrevious({stones:d.stones});
    design({stones:previous.stones},'Stone: the previous choice','stone-compare');
  }
  function toggle(w:StoneWall){
    const next=walls.filter(v=>v===w?!active.includes(v):active.includes(v));
    if(next.length)setWanted(next);
  }
  function look(id:string,name:string,aims:Parameters<typeof viewOf>[1]){
    const stop=viewOf(tour.model.walk,aims,id,name);
    if(stop){tour.look(stop);tour.canvas.focus({preventScroll:true});}
  }
  const room=tvs[0]&&tvStop(house,tour.stops,tvs[0].level,tvs[0].room?.id??null),at=(id:string)=>state.mode==='walk'&&state.stop===id;
  const covers={F:'the ground floor outside',T:'the wall behind the television and the fireplace'};
  return <PanelFrame id="stone" className="stonePanel" title="Stone cladding" detail={`${stones.length} stones · ${makers.length} catalogues`} close={close}
    reset={{label:'Take all stone off',disabled:!Object.keys(book).length,run:()=>apply({},'Stone: taken off')}}
    tools={<button className="iconButton" aria-label="Compare with the previous stone" title="Compare with the previous stone" disabled={!previous} onClick={compare}><Undo2/></button>}>
    {walls.length>0&&<div className="stoneWalls" role="group" aria-label="Apply to">
      {walls.map(w=><button key={w} data-stone-wall={w} aria-pressed={active.includes(w)} onClick={()=>toggle(w)}><Check aria-hidden="true"/>{names[w]}</button>)}
    </div>}
    <div className="stoneScroll" ref={list}>
      {!walls.length?<div className="stoneEmpty"><b>No walls to clad yet</b><p>Draw the outside walls in the Plan editor, or choose TV & fireplace in Living.</p></div>
        :pick?<Current pick={pick} change={put} clear={()=>put(undefined,`Stone: taken off · ${where}`)}/>
        :<div className="stoneEmpty">
          <b>{mixed?'The selected walls have different stones':'No stone chosen yet'}</b>
          <p>{mixed?'Choose one below to use it on all of them, or select a single wall above.':`Choose a stone below. It covers ${active.map(w=>covers[w]).join(' and ')}.`}</p>
          {!tvs.length&&<p>For stone behind the television, choose TV & fireplace in <button className="stoneLink" onClick={()=>open('living')}>Living<ArrowUpRight/></button></p>}
        </div>}
      <div className="stoneViews" role="group" aria-label="Viewpoints">
        {tvs.length>0&&<>
          {room&&<button dir="auto" aria-pressed={at(room.id)} onClick={()=>visit(room.id)}>{room.name}</button>}
          <button aria-pressed={at('stone:tv')} onClick={()=>look('stone:tv','TV wall',tvs.map(t=>t.aim))}>TV wall</button>
        </>}
        {walls.includes('F')&&ground&&<button aria-pressed={at('stone:facade')} onClick={()=>look('stone:facade','Facade',facadeAims(ground))}>Facade</button>}
        <button aria-pressed={state.mode==='house'} onClick={()=>tour.mode('house')}>Exterior</button>
      </div>
      <div className="stoneFilters">
        <label className="stoneSearch"><Search aria-hidden="true"/><input type="search" dir="auto" aria-label="Search stones" placeholder="Stone or supplier · עברית / English" value={query}
          onChange={e=>setQuery(e.currentTarget.value)}/><span aria-live="polite">{hits.length}</span></label>
        <div>
          <select aria-label="Stone type" value={type} onChange={e=>setType(e.currentTarget.value as StoneType|'all')}>
            <option value="all">All types · {stones.length}</option>
            {(Object.keys(stoneTypes) as StoneType[]).map(t=><option key={t} value={t}>{stoneTypes[t].name} · {stoneTypes[t].he} · {counts[t]}</option>)}
          </select>
          <select aria-label="Supplier" value={by} onChange={e=>setBy(e.currentTarget.value as SupplierId|'all')}>
            <option value="all">All suppliers</option>
            {makers.map(m=><option key={m.by} value={m.by}>{m.name} · {m.he} · {m.count}</option>)}
          </select>
        </div>
      </div>
      {!hits.length&&<div className="stoneEmpty"><b>No matching stone</b><button onClick={()=>{setQuery('');setType('all');setBy('all');}}>Clear filters</button></div>}
      <div className="stoneGrid" role="group" aria-label="Stone catalogue">
        {hits.map(s=><Card key={s.id} stone={s} current={pick?.stone===s.id} choose={s=>{
          if(!walls.length)return;
          put(changeStone(s,pick),`Stone: ${s.name} · ${where}`);
          list.current?.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});
        }}/>)}
      </div>
      <details className="stoneMore" onToggle={e=>setGallery(e.currentTarget.open)}>
        <summary>Finishes and houses in photographs</summary>
        {gallery&&<Gallery/>}
      </details>
      <details className="stoneMore">
        <summary>Catalogues used</summary>
        <div className="stoneMakers">{makers.map(m=><a key={m.by} {...links} href={m.home}><b>{m.name}</b><bdi lang="he" dir="rtl">{m.he}</bdi><span>{m.count}</span><ArrowUpRight/></a>)}</div>
      </details>
      <p className="stoneNote">The samples are drawn from the colours that the suppliers’ photographs show, with the finish and the laying you choose. The photographs belong to the suppliers and stay on their websites; a link opens them there. Stone varies between blocks, so compare real samples outdoors, and check exterior use, fixing and weight with the supplier.</p>
    </div>
  </PanelFrame>;
}
