import { memo,useState,type RefObject } from 'react';
import { Plus,RotateCcw,Trash2,TriangleAlert } from 'lucide-react';
import type { Room } from '../../house/model';
import type { Placed } from '../../house/nav';
import { catalog,groups,mounted,type Group,type Product } from '../../plan/catalog';
import { inkFor } from '../../plan/ink';
import { PieceMark } from '../../plan/PieceMark';
import type { RoomLot } from './layouts';
import { sizeOf } from './parts';

/** The furniture of a floor by rooms, and a catalogue to add to it. */

export interface ListActions {
  choose(id:string):void;
  /** Look at a room, or at what stands outside. */
  enter(lot:RoomLot):void;
  restore(id:string):void;
  add(item:Product,room:Room):void;
  remove(id:string):void;
}
type Actions=RefObject<ListActions>;

export const PieceList=memo(function PieceList({lots,names,chosen,troubled,changed,act}:{
  lots:readonly RoomLot[];names:ReadonlyMap<string,string>;chosen?:string;troubled:ReadonlySet<string>;changed:ReadonlySet<string>;act:Actions;
}){
  if(!lots.length)return <p>There is no furniture on this floor yet. Choose something under Add furniture.</p>;
  return <div className="pieceList">{lots.map(lot=><section key={lot.id} aria-label={lot.room?.name??'Outside'}>
    <h4><button type="button" title="Show this room" onClick={()=>act.current.enter(lot)}><span dir="auto">{lot.room?.name??'Outside'}</span><small>{lot.list.filter(p=>!p.gone).length}</small></button></h4>
    <ul>{lot.list.map(p=><li key={p.id} data-gone={p.gone||undefined}>
      <button type="button" aria-pressed={p.id===chosen} onClick={()=>act.current.choose(p.id)}>
        <span>{names.get(p.id)}{changed.has(p.id)&&!p.gone&&<i title="Changed in this layout"/>}</span>
        {troubled.has(p.id)&&<TriangleAlert aria-label="Something is in the way"/>}
        <small>{p.gone?'Deleted':sizeOf(p.w*(p.scale??1),p.d*(p.scale??1))}</small>
      </button>
      {p.gone&&<button type="button" className="iconButton" aria-label={`Restore ${names.get(p.id)}`} title="Restore" onClick={()=>act.current.restore(p.id)}><RotateCcw/></button>}
    </li>)}</ul>
  </section>)}</div>;
});

/** What one would look for first in a room. */
const first:Partial<Record<Room['use'],Group>>={living:'Living',dining:'Dining',kitchen:'Kitchen',bedroom:'Bedroom',safe:'Bedroom',bath:'Bathroom',wc:'Bathroom',laundry:'Utility',tech:'Utility',office:'Work',hall:'Hall & storage',closet:'Bedroom',storage:'Hall & storage',terrace:'Garden'};
const goods=catalog.filter(c=>!mounted(c.piece.k)),kinds=groups.filter(g=>goods.some(c=>c.group===g)),ink=inkFor('paper');
/** Room for the chairs around a table. */
const margin=(p:Product['piece'])=>p.k==='dining'?.36:p.k==='desk'?.3:p.k==='island'?.12:.04;

export const Catalogue=memo(function Catalogue({rooms,start,added,names,act}:{rooms:readonly Room[];start?:string;added:readonly Placed[];names:ReadonlyMap<string,string>;act:Actions}){
  const [at,setAt]=useState(start),room=rooms.find(r=>r.id===at)??rooms.find(r=>r.id===start)??rooms[0],[kind,setKind]=useState<Group>();
  if(!room)return <p>This floor has no rooms yet. Draw them in the plan editor first.</p>;
  const group=kind??first[room.use]??'Living';
  return <div className="furnish">
    <div className="furnishWhere">
      <label><span>Room</span><select value={room.id} onChange={e=>{setAt(e.currentTarget.value);setKind(undefined);}}>{rooms.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
      <label><span>Kind</span><select value={group} onChange={e=>setKind(e.currentTarget.value as Group)}>{kinds.map(g=><option key={g}>{g}</option>)}</select></label>
    </div>
    <div className="goods">{goods.filter(c=>c.group===group).map(c=>{
      const {w,d}=c.piece,m=margin(c.piece),W=w+2*m,D=(c.piece.k==='cinema'?.3:d)+2*m;
      return <button key={c.id} type="button" title={`Add to ${room.name}`} aria-label={`Add ${c.name}, ${sizeOf(w,d)}`} onClick={()=>act.current.add(c,room)}>
        <svg viewBox={`${-W/2} ${-D/2} ${W} ${D}`} aria-hidden="true"><g transform="scale(1 -1)"><PieceMark piece={{...c.piece,id:'',x:0,y:0,a:0}} ink={ink}/></g></svg>
        <span>{c.name}</span><small>{sizeOf(w,d)}</small><Plus/>
      </button>;
    })}</div>
    {added.length>0&&<section className="addedPieces" aria-label="Added by you">
      <h4>Added by you</h4>
      <ul>{added.map(p=><li key={p.id}><button type="button" onClick={()=>act.current.choose(p.id)}><span>{names.get(p.id)}</span><small>{sizeOf(p.w*(p.scale??1),p.d*(p.scale??1))}</small></button>
        <button type="button" className="iconButton takeOut" aria-label={`Remove ${names.get(p.id)} for good`} title="Remove for good, from every layout" onClick={()=>act.current.remove(p.id)}><Trash2/></button></li>)}</ul>
      <p>They stand in every layout. Delete one in a layout to leave it out there.</p>
    </section>}
  </div>;
});
