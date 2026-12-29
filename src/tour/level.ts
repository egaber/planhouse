import { Group,Mesh,MeshStandardMaterial,type Object3D,type Texture } from 'three';
import { Batch,type M } from '../kit/batch';
import { buildCinema,type Cinema } from '../kit/cinema';
import { doorHex } from '../kit/frontDoor';
import { selected } from '../kit/designLibrary';
import { entranceDoor,glazedDoor,paintDoor,roomDoor,type Doorway } from '../kit/doors';
import { coveFittings,slotFittings,speakerFittings,spotFittings } from '../kit/fixtures';
import { closedStair,flightLook,steelStair } from '../kit/flights';
import { entryWardrobe,furnish } from '../kit/interiors';
import { buildIsland,pullStools } from '../kit/islands';
import type { CabinetDetail } from '../kit/kitchen';
import { separateGlass } from '../kit/glassLayer';
import type { Palette } from '../kit/materials';
import { buildTvWall,leastWall,mediaFixtures } from '../kit/media';
import { sillOf,type Item } from '../kit/plan';
import { armchair,placeFurniture } from '../kit/seating';
import { buildGuards,cutRail,type GuardRun,type Railing } from '../kit/stairRails';
import type { StylePaints } from '../kit/styleMaps';
import { ceilingPlan,lightPlan,type CeilingPlan,type LightPlan } from '../house/ceiling';
import { reach,toLocal,toWorld } from '../house/geometry';
import type { Design,Floor,House,Piece,PieceEdit,Pt } from '../house/model';
import { layoutOf,placed,type Placed } from '../house/nav';
import { outline } from '../house/regions';
import { roomAt } from '../house/rooms';
import { kitchenScope } from '../house/scopes';
import { levelPlan,openEdges,outdoor,outsideAt,walled,type Finish,type LevelPlan,type WallPlan } from '../house/shell';
import { openSides,type Stair } from '../house/stairs';
import { stairWalls } from '../house/stairWalls';
import { discardSection,section as cutThrough } from '../kit/section';
import { alongWall,balustrade,buildWall,cutHeight,kitWall,slidingPanel,type Skin } from './walls';

export interface Workshop {p:Palette;paints:StylePaints;frame:()=>Texture}
type Panel=ReturnType<typeof slidingPanel>&{plan:WallPlan};
/** One floor in 3D. Everything stands in the metres of the sheet; the group carries its level. */
export interface LevelModel {
  plan:LevelPlan;
  group:Group;
  full:Group;
  cut:Group;
  ceiling:Group;
  furniture:Group;
  /** Stairs up from here, and the same stairs cut at the height of the section. */
  flights:Group;
  lowFlights:Group;
  doors:Doorway[];
  panels:Panel[];
  lights:LightPlan;
  ceilingPlan:CeilingPlan;
  pieces:readonly Placed[];
  /** The design that the furniture was last fitted to. */
  design:Design;
  /** Projection screens, by the id of their piece. */
  cinemas:ReadonlyMap<string,Cinema>;
  /** Put the furniture where a layout has it, and the stools as far out as they are pulled, without building anything again. */
  arrange(edits:Readonly<Record<string,PieceEdit>>,stools?:Design['stools']):void;
  /**
   * Follow a changed design and other furniture: paint the front doors, and build again only the pieces that look
   * different. False if colours and places were all; undefined if the ceiling would change, and the whole floor with it.
   */
  refit(d:Design,next:LevelPlan,edits:Readonly<Record<string,PieceEdit>>):boolean|undefined;
  /** Cut tall furniture at the height of the section, as the walls are, or show it whole again. */
  section(on:boolean):void;
  dispose():void;
}

/** What reaches above the section of a floor and would hide what is behind it. */
const tall=new Set<Piece['k']>(['closet','entryCloset','kitchen','fridge','shelf','media','wallTv','vanity','lift','art']);
const wallOf=(m:LevelPlan,u:number,v:number)=>m.walls.filter(w=>{const [a,b]=toLocal(w.frame,u,v);return Math.abs(b)<w.wall.t/2+.45&&a>w.frame.lo-.1&&a<w.frame.hi+.1;});
/** The stretches of wall behind a kitchen where cupboards can hang, in the piece's own metres. */
export function cupboardRoom(plan:LevelPlan,i:Item):[number,number][]{
  const a=i.a*Math.PI/180,back:Pt=[i.x-Math.sin(a)*i.d/2,i.y+Math.cos(a)*i.d/2];
  let free:[number,number][]=[[-i.w/2,i.w/2]];
  for(const w of wallOf(plan,...back)){
    const cos=Math.cos(a)*w.frame.c+Math.sin(a)*w.frame.s;
    if(Math.abs(cos)<.98)continue;
    for(const o of w.wall.openings){
      if(o.sill+o.h<1.5)continue;
      const xs=[o.at,o.at+o.w].map(u=>{const [x,y]=toWorld(w.frame,w.frame.lo+u,0);return (x-i.x)*Math.cos(a)+(y-i.y)*Math.sin(a);});
      const lo=Math.min(...xs)-.06,hi=Math.max(...xs)+.06;
      free=free.flatMap(([p,q]):[number,number][]=>hi<=p||lo>=q?[[p,q]]:[[p,lo],[hi,q]]).filter(([p,q])=>q-p>.3);
    }
  }
  return free;
}
const release=(o:Object3D)=>o.traverse(q=>{if(q instanceof Mesh)q.geometry.dispose();});

export function skinOf({p,paints}:Workshop,floor:Floor):Skin{
  const id=floor.id,inner=paints.bind(p.plaster,'wall',id);
  return {
    inner,outer:paints.bind(p.plaster,'exterior',id),wet:paints.bind(p.limestone,'wall',id),stairs:paints.bind(p.plaster,'wall',id,'stairs'),
    room:{...p,lacquer:paints.bind(p.lacquer,'doors',id),inset:paints.bind(p.inset,'doors',id)},
    profile:selected(paints.book,'doors',id)?.profile,
    frame(g){
      const key=g.slider||g.pass||sillOf(g)<.05?'glazing':'window',style=selected(paints.book,key,id);
      return style&&{style,material:paints.bind(p.coal,key,id)};
    },
  };
}
/** What a design changes about the shape of a piece. A piece whose fit stays the same only takes new colours. */
function fitOf({paints:{book}}:Workshop,floor:Floor,i:Item,d:Design):string{
  // Plain fronts are those of the plan in another colour.
  const fronts=()=>selected(book,'kitchen',kitchenScope(floor,i))?.profile??'slab',seat=()=>selected(book,'seating',floor.id);
  switch(i.k){
    case 'island':return JSON.stringify([fronts(),d.worktop,d.islandEnd,d.islandFront]);
    case 'kitchen':return JSON.stringify([fronts(),d.worktop]);
    case 'fridge':return fronts();
    case 'armchair':return i.style===2?'':seat()?.chair??d.chairs??'upholstered';
    case 'sofa':case 'lounge':return seat()?.sofa??'';
    case 'entryCloset':return JSON.stringify([d.entryDepth,d.entryStorage,d.entryBench]);
    case 'media':return i.style===1?JSON.stringify([d.tvWall,d.tvHeight,d.stones?.T]):'';
    default:return '';
  }
}
function kitchenPalette({p,paints}:Workshop,scope:string):Palette&CabinetDetail{
  return {...p,profile:selected(paints.book,'kitchen',scope)?.profile,tableware:p.sage,
    sage:paints.bind(p.sage,'kitchen',scope),brushedOak:paints.bind(p.brushedOak,'kitchen',scope,'island'),
    insert:paints.bind(p.brushedOak,'kitchen',scope,'insert'),
    paleQuartz:paints.bind(p.paleQuartz,'counter',scope),marble:paints.bind(p.marble,'counter',scope)};
}

/** One piece about its own centre. */
export function buildPiece(shop:Workshop,plan:LevelPlan,i:Item,d:Design,height:number):Group{
  const {p,paints}=shop,{floor}=plan,clear=height,home={...i,x:0,y:0,a:0},b=new Batch(),name=`${floor.id}: ${i.k}`;
  const seat=selected(paints.book,'seating',floor.id),soft=()=>({...p,whiteLinen:paints.bind(p.whiteLinen,'seating',floor.id),
    sand:paints.bind(p.sand,'seating',floor.id),rose:paints.bind(p.rose,'seating',floor.id),sling:paints.bind(p.sling,'seating',floor.id)});
  switch(i.k){
    case 'island':return buildIsland(home,clear,kitchenPalette(shop,kitchenScope(floor,i)),d,d.stools?.[i.id]);
    case 'kitchen':{
      const q=kitchenPalette(shop,kitchenScope(floor,i));
      furnish(b,home,d.worktop==='marble'?{...q,paleQuartz:q.marble}:q,clear,undefined,cupboardRoom(plan,i));
      return b.finish(name);
    }
    case 'fridge':furnish(b,home,kitchenPalette(shop,kitchenScope(floor,i)),clear);return b.finish(name);
    case 'armchair':
      if(i.style===2)furnish(b,home,soft(),clear);
      else armchair(b,i.w,i.d,soft(),seat?.chair??d.chairs??'upholstered',i.style?1:-1);
      return b.finish(name);
    case 'sofa':case 'lounge':furnish(b,home,soft(),clear,seat?.sofa);return b.finish(name);
    case 'entryCloset':{
      entryWardrobe(b,i,clear,p,d);
      return b.finish(name);
    }
    case 'media':{
      if(i.style!==1){mediaFixtures(b,i.w,i.d,clear,false,p);return b.finish(name);}
      const h=Math.min(clear,Math.max(leastWall(i.w),(d.tvHeight??999)/100)),wall=buildTvWall(home,h,p);
      wall.select(d.tvWall??'original',paints.tvWall());
      for(const o of [...wall.group.children])if(!o.visible){release(o);wall.group.remove(o);}
      mediaFixtures(b,i.w,i.d,h,true,p);
      const group=b.finish(name);
      group.add(wall.group);
      return group;
    }
    default:furnish(b,home,p,clear);return b.finish(name);
  }
}

function curtains(b:Batch,plan:LevelPlan,c:CeilingPlan,p:Palette){
  if(!c.curtains)return;
  const {clear}=plan.floor,pocket=Math.max(.11,Math.min(.16,c.gap||.13)),top=clear-.024,hem=.03;
  for(const w of plan.walls)for(const o of w.wall.openings){
    const out=outsideAt(w,o);
    if(!out||o.sill>.05||o.h<1.3||o.kind!=='window'&&o.kind!=='sliding')continue;
    const lo=w.frame.lo+o.at+.015,hi=lo+o.w-.03,mid=(lo+hi)/2,depth=Math.min(.027,pocket/2-.012);
    alongWall(b,w,()=>b.at(mid,-out*(w.wall.t/2+pocket/2),0,0,()=>{
      b.box(0,0,top,hi-lo,.027,clear-top,p.trim,.003);
      const width=Math.min(.42,(hi-lo)*.2),folds=Math.max(2,Math.round(width/.067));
      for(const side of o.kind==='sliding'?[o.hinge==='a'?1:-1]:[-1,1])b.surface(folds*8,12,(u,v)=>[
        side*(hi-lo)/2-side*width*u*(1-.09*v),depth*Math.cos(u*folds*2*Math.PI+.18*(1-v))+.006*Math.sin(v*Math.PI),hem+(top-hem)*v,
      ],p.curtain,width*1.7,top-hem);
    }));
  }
}

export interface RoofOver {/** Height of the lining over a point, above this floor. */height:(x:number,y:number)=>number;vaulted:boolean}
export function buildLevel(shop:Workshop,h:House,index:number,roof?:RoofOver):LevelModel{
  const {p,paints}=shop,plan=levelPlan(h,index),{floor}=plan,{clear}=floor,d=h.design,ground=index===h.ground,skin=skinOf(shop,floor);
  const group=new Group(),full=new Group(),cut=new Group(),ceiling=new Group(),furniture=new Group(),flights=new Group(),lowFlights=new Group();
  const vault=roof?.vaulted?roof.height:undefined,drop=ground?(d.glazingDrop??0)/100:0,headroom=drop?clear-drop:0;
  let pieces=floor.pieces.map(q=>placed(q,layoutOf(h)[q.id]));
  const lowered=ceilingPlan(plan,vault?{...d,ceiling:'none'}:d,ground,pieces),lighting=(d:Design,pieces:readonly Placed[])=>lightPlan(plan,lowered,pieces,index<h.ground,vault&&(q=>vault(...q)),d),lights=lighting(d,pieces);

  // Walls, whole and cut for the view from above.
  const high=new Batch(),low=new Batch(),doors:Doorway[]=[],panels:Panel[]=[],fronts:{paint():void}[]=[],accompanying=stairWalls(plan);
  for(const [k,w] of plan.walls.entries()){
    const wall=kitWall(w,headroom,clear),stairs=accompanying[k];
    alongWall(high,w,()=>buildWall(high,w,wall,Infinity,clear,p,skin,{roof:vault,street:ground,stairs}));
    alongWall(low,w,()=>buildWall(low,w,wall,cutHeight,clear,p,skin,{street:ground,stairs}));
    const hung=new Group();
    for(const g of wall.gaps){
      const o=w.wall.openings.find(q=>q.id===g.id);
      if(g.slider){const panel=slidingPanel(wall,g,p,skin);hung.add(panel.group);panels.push({...panel,plan:w});}
      else if(g.leaf&&o){
        const door=g.leaf==='entrance'?entrance(shop,w,g,o.leaf):g.leaf==='glazed'?glazedDoor(wall,g,w.frame,p,skin.frame(g)):roomDoor(wall,g,w.frame,skin.room,skin.profile);
        doors.push(door);
        for(const leaf of door.pivots)hung.add(leaf.mesh);
      }
    }
    if(hung.children.length){
      hung.position.set(-w.frame.s*w.frame.line,0,-w.frame.c*w.frame.line);hung.rotation.y=w.frame.deg*Math.PI/180;
      hung.name='Doors';full.add(hung);
    }
  }
  for(const {poly} of plan.knots)low.treadPrism(poly,cutHeight-.02,.02,p.plaster);
  const arrival=plan.down[0],railing=(s?:Stair):Railing=>flightLook(d,s?.id).railing;
  const rails=new Batch();
  for(const e of openEdges(plan)){
    if(index===h.ground&&!e.well)continue;
    const inset=.05,a:Pt=[e.a[0]-e.out[0]*inset,e.a[1]-e.out[1]*inset],z:Pt=[e.b[0]-e.out[0]*inset,e.b[1]-e.out[1]*inset];
    if(e.well)buildGuards(rails,[{line:[[...a,0],[...z,0]],side:0}],p,railing(arrival));
    else if(index>h.ground){
      const length=Math.hypot(z[0]-a[0],z[1]-a[1]);
      rails.at(a[0],a[1],0,Math.atan2(z[1]-a[1],z[0]-a[0])*180/Math.PI,()=>balustrade(rails,{axis:'x',line:0,lo:0,hi:length,t:.08,gaps:[]},1.05,p));
    }
  }
  full.add(high.finish('Walls'));cut.add(low.finish(`Section at ${cutHeight} m`));

  // Floor and ceiling.
  const slab=new Batch(),tone=(f:Finish):M=>f==='well'?p.concrete:f==='pavers'||f==='roofPaving'?p[f]:paints.bind(p[f] as Palette['oakFloor'],'floor',floor.id);
  const beyond=(e:{a:Pt;b:Pt;out:Pt})=>roomAt(floor,(e.a[0]+e.b[0])/2+e.out[0]*.4,(e.a[1]+e.b[1])/2+e.out[1]*.4);
  slab.slab(plan.ground,-.195,0,{over:tone,under:p.concrete,edges:plan.edges,rim:e=>(e as typeof plan.edges[number]).well?p.plaster:skin.outer});
  group.add(slab.finish('Floor'));
  const lid=new Batch(),above=h.floors[index+1],mass=floor.rise-.195,under=paints.bind(p.roof,'ceiling',floor.id);
  if(!vault){
    const open=plan.lid.filter(t=>t.tag==='sky'),edges=outline(plan.lid);
    const rim=(e:{a:Pt;b:Pt;out:Pt})=>beyond(e)&&!outdoor(beyond(e))?p.roof:skin.outer;
    if(mass>clear+.004)lid.slab(plan.lid,clear,mass,{under,rim,edges});
    else lid.slab(plan.lid,clear,clear+.004,{under});
    if(open.length&&!roof)lid.slab(open,mass,floor.rise+.01,{over:()=>p.roof,rim:e=>above&&beyond(e)&&!outdoor(beyond(e))?undefined:skin.outer,edges:outline(open)});
  }
  for(const q of lowered.panels)lid.treadPrism([...q.poly],clear-q.drop,q.drop,under);
  const ceilingAt=(at:Pt)=>vault?vault(...at):clear-lowered.dropAt(at);
  spotFittings(lid,p,lights.spots,ceilingAt);slotFittings(lid,p,lights.slots);coveFittings(lid,p,lights.washes,clear);speakerFittings(lid,p,lights.speakers);
  curtains(lid,plan,lowered,p);
  ceiling.add(lid.finish('Ceiling'));

  // Stairs to the floor above.
  for(const s of plan.up){
    const finish={...p,stairOak:paints.bind(p.stairOak,'stairs',s.id)};
    const runs:GuardRun[]=openSides(s,(x,y,z)=>walled(plan,x,y,z+.5)).map(r=>({line:r.line,side:r.side,treads:s.treads}));
    for(const [into,max] of [[flights,Infinity],[lowFlights,cutHeight]] as const){
      const b=new Batch(),draw=flightLook(d,s.id).stairs==='steel'?steelStair:closedStair;
      draw(b,s,finish,max);
      buildGuards(b,runs.flatMap(r=>cutRail(r,max)??[]),p,railing(s));
      into.add(b.finish('Stairs'));
    }
  }

  // Furniture, each piece on its own pivot.
  const nodes=new Map<string,Group>(),fits=new Map<string,string>();
  let pendants:Group[]=[],here=plan;
  const lofty=(i:Placed)=>!!vault&&(i.k==='closet'||i.k==='media'||i.k==='kitchen'||i.k==='fridge'),hangs=(i:Placed)=>i.k==='gypsum'||i.k==='downlight'||i.k==='pendant'||i.k==='speaker'||i.k==='cinema';
  /** All that the ceiling is made for. */
  const crownOf=(list:readonly Placed[],l:LightPlan)=>JSON.stringify([list.filter(i=>i.k==='gypsum'||i.k==='cinema'||lofty(i)),l.spots,l.slots,l.speakers]),crown=crownOf(pieces,lights);
  function put(i:Placed,d:Design){
    const node=buildPiece(shop,here,i,d,lofty(i)?Math.min(clear,vault!(i.x,i.y)-.1):clear);
    node.userData.piece=i.id;nodes.set(i.id,node);fits.set(i.id,fitOf(shop,floor,i,d));furniture.add(node);
    node.traverse(o=>{if(o instanceof Group&&o.userData.suspended)pendants.push(o);});
    return node;
  }
  function discard(id:string){
    const old=nodes.get(id);
    if(!old)return;
    forget(id);
    pendants=pendants.filter(lamp=>{for(let o:Object3D|null=lamp;o;o=o.parent)if(o===old)return false;return true;});
    release(old);old.removeFromParent();nodes.delete(id);fits.delete(id);
  }
  for(const i of pieces)if(!hangs(i))put(i,d);
  const cinemas=new Map<string,Cinema>();
  for(const i of pieces){
    if(i.k!=='cinema')continue;
    // The projector hangs as far away as the picture needs, but within the room.
    const a=i.a*Math.PI/180,room=roomAt(floor,i.x,i.y),far=room?reach(room.poly,[i.x,i.y],[Math.sin(a),-Math.cos(a)])-.35:Infinity;
    const cinema=buildCinema(i,clear,lowered.dropAt([i.x,i.y]),Math.max(1.2,Math.min(far,Math.max(2.2,Math.min(4.6,i.w*1.5)))),p,shop.frame());
    cinema.group.userData.piece=i.id;cinemas.set(i.id,cinema);ceiling.add(cinema.group);
  }
  function arrange(edits:Readonly<Record<string,PieceEdit>>,stools?:Design['stools']){
    pieces=here.floor.pieces.map(q=>placed(q,edits[q.id]));
    settle(stools);
  }
  function settle(stools=model.design.stools){
    model.pieces=pieces;
    for(const i of pieces){
      // A projection screen hangs from the ceiling, but a layout moves it like everything else.
      const node=nodes.get(i.id)??cinemas.get(i.id)?.group;
      if(!node)continue;
      placeFurniture(node,i);
      if(i.k==='island')pullStools(node,i,stools?.[i.id]);
    }
    for(const lamp of pendants){
      lamp.updateWorldMatrix(true,false);
      const e=lamp.matrixWorld.elements,scale=lamp.parent!.matrixWorld.elements[5];
      // Keep the canopy on the finished ceiling wherever the table goes.
      lamp.position.y=ceilingAt([e[12],-e[14]])/scale-clear;
    }
  }
  // Made when the floor is first seen from above.
  const sections=new Map<string,{low:Group;whole:Object3D[];scale:number}>();
  let sliced=false;
  function section(on:boolean){
    sliced=on;
    for(const lamp of pendants)lamp.visible=!on;
    for(const i of pieces){
      const node=tall.has(i.k)?nodes.get(i.id):undefined;
      if(!node)continue;
      let s=sections.get(i.id);
      if(s&&on&&s.scale!==node.scale.y){for(const o of s.whole)o.visible=true;forget(i.id);s=undefined;}
      if(on&&!s){
        const low=cutThrough(node,cutHeight/node.scale.y,i.k!=='lift');
        s={low,whole:node.children.filter(o=>o.visible),scale:node.scale.y};
        node.add(low);sections.set(i.id,s);
      }
      if(s){s.low.visible=on;for(const o of s.whole)o.visible=!on;}
    }
  }
  function forget(id:string){
    const s=sections.get(id);
    if(!s)return;
    discardSection(s.low);s.low.removeFromParent();sections.delete(id);
  }
  function refit(d:Design,next:LevelPlan,edits:Readonly<Record<string,PieceEdit>>){
    const now=next.floor.pieces.map(q=>placed(q,edits[q.id])),lights=lighting(d,now);
    if(crownOf(now,lights)!==crown)return;
    // Another place is no reason to build a piece again.
    const look=(q?:Piece)=>q&&JSON.stringify({...q,x:0,y:0,a:0}),before=new Map(here.floor.pieces.map(q=>[q.id,q])),kept=new Set(now.map(i=>i.id));
    let built=false;
    pieces=now;here=next;Object.assign(model,{plan:next,design:d,lights});
    for(const door of fronts)door.paint();
    for(const id of [...nodes.keys()])if(!kept.has(id)){discard(id);built=true;}
    for(const [n,i] of now.entries()){
      const is=next.floor.pieces[n],was=before.get(i.id);
      if(hangs(i)||nodes.has(i.id)&&fits.get(i.id)===fitOf(shop,floor,i,d)&&(was===is||look(was)===look(is)))continue;
      discard(i.id);separateGlass(put(i,d));built=true;
    }
    settle();
    if(sliced)section(true);
    return built;
  }
  function entrance(at:Workshop,w:WallPlan,g:Parameters<typeof entranceDoor>[1],leaf={style:'paneled' as const,color:'charred',half:0} as NonNullable<Floor['walls'][number]['openings'][number]['leaf']>){
    const option=()=>selected(at.paints.book,'entry',g.id!),m=new MeshStandardMaterial();
    const paint=()=>{
      const color=option()?.tone??leaf.color,hex=doorHex(color);
      if(m.userData.color===color)return;
      paintDoor(m,at.p,color);Object.assign(m.userData,{own:true,hex,color});
    };
    paint();fronts.push({paint});
    return entranceDoor(kitWall(w,headroom,clear),g,w.frame,outsideAt(w,{at:g.at-w.frame.lo,w:g.w})??1,{...leaf,style:option()?.style??leaf.style},at.p,m);
  }
  const guards=rails.finish('Rails');
  if(guards.children.length)group.add(guards);
  group.add(full,cut,ceiling,furniture,flights,lowFlights);
  group.position.y=plan.z;group.name=floor.name;
  const model:LevelModel={plan,group,full,cut,ceiling,furniture,flights,lowFlights,doors,panels,lights,ceilingPlan:lowered,pieces,design:d,cinemas,arrange,refit,section,dispose(){
    for(const id of [...sections.keys()])forget(id);
    group.removeFromParent();release(group);cinemas.forEach(q=>q.dispose());
    for(const door of doors)if(door.kind==='entrance')door.pivots.forEach(v=>v.mesh.traverse(o=>{if(o instanceof Mesh&&o.material.userData.own)o.material.dispose();}));
  }};
  arrange(layoutOf(h));
  separateGlass(group);
  return model;
}
/** Let the sliding panels and doors know where the visitor stands. Returns what moved. */
export function movePanels(m:LevelModel,walking:boolean,x:number,y:number,moved:Object3D[]){
  for(const panel of m.panels){
    const [u,v]=toLocal(panel.plan.frame,x,y);
    if(panel.position(walking,u,v))moved.push(panel.group);
  }
}
