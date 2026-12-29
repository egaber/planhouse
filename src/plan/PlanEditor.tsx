import { useCallback,useEffect,useMemo,useRef,useState } from 'react';
import { BrickWall,Check,DoorOpen,Eye,History as Past,ImageDown,Layers,Magnet,MousePointer2,Plus,Redo2,RotateCw,Scan,Settings2,Sofa,SquareDashedMousePointer,Undo2,Waypoints } from 'lucide-react';
import { emptyHouse,roomUses,type Floor,type House,type Pt,type RoomUse,type WallKind } from '../house/model';
import { boundsOf,rect } from '../house/geometry';
import { addLevel,flightShapes,floorOf,houseBounds,lostPieces,moveAll,onFloor,openingTypes,outlineOf,planBounds,present,sheetCorners,turnAll,type Picked } from './edit';
import { problemsOf,type Problem } from './check';
import { EditorStage,type Forms,type Shown,type StageControl,type Tool } from './EditorStage';
import { Length,Menu,Seg,Switch } from './fields';
import { noHistory,record,redo,undo,type History } from './history';
import { copied,removed,Row,SelectionPanel,type Desk } from './panels';
import { CatalogPanel,FloorPanel,LevelsPanel,SheetPanel,VersionsPanel,type Version } from './sidePanels';
import { useSheet,type SheetSource } from './useSheet';
import { advice,useView } from './useView';
import './plan.css';

export interface PlanEditorProps {
  house:House;
  level:string;
  sheet?:SheetSource;
  /** Begin with the original drawing under the plan, to compare the two. */
  compare?:boolean;
  versions:readonly Version[];
  /** Every finished change, as a new house. Floors that did not change stay the same objects. `what` says it in words; steps with the same `gesture` belong together. */
  onChange:(house:House,what:string,gesture?:string)=>void;
  onLevel:(id:string)=>void;
  onSaveVersion:(name:string)=>void;
  onOpenVersion:(id:string)=>void;
  onDeleteVersion:(id:string)=>void;
  onClose:()=>void;
}
const tools:readonly {id:Tool;name:string;key:string;icon:typeof BrickWall}[]=[
  {id:'select',name:'Select',key:'V',icon:MousePointer2},{id:'wall',name:'Walls',key:'W',icon:BrickWall},{id:'opening',name:'Doors & windows',key:'O',icon:DoorOpen},
  {id:'stairs',name:'Stairs',key:'S',icon:Waypoints},{id:'furnish',name:'Furniture',key:'F',icon:Sofa},{id:'area',name:'Floor area',key:'A',icon:Scan},{id:'sheet',name:'Original',key:'K',icon:ImageDown},
];
const steps=[{id:.01,name:'1 cm'},{id:.05,name:'5 cm'},{id:.1,name:'10 cm'},{id:0,name:'Off'}] as const;
const thick=[.1,.15,.2,.25,.3] as const;
const wallStart:Readonly<Record<WallKind,{t:number;h?:number;name:string}>>={wall:{t:.1,name:'Wall'},glass:{t:.05,h:1.05,name:'Balustrade'},parapet:{t:.15,h:1,name:'Parapet'},garden:{t:.2,h:1.8,name:'Garden wall'}};
const areaUses:readonly RoomUse[]=['terrace','void','well','room','garage'];
const arrows:Record<string,Pt>={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const kindNames:Record<Picked['kind'],string>={wall:'Wall',opening:'Opening',room:'Room',flight:'Stairs',piece:'Furniture',car:'Car'};
type Tab='things'|'levels'|'versions';

/** The editor for the whole document: walls, openings, rooms, stairs, furniture, levels and the drawing underneath. */
export default function PlanEditor({house,level,sheet,compare,versions,onChange,onLevel,onSaveVersion,onOpenVersion,onDeleteVersion,onClose}:PlanEditorProps){
  const floor:Floor|undefined=floorOf(house,level)??house.floors[house.ground]??house.floors[0],here=floor?.id??level,index=floor?house.floors.indexOf(floor):0;
  const latest=useRef(house),opening=useRef(''),[history,setHistory]=useState<History<House>>(noHistory),[saved,setSaved]=useState(house),control=useRef<StageControl>(null);
  // A drawing that nobody could read is traced: first its scale, then the walls.
  const trace=!!floor?.sheet&&!floor.walls.length;
  const [tool,setTool]=useState<Tool>(trace?'sheet':'select'),[picks,setPicks]=useState<readonly Picked[]>([]),[tab,setTab]=useState<Tab>('things'),[several,setSeveral]=useState(false);
  const [step,setStep]=useState<number>(.05),[note,setNote]=useState({text:'',bad:false}),[corner,setCorner]=useState<'keep'|'bend'>('keep');
  const [forms,setForms]=useState<Forms>({wall:{t:.1,kind:'wall'},opening:openingTypes[0],flight:{shape:'straight',w:.95,turn:1,winders:false},use:'terrace'});
  const [shown,setShown]=useState<Shown>({furniture:true,sizes:false,ghost:false,sheet:!floor?.sheet?0:trace?85:compare?60:0}),[line,setLine]=useState<Pt[]>([]),[sheetMode,setSheetMode]=useState<'measure'|'move'>('measure');
  const picture=useSheet(floor,sheet),bounds=useMemo(()=>trace?boundsOf(sheetCorners(floor!.sheet!)):houseBounds(house),[house,trace,floor]),small=window.matchMedia('(max-width:860px)').matches,view=useView(bounds,small?24:34,small?0:56);
  const kept=useMemo(()=>present(house,here,picks),[house,here,picks]),problems=useMemo(()=>floor?problemsOf(house,index):[],[house,floor,index]),changed=house!==saved,lost=useMemo(()=>lostPieces(history.past.map(s=>s.state),house,here),[history.past,house,here]);

  const say=useCallback((text:string,bad=false)=>setNote({text,bad}),[]);
  const commit:Desk['commit']=(next,text,key)=>{
    const before=latest.current;
    if(!next){say('That does not fit here.',true);return false;}
    if(next===before)return false;
    latest.current=next;
    setHistory(q=>record(q,before,text,key));onChange(next,text,key);
    const grave=next.floors.flatMap((f,i)=>f!==before.floors[i]?problemsOf(next,i).filter(p=>p.grave):[])[0];
    say(grave?`${text}. ${grave.text}`:text,!!grave);
    return true;
  };
  // A house that comes from outside, like an opened version, can be taken back too.
  useEffect(()=>{
    const before=latest.current,name=opening.current;
    if(house===before)return;
    latest.current=house;opening.current='';
    setHistory(q=>record(q,before,name?`Opened “${name}”`:'Changed somewhere else'));
    if(name)setSaved(house);
    say(name?`Opened “${name}”. Undo brings back what you had.`:'The plan was changed somewhere else.');
  },[house,say]);
  const travel=(way:typeof undo)=>{
    control.current?.cancel();
    const back=way(history,latest.current);
    if(!back)return;
    latest.current=back.state;
    const what=`${way===undo?'Took back':'Did again'}: ${back.note}`;
    setHistory(back.history);onChange(back.state,what);say(what);
  };
  const go=(id:string)=>{onLevel(id);setPicks([]);setLine([]);};
  const pick=(t:Tool)=>{control.current?.cancel();setTool(t);setTab('things');say('');if(t!=='select')setPicks([]);if(t==='sheet'&&shown.sheet<30)setShown({...shown,sheet:70});if(t==='furnish'&&!shown.furniture)setShown({...shown,furniture:true});};
  const select=(next:readonly Picked[])=>{setPicks(next);if(next.length)setTab('things');};
  const d:Desk|undefined=floor&&{house,level:here,floor,picks:kept,commit,select,say,corner,setCorner};
  function show(p:Pick<Problem,'pick'|'at'>){
    if(!floor)return;
    if(p.pick){if(tool!=='select')pick('select');select([p.pick]);}
    const found=p.pick?outlineOf(house,here,[p.pick]):[],points=found.length?found:p.at?[p.at]:[];
    if(points.length){const b=boundsOf(points),m=1.8;view.fit(rect(b.x-m,b.y-m,b.X+m,b.Y+m),140);}
  }
  function turn(by:number){
    if(control.current?.spin(by)||!d)return;
    const [one]=kept,o=kept.length===1&&one.kind==='opening'?floor!.walls.flatMap(w=>w.openings).find(q=>q.id===one.id):undefined;
    // A door shows its four ways of opening, one after the other.
    if(o)commit(onFloor(house,here,f=>({...f,walls:f.walls.map(w=>w.openings.includes(o)?{...w,openings:w.openings.map(q=>q===o?{...o,hinge:o.hinge==='b'?'a':'b',...o.hinge==='b'?{side:o.side===-1?1:-1}:{}}:q)}:w)})),'Changed how a door opens');
    else if(kept.length)commit(turnAll(house,here,kept,by),'Turned','turn');
  }

  useEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.defaultPrevented||document.querySelector('dialog[open]'))return;
      const el=e.target as HTMLElement,typing=/^(INPUT|SELECT|TEXTAREA)$/.test(el.tagName)&&(el as HTMLInputElement).type!=='range',command=e.ctrlKey||e.metaKey;
      if(command&&!e.altKey&&(e.code==='KeyZ'||e.code==='KeyY')){
        if(typing)el.blur();
        e.preventDefault();travel(e.code==='KeyY'||e.shiftKey?redo:undo);
        return;
      }
      if(typing)return;
      if(command){
        if(!d)return;
        if(e.code==='KeyD'&&kept.length){e.preventDefault();copied(d);}
        else if(e.code==='KeyA'){e.preventDefault();pick('select');const f=d.floor;select([...f.walls.map((q):Picked=>({kind:'wall',id:q.id})),...f.pieces.map((q):Picked=>({kind:'piece',id:q.id})),...f.flights.map((q):Picked=>({kind:'flight',id:q.id}))]);}
        return;
      }
      if(e.altKey)return;
      const arrow=arrows[e.key],digit=control.current?.type(e.key);
      if(digit)e.preventDefault();
      else if(e.key==='Escape'){e.preventDefault();if(control.current?.cancel())return;if(tool!=='select')pick('select');else if(kept.length)select([]);else if(!e.repeat)onClose();}
      else if(e.key==='Enter'){if(control.current?.enter())e.preventDefault();}
      else if((e.key==='Delete'||e.key==='Backspace')&&kept.length&&d){e.preventDefault();removed(d);}
      else if(arrow){
        e.preventDefault();
        if(!kept.length||!d){view.pan(-arrow[0]*60,arrow[1]*60);return;}
        const s=(step||.01)*(e.shiftKey?10:1);
        commit(moveAll(house,here,kept,[arrow[0]*s,arrow[1]*s]),'Moved','nudge');
      }
      else if(e.code==='KeyR'){e.preventDefault();turn(e.shiftKey?-15:-90);}
      else if(e.key==='+'||e.key==='=')view.zoom(1.4,undefined,true);
      else if(e.key==='-')view.zoom(1/1.4,undefined,true);
      else if(e.key==='0')view.fit(floor&&planBounds(floor));
      else{const t=tools.find(q=>q.key.toLowerCase()===e.key.toLowerCase());if(t){e.preventDefault();pick(t.id);}}
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });

  if(!d||!floor)return <section className="pe-root pe-empty" aria-label="Plan editor"><div><h2>An empty plot</h2><p>Start with the ground floor. Then draw its outer walls.</p><Row><button type="button" className="pe-main" autoFocus onClick={()=>{
    const made=addLevel({...emptyHouse(),...house});commit(made.house,'Added the ground floor');onLevel(made.id);setTool('wall');
  }}><Plus/>Add the ground floor</button><button type="button" onClick={onClose}>Close</button></Row></div></section>;
  const hint={
    select:kept.length>1?`${kept.length} things selected. Drag one to move them all.`:kept[0]?.kind==='room'?'Rename the room or say what it is for. Type over a number to resize it.':kept.length?advice('Drag to move, or type over a number.','Alt lets go of the snapping.'):advice('Click anything to change it. Drag the sheet to move it.','Scroll to zoom.'),
    wall:advice('Click where the wall starts and where each corner goes. Click the last corner again to stop.','Type a length for an exact one.'),
    opening:advice(`Point at a wall and click to place a ${forms.opening.name.toLowerCase()}.`),
    stairs:advice('Press at the foot of the stairs and drag in the direction in which they go up.','R turns them.'),
    furnish:forms.goods?advice('Click to place it.','R turns it, Shift+click places several.'):advice('Choose something in the list, then click where it stands.'),
    area:'Drag a rectangle for a terrace, or for an opening in the floor.',
    sheet:!floor.sheet?'This level has no original drawing.':sheetMode==='move'?'Drag the drawing until it lies under the walls.':[advice('Click one end of a dimension that you know.'),'Now the other end of the dimension.','Type how long it really is.'][line.length],
  }[tool];
  const set=(change:Partial<Forms>)=>setForms({...forms,...change});
  const options=tool==='wall'?<>
    <Seg small label="Kind of wall" value={forms.wall.kind} onChange={kind=>{const {t,h}=wallStart[kind];set({wall:{kind,t,h}});}} options={(Object.keys(wallStart) as WallKind[]).map(id=>({id,name:wallStart[id].name}))}/>
    <Seg small label="Thickness in centimetres" value={forms.wall.t} onChange={t=>set({wall:{...forms.wall,t}})} options={thick.map(t=>({id:t,name:String(Math.round(t*100)),title:`${Math.round(t*100)} cm thick`}))}/>
    <Length label="Thickness" value={forms.wall.t} min={.02} max={1} onChange={t=>set({wall:{...forms.wall,t}})}/>
  </>:tool==='opening'?<div className="pe-chips">{openingTypes.map(t=><button key={t.id} type="button" aria-pressed={forms.opening===t} onClick={()=>set({opening:t})}>{t.name}</button>)}</div>:
  tool==='stairs'?<>
    <Seg small label="Shape of the stairs" value={forms.flight.shape} onChange={shape=>set({flight:{...forms.flight,shape}})} options={flightShapes}/>
    {forms.flight.shape!=='straight'&&<Seg small label="Direction of the turn" value={forms.flight.turn} onChange={turnTo=>set({flight:{...forms.flight,turn:turnTo}})} options={[{id:1 as const,name:'Turns left'},{id:-1 as const,name:'Turns right'}]}/>}
    {(forms.flight.shape==='l'||forms.flight.shape==='u')&&<Switch label="Steps in the turn" on={forms.flight.winders} onChange={winders=>set({flight:{...forms.flight,winders}})}/>}
    <Length label="Width" value={forms.flight.w} min={.6} max={2.5} onChange={w=>set({flight:{...forms.flight,w}})}/>
  </>:tool==='area'?<div className="pe-chips">{areaUses.map(use=><button key={use} type="button" aria-pressed={forms.use===use} onClick={()=>set({use})}>{roomUses[use]}</button>)}</div>:null;
  const panel=tab==='levels'?<LevelsPanel d={d} go={go}/>:tab==='versions'?<VersionsPanel versions={versions} changed={changed} save={name=>{onSaveVersion(name);setSaved(house);say(`Saved “${name}”.`);}} open={id=>{opening.current=versions.find(v=>v.id===id)?.name??'a version';onOpenVersion(id);}} remove={onDeleteVersion}/>:
    kept.length?<SelectionPanel d={d}/>:tool==='furnish'?<CatalogPanel chosen={forms.goods} choose={goods=>set({goods})} ground={index===house.ground}/>:
    tool==='sheet'?<SheetPanel d={d} line={line} setLine={setLine} strength={shown.sheet} setStrength={v=>setShown({...shown,sheet:v})} mode={sheetMode} setMode={m=>{setSheetMode(m);setLine([]);}} missing={picture?.failed?'The drawing could not be opened.':!picture&&floor.sheet?'The drawing is not at hand.':undefined}/>:
    <FloorPanel d={d} problems={problems} lost={lost} show={show}/>;
  return <section className="pe-root" aria-label="Plan editor" data-tool={tool}>
    <header className="pe-head">
      <div className="pe-title"><BrickWall/><h2>Plan editor</h2>{changed&&<span className="pe-changed" title="There are changes since the last version you saved or opened">Changed</span>}</div>
      <nav className="pe-seg pe-levels" aria-label="Level">{house.floors.map((f,i)=>{const bad=problemsOf(house,i).some(p=>p.grave);return <button key={f.id} type="button" aria-pressed={f===floor} title={bad?`${f.name}: something needs attention`:f.name} data-bad={bad||undefined} onClick={()=>go(f.id)}><b>{f.tag}</b><span className="wide">{f.name}</span></button>;})}
        <button type="button" aria-label="Add or change levels" title="Add or change levels" onClick={()=>{setPicks([]);setTab('levels');}}><Plus/></button></nav>
      <span className="pe-gap"/>
      <label className="pe-snap" title="Snap to this grid, and to walls and corners"><Magnet/><select aria-label="Snap to" value={step} onChange={e=>setStep(Number(e.currentTarget.value))}>{steps.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>
      <Menu label="View" title="What the plan shows" icon={<Eye/>}>{()=><>
        <Switch label="Furniture" on={shown.furniture} onChange={furniture=>setShown({...shown,furniture})}/>
        <Switch label="Room sizes" on={shown.sizes} onChange={sizes=>setShown({...shown,sizes})}/>
        <Switch label="Level below" on={shown.ghost} disabled={!index} onChange={ghost=>setShown({...shown,ghost})}/>
        {floor.sheet&&<label className="pe-range"><span>Original drawing</span><input type="range" min={0} max={100} value={shown.sheet} onChange={e=>setShown({...shown,sheet:e.currentTarget.valueAsNumber})}/><output>{shown.sheet}%</output></label>}
      </>}</Menu>
      <button type="button" className="pe-icon" aria-label="Undo" title={history.past.length?`Undo: ${history.past.at(-1)!.note} (Ctrl+Z)`:'Nothing to undo'} disabled={!history.past.length} onClick={()=>travel(undo)}><Undo2/></button>
      <button type="button" className="pe-icon" aria-label="Redo" title={history.future.length?`Redo: ${history.future.at(-1)!.note} (Ctrl+Y)`:'Nothing to redo'} disabled={!history.future.length} onClick={()=>travel(redo)}><Redo2/></button>
      <button type="button" className="pe-main" onClick={onClose}><Check/>Done</button>
    </header>
    <nav className="pe-rail" aria-label="Tools">{tools.map(({id,name,key,icon:I})=><button key={id} type="button" aria-pressed={tool===id} title={`${name} (${key})`} onClick={()=>pick(tool===id&&id!=='select'?'select':id)}><I/><span>{name}</span></button>)}</nav>
    <div className="pe-middle">
      {(options||tool==='select')&&<div className="pe-options" data-tool={tool}>{options??<button type="button" className="pe-several" aria-pressed={several} title="Add to the selection with every click, or draw a frame (Shift does the same)" onClick={()=>setSeveral(!several)}><SquareDashedMousePointer/><span>Select several</span></button>}{(tool==='stairs'||tool==='furnish'&&forms.goods)&&<button type="button" title="Turn (R)" onClick={()=>turn(-90)}><RotateCw/>Turn</button>}</div>}
      <EditorStage d={d} view={view} tool={tool} setTool={setTool} step={step} forms={forms} shown={shown} below={house.floors[index-1]} picture={picture} several={several} line={line} setLine={setLine} sheetMode={sheetMode} note={note} hint={hint} control={control}/>
    </div>
    <aside className="pe-panel" aria-label="Properties">
      <Seg label="Panel" value={tab} onChange={setTab} options={[{id:'things',name:kept.length>1?'Selection':kept.length?kindNames[kept[0].kind]:tool==='furnish'?'Catalogue':'Plan',icon:<Settings2/>},{id:'levels',name:'Levels',icon:<Layers/>},{id:'versions',name:'Versions',icon:<Past/>}]}/>
      <div className="pe-scroll" key={`${tab}${tool}${kept[0]?.id??''}`}>{panel}</div>
    </aside>
  </section>;
}
