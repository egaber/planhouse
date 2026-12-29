import { useState,type ReactNode } from 'react';
import { ArrowLeftRight,ArrowUpDown,Combine,Copy,FlipHorizontal2,Minus,Plus,RotateCcw,RotateCw,Scissors,Trash2 } from 'lucide-react';
import { roomUses,wetUses,type Floor,type Flight,type GlassStyle,type House,type Opening,type Piece,type RoomUse,type Wall,type WallKind } from '../house/model';
import { areaOf,boundsOf,clamp,lengthOf,normalOf } from '../house/geometry';
import { mostStools } from '../kit/kitchenFit';
import { wallName } from './check';
import { cars,carSize,catalog,fixedSize,kinds,mounted,mounts,pieceName } from './catalog';
import {
  addOpening,angleOf,arcOf,changeUse,climbOf,copyAll,drawOpening,editCar,editFlight,editOpening,editPiece,editWall,findOpening,flightWidths,glazedKind,gripsOf,isOpen,mergeWalls,mirrorFlight,movePoint,openingName,openingTypes,placeUnits,
  removeAll,removePoint,renameRoom,reverseFlight,setAngle,setLength,setType,sizeRoom,spanOf,splitWall,swings,takesOpenings,turnAll,turnAngle,typeOf,wallLimits,wallTop,type Picked,
} from './edit';
import { Choice,Length,NumberField,Seg,Switch,TextField } from './fields';
import { squareMetres } from './labels';

/** What the panels need from the editor. */
export interface Desk {
  house:House;
  level:string;
  floor:Floor;
  picks:readonly Picked[];
  /** Take over a new house as one step that can be undone. Steps with the same key that follow quickly become one. */
  commit:(next:House|undefined,note:string,key?:string)=>boolean;
  select:(picks:readonly Picked[])=>void;
  say:(text:string,bad?:boolean)=>void;
  corner:'keep'|'bend';
  setCorner:(c:'keep'|'bend')=>void;
}
export function Section({title,children,note}:{title:ReactNode;children?:ReactNode;note?:ReactNode}){
  return <section className="pe-sec"><h3>{title}</h3>{note&&<p className="pe-note">{note}</p>}{children}</section>;
}
export const Pair=({children}:{children:ReactNode})=><div className="pe-pair">{children}</div>;
export const Row=({children}:{children:ReactNode})=><div className="pe-row">{children}</div>;

/** Copy, turn and delete work the same for everything. */
export const copied=(d:Desk,picks=d.picks)=>{
  const made=copyAll(d.house,d.level,picks,[.4,-.4]);
  if(!made.picks.length){d.say('There is no room for another one.',true);return;}
  if(d.commit(made.house,picks.length>1?`Copied ${picks.length} things`:'Made a copy'))d.select(made.picks);
};
export const removed=(d:Desk,picks=d.picks)=>{
  const rooms=picks.filter(p=>p.kind==='room');
  if(!d.commit(removeAll(d.house,d.level,picks),picks.length>1?`Deleted ${picks.length} things`:'Deleted')){if(rooms.length)d.say('A room goes when its walls go. Delete or move a wall instead.',true);return;}
  d.select([]);
};
function Actions({d,copy=true,children}:{d:Desk;copy?:boolean;children?:ReactNode}){
  return <Row>{children}{copy&&<button type="button" title="Copy (Ctrl+D)" onClick={()=>copied(d)}><Copy/>Copy</button>}<button type="button" className="danger" title="Delete (Del)" onClick={()=>removed(d)}><Trash2/>Delete</button></Row>;
}

export function SelectionPanel({d}:{d:Desk}){
  const [one]=d.picks,{floor:f}=d;
  if(d.picks.length>1)return <ManyPanel d={d}/>;
  switch(one.kind){
    case 'wall':{const w=f.walls.find(q=>q.id===one.id);return w?<WallPanel key={w.id} d={d} w={w}/>:null;}
    case 'opening':{const o=findOpening(f,one.id);return o?<OpeningPanel key={one.id} d={d} w={o.wall} o={o.opening}/>:null;}
    case 'room':{const r=f.rooms.find(q=>q.id===one.id);return r?<RoomPanel key={r.id} d={d} id={r.id}/>:null;}
    case 'flight':{const s=f.flights.find(q=>q.id===one.id);return s?<FlightPanel key={s.id} d={d} s={s}/>:null;}
    case 'piece':{const p=f.pieces.find(q=>q.id===one.id);return p?<PiecePanel key={p.id} d={d} p={p}/>:null;}
    case 'car':return <CarPanel d={d} id={one.id}/>;
  }
}

const wallKinds:readonly {id:WallKind;name:string}[]=[{id:'wall',name:'Wall'},{id:'glass',name:'Glass balustrade'},{id:'parapet',name:'Parapet'},{id:'garden',name:'Garden wall'}];
/** The names of both faces as they lie on the sheet. */
function faceNames(w:Wall):[string,string]{
  const [x,y]=normalOf(w),left=Math.abs(x)>Math.abs(y)?x<0?'Left':'Right':y>0?'Upper':'Lower';
  return [left,{Left:'Right',Right:'Left',Upper:'Lower',Lower:'Upper'}[left]!];
}
function WallPanel({d,w}:{d:Desk;w:Wall}){
  const {house:h,level,floor:f}=d,[keep,setKeep]=useState<'middle'|'left'|'right'>('middle'),[left,right]=faceNames(w),full=w.h===undefined;
  const add=(id:string)=>{
    const type=openingTypes.find(t=>t.id===id)!,o=drawOpening(f,w,type,lengthOf(w)/2);
    if(!o){d.say('There is no room left on this wall.',true);return;}
    if(d.commit(addOpening(h,level,w.id,o).house,`Added a ${type.name.toLowerCase()}`))d.select([{kind:'opening',id:o.id}]);
  };
  return <Section title={wallName(f,w)}>
    <Pair>
      <Length label="Length" value={lengthOf(w)} min={.1} max={60} onChange={v=>d.commit(setLength(h,level,w.id,v),'Changed the length of a wall','length')}/>
      <NumberField label="Direction" value={angleOf(w)} onChange={v=>d.commit(setAngle(h,level,w.id,turnAngle(v)),'Turned a wall','angle')}/>
      <Length label="Thickness" value={w.t} min={wallLimits.t[0]} max={wallLimits.t[1]} onChange={v=>d.commit(editWall(h,level,w.id,{t:v},keep),'Changed the thickness of a wall','t')}/>
      <Length label="Height" value={w.h??f.clear} min={wallLimits.h[0]} max={wallLimits.h[1]} onChange={v=>d.commit(editWall(h,level,w.id,{h:Math.abs(v-f.clear)<.003?null:v}),'Changed the height of a wall','h')}/>
    </Pair>
    <Seg small label="What stays in place when the thickness changes" value={keep} onChange={setKeep} options={[{id:'left',name:`${left} face`,title:'This face stays when the thickness changes'},{id:'middle',name:'Middle',title:'Grow to both sides'},{id:'right',name:`${right} face`,title:'This face stays when the thickness changes'}]}/>
    <Switch label="Reaches up to the ceiling" on={full} disabled={w.kind!=='wall'} onChange={on=>d.commit(editWall(h,level,w.id,{h:on?null:1.1}),on?'Raised a wall to the ceiling':'Lowered a wall')}/>
    <Choice label="Kind" value={w.kind} options={wallKinds} onChange={kind=>{
      if(kind==='glass'&&w.openings.length){d.say('Delete its doors and windows before you make this a balustrade.',true);return;}
      d.commit(editWall(h,level,w.id,{kind,...kind==='glass'?{t:.05,h:1.05}:kind==='parapet'?{h:Math.min(w.h??1,1.1)}:kind==='wall'?{h:null,...w.t<.07?{t:.1}:{}}:{h:w.h??1.8}}),'Changed the kind of a wall');
    }}/>
    {takesOpenings(w)&&<><h4>Add to this wall</h4><Row><button type="button" onClick={()=>add('window')}>Window</button><button type="button" onClick={()=>add('door')}>Door</button><button type="button" onClick={()=>add('opening')}>Opening</button></Row></>}
    <h4>Its corners</h4>
    <Seg small label="What dragging the end of a wall does" value={d.corner} onChange={d.setCorner} options={[{id:'keep',name:'Keep angles',title:'Walls stay parallel to where they were'},{id:'bend',name:'Move freely',title:'The corner moves and its walls turn'}]}/>
    <Actions d={d}><button type="button" title="Cut in two at the middle" onClick={()=>{const made=splitWall(h,level,w.id,lengthOf(w)/2);if(!made)d.say('This wall is too short to cut.',true);else if(d.commit(made.house,'Cut a wall in two'))d.select([{kind:'wall',id:made.id}]);}}><Scissors/>Cut</button></Actions>
  </Section>;
}

function ManyPanel({d}:{d:Desk}){
  const {house:h,level,floor:f,picks}=d,walls=picks.filter(p=>p.kind==='wall').map(p=>f.walls.find(w=>w.id===p.id)).filter(w=>!!w),count=(k:Picked['kind'],one:string,many=`${one}s`)=>{const n=picks.filter(p=>p.kind===k).length;return n?`${n} ${n>1?many:one}`:'';};
  return <Section title={`${picks.length} selected`} note={[count('wall','wall'),count('opening','opening'),count('piece','piece of furniture','pieces of furniture'),count('flight','flight of stairs','flights of stairs'),count('room','area'),count('car','car')].filter(Boolean).join(', ')}>
    {walls.length===picks.length&&<Pair><Length label="Thickness of all" value={walls[0].t} min={wallLimits.t[0]} max={wallLimits.t[1]} onChange={v=>d.commit(walls.reduce((q,w)=>editWall(q,level,w.id,{t:v}),h),'Changed the thickness of walls','t')}/></Pair>}
    {walls.length===2&&picks.length===2&&<button type="button" title="One wall out of two in a line, or a corner where their lines meet" onClick={()=>{
      const made=mergeWalls(h,level,[walls[0].id,walls[1].id]);
      if(!made)d.say('These walls neither lie in one line nor point at the same corner.',true);
      else if(d.commit(made.house,'Joined two walls'))d.select([{kind:'wall',id:made.id}]);
    }}><Combine/>Join these walls</button>}
    <Row><button type="button" onClick={()=>d.commit(turnAll(h,level,picks,90),'Turned','turn')}><RotateCcw/>90°</button><button type="button" onClick={()=>d.commit(turnAll(h,level,picks,-90),'Turned','turn')}><RotateCw/>90°</button></Row>
    <Actions d={d}/>
  </Section>;
}

const glasses:readonly {id:GlassStyle;name:string}[]=[{id:'clear',name:'Clear'},{id:'frosted',name:'Frosted'},{id:'reeded',name:'Reeded'}];
/** The wall seen from the front, to scale. */
function Elevation({f,w,o}:{f:Floor;w:Wall;o:Opening}){
  const top=wallTop(f,w),k=Math.min(66/top,150/o.w),W=o.w*k,H=o.h*k,y=76-(o.sill+o.h)*k,x=120-W/2,door=swings(o.kind);
  return <svg className="pe-elevation" viewBox="0 0 240 88" role="img" aria-label={`Seen from the front: ${Math.round(o.w*100)} by ${Math.round(o.h*100)} cm, ${Math.round(o.sill*100)} cm above the floor`}>
    <rect x="14" y={76-top*k} width="212" height={top*k} className="wall"/><path d="M6 76H234" className="floor"/>
    <rect x={x} y={y} width={W} height={H} className={o.kind==='opening'?'open':glazedKind(o)?`glass ${o.glass??'clear'}`:'leaf'}/>
    {o.kind!=='opening'&&!door&&Array.from({length:Math.max(0,Math.round(o.w/1.35)-1)},(_,i)=><path key={i} d={`M${x+W*(i+1)/Math.round(o.w/1.35)} ${y}v${H}`} className="bar"/>)}
    {o.kind==='double'&&<path d={`M120 ${y}v${H}`} className="bar"/>}{door&&<circle cx={o.hinge==='b'?x+7:o.kind==='double'?115:x+W-7} cy={y+H*.55} r="1.6" className="knob"/>}
  </svg>;
}
function OpeningPanel({d,w,o}:{d:Desk;w:Wall;o:Opening}){
  const {house:h,level,floor:f}=d,top=wallTop(f,w),set=(change:Partial<Opening>,note:string,key?:string)=>d.commit(editOpening(h,level,o.id,change),note,key),name=openingName(o);
  return <Section title={name} note={wallName(f,w)}>
    <Elevation f={f} w={w} o={o}/>
    <Choice label="Kind" value={typeOf(o).id} options={openingTypes} onChange={id=>d.commit(setType(h,level,o.id,openingTypes.find(t=>t.id===id)!),'Changed the kind of an opening')}/>
    <Pair>
      <Length label="Width" value={o.w} min={.3} max={lengthOf(w)} onChange={v=>set({w:v},'Changed the width of an opening','w')}/>
      <Length label="Height" value={o.h} min={.2} max={top-o.sill} onChange={v=>set({h:v},'Changed the height of an opening','h')}/>
      <Length label="From the floor" value={o.sill} min={0} max={top-.2} disabled={swings(o.kind)||o.kind==='opening'} onChange={v=>set({sill:v,h:clamp(o.sill+o.h-v,.2,top-v)},'Changed the sill of a window','sill')}/>
      <Length label="From the ceiling" value={top-o.sill-o.h} min={0} max={top-o.sill-.2} onChange={v=>set({h:top-v-o.sill},'Changed the head of an opening','head')}/>
      <Length label="From the wall’s start" value={o.at} min={0} max={lengthOf(w)-o.w} onChange={v=>set({at:v},'Moved an opening','at')}/>
      <Length label="To its end" value={lengthOf(w)-o.at-o.w} min={0} max={lengthOf(w)-o.w} onChange={v=>set({at:lengthOf(w)-o.w-v},'Moved an opening','at')}/>
    </Pair>
    {(swings(o.kind)||o.kind==='sliding')&&<Row>
      {o.kind!=='double'&&<button type="button" onClick={()=>set({hinge:o.hinge==='b'?'a':'b'},o.kind==='sliding'?'Changed the moving pane':'Changed the hinges')}><FlipHorizontal2/>{o.kind==='sliding'?'Other pane':'Hinges'}</button>}
      {o.kind!=='sliding'&&<button type="button" onClick={()=>set({side:o.side===-1?1:-1},'Changed the side a door opens to')}><ArrowUpDown/>Opens other way</button>}
    </Row>}
    {glazedKind(o)&&<Seg small label="Glass" value={o.glass??'clear'} options={glasses} onChange={glass=>set({glass},'Changed the glass')}/>}
    {o.kind==='entrance'&&<Pair><Length label="Bolted half leaf" value={(o.leaf?.half??0)/100} min={0} max={Math.max(0,Math.min(.7,o.w-.6))} onChange={v=>set({leaf:{style:'paneled',color:'charred',...o.leaf,half:v<.15?0:Math.round(v*100)}},'Changed the half leaf')}/></Pair>}
    <Actions d={d}/>
  </Section>;
}

const uses=(Object.keys(roomUses) as RoomUse[]).map(id=>({id,name:roomUses[id]}));
function RoomPanel({d,id}:{d:Desk;id:string}){
  const {house:h,level,floor:f}=d,r=f.rooms.find(q=>q.id===id)!,s=spanOf(r.poly),open=isOpen(f,r);
  return <Section title={open?'Area':'Room'} note={open?'This area has no walls around it. Drag its corners and sides.':undefined}>
    <TextField label="Name" value={r.name} placeholder={roomUses[r.use]} onChange={v=>d.commit(renameRoom(h,level,id,v),`Named a room ${v.trim()||roomUses[r.use]}`)}/>
    <Choice label="Used as" value={r.use} options={uses} onChange={use=>d.commit(changeUse(h,level,id,use),`The room is now used as: ${roomUses[use].toLowerCase()}`)}/>
    <div className="pe-big"><b>{squareMetres(areaOf(r.poly))}</b><span>{wetUses.includes(r.use)?'tiled floor':r.use==='void'?'no floor':'clear floor'}</span></div>
    {s.square?<Pair>
      <Length label="Width" value={s.w} min={.3} max={60} onChange={v=>d.commit(sizeRoom(h,level,id,0,v),'Changed the width of a room','w')}/>
      <Length label="Depth" value={s.d} min={.3} max={60} onChange={v=>d.commit(sizeRoom(h,level,id,1,v),'Changed the depth of a room','d')}/>
    </Pair>:<p className="pe-note">At most {(s.w).toFixed(2)} × {(s.d).toFixed(2)} m. Move its walls to change the shape.</p>}
    {s.square&&!open&&<p className="pe-note">The right and the upper wall move. To move another one, select it and type its distance.</p>}
    {open&&<Actions d={d} copy={false}/>}
  </Section>;
}

function FlightPanel({d,s}:{d:Desk;s:Flight}){
  const {house:h,level,floor:f}=d,c=climbOf(s,f.rise),up=h.floors[h.floors.indexOf(f)+1],turns=!arcOf(s.path)&&s.path.length>2;
  return <Section title="Stairs" note={up?`Up to ${up.name}`:'There is no level above yet.'}>
    <div className="pe-climb" data-feel={c.feel}><div><b>{c.risers}</b><span>risers</span></div><div><b>{(c.riser*100).toFixed(1)}</b><span>cm high</span></div><div><b>{Math.round(c.going*100)}</b><span>cm deep</span></div>
      <p>{c.feel==='comfortable'?'Comfortable to walk.':c.feel==='steep'?'Steep. A longer flight has deeper treads.':'Very flat. It could be shorter.'}</p></div>
    <Pair>
      <Length label="Width" value={s.w} min={flightWidths[0]} max={flightWidths[1]} onChange={v=>d.commit(editFlight(h,level,s.id,{w:v}),'Changed the width of the stairs','w')}/>
      <Length label="Floor to floor" value={f.rise} disabled onChange={()=>{}}/>
      <Length label="Foot across" value={s.path[0][0]} onChange={v=>d.commit(editFlight(h,level,s.id,{path:s.path.map(([x,y])=>[x+v-s.path[0][0],y])}),'Moved the stairs','x')}/>
      <Length label="Foot up the sheet" value={s.path[0][1]} onChange={v=>d.commit(editFlight(h,level,s.id,{path:s.path.map(([x,y])=>[x,y+v-s.path[0][1]])}),'Moved the stairs','y')}/>
    </Pair>
    <h4>{arcOf(s.path)?'Middle and head':'Corners and head'}</h4>
    {gripsOf(s).slice(1).map(i=><div className="pe-point" key={i}>
      <Length label="Across" value={s.path[i][0]} onChange={v=>d.commit(movePoint(h,level,s.id,i,[v,s.path[i][1]]),'Moved a point of the stairs',`x${i}`)}/>
      <Length label="Up the sheet" value={s.path[i][1]} onChange={v=>d.commit(movePoint(h,level,s.id,i,[s.path[i][0],v]),'Moved a point of the stairs',`y${i}`)}/>
      {!arcOf(s.path)&&s.path.length>2&&<button type="button" className="pe-icon" aria-label={`Take out point ${i+1} of the stairs`} title="Take out this point" onClick={()=>d.commit(removePoint(h,level,s.id,i),'Took out a point of the stairs')}><Minus/></button>}
    </div>)}
    {turns&&<Switch label="Steps in the turn instead of a landing" on={!!s.winders} onChange={on=>d.commit(editFlight(h,level,s.id,{winders:on}),on?'Steps in the turn':'A landing in the turn')}/>}
    <h4>Open side, seen on the way up</h4>
    <Seg small label="Open side" value={s.rail} onChange={rail=>d.commit(editFlight(h,level,s.id,{rail}),'Changed the railing')} options={[{id:1 as const,name:'Left'},{id:0 as const,name:'Neither'},{id:-1 as const,name:'Right'}]}/>
    <Row><button type="button" title="Climb from the other end" onClick={()=>d.commit(reverseFlight(h,level,s.id),'Turned the stairs round')}><ArrowLeftRight/>Reverse</button>
      {s.path.length>2&&<button type="button" title="Turn to the other side" onClick={()=>d.commit(mirrorFlight(h,level,s.id),'Mirrored the stairs')}><FlipHorizontal2/>Mirror</button>}
      <button type="button" onClick={()=>d.commit(turnAll(h,level,d.picks,-90),'Turned the stairs','turn')}><RotateCw/>90°</button></Row>
    <p className="pe-note">{arcOf(s.path)?'Drag the ends on the plan, or the middle to change the curve.':'Drag the points on the plan. Small round handles add another point.'}</p>
    <Actions d={d}/>
  </Section>;
}

type PartKind=NonNullable<Piece['parts']>[number]['k'];
const partNames:Record<PartKind,string>={sink:'Sink',hob:'Hob',fridge:'Fridge',oven:'Oven',pantry:'Pantry',coffee:'Coffee bar'};
/** Appliances of a kitchen run, from its left end as seen from the front. */
function Parts({d,p}:{d:Desk;p:Piece}){
  const parts=p.parts??[],set=(next:NonNullable<Piece['parts']>,note:string,held?:number,key?:string)=>{
    const made=placeUnits(d.house,d.level,p.id,next,held);
    if(made)d.commit(made,note,key);else d.say('This run is too short for that.',true);
  };
  return <><h4>In this run, from its left end</h4>
    {parts.map((q,i)=><div className="pe-part" key={i}><Length label={partNames[q.k]} value={q.at} min={0} max={p.w} onChange={v=>set(parts.map((r,j)=>j===i?{...r,at:v}:r),'Moved an appliance',i,`part${i}`)}/>
      <button type="button" className="pe-icon" aria-label={`Take out the ${partNames[q.k].toLowerCase()}`} onClick={()=>set(parts.filter((_,j)=>j!==i),`Took out the ${partNames[q.k].toLowerCase()}`)}><Minus/></button></div>)}
    <div className="pe-chips">{(Object.keys(partNames) as PartKind[]).filter(k=>!parts.some(q=>q.k===k)).map(k=><button key={k} type="button" onClick={()=>{
      // Into the widest gap.
      const stops=[0,...parts.map(q=>q.at).sort((a,b)=>a-b),p.w],gaps=stops.slice(1).map((v,i)=>({at:(v+stops[i])/2,w:v-stops[i]})).sort((a,b)=>b.w-a.w);
      set([...parts,{k,at:gaps[0].at}],`Added ${k==='oven'?'an':'a'} ${partNames[k].toLowerCase()}`);
    }}><Plus/>{partNames[k]}</button>)}</div></>;
}
function PiecePanel({d,p}:{d:Desk;p:Piece}){
  const {house:h,level,floor:f}=d,set=(change:Partial<Piece>,note:string,key?:string)=>d.commit(editPiece(h,level,p.id,change),note,key),name=pieceName(p),kind=kinds[p.k],models=catalog.filter(c=>c.piece.k===p.k),fixed=fixedSize(p.k),range=mounts[p.k];
  const model=models.find(m=>m.piece.style===p.style&&m.piece.fit===p.fit&&Math.abs(m.piece.w-p.w)<.5)??models.find(m=>m.piece.style===p.style)??models[0],room=f.rooms.find(r=>{const b=boundsOf(r.poly);return p.x>b.x&&p.x<b.X&&p.y>b.y&&p.y<b.Y;});
  return <Section title={name}>
    {models.length>1&&<Choice label="Model" value={model.id} options={models} onChange={id=>{const {w,d:deep,style,fit,parts,seats}=models.find(m=>m.id===id)!.piece;set({w,d:deep,style,fit,parts,seats},'Changed the model');}}/>}
    <Pair>
      <Length label="Width" value={p.w} min={kind.w[0]} max={kind.w[1]} disabled={fixed} onChange={v=>set({w:v},`Changed the size of a ${name.toLowerCase()}`,'w')}/>
      <Length label="Depth" value={p.d} min={kind.d[0]} max={kind.d[1]} disabled={fixed} onChange={v=>set({d:v},`Changed the size of a ${name.toLowerCase()}`,'d')}/>
      <Length label="Across the sheet" value={p.x} onChange={v=>set({x:v},'Moved','x')}/>
      <Length label="Up the sheet" value={p.y} onChange={v=>set({y:v},'Moved','y')}/>
      {!mounted(p.k)&&<NumberField label="Angle" value={p.a} onChange={v=>set({a:v},'Turned','a')}/>}
      {range&&<Length label={range.label} value={(p.mount??range.min)/100} min={range.min/100} max={range.max/100} onChange={v=>set({mount:Math.round(v*100)},`Changed the ${range.label.toLowerCase()}`,'mount')}/>}
    </Pair>
    {p.k==='dining'&&<Seg small label="Places" value={p.seats??0} onChange={v=>set({seats:v?v as 4|6|8:undefined},'Changed the places at the table')} options={[{id:0,name:'As fits'},{id:4,name:'4'},{id:6,name:'6'},...Math.abs(p.w-p.d)<.06?[]:[{id:8,name:'8'}]]}/>}
    {p.k==='island'&&<Pair><NumberField label="Stools" unit="" value={Math.min(p.stools??6,mostStools(p))} min={0} max={mostStools(p)} onChange={v=>set({stools:Math.round(v)},'Changed the stools','stools')}/></Pair>}
    {p.k==='kitchen'&&(p.fit==='run'||!p.fit)&&<Parts d={d} p={p}/>}
    {p.k==='gypsum'&&room&&<button type="button" onClick={()=>{const b=boundsOf(room.poly);set({x:(b.x+b.X)/2,y:(b.y+b.Y)/2,w:b.X-b.x,d:b.Y-b.y},'Covered the room');}}>Cover the whole {room.name.toLowerCase()}</button>}
    {!mounted(p.k)&&<Row><button type="button" aria-label="Turn left by 15 degrees" onClick={()=>set({a:p.a+15},'Turned','a')}><RotateCcw/>15°</button><button type="button" aria-label="Turn right by 15 degrees" onClick={()=>set({a:p.a-15},'Turned','a')}><RotateCw/>15°</button><button type="button" aria-label="Turn right by 90 degrees" onClick={()=>set({a:p.a-90},'Turned','a')}><RotateCw/>90°</button></Row>}
    <Actions d={d}/>
  </Section>;
}
function CarPanel({d,id}:{d:Desk;id:string}){
  const c=d.house.site.cars.find(q=>q.id===id);
  if(!c)return null;
  const set=(change:Partial<typeof c>,note:string,key?:string)=>d.commit(editCar(d.house,id,change),note,key),size=carSize(c.model);
  return <Section title="Car" note={`${Math.round(size.w*100)} × ${Math.round(size.d*100)} cm`}>
    <Choice label="Model" value={c.model} options={cars.some(q=>q.id===c.model)?cars:[...cars,{id:c.model,name:size.name}]} onChange={model=>set({model},'Changed the car')}/>
    <Pair><Length label="Across the sheet" value={c.x} onChange={x=>set({x},'Moved the car','x')}/><Length label="Up the sheet" value={c.y} onChange={y=>set({y},'Moved the car','y')}/><NumberField label="Angle" value={c.a} onChange={a=>set({a},'Turned the car','a')}/></Pair>
    <Actions d={d}/>
  </Section>;
}
