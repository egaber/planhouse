import { useState,type ReactNode } from 'react';
import { ArrowDownToLine,ArrowUpToLine,CircleCheck,FolderOpen,Home,Info,RotateCcw,RotateCw,Ruler,Save,Search,Trash2,TriangleAlert } from 'lucide-react';
import { elevations,type Pt } from '../house/model';
import { dist,mid } from '../house/geometry';
import { floorArea } from '../house/rooms';
import { cars,catalog,groups,pieceName,type Product } from './catalog';
import { thingsOn,type Problem } from './check';
import { addLevel,bringBack,calibrate,deleteLevel,heights,renameLevel,setGround,setHeights,sheetCorners,turnSheet,type Calibration,type Lost,type Picked,type Underlay } from './edit';
import { Length,NumberField,Switch,TextField } from './fields';
import { inkFor } from './ink';
import { squareMetres } from './labels';
import { Pair,Row,Section,type Desk } from './panels';
import { CarMark,PieceMark } from './PieceMark';
import { advice,byTouch } from './useView';

/** What the panel shows while nothing is selected: the level as a whole, and what is wrong with it. */
export function FloorPanel({d,problems,lost,show}:{d:Desk;problems:readonly Problem[];lost:readonly Lost[];show:(p:Pick<Problem,'pick'|'at'>)=>void}){
  const {floor:f}=d,touch=byTouch(),things=thingsOn(f),keyOf=(p:Picked)=>`${p.kind} ${p.id}`;
  return <>
    <Section title={f.name}>
      {f.rooms.length>0&&<div className="pe-big"><b>{squareMetres(floorArea(f))}</b><span>clear floor in {f.rooms.length} {f.rooms.length===1?'room':'rooms'}</span></div>}
      {problems.length?<ul className="pe-problems">{problems.map((p,i)=><li key={i} data-grave={p.grave||undefined}><button type="button" disabled={!p.at&&!p.pick} onClick={()=>show(p)}>{p.grave?<TriangleAlert/>:<Info/>}<span>{p.text}</span></button></li>)}</ul>:<p className="pe-good"><CircleCheck/>Everything on this level fits together.</p>}
      {things.length>0&&<label className="pe-field"><span>Find on this level</span><span><select value="" onChange={e=>{const hit=things.flatMap(g=>g.list).find(q=>keyOf(q.pick)===e.currentTarget.value);if(hit)show(hit);}}><option value="" disabled>Choose…</option>
        {things.map(g=><optgroup key={g.group} label={g.group}>{g.list.map(q=><option key={keyOf(q.pick)} value={keyOf(q.pick)}>{q.name}</option>)}</optgroup>)}</select></span></label>}
      {lost.length>0&&<label className="pe-field"><span>Deleted since you opened the editor</span><span><select value="" onChange={e=>{
        const hit=lost.find(q=>q.piece.id===e.currentTarget.value);
        if(hit&&d.commit(bringBack(d.house,d.level,hit),`Brought back: ${pieceName(hit.piece).toLowerCase()}`))show({pick:{kind:'piece',id:hit.piece.id},at:[hit.piece.x,hit.piece.y]});
      }}><option value="" disabled>Bring back…</option>{lost.map(q=><option key={q.piece.id} value={q.piece.id}>{pieceName(q.piece)}</option>)}</select></span></label>}
    </Section>
    <Section title="How it works">
      <ul className="pe-help">
        <li><b>{touch?'Tap':'Click'}</b> anything to change it. <b>Drag</b> to move it; the walls that touch it follow.</li>
        <li><b>Numbers</b> on the plan can be typed over. A plain number is in centimetres; 4.2 m works too.</li>
        {touch?<li><b>Two fingers</b> move and zoom the sheet. <b>Select several</b> adds with every tap, or draws a frame.</li>:<>
          <li><b>Shift</b> selects several things, or draws a frame around them. <b>Alt</b> moves without snapping.</li>
          <li><b>Arrow keys</b> nudge, <b>R</b> turns, <b>Ctrl+D</b> copies, <b>Del</b> deletes, <b>Ctrl+Z</b> takes back.</li></>}
      </ul>
    </Section>
  </>;
}

export function LevelsPanel({d,go}:{d:Desk;go:(id:string)=>void}){
  const {house:h}=d,z=elevations(h),[asking,setAsking]=useState<string|null>(null);
  const add=(below:boolean,copy:boolean)=>{const made=addLevel(h,{below,copy});if(d.commit(made.house,below?'Added a level below':'Added a level'))go(made.id);};
  return <Section title="Levels" note="From the top down. The ground floor is the one with the entrance, at ±0.00.">
    <ol className="pe-floors">{[...h.floors].reverse().map(f=>{
      const i=h.floors.indexOf(f),ground=i===h.ground;
      return <li key={f.id} aria-current={f.id===d.level||undefined}>
        <header><button type="button" className="tag" title={`Go to ${f.name}`} onClick={()=>go(f.id)}>{f.tag}</button><TextField label="Name" value={f.name} onChange={v=>d.commit(renameLevel(h,f.id,v),'Renamed a level')}/><output>{z[i]>0?'+':z[i]<0?'−':'±'}{Math.abs(z[i]).toFixed(2)}</output></header>
        <Pair>
          <Length label="Floor to floor" value={f.rise} min={heights.rise[0]} max={heights.rise[1]} onChange={v=>d.commit(setHeights(h,f.id,{rise:v}),'Changed the height of a level','rise')}/>
          <Length label="Clear height" value={f.clear} min={heights.clear[0]} max={heights.clear[1]} onChange={v=>d.commit(setHeights(h,f.id,{clear:v}),'Changed the clear height','clear')}/>
        </Pair>
        {asking===f.id?<div className="pe-ask" role="alertdialog" aria-label={`Delete ${f.name}?`}><p>Delete {f.name} with everything on it{f.walls.length||f.pieces.length?`: ${[[f.walls.length,'wall','walls'],[f.pieces.length,'piece of furniture','pieces of furniture']].filter(([n])=>n).map(([n,one,many])=>`${n} ${n===1?one:many}`).join(' and ')}`:''}?</p><Row>
          <button type="button" autoFocus onClick={()=>setAsking(null)}>Keep it</button>
          <button type="button" className="danger" onClick={()=>{setAsking(null);const next=deleteLevel(h,f.id);if(d.commit(next,`Deleted ${f.name}`))go(next.floors[Math.min(i,next.floors.length-1)].id);}}><Trash2/>Delete</button></Row></div>:
        <Row><button type="button" aria-pressed={ground} disabled={ground} onClick={()=>{const next=setGround(h,f.id);if(d.commit(next,`Made ${f.name} the ground floor`))go(next.floors[h.floors.findIndex(q=>q.id===d.level)].id);}}><Home/>{ground?'Ground floor':'Make ground floor'}</button>
          <button type="button" className="danger" aria-label={`Delete ${f.name}`} title={h.floors.length<2?'A house needs at least one level':`Delete ${f.name}`} disabled={h.floors.length<2} onClick={()=>setAsking(f.id)}><Trash2/></button></Row>}
      </li>;
    })}</ol>
    <h4><ArrowUpToLine/>Add a level on top</h4>
    <Row><button type="button" onClick={()=>add(false,true)}>With the walls below</button><button type="button" onClick={()=>add(false,false)}>Empty</button></Row>
    <h4><ArrowDownToLine/>Add a basement</h4>
    <Row><button type="button" onClick={()=>add(true,true)}>With the walls above</button><button type="button" onClick={()=>add(true,false)}>Empty</button></Row>
  </Section>;
}

export interface Version {id:string;name:string;at:number;/** Kept by the app and not by the owner. */auto?:boolean}
export function VersionsPanel({versions,changed,save,open,remove}:{versions:readonly Version[];changed:boolean;save:(name:string)=>void;open:(id:string)=>void;remove:(id:string)=>void}){
  const [name,setName]=useState(''),[asking,setAsking]=useState<string|null>(null),own=versions.filter(v=>!v.auto),auto=versions.filter(v=>v.auto),next=`Version ${own.length+1}`;
  const list=(all:readonly Version[])=><ol className="pe-versions">{[...all].sort((a,b)=>b.at-a.at).map(v=><li key={v.id}>
    <span><b>{v.name}</b><small>{new Date(v.at).toLocaleString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}</small></span>
    {asking===v.id?<><button type="button" autoFocus onClick={()=>setAsking(null)}>Keep</button><button type="button" className="danger" onClick={()=>{setAsking(null);remove(v.id);}}>Delete</button></>:
      <><button type="button" onClick={()=>open(v.id)}><FolderOpen/>Open</button><button type="button" className="pe-icon" aria-label={`Delete ${v.name}`} title="Delete" onClick={()=>setAsking(v.id)}><Trash2/></button></>}
  </li>)}</ol>;
  return <Section title="Versions" note={changed?'There are changes since the last version you saved or opened.':'Nothing has changed since the last version.'}>
    <form className="pe-save" onSubmit={e=>{e.preventDefault();save(name.trim()||next);setName('');}}><input type="text" aria-label="Name of the version" placeholder={next} maxLength={60} value={name} onChange={e=>setName(e.currentTarget.value)}/><button type="submit" className="pe-main"><Save/>Save</button></form>
    {own.length?list(own):<p className="pe-note">Save a version before you try something out. You can always come back to it.</p>}
    {auto.length>0&&<details className="pe-auto"><summary>Kept automatically ({auto.length})</summary>{list(auto)}</details>}
    {versions.length>0&&<p className="pe-note">Opening a version can be taken back with Undo.</p>}
  </Section>;
}

/** The scale and place of the original drawing. */
export function SheetPanel({d,line,setLine,strength,setStrength,mode,setMode,missing}:{d:Desk;line:readonly Pt[];setLine:(p:Pt[])=>void;strength:number;setStrength:(v:number)=>void;mode:'measure'|'move';setMode:(m:'measure'|'move')=>void;missing?:string}){
  const sheet=d.floor.sheet as Underlay|undefined,[way,setWay]=useState<Calibration>({geometry:true,all:false}),[real,setReal]=useState<number|null>(null);
  if(!sheet)return <Section title="Original drawing" note="This level was not read from a drawing. There is nothing to put underneath."/>;
  const found=line.length===2?dist(line[0],line[1]):0,[low,,high]=sheetCorners(sheet);
  const turn=(deg:number)=>d.commit(turnSheet(d.house,d.level,deg,mid(low,high)),'Turned the original drawing','turn-sheet');
  return <Section title="Original drawing" note={missing}>
    <label className="pe-range"><span>Strength</span><input type="range" min={0} max={100} value={strength} onChange={e=>setStrength(e.currentTarget.valueAsNumber)}/><output>{strength}%</output></label>
    <Row><button type="button" aria-pressed={mode==='measure'} onClick={()=>setMode('measure')}><Ruler/>Set the scale</button><button type="button" aria-pressed={mode==='move'} onClick={()=>setMode('move')}>Move &amp; turn</button></Row>
    {mode==='measure'?<div className="pe-steps">
      <p data-done={line.length>0||undefined}><b>1</b>{advice('Click one end of a dimension on the drawing.')}</p><p data-done={line.length>1||undefined}><b>2</b>{advice('Click its other end.')}</p>
      <p><b>3</b>Type how long it really is.</p>
      <Length key={line.map(p=>p.join()).join()} label="Real distance" value={real??found} min={.05} max={200} disabled={!found} autoFocus={!!found} onChange={setReal}/>
      <Switch label="Scale the plan with it" on={way.geometry} onChange={geometry=>setWay({...way,geometry})}/>
      {d.house.floors.length>1&&<Switch label="Do the same on every level" on={way.all} onChange={all=>setWay({...way,all})}/>}
      <Row><button type="button" className="pe-main" disabled={!found||!real||Math.abs(real-found)<.0005} onClick={()=>{if(d.commit(calibrate(d.house,d.level,line[0],line[1],real!,way),`Set the scale: ${real!.toFixed(2)} m`)){setLine([]);setReal(null);}}}>Set the scale</button>{line.length>0&&<button type="button" onClick={()=>{setLine([]);setReal(null);}}>Start again</button>}</Row>
    </div>:<>
      <p className="pe-note">Drag the drawing until it lies under the walls. The plan stays where it is.</p>
      <Pair><NumberField label="Turned by" value={sheet.a??0} onChange={v=>turn(v-(sheet.a??0))}/><span/></Pair>
      <Row><button type="button" onClick={()=>turn(.5)}><RotateCcw/>½°</button><button type="button" onClick={()=>turn(-.5)}><RotateCw/>½°</button><button type="button" onClick={()=>turn(90)}><RotateCcw/>90°</button></Row>
    </>}
    <p className="pe-note">One pixel is {(sheet.scale*1000).toFixed(1)} mm, so 1 m takes {Math.round(1/sheet.scale)} pixels.</p>
  </Section>;
}

export type Goods=Product|{id:string;car:string;name:string};
const plain=inkFor('paper');
export function CatalogPanel({chosen,choose,ground}:{chosen?:Goods;choose:(p:Goods|undefined)=>void;ground:boolean}){
  const [find,setFind]=useState(''),words=find.trim().toLowerCase().split(/\s+/),fits=(name:string,group='')=>words.every(w=>`${name} ${group}`.toLowerCase().includes(w));
  const tile=(g:Goods,w:number,h:number,mark:ReactNode)=><button key={g.id} type="button" aria-pressed={chosen?.id===g.id} onClick={()=>choose(chosen?.id===g.id?undefined:g)}>
    <svg viewBox={`${-w/2-.08} ${-h/2-.08} ${w+.16} ${h+.16}`} aria-hidden="true"><g transform="scale(1 -1)">{mark}</g></svg><span>{g.name}</span></button>;
  const lots=groups.map(group=>({group,list:catalog.filter(c=>c.group===group&&fits(c.name,group))})).filter(g=>g.list.length);
  return <div className="pe-catalog">
    <label className="pe-find"><Search/><input type="search" aria-label="Find furniture" placeholder="Find furniture and fixtures" value={find} onChange={e=>setFind(e.currentTarget.value)}/></label>
    {lots.map(({group,list})=><section key={group}><h3>{group}</h3><div>{list.map(p=>{
      const {w,d,k}=p.piece,seat=k==='dining'?.36:k==='desk'?.3:k==='island'?.12:0;
      return tile(p,Math.max(w+2*seat,.34),Math.max(k==='cinema'?1.3:d+2*seat,.3),<PieceMark piece={{...p.piece,id:'',x:0,y:0,a:0}} ink={plain}/>);
    })}</div></section>)}
    {ground&&cars.some(c=>fits(c.name,'cars'))&&<section><h3>Cars</h3><div>{cars.filter(c=>fits(c.name,'cars')).map(c=>tile({id:c.id,car:c.id,name:c.name},c.d,c.w+.3,<g transform="rotate(-90)"><CarMark car={{id:'',model:c.id,x:0,y:0,a:0}} ink={plain}/></g>))}</div></section>}
    {!lots.length&&<p className="pe-note">Nothing is called “{find}”.</p>}
  </div>;
}
export const isCar=(g:Goods):g is {id:string;car:string;name:string}=>'car' in g;
