import { useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react';
import { DoorOpen,Focus,Layers3,PanelsTopLeft,Plus,RotateCcw,Trash2,X } from 'lucide-react';
import { newId,type GlassStyle,type House,type Opening,type Pt } from '../../house/model';
import { clamp,mm,rotate,toSegment,wallQuad } from '../../house/geometry';
import { floorOf } from '../../plan/floors';
import { dirOf,dot,go,less,offLine } from '../../plan/joints';
import { addOpening,drawOpening,editOpening,findOpening,openingName,removeOpenings,type OpeningType } from '../../plan/openings';
import { NumberField } from '../controls';
import { aperturesOf,faceOf,fromLeft,fromRight,glassTypes,measure,pull,restoreOpening,sectionDepth,sitesFor,wallNear,type Aperture,type Measure,type Part,type Pull,type Site } from './apertures';
import { awayFrom,intoWall,onWall,sightAt } from './camera';
import { Elevation } from './Elevation';
import { arranged } from './layouts';
import { Choice,cm,sizeOf,Status,ZoomTools,type DeskProps } from './parts';
import { PlanStage } from './PlanStage';
import { low } from './space';
import { useModel,type ModelHold } from './useModel';
import { cutOf,drawWindows,WindowMarks,type EdgeOnScreen,type Hung,type WindowScene } from './windowMarks';

/** An opening or one of its edges, or the place on a wall for a new one. */
interface Target {id:string;part:Part;fresh?:Hung}
/** How an opening would look if it were let go now. */
interface Draft extends Pull {opening:Opening;what:'moved'|'resized'}
interface RoomLot {key:string;name:string;list:Aperture[]}

const arrows:Record<string,Pt>={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const glasses=[['clear','Clear'],['frosted','Frosted'],['reeded','Reeded']] as const,opposite={a:'b',b:'a',top:'sill',sill:'top',move:'move'} as const;
const along=({wall:w}:Pick<Hung,'wall'>,p:Pt)=>dot(less(p,w.a),dirOf(w)),between=({p,q}:EdgeOnScreen):Pt=>[(p[0]+q[0])/2,(p[1]+q[1])/2];

/** Move, resize, glaze, close and add windows and glazed doors. They are part of the house, not of a layout. */
export function WindowDesk({house,floor,index,tour,state,eye,three,frame,show,change,note,say,opened,tabs,control}:DeskProps){
  const {bearing}=house.site,first=floorOf(opened,floor.id),list=useMemo(()=>aperturesOf(floor,bearing),[floor,bearing]);
  /** Openings that were there when the editor was opened and have been filled in since. */
  const filled=useMemo(()=>first?aperturesOf(first,bearing).filter(a=>!findOpening(floor,a.id)&&floor.walls.some(w=>w.id===a.wall.id)):[],[first,floor,bearing]);
  const [id,setId]=useState(()=>(list.find(a=>state.mode==='walk'&&a.room?.id===state.roomId)??list[0])?.id),[draft,setDraft]=useState<Draft|null>(null),[over,setOver]=useState<Target>();
  const [facing,setFacing]=useState(false),[aim,setAim]=useState(0),[placing,setPlacing]=useState<OpeningType|null>(null);
  const drag=useRef<{part:Part;of:Hung;u:number;z:number}|null>(null),latest=useRef<Draft|null>(null),timer=useRef(0),edges=useRef<EdgeOnScreen[]>([]);

  const alive=list.find(q=>q.id===id),chosen=alive??filled.find(q=>q.id===id),gone=!!chosen&&!alive,wall=chosen&&floor.walls.find(w=>w.id===chosen.wall.id),opening=draft?.opening??chosen?.opening,upright=three&&facing&&!!chosen;
  const face=chosen&&wall&&opening&&faceOf(floor,wall,chosen.side,opening.at+opening.w/2),type=opening?openingName(opening):'',before=chosen&&first&&findOpening(first,chosen.id)?.opening;
  const altered=!!alive&&!!before&&(['kind','at','w','h','sill','glass'] as const).some(k=>before[k]!==alive.opening[k]);
  const rooms=useMemo(()=>[...list,...filled].reduce<RoomLot[]>((lots,a)=>{
    const key=a.room?.id??'',lot=lots.find(l=>l.key===key);
    if(lot)lot.list.push(a);else lots.push({key,name:a.room?.name??'Outside',list:[a]});
    return lots;
  },[]),[list,filled]);
  const pieces=useMemo(()=>arranged(floor.pieces,house.layouts).filter(p=>!p.gone),[floor.pieces,house.layouts]),drawn=useMemo(()=>draft&&!three?floorOf(draft.make(house),floor.id)??floor:floor,[draft,three,house,floor]);
  const scene:WindowScene={list,over:over?.fresh?undefined:over,fresh:over?.fresh,guides:draft?.guides??[],chosen:chosen&&wall&&opening&&face?{id:chosen.id,side:chosen.side,wall,opening,face,gone}:undefined};

  // ---- Changes -----------------------------------------------------------------------------
  // The floor has to be built again for a new opening, so until it is let go only its outline moves.
  function propose({make,guides}:Pull,which:string,what:Draft['what']){
    const next=floorOf(make(house),floor.id),o=next&&findOpening(next,which)?.opening;
    if(!o)return;
    latest.current={make,guides,opening:o,what};setDraft(latest.current);
  }
  /** Write down what so far is only an outline. */
  function finish(){
    window.clearTimeout(timer.current);
    const d=latest.current;
    drag.current=latest.current=null;setDraft(null);
    if(d)change(d.make,`${openingName(d.opening)} ${d.what}`);
  }
  const forget=()=>{window.clearTimeout(timer.current);drag.current=latest.current=null;setDraft(null);};
  function set(what:Measure,value:number){
    if(!alive||!face)return;
    const make=(h:House)=>measure(h,floor.id,alive,face,what,value/100),o=findOpening(floorOf(make(house),floor.id)!,alive.id)!.opening;
    change(make,`${type} ${what==='left'||what==='right'?'moved':'resized'}`);
    const got={width:o.w,height:o.h,sill:o.sill,top:face.top-o.sill-o.h,left:fromLeft(face,o),right:fromRight(face,o)}[what];
    if(Math.abs(got-value/100)>.006)say(`This wall allows ${cm(got)} cm there.`,true);
  }
  function choose(next:string){
    finish();setId(next);setPlacing(null);say('');setAim(n=>n+1);
    const a=[...list,...filled].find(q=>q.id===next);
    if(a&&!upright)show(a.room?.poly??wallQuad(a.wall,0,a.opening.at,a.opening.at+a.opening.w));
  }
  function remove(){
    if(!alive||drag.current)return;
    forget();change(h=>removeOpenings(h,floor.id,[alive.id]),`${type} deleted`);say(`It is filled with wall now. ${before?'Restore':'Undo'} brings it back.`);
  }
  function restore(which:string){
    const was=first&&findOpening(first,which)?.opening;
    forget();setId(which);
    if(was&&!change(h=>restoreOpening(h,opened,floor.id,which),`${openingName(was)} as it was`))say('There is no room for it in this wall any more. Move or delete its neighbours first.',true);
  }
  function add({wall:w,opening:o}:Hung){
    const made={...o,id:newId('o')};
    change(h=>addOpening(h,floor.id,w.id,made).house,`${openingName(made)} added`);
    setId(made.id);setPlacing(null);setOver(undefined);
    say(`The ${low(openingName(made))} is in. Drag it along the wall, or type its sizes.`);
  }
  /** What would be added at a point of the plan. */
  function fresh(at:Pt,reach:number):Target|undefined{
    const near=placing&&wallNear(floor,at,reach),o=near&&drawOpening(floor,near.wall,placing,near.at,near.side);
    return o?{id:'',part:'move',fresh:{wall:near.wall,opening:o}}:undefined;
  }

  // ---- Dragging ----------------------------------------------------------------------------
  const hold:ModelHold<Target>={
    grab({id:which,part,fresh:f},{at,z=0}){
      const a=list.find(q=>q.id===which);
      if(f||!a)return false;
      // Arrow keys may have moved it a moment ago.
      const of={wall:a.wall,opening:which===id&&latest.current?latest.current.opening:a.opening};
      finish();setId(which);say('');
      drag.current={part,of,u:along(of,at),z};
      return true;
    },
    drag({at,z=0},free){
      const g=drag.current;
      if(g)propose(pull(floor,g.of,g.part,along(g.of,at)-g.u,z-g.z,free),g.of.opening.id,g.part==='move'?'moved':'resized');
    },
    drop(cancel){if(cancel)forget();else finish();},
    tap({fresh:f}){if(f)add(f);},
    hover(what){setOver(old=>what&&old&&!what.fresh&&!old.fresh&&old.id===what.id&&old.part===what.part?old:what);},
    under(e){
      const s=sightAt(tour,e.clientX,e.clientY),r=tour.canvas.getBoundingClientRect(),here:Pt=[e.clientX-r.left,e.clientY-r.top];
      if(!s)return;
      if(placing){const at=tour.floorAt(e.clientX,e.clientY,1);return at?fresh(at,.35):undefined;}
      // The edges of a small window leave its middle to take hold of.
      const near=edges.current.map(g=>{
        const other=edges.current.find(q=>q.part===opposite[g.part]),[x,y]=between(g),[X,Y]=other?between(other):[Infinity,0];
        return {part:g.part,far:toSegment(here,[...g.p],[...g.q]).distance,most:Math.min(e.pointerType==='touch'?20:9,Math.max(4,Math.hypot(X-x,Y-y)/3.5))};
      }).filter(g=>g.far<g.most).sort((p,q)=>p.far-q.far)[0];
      if(near&&alive)return {id:alive.id,part:near.part};
      // From above, something tall may stand in front of a window.
      const hit=upright?undefined:tour.pick(here),until=hit?hit.point.distanceTo(tour.studio.camera.position)+.06:Infinity;
      const best=list.filter(q=>!upright||q.wall.id===wall?.id).map(q=>({q,far:intoWall(s,q.wall,[q.opening.at,q.opening.at+q.opening.w],upright?[q.opening.sill,q.opening.sill+q.opening.h]:[0,cutOf(q.wall)+.02])??Infinity})).filter(q=>q.far<until).sort((p,q)=>p.far-q.far)[0];
      return best&&{id:best.q.id,part:'move'};
    },
    seize(e){
      const what=hold.under(e),w=what?.fresh?.wall??list.find(q=>q.id===what?.id)?.wall,side=chosen?.side??1;
      if(!what||!w)return;
      return {what,follow(x,y){
        if(!upright){const at=tour.floorAt(x,y,cutOf(w));return at?{at}:undefined;}
        const s=sightAt(tour,x,y),on=s&&onWall(s,w,side*w.t/2);
        return on&&{at:go(w.a,dirOf(w),on.u),z:on.z};
      }};
    },
    marks(m){edges.current=drawWindows(m,tour,scene,upright);},
  };
  const stop=useModel(tour,three,hold),planStop=useRef<()=>boolean>(()=>false);
  useEffect(()=>{
    if(!three)return;
    if(upright&&wall&&face){
      const {at,w}=chosen.opening,seen=Math.min(face.hi-face.lo,w+2.6);
      eye.wall({wall,side:chosen.side,at:clamp(at+w/2,face.lo+seen/2,face.hi-seen/2),w:seen,top:face.top,depth:sectionDepth(chosen,face,pieces)});
    }else eye.down(frame);
  },[three,upright,frame,aim,eye]);

  const whole=()=>{setFacing(false);show();};

  /** One step with the arrow keys: along the wall, and in the wall view also up and down. */
  function nudge(key:string,far:number){
    if(!alive||!wall||!face||!opening||drag.current)return;
    const [x,y]=arrows[key],up=upright?y:0,[i,j]=upright?[0,0]:rotate([x,y],three?awayFrom(tour):0),way=upright?x*(face.flip?-1:1):dot([i,j],dirOf(wall));
    if(up&&opening.kind!=='window'||!up&&Math.abs(way)<.3)return;
    const at=mm(opening.at+(up?0:Math.sign(way)*far/100)),sill=mm(clamp(opening.sill+up*far/100,0,Math.max(0,face.top-opening.h)));
    propose({guides:[],make:h=>editOpening(h,floor.id,alive.id,{at,sill})},alive.id,'moved');
    // The wall is built again when the keys are at rest.
    window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>control.current?.rest(),500);
  }
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  useLayoutEffect(()=>{control.current={
    rest(){if(!stop.current()&&!planStop.current())finish();},
    key(e){
      if(e.key==='Escape'){
        if(stop.current()||planStop.current())return true;
        if(latest.current)forget();
        else if(placing){setPlacing(null);setOver(undefined);}
        else if(upright)setFacing(false);
        else return false;
        return true;
      }
      if(e.key==='0'){whole();return true;}
      if(!alive)return false;
      if(arrows[e.key])nudge(e.key,e.shiftKey?10:1);
      else if(e.key==='Delete'||e.key==='Backspace')remove();
      else return false;
      return true;
    },
  };});

  const field=(what:Measure,label:string,v:number,off=false)=><NumberField label={label} value={cm(v)} min={0} disabled={off} update={n=>set(what,n)}/>;
  const hint=placing?`Point at a wall and tap to put the ${low(placing.name)} there.`:!list.length?'This floor has no windows yet. Add one in the panel.':gone?'It is filled with wall. Restore brings it back.':
    upright?'Drag it along the wall, or drag its edges. Drag the wall itself to look further along.':three?'Drag a window along its wall, or drag its ends. Drag elsewhere to turn the view.':'Drag a window along its wall, or drag its ends. Drag the floor to slide the plan.';
  const live=draft&&<>{sizeOf(draft.opening.w,draft.opening.h)}, {cm(draft.opening.sill)} cm above the floor.<span className="dragKeys"> Esc puts it back.</span></>;
  return <>
    <section className="editSurface" aria-label="Windows workspace" data-view={three?'model':'plan'}>
      {three?<ZoomTools zoom={by=>tour.zoom(by)} whole={whole}/>:
        <PlanStage floor={drawn} below={house.floors[index-1]} pieces={pieces} frame={frame} whole={whole} bearing={bearing} stop={planStop}
          label="Plan with windows. Drag one along its wall, or choose it in the list and use the arrow keys." hold={{...hold,at(p,reach){
            if(placing)return fresh(p,Math.max(.35,reach*2));
            const near=alive&&(['a','b'] as const).map(part=>{
              const {wall:w,opening:o}=alive,u=dirOf(w),n:Pt=[-u[1],u[0]],at=go(w.a,u,part==='a'?o.at:o.at+o.w);
              return {part,far:toSegment(p,go(at,n,-w.t/2),go(at,n,w.t/2)).distance,most:Math.min(reach,o.w/3.5)};
            }).filter(g=>g.far<g.most).sort((q,s)=>q.far-s.far)[0];
            if(near)return {id:alive!.id,part:near.part};
            const hit=list.find(q=>{const k=along(q,p),{at,w}=q.opening;return k>at-reach/2&&k<at+w+reach/2&&Math.abs(offLine(p,q.wall))<Math.max(q.wall.t/2+.02,reach);});
            return hit&&{id:hit.id,part:'move'};
          }}}>{px=><WindowMarks px={px} {...scene}/>}</PlanStage>}
      {three&&<Choice className="lookTools" label="Where to look from" value={upright?'wall':'above'} select={v=>setFacing(v==='wall')}
        options={[{id:'above',name:'Overhead',icon:<Layers3/>},{id:'wall',name:'Wall view',icon:<PanelsTopLeft/>,disabled:!chosen}]}/>}
      <Status bad={note.bad&&!draft} text={live||note.text||hint}/>
    </section>
    <aside className="editPanel" aria-label="Window controls">
      {tabs}
      {rooms.length>0?<section className="windowControls" aria-label="Chosen window">
        <div className="pieceChoice">
          <select aria-label="Window or glazed door" value={chosen?.id??''} onChange={e=>choose(e.currentTarget.value)}>{!chosen&&<option value="">Choose a window</option>}{rooms.map(r=><optgroup key={r.key} label={r.name}>{r.list.map(a=><option key={a.id} value={a.id}>{a.name}{filled.includes(a)?' (filled in)':''}</option>)}</optgroup>)}</select>
          <button type="button" className="iconButton" title="Show this window" aria-label="Show this window" disabled={!chosen} onClick={()=>chosen&&choose(chosen.id)}><Focus/></button>
        </div>
        {chosen&&opening&&face&&<><div className="elevationCard">
          <Elevation face={face} opening={gone?undefined:opening} others={list.filter(a=>a.wall.id===chosen.wall.id&&a.id!==chosen.id)}/>
          <div><span><b dir="auto">{chosen.room?.name??'Outside'}</b> · {cm(face.hi-face.lo)} × {cm(face.top)} cm</span>{three&&<button type="button" aria-pressed={facing} onClick={()=>setFacing(!facing)}>{facing?'Overhead':'Wall view'}</button>}</div>
        </div>
        {gone?<p>This opening is filled with wall.</p>:<>
          <div className="apertureSizes">
            {field('width','Width',opening.w)}{field('height','Height',opening.h)}
            {field('sill','From floor',opening.sill,opening.kind!=='window')}{field('top','From ceiling',face.top-opening.sill-opening.h)}
            {field('left','From left',fromLeft(face,opening))}{field('right','From right',fromRight(face,opening))}
          </div>
          <Choice className="glassPicker" label="Glass" value={opening.glass??'clear'} select={(glass:GlassStyle)=>{finish();change(h=>editOpening(h,floor.id,chosen.id,{glass}),`${type}: ${glass} glass`);}} options={glasses.map(([g,name])=>({id:g,name,icon:<i aria-hidden="true" data-glass={g}/>}))}/>
        </>}
        <div className="editPair elementActions">
          <button type="button" disabled={!altered} title="Back to how it was when you opened this editor" onClick={()=>restore(chosen.id)}>Reset</button>
          {gone?<button type="button" className="bringBack" onClick={()=>restore(chosen.id)}><RotateCcw/>Restore</button>:<button type="button" className="removeElement" title="Fill it with wall (Del)" onClick={remove}><Trash2/>Delete</button>}
        </div></>}
      </section>:<p>This floor has no windows yet. Choose what to add, then point at a wall.</p>}
      <section className="addWindow" aria-label="Add a window or a glazed door">
        <h3>Add</h3>
        <div className="addTypes">{glassTypes.map(t=><button key={t.id} type="button" aria-pressed={placing===t} onClick={()=>{finish();setFacing(false);setPlacing(placing===t?null:t);setOver(undefined);say('');}}>{t.kind==='window'?<PanelsTopLeft/>:<DoorOpen/>}{t.name}</button>)}</div>
        {placing&&<Places key={placing.id} sites={sitesFor(floor,placing,bearing)} cancel={()=>{setPlacing(null);setOver(undefined);}} add={s=>{const o=drawOpening(floor,s.wall,placing,s.at);if(o){add({wall:s.wall,opening:o});if(s.room)show(s.room.poly);}}}/>}
      </section>
      {rooms.length>0&&<section className="allPieces" aria-label="All windows">
        <h3>All windows</h3>
        <div className="pieceList">{rooms.map(r=><section key={r.key} aria-label={r.name}>
          <h4><span dir="auto">{r.name}</span></h4>
          <ul>{r.list.map(a=>{const out=filled.includes(a);return <li key={a.id} data-gone={out||undefined}>
            <button type="button" aria-pressed={a.id===id} onClick={()=>choose(a.id)}><span>{a.name}</span><small>{out?'Filled in':sizeOf(a.opening.w,a.opening.h)}</small></button>
            {out&&<button type="button" className="iconButton" aria-label={`Restore ${a.name}`} title="Restore" onClick={()=>restore(a.id)}><RotateCcw/></button>}
          </li>;})}</ul>
        </section>)}</div>
      </section>}
    </aside>
  </>;
}
/** The walls to choose from, for those who do not use a pointer. */
function Places({sites,add,cancel}:{sites:readonly Site[];add:(s:Site)=>void;cancel:()=>void}){
  const [key,setKey]=useState(''),chosen=sites.find(s=>s.key===key)??sites[0];
  if(!chosen)return <p>No wall of this floor has room for it.</p>;
  return <div className="addWhere">
    <p>Tap a wall in the picture, or choose one here.</p>
    <div className="pieceChoice">
      <select aria-label="Wall for it" value={chosen.key} onChange={e=>setKey(e.currentTarget.value)}>{[...new Set(sites.map(s=>s.room))].map(r=><optgroup key={r?.id} label={r?.name}>{sites.filter(s=>s.room===r).map(s=><option key={s.key} value={s.key}>{s.name}</option>)}</optgroup>)}</select>
      <button type="button" className="primary" onClick={()=>add(chosen)}><Plus/>Add</button>
      <button type="button" className="iconButton" aria-label="Add nothing" title="Add nothing (Esc)" onClick={cancel}><X/></button>
    </div>
  </div>;
}
