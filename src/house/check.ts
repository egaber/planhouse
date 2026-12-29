import { readCostSettings } from '../costs/settings';
import { defaultLayouts,defaultRoof,defaultSite,roomUses,type CarSpot,type Design,type Flight,type Floor,type House,type LayoutId,type Layouts,type Leaf,type Opening,type Piece,type PieceEdit,type Pt,type Roof,type Room,type SheetRef,type Site,type Wall } from './model';

/** A document from a file or from an older version of the app, checked piece by piece. What makes no sense is left out. */
type Raw=Record<string,unknown>;
const isRaw=(v:unknown):v is Raw=>typeof v==='object'&&v!==null&&!Array.isArray(v),raw=(v:unknown):Raw=>isRaw(v)?v:{};
const list=(v:unknown,most:number):unknown[]=>Array.isArray(v)?v.slice(0,most):[];
const num=(v:unknown,lo:number,hi:number,other:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(lo,Math.min(hi,v)):other;
const text=(v:unknown,most:number,other='')=>typeof v==='string'?v.slice(0,most):other;
const one=<T extends string>(v:unknown,of:readonly T[],other:T):T=>of.includes(v as T)?v as T:other;
const some=<T>(v:readonly (T|undefined)[]):T[]=>v.filter((q):q is T=>q!==undefined);
const far=2000,point=(v:unknown):Pt|undefined=>Array.isArray(v)&&typeof v[0]==='number'&&typeof v[1]==='number'&&Math.abs(v[0])<far&&Math.abs(v[1])<far?[v[0],v[1]]:undefined;
const color=/^#[\da-f]{6}$/i,word=(v:unknown,most=60)=>typeof v==='string'&&/^[\w .:/#-]*$/.test(v)?v.slice(0,most):undefined;
/** Every field of a type, also those that may be left out: a new one that is not read here is an error for the compiler, not a loss for the owner. */
type Full<T>={[K in keyof Required<T>]:T[K]};
const lean=<T extends object>(o:Full<T>):T=>Object.fromEntries(Object.entries(o).filter(([,v])=>v!==undefined)) as T;
const maybe=<T extends string|number>(v:unknown,of:readonly T[]):T|undefined=>of.includes(v as T)?v as T:undefined;
/** Ids name things in styles and layouts: keep them, but never two of a kind. */
class Ids {
  private seen=new Set<string>();
  take(v:unknown,prefix:string){
    let id=typeof v==='string'&&/^[\w-]{1,64}$/.test(v)?v:`${prefix}${this.seen.size}`;
    while(this.seen.has(id))id=`${prefix}${this.seen.size}x${Math.random().toString(36).slice(2,8)}`;
    this.seen.add(id);
    return id;
  }
}

function leafOf(v:unknown):Leaf|undefined{
  if(!isRaw(v))return;
  return {style:one(v.style,['paneled','rustic','modern','glazed'],'modern'),color:word(v.color,24)??'oak',half:num(v.half,0,150,0)};
}
function openingOf(v:unknown,ids:Ids):Opening|undefined{
  const o=raw(v),at=num(o.at,0,200,-1),w=num(o.w,.05,60,0),h=num(o.h,.05,12,0);
  if(at<0||!w||!h)return;
  const leaf=leafOf(o.leaf);
  return lean<Opening>({id:ids.take(o.id,'o'),kind:one(o.kind,['window','door','double','sliding','entrance','opening'],'window'),at,w,h,sill:num(o.sill,0,10,0),
    hinge:maybe(o.hinge,['a','b']),side:maybe(o.side,[1,-1]),glass:maybe(o.glass,['clear','frosted','reeded']),leaf});
}
function wallOf(v:unknown,ids:Ids):Wall|undefined{
  const w=raw(v),a=point(w.a),b=point(w.b);
  if(!a||!b||Math.hypot(a[0]-b[0],a[1]-b[1])<.005)return;
  return lean<Wall>({id:ids.take(w.id,'w'),a,b,t:num(w.t,.01,2,.1),h:typeof w.h==='number'?num(w.h,.05,12,1):undefined,kind:one(w.kind,['wall','glass','parapet','garden'],'wall'),openings:some(list(w.openings,60).map(o=>openingOf(o,ids)))});
}
const uses=Object.keys(roomUses) as (keyof typeof roomUses)[];
function roomOf(v:unknown,ids:Ids):Room|undefined{
  const r=raw(v),poly=some(list(r.poly,400).map(point));
  if(poly.length<3)return;
  const use=one(r.use,uses,'room');
  return lean<Room>({id:ids.take(r.id,'r'),name:text(r.name,60,roomUses[use])||roomUses[use],use,poly});
}
const kinds:readonly Piece['k'][]=['sofa','lounge','armchair','coffee','hamper','bed','nightstand','desk','closet','entryCloset','dining','rug','media','wallTv','vanity','shower','bath','toilet','plant','art','shelf','lamp','washer','lift','cinema',
  'shoeBench','patioSeat','patioTable','outdoorKitchen','kitchen','island','fridge','gypsum','downlight','pendant','speaker','outlet'];
function pieceOf(v:unknown,ids:Ids):Piece|undefined{
  const p=raw(v),at=point([p.x,p.y]);
  if(!at||!kinds.includes(p.k as Piece['k']))return;
  const parts=some(list(p.parts,12).map(q=>{const r=raw(q),k=maybe(r.k,['sink','hob','fridge','oven','pantry','coffee']);return k?{k,at:num(r.at,0,30,0)}:undefined;}));
  return lean<Piece>({id:ids.take(p.id,'p'),k:p.k as Piece['k'],x:at[0],y:at[1],w:num(p.w,.01,40,1),d:num(p.d,.01,40,.6),a:num(p.a,-3600,3600,0),style:Math.round(num(p.style,0,99,0)),
    fit:maybe(p.fit,['run','appliance-wall','sink-niche','window-run','return','oak','pine','tower','recess']),parts:parts.length?parts:undefined,mount:typeof p.mount==='number'?num(p.mount,0,600,0):undefined,
    seats:maybe(p.seats,[4,6,8]),stools:typeof p.stools==='number'?Math.round(num(p.stools,0,20,0)):undefined,added:p.added===true?true:undefined});
}
function flightOf(v:unknown,ids:Ids):Flight|undefined{
  const f=raw(v),path=some(list(f.path,80).map(point));
  if(path.length<2)return;
  return lean<Flight>({id:ids.take(f.id,'s'),path,w:num(f.w,.4,6,1),winders:f.winders===true?true:undefined,rail:maybe(f.rail,[1,-1,0])??1});
}
function sheetOf(v:unknown):SheetRef|undefined{
  if(!isRaw(v)||typeof v.blob!=='string'||!v.blob)return;
  return lean<SheetRef>({blob:v.blob.slice(0,200),width:num(v.width,1,20000,1),height:num(v.height,1,20000,1),scale:num(v.scale,1e-5,10,.01),x:num(v.x,-far,far,0),y:num(v.y,-far,far,0),a:typeof v.a==='number'?num(v.a,-360,360,0):undefined});
}
function floorOf(v:unknown,i:number,ids:Ids,levels:Ids):Floor{
  const f=raw(v),rise=num(f.rise,1.5,12,3.1);
  return lean<Floor>({id:levels.take(f.id,'level'),name:text(f.name,60,`Floor ${i+1}`),tag:text(f.tag,6,String(i)),rise,clear:Math.min(num(f.clear,1.2,11.9,2.8),rise-.05),walls:some(list(f.walls,3000).map(w=>wallOf(w,ids))),rooms:some(list(f.rooms,600).map(r=>roomOf(r,ids))),
    pieces:some(list(f.pieces,4000).map(p=>pieceOf(p,ids))),flights:some(list(f.flights,40).map(s=>flightOf(s,ids))),sheet:sheetOf(f.sheet)});
}
function editsOf(v:unknown):Readonly<Record<string,PieceEdit>>{
  return Object.fromEntries(Object.entries(raw(v)).slice(0,4000).flatMap(([id,e])=>isRaw(e)&&/^[\w-]{1,64}$/.test(id)?[[id,{dx:num(e.dx,-1e5,1e5,0),dy:num(e.dy,-1e5,1e5,0),turn:num(e.turn,-3600,3600,0),scale:num(e.scale,10,400,100),...(e.gone===true?{gone:true as const}:{})}]]:[]));
}
const layoutsOf=(v:unknown):Layouts=>isRaw(v)?{active:one<LayoutId>(v.active,['original','A','B'],'original'),A:editsOf(v.A),B:editsOf(v.B)}:defaultLayouts;
function siteOf(v:unknown):Site{
  const s=raw(v),d=defaultSite,ids=new Ids();
  return lean<Site>({front:num(s.front,0,200,d.front),rear:num(s.rear,0,200,d.rear),left:num(s.left,0,200,d.left),right:num(s.right,0,200,d.right),yard:one(s.yard,['plan','lane','terrace','east','compact','lawn'],d.yard),street:s.street!==false,
    cars:some(list(s.cars,12).map(c=>{const q=raw(c),at=point([q.x,q.y]);return at?{id:ids.take(q.id,'c'),model:word(q.model)??'',x:at[0],y:at[1],a:num(q.a,-3600,3600,0)} satisfies CarSpot:undefined;})),
    address:text(s.address,200),latitude:num(s.latitude,-89,89,d.latitude),longitude:num(s.longitude,-180,180,d.longitude),bearing:num(s.bearing,-360,360,0)});
}
const roofOf=(v:unknown):Roof=>{const r=raw(v),d=defaultRoof;return {kind:one(r.kind,['flat','gable','hip'],d.kind),pitch:num(r.pitch,2,200,d.pitch),eaves:num(r.eaves,0,3,d.eaves),ridge:one(r.ridge,['x','y','auto'],d.ridge),vaulted:r.vaulted===true};};

/** How furniture stood before a tool moved it: what comes back from here has to be as sound as the rest. */
function plannedOf(v:unknown):Design['planned']{
  const name=/^[\w-]{1,64}$/,named=(q:unknown)=>list(q,400).filter((id):id is string=>typeof id==='string'&&name.test(id));
  const out=Object.entries(raw(v)).slice(0,400).flatMap(([id,q])=>{
    if(!name.test(id)||!isRaw(q))return [];
    const ids=new Ids();
    return [[id,{pieces:some(list(q.pieces,400).map(p=>pieceOf(p,ids))),added:named(q.added),away:named(q.away)}] as const];
  });
  return out.length?Object.fromEntries(out):undefined;
}
/** Choices whose values are plain words or numbers. The tools read them leniently, so it is enough that nothing foreign gets in. */
function designOf(v:unknown):Design{
  const d=raw(v),out:Raw={};
  const plain=(q:unknown,deep=0):unknown=>{
    if(typeof q==='number')return Number.isFinite(q)?q:undefined;
    if(typeof q==='boolean')return q;
    if(typeof q==='string')return color.test(q)||word(q,120)!==undefined?q.slice(0,120):undefined;
    if(deep>7)return;
    if(Array.isArray(q))return q.slice(0,200).map(e=>plain(e,deep+1)).filter(e=>e!==undefined);
    if(isRaw(q))return Object.fromEntries(Object.entries(q).slice(0,800).flatMap(([k,e])=>{const p=/^[\w-]{1,64}$/.test(k)&&k!=='__proto__'?plain(e,deep+1):undefined;return p===undefined?[]:[[k,p]];}));
  };
  const known:Record<keyof Design,true>={styles:true,stones:true,rail:true,stairs:true,railing:true,flights:true,stairWall:true,chairs:true,tvWall:true,tvHeight:true,roofFloor:true,islandEnd:true,islandFront:true,worktop:true,stools:true,planned:true,
    entryDepth:true,entryStorage:true,entryBench:true,personHeight:true,thirdPerson:true,glazingDrop:true,ceiling:true,gypsumDrop:true,gypsumGap:true,perimeterLed:true,curtains:true,pergola:true,light:true,sun:true,photos:true};
  for(const k of Object.keys(known))if(d[k]!==undefined){const p=plain(d[k]);if(p!==undefined)out[k]=p;}
  if(out.planned!==undefined){const planned=plannedOf(d.planned);if(planned)out.planned=planned;else delete out.planned;}
  const sun=raw(out.sun);
  if(out.sun!==undefined&&!(typeof sun.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(sun.date)&&typeof sun.minute==='number'))delete out.sun;
  return out as Design;
}
export class BrokenPlan extends Error {name='BrokenPlan';}
export function readHouse(value:unknown):House{
  if(!isRaw(value)||!Array.isArray(value.floors))throw new BrokenPlan('This is not a Planhouse plan, or the file is damaged.');
  if(typeof value.version==='number'&&value.version>1)throw new BrokenPlan('This plan was made with a newer version of Planhouse. Reload the page and try again.');
  const ids=new Ids(),levels=new Ids(),floors=list(value.floors,20).map((f,i)=>floorOf(f,i,ids,levels)),costs=readCostSettings(value.costs);
  if(!floors.length)throw new BrokenPlan('This plan has no floors.');
  return lean<House>({version:1,floors,ground:Math.round(num(value.ground,0,floors.length-1,0)),roof:roofOf(value.roof),site:siteOf(value.site),layouts:layoutsOf(value.layouts),design:designOf(value.design),costs});
}
