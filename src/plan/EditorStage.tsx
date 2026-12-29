import { useEffect,useImperativeHandle,useMemo,useRef,useState,type PointerEvent as Point,type Ref } from 'react';
import { roomUses,type Floor,type Pt,type RoomUse,type WallKind } from '../house/model';
import { dist,lengthOf,mid,rotate } from '../house/geometry';
import { carSize } from './catalog';
import { addArea,addCar,addFlight,addOpening,addPiece,addWall,drawOpening,flightPath,floorOf,moveSheet,openingName,samePick,takesOpenings,type FlightForm,type OpeningType,type Picked } from './edit';
import { Retype } from './fields';
import { grab,grabHandle,dimsFor,handlesFor,pickAt,pickIn,type Gesture,type Keys,type Trace } from './gestures';
import { inkFor,trace as pathOf } from './ink';
import { dirOf,dot,less,offLine } from './joints';
import { DraftWall,Grid,Handles,LiveDims,Outline } from './marks';
import type { Desk } from './panels';
import { planBounds,PlanDrawing } from './PlanDrawing';
import { North,ScaleBar,SheetPicture,Tape,Target,ZoomButtons } from './PlanParts';
import { isCar,type Goods } from './sidePanels';
import { snapDraw,snapFace,snapOpening,snapPiece,toStep,type Snap } from './snap';
import { inCm,readLength,readNumber } from './units';
import type { useSheet } from './useSheet';
import { byTouch,type Viewing } from './useView';

export type Tool='select'|'wall'|'opening'|'stairs'|'furnish'|'area'|'sheet';
export interface WallForm {t:number;kind:WallKind;h?:number}
export interface Forms {wall:WallForm;opening:OpeningType;flight:FlightForm;goods?:Goods;use:RoomUse}
export interface Shown {furniture:boolean;sizes:boolean;ghost:boolean;/** Strength of the original drawing, 0 to 100. */sheet:number}
export interface StageControl {
  /** Stop what is going on. Answers whether there was anything to stop. */
  cancel():boolean;
  /** A digit typed while a wall is being drawn starts its length. */
  type(char:string):boolean;
  /** Turn what is about to be placed. */
  spin(deg:number):boolean;
  enter():boolean;
}
interface Active {id:number;x:number;y:number;from:Pt;moved:boolean;kind:'pan'|'drag'|'frame'|'draw';gesture?:Gesture;click?:()=>void}
export interface StageProps {
  d:Desk;
  view:Viewing;
  tool:Tool;
  setTool:(t:Tool)=>void;
  step:number;
  forms:Forms;
  shown:Shown;
  below?:Floor;
  picture:ReturnType<typeof useSheet>;
  /** Taps add to the selection, for hands without a Shift key. */
  several:boolean;
  line:readonly Pt[];
  setLine:(p:Pt[])=>void;
  sheetMode:'measure'|'move';
  note:{text:string;bad:boolean};
  hint:string;
  control:Ref<StageControl>;
}
const paper=inkFor('paper'),over=inkFor('overlay');
const size=(a:Pt,b:Pt)=>`${inCm(Math.abs(a[0]-b[0]))} × ${inCm(Math.abs(a[1]-b[1]))} cm`;

/** The sheet of the editor: everything that is done by pointing at it. */
export function EditorStage({d,view,tool,setTool,step,forms,shown,below,picture,several,line,setLine,sheetMode,note,hint,control}:StageProps){
  const {px}=view,large=useMemo(byTouch,[]),grip={reach:(large?20:12)*px,step},active=useRef<Active|null>(null),frame=useRef(0);
  const [draft,setDraft]=useState<Trace&{pick?:Picked}|null>(null),[hover,setHover]=useState<Picked|null>(null),[band,setBand]=useState<[Pt,Pt]|null>(null);
  const [chain,setChain]=useState<{from:Pt;first:Pt}|null>(null),[cursor,setCursor]=useState<Snap|null>(null),[typed,setTyped]=useState<{l?:string;a?:string}>({});
  const [editing,setEditing]=useState<{i:number;text:string}|null>(null),[spin,setSpin]=useState(0),[panning,setPanning]=useState(false),lengthField=useRef<HTMLInputElement>(null),space=useRef(false);
  const house=draft?.house??d.house,floor=floorOf(house,d.level),ink=shown.sheet>0&&picture?.url?over:paper,single=d.picks.length===1?d.picks[0]:undefined;
  const picks=draft?.pick?[draft.pick]:d.picks,dims=useMemo(()=>picks.length===1&&(tool==='select'||draft?.pick)?dimsFor(house,d.level,picks[0],px):[],[house,d.level,picks,px,tool,draft]);
  const handles=tool==='select'&&single&&!draft?handlesFor(d.house,d.level,single,px):[];

  /** One picture for every frame, however many events arrive. */
  const later=(work:()=>void)=>{cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(work);};
  const drop=()=>{cancelAnimationFrame(frame.current);active.current=null;setDraft(null);setBand(null);setPanning(false);};
  useEffect(()=>{drop();setChain(null);setCursor(null);setTyped({});setEditing(null);setHover(null);},[tool,d.level]);
  useEffect(()=>()=>cancelAnimationFrame(frame.current),[]);
  useEffect(()=>{
    const key=(e:KeyboardEvent)=>{if(e.code==='Space'&&!(e.target instanceof HTMLElement&&/^(INPUT|SELECT|TEXTAREA|BUTTON)$/.test(e.target.tagName))){space.current=e.type==='keydown';e.preventDefault();}};
    const away=()=>{space.current=false;drop();};
    window.addEventListener('keydown',key);window.addEventListener('keyup',key);window.addEventListener('blur',away);
    return ()=>{window.removeEventListener('keydown',key);window.removeEventListener('keyup',key);window.removeEventListener('blur',away);};
  },[]);

  // Where the wall that is being drawn ends: under the pointer, unless its length or direction was typed.
  const target=(at:Pt|undefined):Pt|undefined=>{
    if(!chain||!at)return at;
    const l=typed.l===undefined?undefined:readLength(typed.l),a=typed.a===undefined?undefined:readNumber(typed.a);
    if(l===undefined&&a===undefined)return at;
    return rotate([chain.from[0]+(l??dist(chain.from,at)),chain.from[1]],a??Math.atan2(at[1]-chain.from[1],at[0]-chain.from[0])*180/Math.PI,chain.from);
  };
  function finishWall(to:Pt,on?:Snap['on']){
    if(!chain)return;
    const made=addWall(d.house,d.level,{a:chain.from,b:to,...forms.wall});
    setTyped({});
    if(!made){d.say('Move further away to draw a wall.',true);return;}
    d.commit(made.house,`Added a wall of ${inCm(dist(chain.from,to))} cm`);
    // A wall that meets another one closes the chain.
    if(on==='end'||on==='wall'||on==='middle'||dist(to,chain.first)<.01)setChain(null);
    else setChain({...chain,from:to});
    view.surface.current?.focus({preventScroll:true});
  }
  const rest=()=>{setChain(null);setTyped({});d.say('');};
  const snapWall=(p:Pt,{alt,shift}:Keys)=>floor?snapDraw(p,{...grip,walls:floor.walls,from:chain?.from,lock:shift,free:alt,t:forms.wall.t}):{at:p,guides:[]};
  /** What a tool would place at a point. */
  function ghost(p:Pt,{alt}:Keys,from?:Pt):Trace&{pick?:Picked}|null{
    const f=floorOf(d.house,d.level);
    if(!f)return null;
    if(tool==='opening'){
      const near=f.walls.filter(takesOpenings).map(w=>({w,off:Math.abs(offLine(p,w))-w.t/2,u:dot(less(p,w.a),dirOf(w))})).filter(q=>q.off<grip.reach*2.4&&q.u>-.1&&q.u<lengthOf(q.w)+.1).sort((a,b)=>a.off-b.off)[0];
      if(!near)return null;
      const side=offLine(p,near.w)>=0?1:-1,o=drawOpening(f,near.w,forms.opening,near.u,side);
      if(!o)return {house:d.house,note:`This wall has no room for a ${forms.opening.name.toLowerCase()}.`,guides:[]};
      const s=snapOpening(f.walls,near.w,o,o.w===forms.opening.w?near.u-o.w/2:o.at,{...grip,free:alt}),placed={...o,at:s?.at??o.at};
      return {house:addOpening(d.house,d.level,near.w.id,placed).house,note:`${openingName(placed)}, ${inCm(placed.w)} cm wide`,guides:s?.guides??[],pick:{kind:'opening',id:o.id}};
    }
    if(tool==='furnish'&&forms.goods){
      if(isCar(forms.goods)){const made=addCar(d.house,{model:forms.goods.car,x:toStep(p[0],step),y:toStep(p[1],step),a:spin});return {house:made.house,note:carSize(forms.goods.car).name,guides:[],pick:{kind:'car',id:made.id}};}
      const {piece,name}=forms.goods,wide=piece.k==='gypsum'&&from&&Math.abs(p[0]-from[0])>.3&&Math.abs(p[1]-from[1])>.3;
      if(wide){const made=addPiece(d.house,d.level,{...piece,x:(p[0]+from[0])/2,y:(p[1]+from[1])/2,w:Math.abs(p[0]-from[0]),d:Math.abs(p[1]-from[1]),a:0});return {house:made.house,note:size(p,from),guides:[],pick:{kind:'piece',id:made.id}};}
      const s=snapPiece(f,{...piece,x:p[0],y:p[1],a:spin},p,{...grip,free:alt}),made=addPiece(d.house,d.level,{...piece,x:s.x,y:s.y,a:s.a});
      return {house:made.house,note:name,guides:s.guides,pick:{kind:'piece',id:made.id}};
    }
    if(tool==='stairs'){
      const far=from&&dist(from,p)>18*px,foot=from??p,at=snapDraw(foot,{...grip,walls:f.walls,free:alt,beside:forms.flight.w/2}),raw=far?Math.atan2(p[1]-from[1],p[0]-from[0])*180/Math.PI:spin;
      const made=addFlight(d.house,d.level,flightPath(forms.flight,at.at,alt?raw:Math.round(raw/15)*15,f.rise),forms.flight);
      return made?{house:made.house,note:'Drag in the direction in which the stairs go up.',guides:at.guides,pick:{kind:'flight',id:made.id}}:null;
    }
    return null;
  }

  const keysOf=(e:{altKey:boolean;shiftKey:boolean}):Keys=>({alt:e.altKey,shift:e.shiftKey});
  function down(e:Point<SVGSVGElement>){
    if(view.touch.down(e)){drop();setChain(null);return;}
    if(active.current||e.button>1)return;
    const p=view.toPlan(e.clientX,e.clientY),keys=keysOf(e),begin=(a:Partial<Active>&Pick<Active,'kind'>)=>{active.current={id:e.pointerId,x:e.clientX,y:e.clientY,from:p,moved:false,...a};};
    e.currentTarget.setPointerCapture(e.pointerId);e.currentTarget.focus({preventScroll:true});
    setEditing(null);setHover(null);
    if(e.button===1||space.current){e.preventDefault();begin({kind:'pan'});return;}
    if(tool==='wall'){
      const s=snapWall(p,keys);
      setCursor(s);
      if(!chain)setChain({from:s.at,first:s.at});
      // The last corner once more ends the chain.
      begin({kind:'draw',from:chain?chain.from:s.at,click:chain?()=>!typed.l&&dist(p,chain.from)<grip.reach?rest():finishWall(target(s.at)!,s.on):undefined});
      return;
    }
    if(tool==='opening'||tool==='furnish'&&forms.goods||tool==='stairs'){setDraft(ghost(p,keys,p));begin({kind:'draw'});return;}
    if(tool==='area'&&floor){const s=snapFace(p,floor,{...grip,free:keys.alt});begin({kind:'draw',from:s.at});setBand([s.at,s.at]);return;}
    if(tool==='sheet'&&floor?.sheet){
      if(sheetMode==='move')begin({kind:'drag',gesture:q=>({house:moveSheet(d.house,d.level,less(q,p)),note:'Moved the original drawing',guides:[]})});
      else begin({kind:'pan',click:()=>{const a=line.length===1?line[0]:undefined,q:Pt=a&&keys.shift?Math.abs(p[0]-a[0])>Math.abs(p[1]-a[1])?[p[0],a[1]]:[a[0],p[1]]:p;setLine(a?[a,q]:[q]);}});
      return;
    }
    // Between two handles that are close together there is still room to take hold of the thing itself.
    const apart=Math.min(...handles.flatMap((a,i)=>handles.slice(i+1).map(b=>dist(a.at,b.at)))),handle=[...handles].map(h=>({h,off:dist(h.at,p)})).filter(q=>q.off<Math.min((large?22:11)*px,apart/3)).sort((a,b)=>a.off-b.off)[0];
    if(handle&&single){begin({kind:'drag',gesture:grabHandle(d.house,d.level,single,handle.h.key,grip,d.corner)});return;}
    const hit=pickAt(d.house,d.level,p,grip.reach,{furniture:shown.furniture}),known=hit&&d.picks.some(q=>samePick(q,hit)),plain=!hit||hit.kind==='room'&&!known;
    if(keys.shift||several){
      begin({kind:'frame',click:()=>hit?d.select(known?d.picks.filter(q=>!samePick(q,hit)):[...d.picks,hit]):keys.shift?undefined:d.select([])});
      return;
    }
    if(plain){begin({kind:'pan',click:()=>d.select(hit?[hit]:[])});return;}
    const held=known?d.picks:[hit];
    if(!known)d.select(held);
    begin({kind:hit.kind==='room'?'pan':'drag',gesture:grab(d.house,d.level,held,p,grip),click:known&&d.picks.length>1?()=>d.select([hit]):undefined});
    if(hit.kind==='room')active.current!.kind=handlesFor(d.house,d.level,hit,px).length?'drag':'pan';
  }
  function move(e:Point<SVGSVGElement>){
    if(view.touch.move(e))return;
    const p=view.toPlan(e.clientX,e.clientY),keys=keysOf(e),a=active.current;
    if(a&&a.id!==e.pointerId)return;
    if(a&&!a.moved&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<(e.pointerType==='touch'?9:3.5))return;
    if(a)a.moved=true;
    if(a?.kind==='pan'){setPanning(true);view.pan(e.clientX-a.x,e.clientY-a.y);a.x=e.clientX;a.y=e.clientY;return;}
    later(()=>{
      if(active.current!==a)return;
      if(a?.kind==='drag'){const t=a.gesture?.(p,keys);if(t)setDraft(t);}
      else if(a?.kind==='frame')setBand([a.from,p]);
      else if(tool==='wall'){setCursor(snapWall(p,keys));}
      else if(tool==='area'&&floor){const s=snapFace(p,floor,{...grip,free:keys.alt},a?.from);setCursor(s);if(a)setBand([a.from,s.at]);}
      else if(tool==='opening'||tool==='furnish'||tool==='stairs')setDraft(ghost(p,keys,a?.from));
      else if(tool==='sheet')setCursor({at:p,guides:[]});
      else{const hit=pickAt(d.house,d.level,p,grip.reach,{furniture:shown.furniture});setHover(old=>hit&&old&&samePick(hit,old)?old:hit??null);}
    });
  }
  function up(e:Point<SVGSVGElement>){
    if(view.touch.up(e)){drop();return;}
    const a=active.current;
    if(!a||a.id!==e.pointerId)return;
    cancelAnimationFrame(frame.current);active.current=null;setPanning(false);
    const p=view.toPlan(e.clientX,e.clientY),keys=keysOf(e);
    if(e.type!=='pointerup'){drop();return;}
    if(!a.moved){
      setBand(null);
      if(a.kind!=='draw'){setDraft(null);a.click?.();return;}
      if(tool==='wall'){a.click?.();return;}
    }
    if(a.kind==='drag'){const t=a.gesture?.(p,keys);setDraft(null);if(t)d.commit(t.house,t.note);return;}
    if(a.kind==='frame'){setBand(null);const inside=pickIn(d.house,d.level,a.from,p);d.select([...d.picks,...inside.filter(q=>!d.picks.some(o=>samePick(o,q)))]);return;}
    if(a.kind!=='draw')return;
    if(tool==='wall'){const s=snapWall(p,keys);setCursor(s);if(dist(a.from,s.at)>.12)finishWall(target(s.at)!,s.on);return;}
    if(tool==='area'&&floor){
      const {at}=snapFace(p,floor,{...grip,free:keys.alt},a.from),made=addArea(d.house,d.level,[a.from,[at[0],a.from[1]],at,[a.from[0],at[1]]],forms.use);
      setBand(null);
      if(!made)d.say('Drag a rectangle to add a floor area.',true);
      else if(d.commit(made.house,`Added a ${roomUses[forms.use].toLowerCase()}`)){setTool('select');d.select([{kind:'room',id:made.id}]);}
      return;
    }
    const t=ghost(p,keys,a.from);
    setDraft(null);
    if(!t?.pick){d.say(t?.note??(tool==='opening'?'Point at a wall to place it.':'Choose a point on the plan.'),true);return;}
    if(!d.commit(t.house,`Added: ${t.pick.kind==='flight'?'stairs':t.note.toLowerCase()}`))return;
    // Doors and windows are often placed in a row. Everything else is placed once, or again with Shift.
    if(tool!=='opening'&&!keys.shift)setTool('select');
    d.select([t.pick]);
  }
  useImperativeHandle(control,()=>({
    cancel(){
      if(editing){setEditing(null);return true;}
      if(active.current){drop();return true;}
      if(chain){rest();return true;}
      if(line.length&&tool==='sheet'){setLine([]);return true;}
      return false;
    },
    type(char){
      if(tool!=='wall'||!chain||!/^[\d.,]$/.test(char))return false;
      setTyped({...typed,l:char});
      lengthField.current?.focus();
      return true;
    },
    spin(deg){
      if(tool!=='furnish'&&tool!=='stairs')return false;
      setSpin(s=>(s+deg+360)%360);setDraft(null);
      return true;
    },
    enter(){if(!chain||!cursor)return false;const to=target(cursor.at)!;if(dist(chain.from,to)>.1&&(typed.l||typed.a))finishWall(to);else rest();return true;},
  }));

  const tip=chain&&target(cursor?.at),tipAt=tip&&view.toScreen(tip),tag=editing&&dims[editing.i],tagAt=tag&&view.toScreen([mid(tag.a,tag.b)[0]+tag.off[0],mid(tag.a,tag.b)[1]+tag.off[1]]);
  const typeOver=(text?:string)=>{
    const v=text===undefined?undefined:readLength(text);
    setEditing(null);view.surface.current?.focus({preventScroll:true});
    if(v!==undefined&&tag?.set)d.commit(tag.set(v),`Set to ${inCm(v)} cm`);
    else if(text?.trim())d.say('Type a length such as 420, or 4.2 m.',true);
  };
  const status=draft?.note||(band&&dist(...band)>.05?tool==='area'?size(...band):'Everything in the frame is selected.':'')||note.text||hint;
  return <div className="pe-stage" data-tool={tool} data-pan={panning||undefined}>
    <svg ref={view.hold} className="pv-plan pe-plan" tabIndex={0} role="application" aria-label="Plan to edit. Click walls, openings, rooms, stairs or furniture to change them. Arrow keys move the selection." viewBox={view.viewBox}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={()=>{if(!active.current){setHover(null);later(()=>{setDraft(null);if(!chain)setCursor(null);});}}}
      onDoubleClick={()=>{if(tool==='wall')rest();}} onContextMenu={e=>{e.preventDefault();if(tool==='wall')rest();}}>
      {view.ready&&<>
        <g transform="scale(1 -1)"><Grid view={{...view.shown,k:view.view.k}}/></g>
        {floor?.sheet&&picture?.url&&shown.sheet>0&&<SheetPicture sheet={floor.sheet} url={picture.url} opacity={shown.sheet/100}/>}
        {shown.ghost&&below&&<g className="pe-ghost"><PlanDrawing floor={below} detail="mini" pieces={[]}/></g>}
        {floor&&<PlanDrawing floor={floor} below={below} pieces={shown.furniture?undefined:[]} cars={house.floors[house.ground]===floor?house.site.cars:undefined} sizes={shown.sizes} px={px} ink={ink}/>}
        {floor&&<g transform="scale(1 -1)">
          {hover&&!draft&&!d.picks.some(q=>samePick(q,hover))&&<Outline h={house} f={floor} pick={hover} px={px} hover/>}
          {picks.map(q=><Outline key={q.kind+q.id} h={house} f={floor} pick={q} px={px}/>)}
          {band&&tool==='select'&&pickIn(house,d.level,...band).map(q=><Outline key={q.kind+q.id} h={house} f={floor} pick={q} px={px} hover/>)}
          {[...draft?.guides??[],...!draft&&cursor?cursor.guides:[]].map(([a,b],i)=><path key={i} className="pe-guide" d={pathOf([a,b],false)}/>)}
          {dims.length>0&&<LiveDims dims={dims} px={px} ink={paper} edit={draft?undefined:i=>{setEditing({i,text:dims[i].text});}}/>}
          <Handles handles={handles} px={px} large={large}/>
          {tool==='wall'&&chain&&tip&&<DraftWall a={chain.from} b={tip} t={forms.wall.t}/>}
          {(tool==='wall'||tool==='area')&&cursor&&!band&&<Target at={tip??cursor.at} on={cursor.on} px={px} ink={paper}/>}
          {band&&<path className={tool==='area'?'pe-draft':'pe-band'} d={pathOf([band[0],[band[1][0],band[0][1]],band[1],[band[0][0],band[1][1]]])}/>}
          {tool==='sheet'&&sheetMode==='measure'&&<>{line.length===2&&<Tape a={line[0]} b={line[1]} px={px} ink={paper}/>}{line.length===1&&cursor&&<Tape a={line[0]} b={cursor.at} px={px} ink={paper}/>}{line.map((q,i)=><Target key={i} at={q} on="face" px={px} ink={paper}/>)}</>}
        </g>}
      </>}
    </svg>
    {tipAt&&<form className="pe-hud" style={{left:Math.min(view.size.w-196,Math.max(8,tipAt[0]+18)),top:Math.min(view.size.h-92,Math.max(8,tipAt[1]+18))}} onSubmit={e=>{e.preventDefault();if(tip)finishWall(tip);}}>
      <label><span>Length</span><input ref={lengthField} inputMode="decimal" aria-label="Length of the wall in centimetres" value={typed.l??inCm(dist(chain!.from,tip!))} onChange={e=>setTyped({...typed,l:e.currentTarget.value})} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setTyped({});view.surface.current?.focus();}}}/></label>
      <label><span>Angle</span><input inputMode="decimal" aria-label="Direction of the wall in degrees" value={typed.a??String((Math.round(Math.atan2(tip![1]-chain!.from[1],tip![0]-chain!.from[0])*1800/Math.PI)/10+360)%360)} onChange={e=>setTyped({...typed,a:e.currentTarget.value})} onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setTyped({});view.surface.current?.focus();}}}/></label>
      {typed.l!==undefined||typed.a!==undefined?<button type="submit" className="pe-main">Add</button>:large&&<button type="button" onClick={rest}>Stop</button>}
    </form>}
    {tagAt&&editing&&<Retype key={editing.i} at={tagAt} text={editing.text} done={typeOver}/>}
    <North bearing={d.house.site.bearing}/>
    <ZoomButtons view={view} fit={()=>view.fit(floor&&planBounds(floor))}/>
    <footer className="pe-foot"><ScaleBar k={view.view.k}/><p role="status" className={note.bad&&!draft?'bad':undefined}>{status}</p><span>{floor?.name}</span></footer>
  </div>;
}
