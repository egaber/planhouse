import { useEffect,useLayoutEffect,useMemo,useRef,useState } from 'react';
import { ArrowDown,ArrowLeft,ArrowRight,ArrowUp,Copy,Focus,Footprints,Layers3,RotateCcw,RotateCw,Trash2,TriangleAlert } from 'lucide-react';
import type { Floor,Piece,PieceEdit,Pt } from '../../house/model';
import { clamp,dist,inside,rotate } from '../../house/geometry';
import { layoutOf,placed,type Placed } from '../../house/nav';
import { roomAt } from '../../house/rooms';
import { flat } from '../../plan/catalog';
import { planBounds } from '../../plan/floors';
import { addPiece,removePieces,turnAngle } from '../../plan/pieces';
import type { Guide } from '../../plan/snap';
import { NumberField,Slider } from '../controls';
import { roomOf } from '../find';
import { awayFrom,levelOf,visitPiece } from './camera';
import { arranged,byRoom,copyLayout,editOf,editTo,largest,layoutName,least,namesOf,resetLayout,showLayout,slotFor,untouched,withEdit } from './layouts';
import { Catalogue,PieceList,type ListActions } from './lists';
import { Choice,cm,sizeOf,Status,ZoomTools,type DeskProps } from './parts';
import { drawPieces,handleOf,PieceMarks,type Knob,type PieceScene } from './pieceMarks';
import { furnished,placeFor,settle,snapTurn } from './place';
import { PlanStage } from './PlanStage';
import { clashesOf,cornersOf,gapsAround,low,partsOf,pieceUnder,sentence,spaceOf,type Around } from './space';
import { useModel,type ModelHold } from './useModel';

interface Target {kind:'piece'|'turn';id:string}
/** Where a piece would stand if it were let go now. */
interface Draft {id:string;edit:PieceEdit;guides:readonly Guide[]}
interface Drag {kind:Target['kind'];home:Piece;was:Placed;old:PieceEdit;from:Pt;last:Pt;free:boolean;around:Floor;/** An angle given by hand: walls no longer turn the piece. */a?:number}

const arrows:Record<string,Pt>={ArrowUp:[0,1],ArrowDown:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0]};
const pad=[['forward',ArrowUp,'ArrowUp'],['to the left',ArrowLeft,'ArrowLeft'],['to the right',ArrowRight,'ArrowRight'],['back',ArrowDown,'ArrowDown']] as const;
const none:readonly Guide[]=[],tenth=(v:number)=>Math.round(v*10)/10;
const lockedText='The original stays as it is. Choose layout A or B to change it.',beginText='Layout A begins with this change. The original stays as it is.';
/** The piece one is most likely to move first: the sofa, or the largest one in the room at hand. */
function firstOf(floor:Floor,pieces:readonly Placed[],roomId:string|null){
  const room=floor.rooms.find(r=>r.id===roomId),standing=pieces.filter(p=>!p.gone&&!flat(p.k)),here=standing.filter(p=>room&&inside(room.poly,p.x,p.y)),list=here.length?here:standing;
  return (list.find(p=>p.k==='sofa')??[...list].sort((a,b)=>b.w*b.d-a.w*a.d)[0])?.id;
}
const outlineOf=(p:Placed)=>partsOf(p).flatMap(cornersOf);

/** Move, turn, resize, delete and add furniture, and compare layouts of it. */
export function FurnitureDesk({house,floor,index,tour,state,eye,three,frame,show,change,note,say,tabs,control}:DeskProps){
  const book=house.layouts,walking=three&&state.mode==='walk',locked=!slotFor(book),space=spaceOf(house,index);
  const pieces=useMemo(()=>arranged(floor.pieces,book),[floor.pieces,book]),names=useMemo(()=>namesOf(floor.pieces),[floor.pieces]);
  const around=useMemo(():Around=>({stools:house.design.stools,outside:index===house.ground?tour.model.site.outside:undefined}),[house,index,tour]);
  const [id,setId]=useState(()=>firstOf(floor,pieces,state.mode==='walk'?state.roomId:null)),[draft,setDraft]=useState<Draft|null>(null),[hovered,setHovered]=useState<string>();
  const [adding,setAdding]=useState(false),[step,setStep]=useState(5);
  const drag=useRef<Drag|null>(null),latest=useRef<Draft|null>(null),knob=useRef<Knob>(undefined);

  const home=floor.pieces.find(p=>p.id===id),now=home&&editOf(book,home.id),edit=draft&&draft.id===id?draft.edit:now,piece=useMemo(()=>home&&edit&&placed(home,edit),[home,edit]);
  const name=home?names.get(home.id)!:'',room=piece&&roomAt(floor,piece.x,piece.y),scale=piece?.scale??1;
  const clashes=useMemo(()=>piece?clashesOf(space,pieces,piece,around):[],[space,pieces,piece,around]),gaps=useMemo(()=>piece&&!piece.gone?gapsAround(space,pieces,piece):[],[space,pieces,piece]);
  const lots=useMemo(()=>byRoom(floor.rooms,pieces),[floor.rooms,pieces]),added=useMemo(()=>pieces.filter(p=>p.added),[pieces]);
  const troubled=useMemo(()=>new Set(pieces.filter(p=>clashesOf(space,pieces,p,around).length).map(p=>p.id)),[space,pieces,around]);
  const changed=useMemo(()=>new Set(floor.pieces.filter(p=>!untouched(editOf(book,p.id))).map(p=>p.id)),[floor.pieces,book]);
  /** What the drawing shows by itself. The piece that is being dragged is drawn on top of it. */
  const drawn=useMemo(()=>draft?pieces.map(p=>p.id===draft.id?{...p,gone:true}:p):pieces.filter(p=>!p.gone),[pieces,draft?.id]);
  const scene:PieceScene={space,pieces,piece,clashes,gaps,guides:draft?.guides??none,over:draft||hovered===id?undefined:pieces.find(p=>p.id===hovered&&!p.gone),was:draft?drag.current?.was:undefined,loose:!locked};

  // ---- Changes -----------------------------------------------------------------------------
  function put(which:string,next:PieceEdit,what:string,gesture?:string){
    if(locked){say(lockedText,true);return false;}
    const begins=book.active==='original',done=change(h=>withEdit(h,which,next),`${names.get(which)} ${what}`,gesture&&`${gesture}/${which}`);
    if(done&&begins)say(beginText);
    return done;
  }
  function nudge(key:string,far:number){
    if(!home||!now||now.gone||drag.current)return;
    const [x,y]=rotate(arrows[key],three?awayFrom(tour):0);
    put(home.id,{...now,dx:tenth(now.dx+Math.round(x)*far),dy:tenth(now.dy+Math.round(y)*far)},'moved','move');
  }
  function turn(by:number){
    const g=drag.current;
    if(g?.kind==='piece'){g.a=turnAngle((g.a??placed(g.home,latest.current?.edit??g.old).a)+by);follow();}
    else if(!g&&home&&now&&!now.gone)put(home.id,{...now,turn:turnAngle(now.turn+by)},'turned','turn');
  }
  const remove=()=>{if(home&&now&&!drag.current)put(home.id,{...now,gone:true},'deleted');};
  function choose(next:string){
    const p=pieces.find(q=>q.id===next);
    setId(next);say('');
    if(p&&walking)visitPiece(tour,floor,p);else if(p)show(outlineOf(p));
  }
  const act=useRef<ListActions>(null!);
  useLayoutEffect(()=>{act.current={
    choose,
    enter(lot){
      const stop=walking&&lot.room&&tour.stops[index]?.find(s=>roomOf(s)===lot.room!.id);
      if(stop)tour.visit(stop.id);else show(lot.room?.poly??lot.list.flatMap(outlineOf));
    },
    restore(which){setId(which);put(which,{...editOf(book,which),gone:undefined},'restored');},
    add(item,into){
      const q=placeFor(space,pieces,into,item.piece,undefined,around),given=low(item.name);
      let made='';
      change(h=>{const m=addPiece(h,floor.id,{...item.piece,x:q.x,y:q.y,a:q.a,added:true});made=m.id;return m.house;},`${item.name} added`);
      setId(made);
      if(!walking)show(into.poly);
      say(q.free?`The ${given} is in ${into.name}. Drag it to where you want it.`:`${into.name} is full, so the ${given} stands in the middle. Drag it to where you want it.`,!q.free);
    },
    remove(which){change(h=>removePieces(h,floor.id,[which]),`${names.get(which)} removed for good`);},
  };});

  // ---- Dragging ----------------------------------------------------------------------------
  /** While a piece is dragged only its place in the picture changes. The house is written once, at the end. */
  function preview(d:Draft){
    latest.current=d;setDraft(d);
    if(three)tour.preview({...layoutOf(house),[d.id]:d.edit});
  }
  function follow(){
    const g=drag.current;
    if(!g)return;
    const {home:h,was,old,from,last,free}=g;
    if(g.kind==='turn'){
      const towards=([x,y]:Pt)=>Math.atan2(y-was.y,x-was.x)*180/Math.PI,a=snapTurn(floor,[was.x,was.y],was.a+towards(last)-towards(from),free);
      preview({id:h.id,edit:editTo(h,{x:was.x,y:was.y,a},old),guides:none});
      return;
    }
    // Never further than the garden, or somebody would lose it.
    const b=index===house.ground?tour.model.site.plot:planBounds(floor),to:Pt=[clamp(was.x+last[0]-from[0],b.x-.5,b.X+.5),clamp(was.y+last[1]-from[1],b.y-.5,b.Y+.5)];
    const s=settle(g.around,{...was,a:g.a??was.a},to,{reach:.12,step:.01,free},g.a===undefined);
    preview({id:h.id,edit:editTo(h,s,old),guides:s.guides});
  }
  const hold:ModelHold<Target>={
    grab({kind,id:which},{at}){
      const was=pieces.find(p=>p.id===which),h=floor.pieces.find(p=>p.id===which);
      if(!was||!h)return false;
      setId(which);say('');
      if(locked)return false;
      drag.current={kind,home:h,was,old:editOf(book,which),from:at,last:at,free:false,around:furnished(floor,pieces)};
      return true;
    },
    drag({at},free){const g=drag.current;if(g){g.last=at;g.free=free;follow();}},
    drop(cancel){
      const g=drag.current,d=latest.current;
      drag.current=latest.current=null;setDraft(null);
      if(g&&d&&(cancel||!put(d.id,d.edit,g.kind==='turn'?'turned':'moved'))&&three)tour.preview(undefined);
    },
    refuse(){say(lockedText,true);},
    hover(what){setHovered(what?.kind==='piece'?what.id:undefined);},
    under(e){
      const k=knob.current,touch=e.pointerType==='touch',r=tour.canvas.getBoundingClientRect();
      if(k&&piece&&dist([e.clientX-r.left,e.clientY-r.top],k.at)<Math.min(k.most,touch?24:14))return {kind:'turn',id:piece.id};
      // A projection screen cannot be seen from above. Its outline on the floor stands for it.
      const foot=walking?null:tour.floorAt(e.clientX,e.clientY),screen=foot&&pieceUnder(pieces.filter(p=>p.k==='cinema'),foot,.12);
      if(screen)return {kind:'piece',id:screen.id};
      const hit=tour.pieceAt(e);
      if(hit)return pieces.some(p=>p.id===hit)?{kind:'piece',id:hit}:undefined;
      // A fingertip is larger than a plant that is seen from above.
      const at=touch&&!walking&&tour.floorAt(e.clientX,e.clientY,.35),beside=at&&tour.floorAt(e.clientX+14,e.clientY,.35),near=beside&&pieceUnder(pieces.filter(p=>!flat(p.k)),at,dist(at,beside));
      return near?{kind:'piece',id:near.id}:undefined;
    },
    seize(e){
      const what=hold.under(e),r=tour.canvas.getBoundingClientRect();
      if(!what)return;
      // The piece slides on a plane at the height where it was taken. Somebody who looks straight ahead needs a lower one.
      const point=what.kind==='piece'?tour.pick([e.clientX-r.left,e.clientY-r.top])?.point:undefined,h=clamp(point?point.y-levelOf(tour):0,0,Math.max(0,tour.studio.camera.position.y-levelOf(tour)-.7));
      return {what,follow(x,y){const at=tour.floorAt(x,y,h);return at?{at}:undefined;}};
    },
    marks(m){knob.current=drawPieces(m,tour,scene,p=>names.get(p.id)!);},
  };
  const stop=useModel(tour,three,hold),planStop=useRef<()=>boolean>(()=>false);
  const whole=()=>walking?tour.zoom(0):show();
  useEffect(()=>{if(three&&!walking)eye.down(frame);},[three,walking,frame,eye]);
  useLayoutEffect(()=>{control.current={
    rest(){stop.current();planStop.current();},
    key(e){
      if(e.key==='Escape'){
        if(stop.current()||planStop.current())return true;
        setAdding(false);
        return adding;
      }
      if(e.key==='0'){whole();return true;}
      if(!piece||piece.gone)return false;
      if(arrows[e.key])nudge(e.key,e.shiftKey?10:1);
      else if(e.code==='KeyR')turn(e.shiftKey?15:-15);
      else if(e.key==='Delete'||e.key==='Backspace')remove();
      else return false;
      return true;
    },
  };});

  const trouble=sentence(name,clashes),hint=!pieces.length?'There is no furniture on this floor yet. Choose something under Add furniture.':locked?lockedText:
    walking?<>Drag furniture to move it. Drag elsewhere to look around.<span className="dragKeys"> W A S D to walk.</span></>:three?'Drag furniture to move it. Drag elsewhere to turn the view.':'Drag furniture to move it. Drag the floor to slide the plan.';
  return <>
    <section className="editSurface" aria-label="Furniture workspace" data-view={three?'model':'plan'}>
      {three?<ZoomTools zoom={by=>tour.zoom(by)} whole={whole} label={walking?'Normal zoom':undefined}/>:
        <PlanStage floor={floor} below={house.floors[index-1]} cars={index===house.ground?house.site.cars:undefined} pieces={drawn} frame={frame} whole={whole} bearing={house.site.bearing} stop={planStop}
          label="Furniture plan. Drag a piece, or choose it in the list and use the arrow keys." hold={{...hold,at(p,reach,px){
            const k=piece&&!piece.gone&&!locked?handleOf(piece,26*px):undefined;
            if(k&&dist(p,k)<Math.min(Math.max(reach,13*px),dist(k,[piece!.x,piece!.y])*.55))return {kind:'turn',id:piece!.id};
            const hit=pieceUnder(pieces,p,reach);
            return hit&&{kind:'piece',id:hit.id};
          }}}>{px=><PieceMarks px={px} {...scene}/>}</PlanStage>}
      {three&&<Choice className="lookTools" label="Where to look from" value={walking?'walk':'above'} select={v=>{if(v==='walk')eye.leave();tour.mode(v==='walk'?'walk':'cutaway');}}
        options={[{id:'above',name:'Overhead',icon:<Layers3/>},{id:'walk',name:'Walk',icon:<Footprints/>}]}/>}
      <Status bad={note.bad||!!trouble&&!note.text} text={trouble||note.text?<>{note.text} {trouble&&<b>{trouble}</b>}</>:draft?<>Let go to place it.<span className="dragKeys"> R turns it, Esc puts it back, Alt moves it freely.</span></>:hint}/>
    </section>
    <aside className="editPanel" aria-label="Furniture controls">
      {tabs}
      <section className="chosenPiece" aria-label="Selected piece">
        <div className="pieceChoice">
          <select aria-label="Piece of furniture" value={piece?.id??''} onChange={e=>choose(e.currentTarget.value)} disabled={!pieces.length}>
            {!piece&&<option value="">Choose a piece</option>}
            {lots.map(l=><optgroup key={l.id} label={l.room?.name??'Outside'}>{l.list.map(p=><option key={p.id} value={p.id}>{names.get(p.id)}{p.gone?' (deleted)':''}</option>)}</optgroup>)}
          </select>
          <button type="button" className="iconButton" title="Show this piece" aria-label="Show this piece" disabled={!piece} onClick={()=>piece&&choose(piece.id)}><Focus/></button>
        </div>
        {home&&now&&edit&&piece&&<>
          <output className="pieceSize" data-piece={piece.id} data-pose={`${piece.x.toFixed(3)},${piece.y.toFixed(3)},${piece.a.toFixed(2)}`}>
            <span>{sizeOf(piece.w*scale,piece.d*scale)}</span><b dir="auto">{room?.name??'Outside'}</b>
          </output>
          {piece.gone?<p>This piece is left out of {layoutName(book.active)}.</p>:<>
            <div className="editTurn">
              <button type="button" disabled={locked} onClick={()=>turn(15)} aria-label="Turn left by 15 degrees" title="Turn left (Shift+R)"><RotateCcw/>15°</button>
              <button type="button" disabled={locked} onClick={()=>turn(-15)} aria-label="Turn right by 15 degrees" title="Turn right (R)"><RotateCw/>15°</button>
              <NumberField label="Angle" unit="°" value={tenth((turnAngle(piece.a)+360)%360)} disabled={locked} update={v=>put(home.id,{...now,turn:turnAngle(v-home.a)},'turned')}/>
            </div>
            <div className="editMove">
              <div className="nudge" role="group" aria-label="Move the piece">{pad.map(([way,Arrow,key])=><button key={key} type="button" aria-label={`Move ${way} by ${step} cm`} disabled={locked} onClick={()=>nudge(key,step)}><Arrow/></button>)}</div>
              <div className="stepControls">
                <Choice label="Centimetres for each step" value={step} select={setStep} options={[1,5,10].map(n=>({id:n,name:String(n),title:`${n} cm`}))}/>
                <span>{edit.dx||edit.dy?`Moved ${cm(Math.hypot(edit.dx,edit.dy)/100)} cm`:'Where it was'}</span>
              </div>
            </div>
            {piece.k!=='cinema'&&<Slider label="Size" value={now.scale} min={least} max={largest} step={5} unit="%" first={100} disabled={locked} update={v=>put(home.id,{...now,scale:v},'resized','size')}/>}
          </>}
          <div className="editPair elementActions">
            <button type="button" disabled={locked||!changed.has(home.id)} title="Put it back where the plan has it" onClick={()=>put(home.id,{dx:0,dy:0,turn:0,scale:100},'back where it was')}>Reset piece</button>
            {piece.gone?<button type="button" className="bringBack" disabled={locked} onClick={()=>act.current.restore(home.id)}><RotateCcw/>Restore piece</button>:
              <button type="button" className="removeElement" disabled={locked} title="Leave it out of this layout (Del)" onClick={remove}><Trash2/>Delete piece</button>}
          </div>
          {home.added&&<button type="button" className="takeOut" onClick={()=>act.current.remove(home.id)}><Trash2/>Remove for good, from every layout</button>}
          {/* Last, so that a warning never moves a button away from under a finger. */}
          {clashes.length>0&&<ul className="clashes">{clashes.map(c=><li key={c.kind+(c.id??'')}><TriangleAlert/>{c.text.charAt(0).toUpperCase()+c.text.slice(1)}</li>)}</ul>}
        </>}
      </section>
      <section className="variations" aria-label="Compare layouts">
        <h3>Compare layouts</h3>
        <Choice label="Layout" value={book.active} select={l=>{say('');change(h=>showLayout(h,l),`${layoutName(l)} shown`,'layout');}} options={(['original','A','B'] as const).map(l=>({id:l,name:layoutName(l)}))}/>
        <div className="editPair">
          <button type="button" disabled={book.active==='original'} title="Copy this layout into the other one and show that one" onClick={()=>{const other=book.active==='A'?'B':'A';if(change(copyLayout,`${layoutName(book.active)} copied to ${other}`))say(`This is layout ${other} now, the same as ${book.active}.`);}}><Copy/>Copy to {book.active==='B'?'A':'B'}</button>
          <button type="button" disabled={book.active==='original'||!Object.keys(book[book.active]).length} title="Put all furniture back where the plan has it, on every floor" onClick={()=>change(resetLayout,`${layoutName(book.active)} reset`)}>Reset all</button>
        </div>
      </section>
      <section className="allPieces" aria-label={adding?'Add furniture':'All furniture'}>
        <Choice label="List" value={adding?'add':'all'} select={v=>setAdding(v==='add')} options={[{id:'all',name:'All furniture'},{id:'add',name:'Add furniture'}]}/>
        {adding?<Catalogue rooms={floor.rooms} start={room?.id??state.roomId??undefined} added={added} names={names} act={act}/>:<PieceList lots={lots} names={names} chosen={id} troubled={troubled} changed={changed} act={act}/>}
      </section>
    </aside>
  </>;
}
