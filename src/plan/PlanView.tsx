import { useEffect,useMemo,useRef,useState,type KeyboardEvent as Key,type PointerEvent as Point } from 'react';
import { Columns2,Download,Eraser,FileImage,Layers2,Map as MapIcon,MapPin,Navigation,Printer,Ruler,Sofa,Square,X } from 'lucide-react';
import { elevations,type Floor,type House,type Pt } from '../house/model';
import { areaOf,boundsOf,clamp,inside,rect } from '../house/geometry';
import { layoutOf,placed } from '../house/nav';
import { floorArea } from '../house/rooms';
import { spanOf } from './areas';
import { mounted,pieceName } from './catalog';
import { Dims,outerDims,roomDims } from './dims';
import { Menu,Seg } from './fields';
import { inkFor,swatch } from './ink';
import { holds } from './joints';
import { metres,squareMetres } from './labels';
import { paperOf,paperPng,printPapers,saveFile } from './paper';
import { PlanDrawing } from './PlanDrawing';
import { North,ScaleBar,SheetPicture,Tape,Target,Visitor,ZoomButtons } from './PlanParts';
import { cornersOf,houseBounds } from './pieces';
import { snapFace } from './snap';
import { useSheet,type SheetSource } from './useSheet';
import { advice,useView } from './useView';
import './plan.css';

export interface PlanViewProps {
  house:House;
  level:string;
  /** The visitor. `yaw` is in radians, anticlockwise from the top of the sheet. */
  at?:{x:number;y:number;yaw:number;level?:string};
  sheet?:SheetSource;
  onLevel:(id:string)=>void;
  /** Answers whether one can stand there. */
  onPlace?:(level:string,x:number,y:number)=>boolean;
  onClose:()=>void;
}
type Original='off'|'under'|'side';
const ink=inkFor('paper'),over=inkFor('overlay');

/** The full-screen floor plan: look, measure, compare with the original drawing, and choose where to stand. */
export default function PlanView({house,level,at,sheet,onLevel,onPlace,onClose}:PlanViewProps){
  const index=Math.max(0,house.floors.findIndex(f=>f.id===level)),floor=house.floors[index] as Floor|undefined,below=house.floors[index-1],here=at&&floor&&(at.level??level)===floor.id?at:undefined;
  const dialog=useRef<HTMLDialogElement>(null),drag=useRef<{id:number;x:number;y:number;moved:boolean}|null>(null);
  const [tool,setTool]=useState<'place'|'measure'>(onPlace?'place':'measure'),[sizes,setSizes]=useState(()=>window.innerWidth>760),[furniture,setFurniture]=useState(true);
  const [original,setOriginal]=useState<Original>('off'),[fade,setFade]=useState(70),[start,setStart]=useState<Pt|null>(null),[tapes,setTapes]=useState<{level:string;a:Pt;b:Pt}[]>([]);
  const [hover,setHover]=useState<Pt|null>(null),[cross,setCross]=useState<Pt|null>(null),[room,setRoom]=useState<string|null>(null),[note,setNote]=useState({text:'',bad:false});
  const picture=useSheet(floor,sheet),shown=picture?.url&&floor?.sheet?original:'off';
  const pieces=useMemo(()=>{const edits=layoutOf(house);return floor?.pieces.map(p=>placed(p,edits[p.id]))??[];},[house,floor]);
  const bounds=useMemo(()=>houseBounds(house),[house]),view=useView(bounds,sizes?92:40,0,sizes?46:0),{px}=view;
  const outer=useMemo(()=>floor?outerDims(floor,Math.max(.6,26*px)):[],[floor,Math.round(Math.log2(px)*4)]);
  const inner=useMemo(()=>floor?floor.rooms.filter(r=>r.use!=='void'&&!spanOf(r.poly).square).flatMap(r=>roomDims(r,Math.max(.16,13*px))):[],[floor,Math.round(Math.log2(px)*4)]);
  const heights=elevations(house),pointed=room?floor?.rooms.find(r=>r.id===room):undefined,mine=tapes.filter(t=>t.level===floor?.id);
  const snapped=tool==='measure'&&(cross??hover)&&floor?snapFace((cross??hover)!,floor,{reach:13*px,step:0},start??undefined):undefined;

  useEffect(()=>{
    const d=dialog.current!;
    if(!d.open)d.showModal();
    view.surface.current?.focus({preventScroll:true});
    return ()=>d.close();
  },[]);
  useEffect(()=>{setStart(null);setNote({text:'',bad:false});setRoom(null);},[level]);

  const say=(text:string,bad=false)=>setNote({text,bad});
  function choose(p:Pt){
    if(!floor)return;
    if(tool==='measure'){
      const q=snapFace(p,floor,{reach:13*px,step:0},start??undefined).at;
      if(!start){setStart(q);say('Now the second point.');return;}
      setTapes([...tapes,{level:floor.id,a:start,b:q}]);setStart(null);
      say(`${metres(Math.hypot(q[0]-start[0],q[1]-start[1]))} m between the two points, ${metres(Math.abs(q[0]-start[0]))} across and ${metres(Math.abs(q[1]-start[1]))} up the sheet.`);
      return;
    }
    if(!onPlace)return;
    if(onPlace(floor.id,...p))say(`You are standing in ${floor.rooms.find(r=>inside(r.poly,...p))?.name??'the open'} now. Close the plan to look around.`);
    else say(whyNot(floor,pieces,p),true);
  }
  const point=(e:{clientX:number;clientY:number;currentTarget:Element})=>{
    // The original on the left shows the same part of the sheet as the plan on the right.
    const own=e.currentTarget.getBoundingClientRect(),main=view.surface.current!.getBoundingClientRect();
    return view.toPlan(e.clientX-own.left+main.left,e.clientY-own.top+main.top);
  };
  const down=(e:Point<SVGSVGElement>)=>{
    if(view.touch.down(e)){drag.current=null;return;}
    if(e.button>1)return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};setCross(null);
  };
  const move=(e:Point<SVGSVGElement>)=>{
    if(view.touch.move(e))return;
    const d=drag.current;
    if(d?.id===e.pointerId){
      const dx=e.clientX-d.x,dy=e.clientY-d.y;
      if(!d.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?9:4))return;
      d.moved=true;d.x=e.clientX;d.y=e.clientY;view.pan(dx,dy);
      return;
    }
    setHover(point(e));
  };
  const up=(e:Point<SVGSVGElement>)=>{
    if(view.touch.up(e)){drag.current=null;return;}
    const d=drag.current;
    drag.current=null;
    if(d?.id===e.pointerId&&!d.moved&&e.type==='pointerup'&&e.button===0)choose(point(e));
  };
  const step=(by:number)=>{const next=house.floors[index+by];if(next)onLevel(next.id);};
  function key(e:Key){
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    const arrow=({ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]} as Record<string,Pt>)[e.key];
    if(arrow){
      const s=(e.shiftKey?90:18)*px,from=cross??[view.view.x,view.view.y],{x,y,X,Y}=view.shown,q:Pt=[from[0]+arrow[0]*s,from[1]+arrow[1]*s];
      setCross(q);setHover(null);
      if(q[0]<x+30*px||q[0]>X-30*px||q[1]<y+30*px||q[1]>Y-30*px)view.pan(-arrow[0]*s/px,arrow[1]*s/px);
    }else if((e.key==='Enter'||e.key===' ')&&cross)choose(cross);
    else if(e.key==='+'||e.key==='=')view.zoom(1.4,cross??undefined,true);
    else if(e.key==='-')view.zoom(1/1.4,cross??undefined,true);
    else if(e.key==='0')view.fit();
    else if(e.key==='m')pick('measure');
    else if(e.key==='p'&&onPlace)pick('place');
    else if(e.key==='d')setSizes(!sizes);
    else if(e.key==='f')setFurniture(!furniture);
    else if(e.key==='PageUp')step(1);
    else if(e.key==='PageDown')step(-1);
    else return;
    e.preventDefault();
  }
  const pick=(t:typeof tool)=>{setTool(t);setStart(null);say('');};
  function escape(){
    if(start){setStart(null);say('');return true;}
    if(cross){setCross(null);return true;}
    if(mine.length&&tool==='measure'){setTapes(tapes.filter(t=>t.level!==floor?.id));say('');return true;}
    return false;
  }
  const paper=()=>floor&&paperOf(floor,{below,pieces:furniture?pieces:[],cars:furniture&&index===house.ground?house.site.cars:undefined,dims:sizes,site:house.site});
  async function save(kind:'svg'|'png'){
    const p=paper();
    if(!p||!floor)return;
    try{
      saveFile(`${floor.name} 1-${p.scale}.${kind}`,kind==='svg'?new Blob([p.svg],{type:'image/svg+xml'}):await paperPng(p));
      say(`Saved ${floor.name} at 1:${p.scale} for a sheet of A4.`);
    }catch(e){say(e instanceof Error?e.message:'The picture could not be saved.',true);}
  }
  const hint=tool==='measure'?start?'Choose the second point. It snaps to corners and faces, and square across.':'Choose two points to measure between them.':advice('Click clear floor to stand there. Drag to move the sheet.','Scroll to zoom.');
  const handlers={onPointerDown:down,onPointerMove:move,onPointerUp:up,onPointerCancel:up,onPointerLeave:()=>setHover(null)};

  return <dialog ref={dialog} className="pv-dialog" aria-label="Floor plan" onCancel={e=>{if(e.target===dialog.current){e.preventDefault();if(!escape())onClose();}}} onClose={e=>{if(e.target===dialog.current&&!dialog.current?.open)onClose();}} onKeyDown={e=>{if(view.surface.current===e.target)key(e);}}>
    <header className="pe-head">
      <div className="pe-title"><MapIcon/><h2>Floor plan</h2></div>
      <nav className="pe-seg pe-levels" aria-label="Level">{house.floors.map(f=><button key={f.id} type="button" aria-pressed={f===floor} title={f.name} onClick={()=>onLevel(f.id)}><b>{f.tag}</b><span className="wide">{f.name}</span></button>)}</nav>
      <Seg label="What a click does" value={tool} onChange={pick} options={[...onPlace?[{id:'place' as const,name:'Stand here',icon:<Navigation/>}]:[],{id:'measure' as const,name:'Measure',icon:<Ruler/>}]}/>
      <span className="pe-gap"/>
      <button type="button" className="pe-tool" aria-pressed={sizes} title="Dimensions (D)" onClick={()=>setSizes(!sizes)}><Ruler/><span className="wide">Dimensions</span></button>
      <button type="button" className="pe-tool" aria-pressed={furniture} title="Furniture (F)" onClick={()=>setFurniture(!furniture)}><Sofa/><span className="wide">Furniture</span></button>
      {picture&&<Menu label="Original" title="The drawing this floor was read from" icon={<Layers2/>} pressed={shown!=='off'}>{()=><>
        <Seg label="Original drawing" value={original} onChange={setOriginal} options={[{id:'off',name:'Hide',icon:<Square/>},{id:'under',name:'Underneath',icon:<Layers2/>},{id:'side',name:'Side by side',icon:<Columns2/>}]}/>
        <label className="pe-range"><span>Strength of the original</span><input type="range" min={10} max={100} value={fade} disabled={original==='off'} onChange={e=>setFade(e.currentTarget.valueAsNumber)}/><output>{fade}%</output></label>
        {picture.failed&&<p className="pe-warn">The original drawing could not be opened.</p>}{picture.busy&&<p>Opening the drawing…</p>}
      </>}</Menu>}
      <Menu label="Save" title="Save or print this floor" icon={<Download/>}>{close=><div className="pe-list">
        <button type="button" onClick={()=>{const p=paper();if(p&&floor)printPapers([p],floor.name);close();}}><Printer/>Print to scale</button>
        <button type="button" onClick={()=>{printPapers(house.floors.map((f,i)=>paperOf(f,{below:house.floors[i-1],pieces:furniture?undefined:[],dims:sizes,site:house.site})),'Floor plans');close();}}><Printer/>Print every level</button>
        <button type="button" onClick={()=>{void save('svg');close();}}><Download/>Save as SVG drawing</button>
        <button type="button" onClick={()=>{void save('png');close();}}><FileImage/>Save as PNG picture</button>
      </div>}</Menu>
      <button type="button" className="pe-icon" aria-label="Close the floor plan" title="Close (Esc)" onClick={onClose}><X/></button>
    </header>
    <div className="pv-body">
      <div className={`pv-stage${shown==='side'?' two':''}`}>
        {shown==='side'&&<svg className="pv-plan" viewBox={view.viewBox} aria-label="Original drawing" role="img" {...handlers} onWheel={e=>{
          const own=e.currentTarget.getBoundingClientRect(),main=view.surface.current!.getBoundingClientRect();
          view.surface.current!.dispatchEvent(new WheelEvent('wheel',{deltaX:e.deltaX,deltaY:e.deltaY,deltaMode:e.deltaMode,ctrlKey:e.ctrlKey,shiftKey:e.shiftKey,clientX:e.clientX-own.left+main.left,clientY:e.clientY-own.top+main.top,cancelable:true}));
        }}>
          <SheetPicture sheet={floor!.sheet!} url={picture!.url!}/>
          <g transform="scale(1 -1)">{hover&&<Target at={snapped?.at??hover} on={snapped?.on} px={px} ink={over}/>}</g>
        </svg>}
        <svg ref={view.hold} className="pv-plan" data-tool={tool} tabIndex={0} role="application" viewBox={view.viewBox}
          aria-label={`${floor?.name??'Empty plan'}. Arrow keys move a cross, Enter ${tool==='measure'?'measures from it':'takes you there'}, plus and minus zoom.`} {...handlers}>
          {floor&&view.ready&&<>
            {shown==='under'&&<SheetPicture sheet={floor.sheet!} url={picture!.url!} opacity={fade/100}/>}
            <PlanDrawing floor={floor} below={below} pieces={furniture?pieces:[]} cars={furniture&&index===house.ground?house.site.cars:undefined} sizes={sizes} titles px={px} tone={shown==='under'?'overlay':'paper'}/>
            <g transform="scale(1 -1)">
              {pointed&&<path className="pv-room" d={`M${pointed.poly.map(p=>p.join(' ')).join('L')}Z`}/>}
              {sizes&&<Dims dims={outer} ink={ink} px={px} faint/>}
              {sizes&&!pointed&&<Dims dims={inner} ink={ink} px={px} size={10} faint/>}
              {pointed&&<Dims dims={roomDims(pointed,Math.max(.16,13*px))} ink={ink} px={px}/>}
              {here&&<Visitor at={here} px={px} ink={ink}/>}
              {mine.map((t,i)=><Tape key={i} a={t.a} b={t.b} px={px} ink={ink}/>)}
              {snapped?.guides.map(([a,b],i)=><path key={i} className="pe-guide" d={`M${a.join(' ')}L${b.join(' ')}`}/>)}
              {start&&<><Target at={start} on="face" px={px} ink={ink}/>{snapped&&<Tape a={start} b={snapped.at} px={px} ink={ink}/>}</>}
              {snapped&&<Target at={snapped.at} on={snapped.on} px={px} ink={ink}/>}
              {!snapped&&cross&&<Target at={cross} px={px} ink={ink}/>}
            </g>
          </>}
        </svg>
        <North bearing={house.site.bearing}/>
        <ScaleBar k={view.view.k}/>
        <ZoomButtons view={view} fit={()=>view.fit()}/>
        <p role="status" className={`pe-status${note.bad?' bad':''}`}>{note.text||hint}{mine.length>0&&tool==='measure'&&!start&&<button type="button" onClick={()=>{setTapes(tapes.filter(t=>t.level!==floor?.id));say('');}}><Eraser/>Clear</button>}</p>
      </div>
      {floor&&<aside className="pv-side" aria-label="Rooms">
        <div className="pv-facts"><h3>{floor.name}</h3><p><b>{squareMetres(floorArea(floor))}</b> clear floor</p><p>{heights[index]>0?'+':heights[index]<0?'−':'±'}{Math.abs(heights[index]).toFixed(2)} m · {floor.clear.toFixed(2)} m to the ceiling</p></div>
        <ul>{[...floor.rooms].sort((a,b)=>areaOf(b.poly)-areaOf(a.poly)).map(r=>{
          const s=spanOf(r.poly),stands=here&&inside(r.poly,here.x,here.y);
          return <li key={r.id}><button type="button" onPointerEnter={()=>setRoom(r.id)} onPointerLeave={()=>setRoom(null)} onFocus={()=>setRoom(r.id)} onBlur={()=>setRoom(null)}
            onClick={()=>{const b=boundsOf(r.poly),m=clamp((b.X-b.x+b.Y-b.y)*.18,.6,1.6);view.fit(rect(b.x-m,b.y-m,b.X+m,b.Y+m),180);}}>
            <i style={{background:swatch(r.use)}}/><span>{r.name}{stands&&<MapPin aria-label="You are here"/>}</span><b>{squareMetres(areaOf(r.poly))}</b>{s.square&&<small>{metres(s.w)} × {metres(s.d)} m</small>}
          </button></li>;
        })}</ul>
        {!floor.rooms.length&&<p>No walls enclose a room on this level yet.</p>}
      </aside>}
    </div>
  </dialog>;
}

/** Why nobody can stand at a point, as far as the plan can tell. */
function whyNot(f:Floor,pieces:readonly (Floor['pieces'][number]&{gone?:boolean})[],p:Pt){
  const wall=f.walls.find(w=>holds(w,p,0)),room=f.rooms.find(r=>inside(r.poly,...p));
  if(wall)return 'That is inside a wall. Choose a point on the floor beside it.';
  const piece=pieces.find(q=>!q.gone&&q.k!=='rug'&&!mounted(q.k)&&inside(cornersOf(q),...p));
  if(piece)return `The ${pieceName(piece).toLowerCase()} stands there. Choose clear floor beside it.`;
  if(room?.use==='void')return 'There is no floor there: it is open to the level below.';
  if(!room)return 'That is outside of the house on this level. Choose a point inside a room.';
  return 'There is not enough room to stand there. Choose a point further away from walls, stairs and furniture.';
}
