import type { House,LayoutId,Layouts,Piece,PieceEdit,Room } from '../../house/model';
import { inside } from '../../house/geometry';
import { placed,type Placed } from '../../house/nav';
import { flat,mounted,pieceName } from '../../plan/catalog';
import { turnAngle } from '../../plan/pieces';

/** Layouts: what A and B change about the furniture of the plan. The original always stays as it is. */

export type Slot='A'|'B';
export const least=50,largest=150;
export const layoutName=(l:LayoutId)=>l==='original'?'Original':`Layout ${l}`;
const still:PieceEdit={dx:0,dy:0,turn:0,scale:100};
const same=(p:PieceEdit,q:PieceEdit)=>p.dx===q.dx&&p.dy===q.dy&&p.turn===q.turn&&p.scale===q.scale&&!p.gone===!q.gone;
export const untouched=(e?:PieceEdit)=>!e||same(e,still);

/** The layout a change goes to. The first change of all starts layout A; after that the original is locked. */
export const slotFor=({active,A}:Layouts):Slot|undefined=>active!=='original'?active:Object.keys(A).length?undefined:'A';
export const editOf=({active,...book}:Layouts,id:string):PieceEdit=>active==='original'?still:book[active][id]??still;
/** What a layout has to say about a piece so that it stands at a place, to the millimetre. */
export function editTo(home:Piece,at:{x:number;y:number;a:number},old:PieceEdit=still):PieceEdit{
  const cm=(m:number)=>Math.round(m*1000)/10+0;
  return {...old,dx:cm(at.x-home.x),dy:cm(at.y-home.y),turn:turnAngle(at.a-home.a)};
}
/** The house after a change to one piece. The same house if nothing changes, or if the original is locked. */
export function withEdit(h:House,id:string,edit:PieceEdit):House{
  const book=h.layouts,slot=slotFor(book);
  if(!slot||same(editOf(book,id),edit))return h;
  const {gone,...pose}=edit,{[id]:_,...rest}=book[slot];
  return {...h,layouts:{...book,active:slot,[slot]:untouched(edit)?rest:{...book[slot],[id]:{...pose,...(gone?{gone}:{})}}}};
}
export const showLayout=(h:House,active:LayoutId):House=>h.layouts.active===active?h:{...h,layouts:{...h.layouts,active}};
export function resetLayout(h:House):House{
  const {active}=h.layouts;
  return active==='original'||!Object.keys(h.layouts[active]).length?h:{...h,layouts:{...h.layouts,[active]:{}}};
}
/** Copy the layout in view into the other one, and show that one. */
export function copyLayout(h:House):House{
  const {active}=h.layouts;
  if(active==='original')return h;
  const other:Slot=active==='A'?'B':'A';
  return {...h,layouts:{...h.layouts,active:other,[other]:h.layouts[active]}};
}
/** The furniture of a floor as the layout in view has it. Lamps and other things in the ceiling are not part of layouts. */
export const arranged=(pieces:readonly Piece[],book:Layouts):Placed[]=>pieces.filter(p=>!mounted(p.k)).map(p=>placed(p,book.active==='original'?undefined:book[book.active][p.id]));

/** A name for every piece of a floor. Of several armchairs, all but the first are numbered. */
export function namesOf(pieces:readonly Piece[]):ReadonlyMap<string,string>{
  const seen=new Map<string,number>(),out=new Map<string,string>();
  for(const p of pieces){
    const name=pieceName(p),n=(seen.get(name)??0)+1;
    seen.set(name,n);out.set(p.id,n>1?`${name} ${n}`:name);
  }
  return out;
}
export interface RoomLot {id:string;room?:Room;list:Placed[]}
/** The furniture of a floor by the rooms it stands in, the largest pieces first. */
export function byRoom(rooms:readonly Room[],pieces:readonly Placed[]):RoomLot[]{
  const lots=[...rooms.map((room):RoomLot=>({id:room.id,room,list:[]})),{id:'',list:[]} as RoomLot];
  for(const p of pieces)(lots.find(l=>l.room&&inside(l.room.poly,p.x,p.y))??lots.at(-1)!).list.push(p);
  for(const l of lots)l.list.sort((a,b)=>Number(flat(a.k))-Number(flat(b.k))||b.w*b.d-a.w*a.d);
  return lots.filter(l=>l.list.length);
}
