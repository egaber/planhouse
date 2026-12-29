import { Component,lazy,Suspense,useCallback,useEffect,useRef,useState,useSyncExternalStore,type PointerEvent as Press,type ReactNode } from 'react';
import { Aperture,Archive,Armchair,ArrowDown,ArrowLeft,ArrowRight,ArrowUp,ArrowUpRight,BedSingle,Box,Calculator,Camera,ChevronDown,DoorClosed,DoorOpen,Eraser,Eye,Focus,Footprints,HelpCircle,Layers3,Map as MapIcon,Maximize,Minimize,Minus,Moon,Move,PanelsTopLeft,PencilRuler,PersonStanding,Plus,Proportions,Redo2,RotateCcw,Ruler,Sun,SunMoon,Sunset,Tv,Undo2,Wind,X } from 'lucide-react';
import type { StoredPlan,Vault } from '../accounts/types';
import { floorIndex,type Design,type Floor,type House } from '../house/model';
import { loadAssets } from '../kit/assets';
import { initialBreeze } from '../kit/breeze';
import { clock } from '../kit/solar';
import { planBounds,PlanDrawing } from '../plan/PlanDrawing';
import type { SeatKind } from '../tour/seats';
import { firstState,type Mode,type Quality,type State } from '../tour/state';
import { Tour } from '../tour/tour';
import { Help } from './Help';
import { Here,moveTo } from './here';
import { LevelIcon,RoomIcon } from './icons';
import { PlanKeeper,withDesign } from './keeper';
import { shelf,tools,type PanelId } from './panels';
import { CopyImageButton,lightLabels,PhotoStudio,SaveImageButton } from './Photo';
import { PlanDetails } from './PlanDetails';
import { Viewpoint } from './Viewpoint';
import './style.css';
import './studio.css';
import './phone.css';

const PlanView=lazy(()=>import('../plan/PlanView')),PlanEditor=lazy(()=>import('../plan/PlanEditor')),CostsView=lazy(()=>import('../costs/CostsView')),FurnitureEditor=lazy(()=>import('./FurnitureEditor'));
type Dialog='help'|'photo'|'details'|null;
export type Editor='sheet'|'plan'|'costs'|'furniture'|'windows'|null;
const qualities={standard:'Standard rendering',fast:'Fast rendering',insane:'Insane Reality'};
const seatActions:Record<SeatKind,string>={bench:'Sit on bench',sofa:'Sit on sofa',armchair:'Sit in armchair',chair:'Sit at table',desk:'Sit at desk',stool:'Sit on bar stool',
  garden:'Sit in garden seat',bed:'Sit on bed',sunbed:'Sit on sunbed',toilet:'Sit on toilet'};
const qualityKey='planhouse.quality';
/** Insane Reality is asked for on every visit: a graphics card that gives up on it must not do so again and again. */
function savedQuality():Quality{
  try{return localStorage.getItem(qualityKey)==='fast'?'fast':'standard';}catch{return 'standard';}
}
const quietly=(f:()=>void)=>{try{f();}catch(e){if(!(e instanceof DOMException))throw e;}};
const reason=(e:unknown)=>e instanceof Error?e.message:String(e);

function PreparingGraphics({quality}:{quality:Quality}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{const d=dialog.current!;d.showModal();return ()=>d.close();},[]);
  return <dialog className="graphicsProgress" ref={dialog} aria-labelledby="graphics-title" onCancel={e=>e.preventDefault()}>
    <Aperture/><h2 id="graphics-title" role="status">Preparing {qualities[quality]}</h2>
    <p>Your graphics card is preparing the lighting and reflections. The first time takes longer.</p>
    <progress aria-label="Preparing graphics"/>
  </dialog>;
}
/** A tool that breaks closes with a message. The house and the other tools go on. */
class Guard extends Component<{label:string;close:()=>void;children:ReactNode},{broken:string}>{
  state={broken:''};
  static getDerivedStateFromError=(e:unknown)=>({broken:reason(e)});
  componentDidCatch(e:unknown){console.error(`${this.props.label} stopped:`,e);}
  render(){
    if(!this.state.broken)return this.props.children;
    return <aside className="kitchenPanel" role="alert">
      <div className="kitchenTitle"><div><h2>{this.props.label} stopped</h2></div><button className="iconButton" aria-label="Close" onClick={this.props.close}><X/></button></div>
      <p>{this.state.broken}</p><p>Your plan is safe. Close this tool and open it again.</p>
    </aside>;
  }
}

export interface WorkspaceProps {
  vault:Vault;
  plan:StoredPlan;
  /** Back to the list of plans. */
  onClose():void;
  /** Download the plan with its drawings and photographs. */
  onExport(plan:StoredPlan):Promise<void>;
  /** The account menu, or an invitation to sign up. */
  account:ReactNode;
  editor?:Editor;
  onEditor?(editor:Editor):void;
  /** What the plan reader was not sure about. */
  notes?:readonly string[];
}
export default function Workspace({vault,plan:first,onClose,onExport,account,editor:startEditor=null,onEditor,notes=[]}:WorkspaceProps){
  const canvas=useRef<HTMLCanvasElement>(null),marks=useRef<HTMLDivElement>(null),dialog=useRef<HTMLDialogElement>(null),tour=useRef<Tour|null>(null);
  const [s,setS]=useState<State>(firstState),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [msg,setMsg]=useState<{text:string}|null>(null),[note,setNote]=useState('');
  const [open,setOpen]=useState<PanelId|null>(null),[box,setBox]=useState<Dialog>(null),[editor,setEditorNow]=useState<Editor>(startEditor),[level,setLevel]=useState(first.house.floors[first.house.ground]?.id??'');
  const [focused,setFocused]=useState(false),[preparing,setPreparing]=useState<Quality|null>(null),[leaving,setLeaving]=useState(false),[advice,setAdvice]=useState(true),[comparing,setComparing]=useState(false);
  const pressed=useRef<HTMLElement|null>(null),lastSun=useRef(first.house.design.sun);
  const message=useCallback((text:string)=>{if(dialog.current?.open)setNote(text);else setMsg({text});},[]);
  const [keeper]=useState(()=>new PlanKeeper(vault,first,message));
  const view=useSyncExternalStore(keeper.subscribe,()=>keeper.view),{house,plan}=view;
  const setEditor=useCallback((e:Editor)=>{setEditorNow(e);onEditor?.(e);},[onEditor]);
  const files=useRef({put:(data:Blob)=>vault.putFile(first.id,data),get:(id:string)=>vault.getFile(first.id,id),remove:(id:string)=>vault.removeFile(first.id,id)}).current;
  // The drawings the floors were read from.
  const drawings=useRef(new Map<string,string>());
  useEffect(()=>{const all=drawings.current;return ()=>{for(const url of all.values())URL.revokeObjectURL(url);all.clear();};},[]);
  const drawing=useCallback(async({sheet}:Floor)=>{
    if(!sheet)return;
    const known=drawings.current.get(sheet.blob);
    if(known)return known;
    const url=URL.createObjectURL(await files.get(sheet.blob));
    drawings.current.set(sheet.blob,url);
    return url;
  },[files]);
  /** While one of these covers the picture, nothing behind it needs to move. */
  const covered=editor==='plan'||editor==='costs'||editor==='sheet';

  // ---- The 3D view -------------------------------------------------------------------------
  useEffect(()=>{
    let active=true;
    void (async()=>{
      try{
        const assets=await loadAssets();
        if(!active)return;
        const t=tour.current=new Tour(canvas.current!,assets,keeper.view.house,state=>{moveTo(state);setS(state);},message,marks.current??undefined,moveTo,{quality:savedQuality(),breeze:initialBreeze()});
        t.showPhotos(files.get);
        t.onView=behind=>keeper.change(withDesign(keeper.view.house,{thirdPerson:behind||undefined}),`Third-person walk: ${behind?'on':'off'}`);
        if(import.meta.env.DEV)Object.assign(globalThis,{tour:t,keeper});
        await t.ready;
        if(active)setReady(true);
      }catch(e){
        if(!active)return;
        tour.current?.dispose();tour.current=null;
        console.error('The 3D view did not start:',e);setError(reason(e));
      }
    })();
    return ()=>{active=false;tour.current?.dispose();tour.current=null;};
  },[keeper,message]);
  useEffect(()=>()=>keeper.dispose(),[keeper]);
  // Changes that follow each other quickly are built once, and none of them behind an editor that hides the house.
  const shown=useRef(house);
  useEffect(()=>{
    if(!tour.current||!ready||covered||shown.current===house)return;
    const frame=requestAnimationFrame(()=>{
      if(!tour.current)return;
      shown.current=house;
      try{tour.current.show(house);}
      catch(e){console.error('The house could not be built:',e);message(`This change could not be shown in 3D: ${reason(e)}`);}
    });
    return ()=>cancelAnimationFrame(frame);
  },[house,ready,covered,message]);
  useEffect(()=>{
    const d=dialog.current;if(!d)return;
    tour.current?.pause(!ready||!!preparing||!!box||covered);
    if(box&&!d.open)d.showModal();else if(!box&&d.open)d.close();
    if(!preparing&&pressed.current){pressed.current.focus({preventScroll:true});pressed.current=null;}
  },[box,ready,covered,preparing]);
  useEffect(()=>{
    if(!msg||preparing||!ready&&!error)return;
    const timer=setTimeout(()=>setMsg(null),Math.max(4600,msg.text.length*65));
    return ()=>clearTimeout(timer);
  },[msg,preparing,ready,error]);
  // The list of plans shows each house as its owner last saw it.
  const cover=useCallback(async()=>{
    const t=tour.current;
    if(!t||t.state.quality==='insane')return;
    try{
      const shot=await createImageBitmap(await t.snapshot(720)),c=new OffscreenCanvas(shot.width,shot.height);
      c.getContext('2d')!.drawImage(shot,0,0);shot.close();
      keeper.setCover(await files.put(await c.convertToBlob({type:'image/webp',quality:.82})));
    }catch(e){console.warn('No new cover picture:',e);}
  },[keeper,files]);
  useEffect(()=>{
    if(!ready||plan.cover)return;
    const timer=setTimeout(()=>void cover(),2500);
    return ()=>clearTimeout(timer);
  },[ready]);

  // ---- Changing the house ------------------------------------------------------------------
  const design=useCallback((change:Partial<Design>,what:string,gesture?:string)=>keeper.change(withDesign(keeper.view.house,change),what,{gesture}),[keeper]);
  const edit=useCallback((change:(h:House)=>House,what:string,gesture?:string)=>keeper.change(change(keeper.view.house),what,{gesture}),[keeper]);
  const travel=useCallback((again:boolean)=>{
    const done=again?keeper.redo():keeper.undo();
    if(done)message(`${again?'Done again':'Undone'}: ${done}`);
  },[keeper,message]);
  function chooseLight(light:'day'|'late'|'night'|NonNullable<Design['sun']>){
    if(typeof light==='string'){
      keeper.change(withDesign(keeper.view.house,{light:light==='day'?undefined:light,sun:undefined}),'Light',{quiet:true});
      if(open==='solar')setOpen(null);
    }else{lastSun.current=light;keeper.change(withDesign(keeper.view.house,{sun:light}),'Sun',{quiet:true});}
  }
  function sunAndShadow(){
    if(open==='solar'){setOpen(null);return;}
    if(!house.design.sun)chooseLight(lastSun.current??{date:`${new Date().getFullYear()}-06-21`,minute:17*60});
    setOpen('solar');
  }
  async function leave(){
    if(leaving)return;
    setLeaving(true);
    if(ready&&!covered)await cover();
    if(await keeper.flush()){onClose();return;}
    setLeaving(false);
    message(`Your last changes could not be saved: ${keeper.view.problem} They are still here. Try again, or export the plan first.`);
  }
  const visit=useCallback((id:string,mode?:Mode)=>{tour.current?.visit(id,mode);setBox(null);canvas.current?.focus({preventScroll:true});},[]);
  function toggle(id:PanelId){setOpen(open===id?null:id);tour.current?.inspectCabinets(false);}
  function openEditor(e:Editor,compare=false){
    setComparing(compare);
    tour.current?.measure(false);tour.current?.inspectCabinets(false);
    setOpen(null);setBox(null);setLevel(house.floors[s.level]?.id??'');setEditor(e);
  }
  async function chooseQuality(quality:Quality){
    const t=tour.current;
    if(!t||preparing||quality===t.state.quality)return;
    if(document.activeElement instanceof HTMLElement)pressed.current=document.activeElement;
    setNote('');setPreparing(quality);
    try{
      // Show what is going on before the shaders are made, even where that blocks the page.
      await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
      if(tour.current===t&&await t.quality(quality)&&quality!=='insane')quietly(()=>localStorage.setItem(qualityKey,quality));
    }catch(e){
      console.error('The graphics could not be prepared:',e);
      message(`${qualities[quality]} is not available: ${reason(e)}`);
    }finally{setPreparing(null);}
  }

  // ---- Keys --------------------------------------------------------------------------------
  useEffect(()=>{
    function key(e:KeyboardEvent){
      const typing=e.target instanceof HTMLElement&&!!e.target.closest('input:not([type=range],[type=checkbox],[type=radio],[type=color]),textarea,[contenteditable="true"]');
      if((e.ctrlKey||e.metaKey)&&!e.altKey){
        if(e.code==='KeyS'){
          e.preventDefault();
          void keeper.flush().then(ok=>message(ok?'Saved. Every change is also saved by itself.':`Not saved: ${keeper.view.problem}`));
        }else if((e.code==='KeyZ'||e.code==='KeyY')&&!typing&&!editor&&!box&&!preparing&&!e.defaultPrevented){
          const again=e.code==='KeyY'||e.shiftKey;
          if(again?view.redoNote:view.undoNote){e.preventDefault();travel(again);}
        }
        return;
      }
      if(e.key!=='Escape'||e.defaultPrevented||e.repeat||box||editor||preparing||document.pointerLockElement||tour.current?.state.measuring||tour.current?.state.cabinet)return;
      if(focused)setFocused(false);
      else if(open){
        document.querySelector<HTMLButtonElement>('.studioShelf [aria-expanded="true"],.solarButton[aria-expanded="true"]')?.focus({preventScroll:true});
        setOpen(null);
      }
    }
    window.addEventListener('keydown',key);
    return ()=>window.removeEventListener('keydown',key);
  });
  useEffect(()=>{
    // Closing the page in the middle of a change would lose it.
    const stay=(e:BeforeUnloadEvent)=>{if(keeper.unsaved){void keeper.flush();e.preventDefault();}},hide=()=>{if(document.hidden)void keeper.flush();};
    window.addEventListener('beforeunload',stay);document.addEventListener('visibilitychange',hide);
    return ()=>{window.removeEventListener('beforeunload',stay);document.removeEventListener('visibilitychange',hide);};
  },[keeper]);

  // On a narrow screen the shelf slides: the tool in use stays in sight.
  useEffect(()=>{if(open)document.querySelector('.shelfRooms [aria-expanded=true]')?.scrollIntoView({block:'nearest',inline:'nearest'});},[open]);

  // ---- The page ----------------------------------------------------------------------------
  const t=tour.current,floor=house.floors[s.level],stops=t?.stops??[],usable=ready||!!error;
  const toView=()=>canvas.current?.focus({preventScroll:true});
  function joy(e:Press<HTMLDivElement>){
    const r=e.currentTarget.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)/(r.width*.42),y=-(e.clientY-r.top-r.height/2)/(r.height*.42),v=Math.max(1,Math.hypot(x,y));
    t?.joystick(x/v,y/v);
  }
  const shelfTool=(id:'finishes'|'site',picture:ReactNode)=><button className="sampleTool" disabled={!ready} aria-controls={`${id}-options`} aria-expanded={open===id} aria-pressed={open===id} title={tools[id].title} onClick={()=>toggle(id)}>
    {picture}{tools[id].label}<ChevronDown/></button>;
  const Tool=open&&tools[open].view,saving={saved:'Saved',waiting:'Saving…',saving:'Saving…',failed:'Not saved'}[view.saving];
  return <main className="app" data-appearance="studio" data-focus={focused?'on':undefined} data-editor={editor==='furniture'||editor==='windows'?'model':covered?'plan':undefined} data-tool={editor??undefined}
    data-ready={ready?'yes':error?'error':'loading'} data-mode={s.mode} data-quality={s.quality} data-light={s.light} data-floor={floor?.id} data-seated={s.seated?'yes':'no'}
    data-lying={s.lying?'yes':'no'} data-person={s.thirdPerson?'behind':'eyes'} data-tv={s.tv||'none'} data-door={s.door||'none'}
    data-measure={s.measuring?'on':'off'} data-dimensions={s.dimensions?'on':'off'} data-design={open?'open':'closed'} data-saving={view.saving}>
    <header className="mast studioMast">
      <div className="studioProject">
        <h1><button className="studioHome" onClick={()=>void leave()} disabled={leaving} title="Back to my plans"><span className="studioMark" aria-hidden="true"/><span>Planhouse</span></button></h1>
        <button className="planPicker" aria-haspopup="dialog" onClick={()=>{setNote('');setBox('details');}} title="Name, versions and backup of this plan"><span dir="auto">{plan.name}</span><ChevronDown/></button>
        <span className="saveState" role="status" data-state={view.saving} title={view.problem||undefined}>{saving}</span>
      </div>
      <nav className="studioModes" aria-label="3D view">
        {([['walk',Footprints,'Walk'],['cutaway',Layers3,'Cutaway'],['house',Box,'Exterior']] as const).map(([m,Icon,label])=>
          <button key={m} disabled={!ready} aria-pressed={s.mode===m} onClick={()=>t?.mode(m)}><Icon/>{label}</button>)}
        <button className="planButton" aria-label="Floor plan" title="Floor plan with sizes and the original drawing" onClick={()=>openEditor('sheet')}><MapIcon/><span>Floor plan</span></button>
      </nav>
      <div className="studioPreferences">
        <button className="iconButton" aria-label="Undo" disabled={!view.undoNote} title={view.undoNote?`Undo: ${view.undoNote} (Ctrl+Z)`:'Nothing to undo'} onClick={()=>travel(false)}><Undo2/></button>
        <button className="iconButton" aria-label="Redo" disabled={!view.redoNote} title={view.redoNote?`Redo: ${view.redoNote} (Ctrl+Y)`:'Nothing to redo'} onClick={()=>travel(true)}><Redo2/></button>
        <button className="iconButton" aria-label="Help" title="Controls and what the model shows" onClick={()=>{setNote('');setBox('help');}}><HelpCircle/></button>
        {account}
      </div>
      {ready&&t&&<div className="studioCapture">
        <SaveImageButton tour={t} plan={plan.name} onError={message}/><CopyImageButton tour={t} onError={message}/>
        <button className="photoButton" aria-label="Take a photo" title="Photo studio: preview the picture or refine its lighting" onClick={()=>setBox('photo')}><Camera/><span>Photo</span></button>
      </div>}
    </header>
    <section className="viewport" aria-label="The house in 3D" inert={covered}>
      <canvas ref={canvas} className="scene" tabIndex={0} aria-label="The house in 3D. Use W A S D to walk and the arrow keys or drag to look around. Scroll or pinch to zoom."/>
      <div ref={marks} className="marks" aria-hidden="true"/>
      {!ready&&!error&&<div className="splash" role="status"><span className="studioMark"/><h2>Building your house</h2><p dir="auto">{plan.name} · {house.floors.length===1?'one floor':`${house.floors.length} floors`}</p><progress aria-label="Building the house"/></div>}
      {error&&<div className="splash" role="alert"><Box/><h2>3D could not start</h2><p>Use a current desktop browser with WebGL 2 and turn on graphics acceleration in its settings. The plans, the editor and the costs work without it.</p>
        <details><summary>Technical detail</summary>{error}</details><button className="primary" onClick={()=>openEditor('sheet')}>Look at the floor plans</button></div>}
      {ready&&t&&<>
        <Viewpoint house={house} level={s.level} stop={s.stop} spot={s.spot} stops={stops} visit={visit}/>
        {house.floors.length>1&&<nav className="floorStack" aria-label="Floor">
          {house.floors.map((f,i)=><button key={f.id} aria-label={`Go to ${f.name}`} aria-pressed={s.level===i} title={f.name} onClick={()=>t.level(i)}><LevelIcon/>{f.tag}</button>).reverse()}
        </nav>}
        {floor&&<button className="mini" onClick={()=>openEditor('sheet')} title="Open the floor plan" aria-label="Open the floor plan"><Mini floor={floor} level={s.level} walking={s.mode==='walk'}/></button>}
        <div className="viewDock">
          <div className="viewTools">
            {(s.door||s.canSit||s.seated||s.tv)&&<div className="sceneTools contextTools">
              {s.door&&<button title="Open or close the door (E)" aria-keyshortcuts="E" onClick={()=>{t.turnDoor();toView();}}>{s.door==='open'?<DoorClosed/>:<DoorOpen/>}<span>{s.door==='open'?'Close door':'Open door'}</span></button>}
              {(s.canSit||s.seated)&&<button title="Sit or stand (E)" aria-keyshortcuts="E" onClick={()=>{t.sitOrStand();toView();}}><Armchair/><span>{s.seated||!s.canSit?'Stand up':seatActions[s.canSit]}</span></button>}
              {s.canLie&&<button title="Lie down or sit up (L)" aria-keyshortcuts="L" onClick={()=>{t.lieDown();toView();}}><BedSingle/><span>{s.lying?'Sit up':'Lie down'}</span></button>}
              {s.tv&&<button aria-pressed={s.tv==='on'} title="Turn the TV on or off (T)" aria-keyshortcuts="T" onClick={()=>{t.switchTv();toView();}}><Tv/><span>{s.tv==='on'?'Turn off TV':'Turn on TV'}</span></button>}
            </div>}
            <div className="sceneTools measureTools" role="group" aria-label="Measuring">
              <button aria-label="Dimensions" aria-pressed={s.dimensions} title="Sizes of rooms, ceilings and furniture" onClick={()=>{t.showDimensions(!s.dimensions);toView();}}><Proportions/><span>Dimensions</span></button>
              <button aria-label="Measure" aria-pressed={s.measuring} aria-keyshortcuts="M" title="Tape measure: click two points (M)" onClick={()=>{t.measure(!s.measuring);toView();}}><Ruler/><span>Measure</span></button>
              <button aria-label="Cabinets" aria-pressed={!!s.cabinet} aria-keyshortcuts="C" disabled={s.mode==='house'} title="Open drawers and wardrobe doors to check their clearance (C)" onClick={()=>{setOpen(null);t.inspectCabinets(!s.cabinet);toView();}}><Archive/><span>Cabinets</span></button>
              <button aria-label={s.thirdPerson?'See through his eyes':'Follow from behind'} aria-keyshortcuts="V" disabled={s.mode!=='walk'} title={s.thirdPerson?'See through his eyes (V)':'Follow a person from behind (V)'} onClick={()=>{t.changeView();toView();}}>{s.thirdPerson?<Eye/>:<PersonStanding/>}<span>{s.thirdPerson?'Eyes':'Follow'}</span></button>
            </div>
            <button className="focusMode" aria-label={focused?'Leave focus mode':'Focus mode'} title={focused?'Leave focus mode (Esc)':'Focus mode · hide the controls'} onClick={()=>{setOpen(null);setFocused(!focused);}}>{focused?<Minimize/>:<Maximize/>}</button>
            <div className="sceneTools zoomTools" role="group" aria-label="Zoom">
              <button className="iconButton reset" title="Back to the first viewpoint of this floor" aria-label="Reset viewpoint" onClick={()=>{const at=stops[s.level]?.[0];if(at)visit(at.id,s.mode==='house'?'walk':s.mode);t.zoom(0);}}><RotateCcw/></button>
              <button aria-label="Zoom out" aria-keyshortcuts="-" title="Zoom out (−)" disabled={s.zoom<=s.minZoom+.001} onClick={()=>t.zoom(-1)}><Minus/></button>
              <button className="zoomValue" aria-label="Reset zoom" aria-keyshortcuts="0" title="Back to 100% (0)" onClick={()=>t.zoom(0)}>{Math.round(s.zoom)}%</button>
              <button aria-label="Zoom in" aria-keyshortcuts="+" title="Zoom in (+)" disabled={s.zoom>=s.maxZoom-.001} onClick={()=>t.zoom(1)}><Plus/></button>
              {s.mode==='walk'&&<button className="immersive" aria-label="Free look" title="Free look (Esc to release)" onClick={()=>void t.immerse()}><Focus/></button>}
            </div>
            <div className="sceneTools lightTools">
              <button className="realityButton" aria-label="Insane Reality" aria-pressed={s.quality==='insane'} aria-busy={!!preparing} disabled={!!preparing} title="Insane Reality · Enhanced lighting and reflections (needs a strong graphics card)" onClick={()=>void chooseQuality(s.quality==='insane'?savedQuality():'insane')}><Aperture/><span>Insane Reality</span></button>
              <button className="breezeButton" aria-label="Breeze" aria-pressed={s.breeze} title={s.breeze?'Breeze is on: leaves, grass and water move. Click for still air':'Breeze is off, for the smoothest walk. Click to move leaves, grass and water'} onClick={()=>t.setBreeze(!s.breeze)}><Wind/><span>Breeze</span></button>
              <div className="lightChoices" role="group" aria-label="Lighting">
                {([['day',Sun],['late',Sunset],['night',Moon]] as const).map(([key,Icon])=>
                  <button key={key} aria-label={lightLabels[key]} title={lightLabels[key]} aria-pressed={!s.solar&&s.light===key} onClick={()=>chooseLight(key)}><Icon/><span>{lightLabels[key]}</span></button>)}
                <button className="solarButton" aria-label="Sun & shadow" aria-pressed={!!s.solar} aria-expanded={open==='solar'} aria-controls="solar-options"
                  title={s.solar?`Sun & shadow · ${s.solar.date} · ${clock(s.solar.minute)}`:'Sun & shadow · choose a season and time of day'} onClick={sunAndShadow}>
                  <SunMoon/><span>{s.solar?`Sun · ${clock(s.solar.minute)}`:'Sun & shadow'}</span>
                </button>
              </div>
            </div>
          </div>
          {(s.measuring||s.cabinet||s.dimensions&&s.mode==='walk')&&<div className="measureDock">
            {s.cabinet&&<div className="tapeBar cabinetBar" role="group" aria-label="Cabinet clearance">
              <output data-blocked={s.cabinet.blocked} aria-live="polite">{s.cabinet.label}</output>
              {s.cabinet.opened>0&&<button onClick={()=>{t.inspectCabinets(true);toView();}}>Close all</button>}
              <button aria-label="Exit cabinets" title="Close all and exit (Esc)" onClick={()=>{t.inspectCabinets(false);toView();}}><X/></button>
            </div>}
            {s.dimensions&&s.mode==='walk'&&<div className="roomRead" data-testid="room-size">{s.room?<><Proportions/><span>Room <b>{s.room.w.toFixed(2)} × {s.room.d.toFixed(2)} m</b>{s.room.h!==null&&<> · ceiling <b>{s.room.h.toFixed(2)} m</b></>}</span></>:<span>Step inside a room to see its size</span>}</div>}
            {s.measuring&&<div className="tapeBar" role="group" aria-label="Tape measure">
              <Ruler/>
              <output className="tapeTotal" data-testid="tape-total" data-aligned={s.aligned?'yes':'no'}>{s.tape?`${s.tape.total.toFixed(2)} m`:'— m'}</output>
              <span className="tapeParts">{s.tape&&!(s.anchored&&s.tape.total<.01)?<>Floor <b>{s.tape.run.toFixed(2)}</b> · height <b>{s.tape.rise.toFixed(2)}</b>{s.aligned&&' · square'}</>:s.anchored?'Click the end point':'Click a surface to start'}</span>
              <button onClick={()=>{t.clearTape();toView();}} disabled={!s.tapes&&!s.anchored} title="Clear measurements (Esc)" aria-label="Clear measurements"><Eraser/></button>
              <button onClick={()=>{t.measure(false);toView();}} title="Close the tape measure (M)" aria-label="Close tape measure"><X/></button>
            </div>}
          </div>}
        </div>
        {s.mode==='walk'&&<div className="joystick" role="group" aria-label="Touch movement pad" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);joy(e);}} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))joy(e);}} onPointerUp={()=>t.joystick(0,0)} onLostPointerCapture={()=>t.joystick(0,0)} onPointerCancel={()=>t.joystick(0,0)}><ArrowUp/><ArrowLeft/><Move/><ArrowRight/><ArrowDown/></div>}
      </>}
      {ready&&advice&&notes.length>0&&<aside className="advice" aria-label="Worth a look">
        <div><strong>Your house is ready</strong><button aria-label="Dismiss" onClick={()=>setAdvice(false)}><X/></button></div>
        <ul>{notes.map(n=><li key={n}>{n}</li>)}</ul>
        <button className="primary" onClick={()=>{setAdvice(false);openEditor('plan',true);}}><PencilRuler/>Compare with the drawing</button>
      </aside>}
      {msg?<div className="toast" role="status">{msg.text}</div>:ready&&s.preparing&&<div className="toast" role="status">Preparing…</div>}
    </section>
    {open&&Tool&&t&&ready&&<Guard key={open} label={tools[open].label} close={()=>setOpen(null)}>
      <Suspense fallback={<aside className="kitchenPanel" aria-busy="true"><div className="kitchenTitle"><div><h2>{tools[open].label}</h2></div></div><progress aria-label="Opening"/></aside>}>
        <Tool house={house} state={s} tour={t} design={design} edit={edit} visit={visit} message={message} close={()=>setOpen(null)} open={setOpen} files={files}/>
      </Suspense>
    </Guard>}
    {editor&&<Guard key={editor} label="The editor" close={()=>setEditor(null)}>
      <Suspense fallback={<div className="editorOpening" role="status">Opening…</div>}>
        {editor==='sheet'?<PlanView house={house} level={level} at={ready&&s.mode==='walk'&&house.floors[s.level]?{x:s.x,y:s.y,yaw:s.yaw,level:house.floors[s.level].id}:undefined} sheet={drawing} onLevel={setLevel}
            onPlace={t&&ready?(id,x,y)=>{const ok=t.place(floorIndex(house,id),x,y);if(ok){setEditor(null);toView();}return ok;}:undefined} onClose={()=>setEditor(null)}/>
          :editor==='plan'?<PlanEditor house={house} level={level} sheet={drawing} compare={comparing} versions={plan.versions} onChange={(next,what,gesture)=>keeper.change(next,what,{gesture})} onLevel={setLevel}
            onSaveVersion={name=>keeper.saveVersion(name)} onOpenVersion={id=>keeper.openVersion(id)} onDeleteVersion={id=>keeper.deleteVersion(id)} onClose={()=>setEditor(null)}/>
          :editor==='costs'?<CostsView house={house} name={plan.name} onChange={costs=>keeper.change({...keeper.view.house,costs},'Costs',{gesture:'costs'})} onClose={()=>setEditor(null)}/>
          :t&&<FurnitureEditor windows={editor==='windows'} house={house} state={s} tour={t} edit={edit} message={message} close={()=>setEditor(null)}/>}
      </Suspense>
    </Guard>}
    <footer className="dock studioDock">
      {usable&&<div className="studioShelf">
        {shelfTool('finishes',<span className="sampleStack" aria-hidden="true"><i/><i/><i/></span>)}
        <div className="shelfRooms" role="group" aria-label="Design by room">{shelf.map(id=><button key={id} disabled={!ready} aria-label={tools[id].label} title={tools[id].title} aria-controls={`${id}-options`} aria-expanded={open===id} aria-pressed={open===id} onClick={()=>toggle(id)}><RoomIcon room={id}/><span>{tools[id].label}</span></button>)}</div>
        <div className="shelfEditors" role="group" aria-label="Edit the model">
          <button onClick={()=>openEditor('furniture')} disabled={!ready} title="Move, turn, resize or remove furniture"><Move/>Furniture</button>
          <button onClick={()=>openEditor('windows')} disabled={!ready} title="Edit windows, glazed doors and privacy glass"><PanelsTopLeft/>Windows</button>
          <button className="cadButton" onClick={()=>openEditor('plan')} title="Edit walls, rooms, doors, windows, stairs, floors and furniture on the plan"><PencilRuler/>Plan editor</button>
          <button className="costsButton" onClick={()=>openEditor('costs')} title="Construction costs, bill of quantities, work plan and Gantt chart · עלויות בנייה"><Calculator/>Costs</button>
        </div>
        {shelfTool('site',<span className="sitePrint" aria-hidden="true"/>)}
      </div>}
    </footer>
    <dialog ref={dialog} onCancel={()=>setBox(null)} onClose={()=>setBox(null)} onClick={e=>{if(e.target===dialog.current)setBox(null);}} aria-labelledby="dialog-title">
      {box&&<div className="dialogBody">
        <div className="dialogTitle"><div><span className="eyebrow">{box==='details'?saving:box==='photo'?'Photography':'Field guide'}</span><h2 id="dialog-title">{box==='details'?'This plan':box==='photo'?'Photo studio':'Inside the walkthrough'}</h2></div>
          <button autoFocus className="iconButton" onClick={()=>setBox(null)} aria-label="Close dialog"><X/></button></div>
        {box==='details'?<PlanDetails keeper={keeper} view={view} onExport={onExport} onList={()=>void leave()} onOpened={()=>setBox(null)}/>
          :box==='photo'&&t?<PhotoStudio tour={t} plan={plan.name}/>
          :<Help quality={preparing??s.quality} busy={!!preparing||!ready} breeze={s.breeze} choose={q=>void chooseQuality(q)} air={on=>t?.setBreeze(on)}/>}
        {note&&<p className="toolHint" role="alert">{note}</p>}
      </div>}
    </dialog>
    {preparing&&<PreparingGraphics quality={preparing}/>}
    <output className="sr" data-testid="pose" aria-live="off"><Here>{p=><>{s.mode} · {floor?.id} · {p.x.toFixed(3)}, {p.y.toFixed(3)} · {p.yaw.toFixed(3)}</>}</Here></output>
  </main>;
}

/** The floor at a glance, with an arrow for the visitor. */
function Mini({floor,level,walking}:{floor:House['floors'][number];level:number;walking:boolean}){
  const b=planBounds(floor),m=.4;
  return <svg className="miniDrawing" viewBox={`${b.x-m} ${-b.Y-m} ${b.X-b.x+2*m} ${b.Y-b.y+2*m}`} aria-hidden="true">
    <PlanDrawing floor={floor} detail="mini" tone="photo"/>
    {walking&&<Here>{p=>p.level===level&&<g transform={`translate(${p.x} ${-p.y}) rotate(${-p.yaw*180/Math.PI})`}><path className="heading" d="M0-1.5 .75.7 0 .3-.75.7Z"/></g>}</Here>}
  </svg>;
}
