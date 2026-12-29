import { useEffect,useMemo,useRef,useState } from 'react';
import { ArrowUpRight,Check,ChevronDown,Undo2 } from 'lucide-react';
import type { Design } from '../../house/model';
import { listed,placesOf,targetsOf,type Place } from '../../house/scopes';
import { catalogue,categories,choose,designCount,families,references,sections,selected,type Category,type Styles } from '../../kit/designLibrary';
import { applyLook,studios } from '../../kit/styleLooks';
import { stoneById } from '../../kit/stones';
import { PanelFrame } from '../controls';
import { askedStyles,askStone,stylesAnswered } from '../finishes/askStyles';
import { describe,findDesigns } from '../finishes/findDesigns';
import { settle,tidyStyles } from '../finishes/settle';
import { viewFor } from '../finishes/sights';
import { StylePreview } from '../StylePreview';
import type { PanelProps } from './types';
import './styles.css';

const links={target:'_blank',rel:'noopener noreferrer'};
const images=(query:string)=>`https://www.google.com/search?udm=2&q=${encodeURIComponent(query)}`;
const looks=studios.flatMap(studio=>studio.looks.map(look=>({studio,look})));
const everywhere='';
const all:Partial<Record<Category,string>>={kitchen:'All kitchens',counter:'All kitchens',entry:'All entrances',stairs:'All stairs'};
/** What to do where a house has nothing that a finish could go on. */
const missing:Record<Category,string>={
  exterior:'There are no outside walls yet. Draw them in the Plan editor.',wall:'There are no rooms yet. Draw their walls in the Plan editor.',
  floor:'There are no rooms yet. Draw their walls in the Plan editor.',ceiling:'There is no flat ceiling here: the rooms are open up to the roof.',
  window:'There are no windows above a sill yet. Add one in the Plan editor.',glazing:'There is no full-height glazing yet. Add a sliding door in the Plan editor.',
  entry:'There is no front door yet. Add one in the Plan editor.',doors:'There are no doors between rooms yet. Add one in the Plan editor.',
  kitchen:'There is no kitchen yet. Add one with Furniture.',counter:'There is no worktop yet. Add a kitchen with Furniture.',
  stairs:'There are no stairs yet. Draw them in the Plan editor.',seating:'There is no sofa or armchair yet. Add one with Furniture.',
};

export default function StylesPanel({house,state,tour,design,close,open}:PanelProps){
  const [asked]=useState(askedStyles);
  useEffect(stylesAnswered,[]);
  const [byStudio,setByStudio]=useState(false),[key,setKey]=useState<Category>(asked?.key??'exterior');
  const [requested,setScope]=useState(asked?.scope??everywhere),[family,setFamily]=useState(''),[studio,setStudio]=useState('');
  const [search,setSearch]=useState(''),[previous,setPrevious]=useState<Pick<Design,'styles'|'stones'>>(),[filtersOpen,setFiltersOpen]=useState(false);
  const list=useRef<HTMLDivElement>(null);
  const book:Styles=house.design.styles??{},section=sections[key],places=placesOf(house),here=places[key];
  const scope=here.length===1?here[0].id:here.some(p=>p.id===requested)?requested:everywhere;
  const active=scope?here.filter(p=>p.id===scope):here,wholeName=all[key]??'Whole house';
  // A stone of the Stone tool lies on top of the finish of the ground-floor facade.
  const facade=house.floors[house.ground]?.id,stone=key==='exterior'&&active.some(p=>p.id===facade)&&house.design.stones?.F?stoneById(house.design.stones.F.stone):undefined;
  const picked=active.map(p=>selected(book,key,p.id)),names=active.map((p,j)=>stone&&p.id===facade?stone.name:picked[j]?.name??'As planned');
  const mixed=names.some(n=>n!==names[0]),current=mixed||stone?undefined:picked[0];
  const choices=catalogue[key],hits=findDesigns(choices,key,{search,family,studio}),sources=[...new Set(choices.map(c=>c.source))];
  const whole=useMemo(()=>{
    const targets=targetsOf(house),upper=house.floors.slice(house.ground+1).map(f=>f.id);
    return looks.map(card=>({...card,styles:applyLook(card.look,targets,upper)}));
  },[house.floors,house.ground,house.layouts]);
  const same=(a:Styles,b:Styles)=>categories.every(k=>places[k].every(p=>a[k]?.[p.id]===b[k]?.[p.id]));
  const visible=whole.filter(card=>(!studio||card.studio.account===studio)&&(!family||card.look.family===family));
  const home=()=>{if(list.current)list.current.scrollTop=0;};

  function apply(next:Styles,note:string){
    const {styles,stones}=house.design,tidy=tidyStyles(house,next),change=settle(house,{styles:Object.keys(tidy).length?tidy:undefined});
    if(JSON.stringify(tidy)===JSON.stringify(styles??{})&&!('stones' in change))return;
    setPrevious({styles,stones});
    design(change,note);
  }
  const put=(id?:string)=>apply(choose(book,key,scope?[scope]:targetsOf(house)[key],id),
    `${section.title}: ${id?choices.find(c=>c.id===id)?.name:'as planned'}${here.length>1?` · ${scope?active[0].name:wholeName}`:''}`);
  function compare(){
    if(!previous)return;
    const {styles,stones}=house.design;
    setPrevious({styles,stones});
    design({styles:previous.styles,stones:previous.stones},'Styles: the previous choice','styles-compare');
  }
  function clearFilters(){setSearch('');setFamily('');setStudio('');home();}
  function category(next:Category){setKey(next);setSearch('');home();}
  function look(k:Category,only=everywhere){
    const near=(p:Place)=>p.room?.id===state.roomId?-1:Math.abs(p.level-state.level),place=places[k].filter(p=>!only||p.id===only).sort((a,b)=>near(a)-near(b))[0];
    if(!place)return;
    // An upper facade is best seen from outside, turning around the house.
    if(k==='exterior'&&place.level!==house.ground){tour.mode('house');return;}
    const stop=viewFor(house,tour.model.walk,tour.stops,k,place,state.roomId);
    if(stop){tour.look(stop);tour.canvas.focus({preventScroll:true});}
  }

  const studioFilter=<select aria-label="Filter by designer" value={studio} onChange={e=>{setStudio(e.target.value);home();}}>
    <option value="">All designers</option>
    {studios.map(s=><option key={s.account} value={s.account}>{s.name} · {s.hebrew}</option>)}
  </select>;
  const familyFilter=<select aria-label="Style family" value={family} onChange={e=>{setFamily(e.target.value);home();}}>
    <option value="">All styles</option>
    {Object.entries(families).map(([id,title])=><option value={id} key={id}>{title}</option>)}
  </select>;
  const empty=<div className="styleEmpty">No matches. <button onClick={clearFilters}>Clear filters</button></div>;
  return <PanelFrame id="styles" className="stylesPanel" title="Styles" detail={`${designCount} designs · ${looks.length} looks`} close={close}
    reset={{label:'Restore all finishes of the plan',disabled:!Object.keys(tidyStyles(house,book)).length,run:()=>apply({},'Styles: all as planned')}}
    tools={<button className="iconButton" aria-label="Compare with the previous choice" title="Compare with the previous choice" disabled={!previous} onClick={compare}><Undo2/></button>}>
    <div className="seg styleTabs" role="group" aria-label="Browse styles">
      <button aria-pressed={!byStudio} onClick={()=>{setByStudio(false);home();}}>By element</button>
      <button aria-pressed={byStudio} onClick={()=>{setByStudio(true);setFamily('');home();}}>By designer</button>
    </div>
    {!byStudio&&<>
      <div className="styleRow">
        <select aria-label="Element" value={key} onChange={e=>category(e.target.value as Category)}>
          {categories.map(k=><option key={k} value={k}>{sections[k].title} · {catalogue[k].length}</option>)}
        </select>
        <select aria-label="Apply to" value={scope} onChange={e=>setScope(e.target.value)}>
          {here.length!==1&&<option value={everywhere}>{here.length?wholeName:'Not in this house'}</option>}
          {here.map(p=><option value={p.id} key={p.id}>{p.name}</option>)}
        </select>
      </div>
      {active.length?<div className="styleSelection">
        <span role="status">
          {current?<a {...links} href={references[current.source][1]} title={references[current.source][0]}>{current.name}<ArrowUpRight/></a>:mixed?'Different finishes':names[0]}
        </span>
        <button aria-label="Back to the finish of the plan" title="Back to the finish of the plan" disabled={picked.every(p=>!p)} onClick={()=>put()}>Reset</button>
        <button title={`View ${active[0].name}`} onClick={()=>look(key,scope)}>View<ArrowUpRight/></button>
        {key==='exterior'&&<button onClick={()=>tour.mode('house')}>Exterior<ArrowUpRight/></button>}
      </div>:<p className="styleNote">{missing[key]}</p>}
      {mixed&&<div className="styleMix" role="group" aria-label="Finishes now">
        {active.map((p,j)=><button key={p.id} title={`Change only ${p.name}`} onClick={()=>setScope(p.id)}><bdi>{p.name}</bdi><span>{names[j]}</span></button>)}
      </div>}
      {active.length>0&&<p className="styleNote">
        {section.covers}{!mixed&&<> · <bdi>{listed(active)}</bdi></>}
        {stone&&<>. A finish chosen here takes the place of the stone on the ground floor. <button onClick={()=>{askStone(['F']);open('stone');}}>Stone<ArrowUpRight/></button></>}
      </p>}
    </>}
    <div className="styleList" ref={list}>
      <button className="styleFilterToggle" aria-expanded={filtersOpen} aria-controls="style-filters" onClick={()=>setFiltersOpen(!filtersOpen)}>
        {byStudio?'Filter looks':'Filters & sources'}
        <span>{byStudio?`${visible.length} looks`:`${hits.length} / ${choices.length}`}</span><ChevronDown/>
      </button>
      <div id="style-filters">
        <div className="styleRow">{studioFilter}{familyFilter}</div>
        {byStudio?<p>Original combinations, inspired by the studios. A look replaces everything chosen in Styles, on all floors. The plan stays as it is.</p>:<>
          <div className="styleSearch">
            <input type="search" dir="auto" aria-label="Search designs" placeholder="Material or designer · עברית / EN" value={search} onChange={e=>{setSearch(e.target.value);home();}}/>
            <span aria-live="polite">{hits.length} / {choices.length}</span>
          </div>
          <div className="styleLinks">
            <a {...links} href={images(`${section.title} residential architecture design types`)}>Google Images<ArrowUpRight/></a>
            <a {...links} lang="he" href={images(section.search)}>גוגל תמונות<ArrowUpRight/></a>
            <details key={key}><summary>Sources</summary><div>
              {current&&<a {...links} href={images(`${section.title} ${current.name} ${describe(current)}`)}>Find similar · {current.name}<ArrowUpRight/></a>}
              {sources.map(src=><a key={src} {...links} href={references[src][1]}>{references[src][0]}<ArrowUpRight/></a>)}
            </div></details>
          </div>
        </>}
      </div>
      {byStudio?<>
        <div className="styleSelection">
          <span>{visible.length} full looks</span>
          {places.kitchen.length>0&&<button onClick={()=>look('kitchen')}>Kitchen<ArrowUpRight/></button>}
          <button onClick={()=>tour.mode('house')}>Exterior<ArrowUpRight/></button>
        </div>
        {!visible.length&&empty}
        {studios.map(s=>{
          const cards=visible.filter(card=>card.studio===s);
          if(!cards.length)return null;
          return <section key={s.account} className="styleStudio" aria-label={s.name}>
            <h3>{s.name}<bdi lang="he">{s.hebrew}</bdi></h3>
            <div className="styleGrid">{cards.map(({look,styles})=><div key={look.name}>
              <button aria-label={look.name} aria-pressed={same(styles,book)} onClick={()=>apply(styles,`Look: ${look.name}`)}>
                <StylePreview look={look}/><b>{look.name}</b><small>{families[look.family]}</small><Check/>
              </button>
              <a href={`https://www.instagram.com/${s.account}/reel/${look.reel}/`} {...links}>Reel · {look.name}<ArrowUpRight/></a>
            </div>)}</div>
            <div className="styleLinks">
              <a href={s.project} {...links}>Portfolio<ArrowUpRight/></a>
              <a href={`https://www.instagram.com/${s.account}/`} {...links}>Instagram<ArrowUpRight/></a>
              <button onClick={()=>{clearFilters();setStudio(s.account);setByStudio(false);}}>Browse elements</button>
            </div>
          </section>;
        })}
      </>:<>
        {!hits.length&&empty}
        <div className="styleGrid" role="group" aria-label={section.title}>
          {hits.map(c=><button key={`${key}-${c.id}`} aria-label={c.name} title={`${c.name} · ${families[c.family]}`} aria-pressed={current===c}
            disabled={!active.length} onClick={()=>put(c.id)}>
            <StylePreview category={key} choice={c}/><b>{c.name}</b>
            <small>{describe(c)} · {families[c.family]}</small><Check/>
          </button>)}
        </div>
      </>}
    </div>
  </PanelFrame>;
}
