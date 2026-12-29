import { DoubleSide,Float32BufferAttribute,Group,Mesh,MeshStandardMaterial,BufferGeometry,Vector3 } from 'three';
import { cushion } from './atelier';
import { Batch,type M } from './batch';
import type { GardenScans } from './assets';
import { separateGlass } from './glassLayer';
import { untiled } from './lawn';
import type { Palette } from './materials';
import { layAreas,outline } from '../house/regions';
import { gardenSeat,gardenTable,prepCounter } from './patio';
import { rect } from './plan';
import type { Pt,Rect } from './plan';
import { counterStool } from './seating';
import { deckBoards,poolRim,stonePaving } from './paving';
import type { Nursery } from './foliage';
import type { Planting } from './planting';
import { cornersOf,layPaving,type Fitting,type PoolStep,type WallRun,type YardPlan } from './yardPlans';

export function yardMaterials(p:Palette,{ground:scans,stone}:GardenScans){
  const limestone={tones:[0xc6bcab,0xb9ae9b,0xd2cabb,0xb1a692],mortar:0x958b7a,contrast:.50,stain:.28} as const;
  const flag=stonePaving('Irregular natural stone paving','crazy',{tones:[0xbbb09d,0xaea28f,0xc9bfad,0xa09584],mortar:0x8c8170,joint:.012,relief:.55,contrast:.70,stain:.42,moss:.35},stone);
  // Loose slabs are single pieces. Larger areas are laid as 60 × 120 tiles.
  const slab=stonePaving('Sandblasted limestone slabs','single',{...limestone,joint:0,relief:.34,moss:0},stone);
  const tile=stonePaving('Sandblasted limestone tiles','bond',{...limestone,joint:.004,relief:.30,moss:.25},stone);
  const coping=stonePaving('Limestone pool coping','coping',{...limestone,joint:.004,relief:.30,moss:0},stone);
  const drive=stonePaving('Concrete pavers','sett',{tones:[0x9f9b92,0x928e85,0xaaa69c,0x89867e],mortar:0x6d6a62,joint:.005,relief:.26,contrast:.42,stain:.14,moss:.12},stone);
  const lawn=untiled(new MeshStandardMaterial({name:'Mown lawn',map:scans.grass,normalMap:scans.grassN,roughness:.95}));
  const deck=deckBoards(stone);
  const bed=untiled(new MeshStandardMaterial({name:'Bark mulch',map:scans.soil,normalMap:scans.soilN,roughness:.97}),.12);
  const teak=p.brushedOak.clone();teak.name='Outdoor teak';teak.color.set(0xdcc7ab);teak.roughness=.72;
  const steel=p.steel.clone();steel.name='Brushed grill steel';steel.color.set(0xb9bab7);steel.roughness=.33;
  const weave=p.throwFlax.clone();weave.name='Outdoor rope weave';weave.color.set(0x9a8d7b);weave.side=DoubleSide;
  return {flag,slab,tile,coping,drive,lawn,deck,bed,teak,steel,weave};
}
export type YardMaterials=ReturnType<typeof yardMaterials>;

// Painted from the deepest tread up. The factor brightens the same water material,
// so its reflections stay one continuous surface over the steps.
const depthTone=(depth:number)=>1+.95*Math.exp(-depth*1.35);
const deepTone=depthTone(1.5);
function waterMesh(water:Rect,steps:PoolStep[],m:M,height=-.058){
  const zones:{r:Rect;tone:number}[]=[{r:water,tone:1}],nosing=.035;
  for(const {r,depth} of steps){
    const tone=depthTone(depth)/deepTone;
    zones.push({r,tone});
    const edges:[boolean,Rect][]=[[r.x>water.x+.01,rect(r.x,r.y,r.x+nosing,r.Y)],[r.X<water.X-.01,rect(r.X-nosing,r.y,r.X,r.Y)],
      [r.y>water.y+.01,rect(r.x,r.y,r.X,r.y+nosing)],[r.Y<water.Y-.01,rect(r.x,r.Y-nosing,r.X,r.Y)]];
    for(const [open,line] of edges)if(open)zones.push({r:line,tone:tone*.62});
  }
  const cuts=(lo:'x'|'y',hi:'X'|'Y')=>[...new Set(zones.flatMap(z=>[z.r[lo],z.r[hi]]).map(v=>+v.toFixed(4)))].sort((a,b)=>a-b);
  const xs=cuts('x','X'),ys=cuts('y','Y'),pos:number[]=[],uv:number[]=[],color:number[]=[];
  for(let j=1;j<ys.length;j++)for(let i=1;i<xs.length;i++){
    const [x,X,y,Y]=[xs[i-1],xs[i],ys[j-1],ys[j]],u=(x+X)/2,v=(y+Y)/2;
    let tone=0;
    for(const z of zones)if(u>z.r.x&&u<z.r.X&&v>z.r.y&&v<z.r.Y)tone=z.tone;
    if(!tone)continue;
    for(const [a,b] of [[x,y],[X,y],[X,Y],[x,y],[X,Y],[x,Y]]){pos.push(a,height,-b);uv.push(a,b);color.push(tone,tone,tone,1);}
  }
  const g=new BufferGeometry();
  g.setAttribute('position',new Float32BufferAttribute(pos,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2));
  g.setAttribute('color',new Float32BufferAttribute(color,4));g.computeVertexNormals();
  const mesh=new Mesh(g,m);
  mesh.receiveShadow=true;mesh.name='Garden pool water';
  return mesh;
}

export function poolMesh(y:Pick<YardPlan,'pool'>,p:Palette,m:YardMaterials){
  const group=new Group();
  group.name='Garden pool';
  poolRim.value.set(0,0,-1,-1);
  if(!y.pool)return group;
  const {outer:o,water:w,steps}=y.pool,b=new Batch(),top=.016,low=-.20;
  poolRim.value.set(w.x,-w.Y,w.X,-w.y);
  for(const r of [rect(o.x,o.y,o.X,w.y),rect(o.x,w.Y,o.X,o.Y),rect(o.x,w.y,w.x,w.Y),rect(w.X,w.y,o.X,w.Y)])b.block(r,low,top-low,m.coping);
  // Shell under the water: the surface is opaque, but the basin closes the view from the lightwell and the cut.
  b.box((w.x+w.X)/2,(w.y+w.Y)/2,low-.02,w.X-w.x,w.Y-w.y,.02,p.concrete);
  group.add(b.finish('Pool coping'),waterMesh(w,steps,p.water));
  return group;
}

/** What covers the open ground: soil everywhere, grass a little higher, and paving level with the floor of the house. */
export function groundMesh(y:YardPlan,p:Palette,m:YardMaterials){
  const b=new Batch(),soil=layAreas<1>([{poly:cornersOf(y.area),tag:1},...y.holes.map(poly=>({poly,tag:null})),...y.pool?[{poly:cornersOf(y.pool.outer),tag:null}]:[]]);
  b.slab(soil,-.24,-.045,{over:()=>m.bed,rim:()=>m.bed,edges:outline(soil)});
  for(const {shape,beds} of y.lawns)b.treadPrism(shape,-.10,.086,m.lawn,beds);
  for(const {x,y:v,r} of y.rings)b.turned(x,v,0,[[r,-.04],[r*.94,-.006],[r*.55,.020],[.001,.032]],m.bed,24);
  const laid=layPaving(y);
  for(const kind of new Set(laid.map(t=>t.tag))){
    const sheet=laid.filter(t=>t.tag===kind),deck=kind==='deck',finish=deck?p.coal:m[kind];
    b.slab(sheet,deck?-.07:-.12,deck?-.02:0,{over:()=>finish,rim:()=>finish,edges:outline(sheet)});
  }
  for(const {kind,shape} of y.stones)b.treadPrism(shape,-.09,.0905,m[kind]);
  return b.finish('Garden paving, lawn and beds');
}
/** Boards along a wooden deck, from one end of it to the other. */
export function deckMesh(decks:readonly Rect[],m:YardMaterials){
  const b=new Batch();
  for(const r of decks){
    const wide=r.X-r.x>=r.Y-r.y,span=wide?r.Y-r.y:r.X-r.x,count=Math.max(1,Math.round(span/.146)),pitch=span/count,length=wide?r.X-r.x:r.Y-r.y;
    // Boards always run along their own x axis, so a deck that is deeper than wide is turned.
    b.at((r.x+r.X)/2,(r.y+r.Y)/2,0,wide?0:90,()=>{
      for(let j=0;j<count;j++){
        const middle=pitch*(j+.5)-span/2;
        // The deck shader reads the board's number from the UV, and the metres across it.
        b.box(0,middle,-.012,length-.01,pitch-.006,.033,m.deck,.003,(a,c)=>[a+j*1.37,j+c-middle]);
      }
    });
  }
  return b.finish('Garden deck');
}
/** Plastered walls with a stone coping. */
export function wallMesh(walls:readonly WallRun[],p:Palette,m:YardMaterials){
  const b=new Batch();
  for(const {r,h} of walls){
    b.block(r,-.10,h+.10,p.plaster);
    const wide=r.X-r.x>r.Y-r.y;
    b.box((r.x+r.X)/2,(r.y+r.Y)/2,h,r.X-r.x+(wide?.02:.05),r.Y-r.y+(wide?.05:.02),.045,m.slab,.006);
  }
  return b.finish('Garden walls');
}
// Built in the metres of the garden it was first drawn for. The counter's middle is `barAt`.
const barCounter={main:rect(1.20,18.37,2.16,21.18),back:rect(.20,20.47,1.20,21.18),base:.62,grill:rect(.29,20.52,1.17,21.10),sink:[1.52,18.72] as Pt};
const barAt:Pt=[1.68,19.775];
type Shape={p:Palette;m:YardMaterials;b:Batch};
function bar({p,m,b}:Shape){
  const {main:r,back:s,base,grill:g,sink}=barCounter,top=.045,h=.93-top,stone=p.smokedQuartz;
  // Timber front under the overhang, plain doors to the cook's side.
  b.block(rect(r.x+.02,r.y+.03,r.x+base,r.Y),.08,h-.08,p.plaster);
  b.block(rect(r.x+.05,r.y+.06,r.x+base-.03,r.Y),0,.08,p.coal);
  const n=Math.round((r.Y-r.y-.06)/.052),pitch=(r.Y-r.y-.06)/n;
  for(let i=0;i<n;i++)b.box(r.x+base+.012,r.y+.03+pitch*(i+.5),.08,.026,pitch-.012,h-.08,m.teak,.003);
  for(const [y,w] of [[19.42,.74],[20.12,.62]]){
    b.box(r.x+.012,y,.12,.022,w,h-.15,y<20?m.steel:m.teak,.004);
    b.rod(r.x-.014,y-w*.34,h-.12,r.x-.014,y+w*.34,h-.12,.008,p.gunmetal);
  }
  b.block(rect(r.x-.02,r.y-.02,r.X,r.Y),h,top,stone);
  b.block(rect(s.x,s.y+.06,s.X,s.Y),.08,h-.08,p.plaster);b.block(rect(s.x,s.y+.10,s.X,s.Y),0,.08,p.coal);
  b.block(rect(s.x,s.y,r.x-.02,s.Y),h,top,stone);
  // Built-in grill, controls toward the cook.
  const x=(g.x+g.X)/2,y=(g.y+g.Y)/2,w=g.X-g.x,d=g.Y-g.y;
  b.box(x,y,.62,w,d+.05,.33,m.steel,.008);b.box(x,g.y-.035,.70,w-.03,.02,.17,p.gunmetal,.004);
  for(let i=0;i<5;i++)b.rod(x-w*.36+w*.18*i,g.y-.044,.785,x-w*.36+w*.18*i,g.y-.082,.785,.022,p.chrome,.020,18);
  b.box(x,y,.948,w-.05,d-.08,.012,p.coal);
  for(let i=0;i<15;i++)b.rod(g.x+.05,g.y+.07+i*(d-.14)/14,.966,g.X-.05,g.y+.07+i*(d-.14)/14,.966,.0045,p.gunmetal,.0045,6);
  b.surface(1,12,(u,v)=>{const a=v*Math.PI*.60;return [g.x+.01+(w-.02)*u,g.Y-.02-(d-.05)*.5*(1-Math.cos(a)),.955+.29*Math.sin(a)];},m.steel,w,.6,true);
  for(const e of [g.x+.01,g.X-.01])b.surface(1,10,(u,v)=>{const a=v*Math.PI*.60;return [e,g.Y-.02-(d-.05)*.5*(1-Math.cos(a))*u,.955+.29*Math.sin(a)*u];},m.steel,.4,.4,e<x);
  // Sink, tap and a few things in use.
  const [u,v]=sink;
  b.box(u,v,.931,.42,.36,.006,m.steel,.003);b.box(u,v,.9365,.375,.315,.003,p.gunmetal);
  b.cyl(u-.215,v,.93,.022,.026,.04,p.chrome,20);
  b.tube([[u-.215,v,.96],[u-.215,v,1.20],[u-.15,v,1.27],[u-.07,v,1.25],[u-.05,v,1.17]],.011,p.chrome,false,28);
  b.cyl(1.62,19.32,.93,.15,.075,.055,p.travertine,28);
  for(let i=0;i<6;i++){const a=i*1.05,q=i?.065:0;b.ball(1.62+q*Math.cos(a),19.32+q*Math.sin(a),.955,.072,.072,.068,i%3?p.brass:p.leafLight,10);}
  for(const [cx,cy] of [[1.93,18.82],[1.93,19.44],[1.93,20.06]]){
    b.cyl(cx,cy,.931,.052,.052,.005,p.stoolOak,20);
    b.turned(cx,cy,.936,[[.001,0],[.032,.003],[.038,.13],[.035,.13],[.029,.01],[.001,.01]],p.smokedGlass,20);
  }
}
function diningTable(b:Batch,f:Fitting,{p,m}:Shape){
  const w=f.w,d=f.d,n=9;
  for(let i=0;i<n;i++)b.box(0,-d/2+d*(i+.5)/n,.725,w,d/n-.006,.035,m.teak,.004);
  for(const s of [-1,1]){
    b.box(s*(w/2-.30),0,.668,.07,d-.10,.055,p.coal,.004);
    for(const t of [-1,1])b.rod(s*(w/2-.20),t*(d/2-.10),0,s*(w/2-.31),t*(d/2-.20),.675,.024,p.coal,.024,10);
  }
  b.box(0,0,.675,w-.62,.055,.045,p.coal,.004);
  // Every place is laid, with a low centrepiece between them.
  for(const s of [-1,1])for(const u of placesAt(w)){
    b.cyl(u,s*.31,.760,.135,.115,.009,p.porcelain,28);b.cyl(u,s*.31,.769,.095,.09,.003,p.chalk,24);
    b.turned(u+.17,s*.15,.76,[[.001,0],[.028,.002],[.034,.10],[.031,.10],[.026,.01],[.001,.01]],p.smokedGlass,16);
  }
  b.box(0,0,.76,Math.min(.62,w*.4),.15,.02,p.terracotta,.006);
}
/** Where people sit along a table, from its middle. */
export function placesAt(w:number){const n=Math.max(1,Math.floor(w/.58+.01));return Array.from({length:n},(_,i)=>(i-(n-1)/2)*.58);}
function diningChair(b:Batch,{p,m}:Shape){
  const w=.25,back=.24;
  for(const s of [-1,1]){
    b.rod(s*w*.86,-.21,0,s*w*.86,-.20,.43,.011,p.coal);b.rod(s*w*.86,back-.01,0,s*w*.92,back-.03,.43,.011,p.coal);
    b.tube([[s*w*.86,-.20,.43],[s*w*1.0,-.16,.60],[s*w*1.02,.0,.655],[s*w*1.02,back-.10,.65]],.011,p.coal,false,16);
    b.rod(s*w*.92,back-.03,.43,s*w*1.01,back-.075,.83,.011,p.coal);
  }
  b.box(0,0,.42,.47,.45,.018,p.coal,.006);cushion(b,0,-.005,.435,.45,.43,.055,p.oat,0,true);
  b.surface(12,5,(u,v)=>{const a=(u-.5)*1.5;return [w*1.02*Math.sin(a)/Math.sin(.75),back-.075+.075*Math.cos(a)*1.2-.02*v,.50+.33*v];},m.weave,.5,.33);
  b.tube(Array.from({length:13},(_,i)=>{const a=(i/12-.5)*1.5;return [w*1.02*Math.sin(a)/Math.sin(.75),back-.095+.09*Math.cos(a),.835] as [number,number,number];}),.011,p.coal,false,24);
}
function sunbed(b:Batch,w:number,d:number,{p,m}:Shape){
  const hinge=.32,rise=.52,run=d/2-hinge-.03;
  for(const s of [-1,1]){
    b.box(s*(w/2-.03),0,.20,.055,d,.075,m.teak,.006);
    for(const e of [-1,1])b.box(s*(w/2-.05),e*(d/2-.16),0,.06,.06,.21,m.teak,.005);
  }
  for(let i=0;i<11;i++)b.box(0,-d/2+.06+i*.115,.225,w-.11,.085,.02,m.teak,.003);
  cushion(b,0,(-d/2+hinge)/2,.262,w-.05,d/2+hinge-.02,.095,p.whiteLinen,0,true);
  const tilt=Math.atan2(rise,run)*180/Math.PI;
  b.slope(0,hinge,.275,0,hinge+run,.275+rise,w-.10,.022,m.teak,.003);
  // Backrest cushion: the same quilted shape, raised around the hinge.
  const a=tilt*Math.PI/180,length=Math.hypot(rise,run),tau=Math.PI*2,power=(t:number,e:number)=>Math.sign(t)*Math.abs(t)**e;
  b.surface(36,14,(u,v)=>{
    const t=(v-.5)*Math.PI,ring=Math.max(1e-6,Math.cos(t))**.38,X=power(Math.cos(u*tau),.35)*ring*(w/2-.025),Y=power(Math.sin(u*tau),.35)*ring*length/2+length/2,Z=.045+power(Math.sin(t),.48)*.045+.02;
    return [X,hinge+Y*Math.cos(a)-Z*Math.sin(a),.285+Y*Math.sin(a)+Z*Math.cos(a)];
  },p.whiteLinen,w,length);
  b.at(0,hinge+run*.80,.275+rise*.80+.09,0,()=>cushion(b,0,0,0,w*.62,.17,.11,p.olive,0,true));
}
function planter(b:Batch,f:Fitting,{p,m}:Shape){
  const w=f.w,d=f.d,h=f.h;
  for(let i=0;i<4;i++){
    const z=.02+i*(h-.03)/4,t=(h-.03)/4-.008;
    for(const s of [-1,1]){b.box(0,s*(d/2-.02),z,w,.04,t,m.teak,.004);b.box(s*(w/2-.02),0,z,.04,d-.08,t,m.teak,.004);}
  }
  b.box(0,0,h-.10,w-.08,d-.08,.04,p.walnut);
}
function firepit(b:Batch,w:number,{p,m}:Shape){
  const r=w/2;
  b.turned(0,0,0,[[r-.05,0],[r,.02],[r,.34],[r-.02,.38],[r-.12,.38],[r-.13,.36],[r-.13,.16],[.001,.15]],m.slab,40);
  for(let i=0;i<22;i++){const a=i*2.4,q=(r-.16)*Math.sqrt((i+.5)/22);b.ball(q*Math.cos(a),q*Math.sin(a),.17,.075,.07,.05,i%4?p.coal:p.ember,8);}
  for(let i=0;i<4;i++){const a=i*.8+.3;b.rod(-.2*Math.cos(a),-.2*Math.sin(a),.22+.02*i,.2*Math.cos(a),.2*Math.sin(a),.25+.03*i,.032,p.charredOak,.026,10);}
}
function shower(b:Batch,{p,m}:Shape){
  b.box(0,.05,.006,.80,.80,.022,m.teak,.004);
  b.rod(0,.10,0,0,.10,2.18,.021,m.steel,.021,16);
  b.tube([[0,.10,2.15],[0,.09,2.23],[0,.0,2.25],[0,-.17,2.24]],.014,m.steel,false,20);
  b.cyl(0,-.19,2.20,.125,.12,.018,m.steel,32);
  b.rod(-.07,.075,1.10,.07,.075,1.10,.018,p.chrome,.018,16);b.rod(0,.075,1.10,0,.03,1.13,.009,p.chrome);
}
function drawFitting(b:Batch,f:Fitting,p:Palette,m:YardMaterials){
  const {k,w,d}=f,shape={p,m,b};
  if(k!=='bar'&&k!=='counter'&&k!=='shower'&&k!=='chair'&&k!=='stool')b.disc(0,0,.023,w*1.25,d*1.25,p.shadow);
  if(k==='bar')b.at(-barAt[0],-barAt[1],0,0,()=>bar(shape));
  else if(k==='counter')prepCounter(b,w,d,p);
  else if(k==='stool')counterStool(b,p);
  else if(k==='dining')diningTable(b,f,shape);
  else if(k==='chair')diningChair(b,shape);
  else if(k==='sofa'||k==='armchair'||k==='lounge')gardenSeat(b,w,d,p);
  else if(k==='coffee')b.at(0,0,0,90,()=>gardenTable(b,d,w,p));
  else if(k==='sunbed')sunbed(b,w,d,shape);
  else if(k==='side'){b.cyl(0,0,.37,w/2,w/2,.03,m.slab,32);b.cyl(0,0,.02,.03,.03,.35,p.coal,16);b.cyl(0,0,.012,w*.32,w*.34,.014,p.coal,28);}
  else if(k==='planter')planter(b,f,shape);
  else if(k==='bench'){for(const s of [-1,1])b.box(s*w*.34,0,0,.10,d*.8,.38,m.slab,.008);for(let j=0;j<4;j++)b.box(0,d*((j+.5)/4-.5),.38,w,d/4-.012,.055,m.teak,.006);}
  else if(k==='firepit')firepit(b,w,shape);
  else if(k==='shower')shower(b,shape);
}
const drawn=new WeakMap<YardMaterials,Map<string,Group>>();
/** Garden furniture. Pieces of one kind and size share their shape, also with those of the next garden. */
export function fittingsMesh(y:Pick<YardPlan,'fittings'>,p:Palette,m:YardMaterials){
  let known=drawn.get(m);
  if(!known)drawn.set(m,known=new Map());
  const group=new Group();
  group.name='Garden furniture';
  for(const f of y.fittings){
    const key=[f.k,f.w,f.d,f.h].join('/');
    let shape=known.get(key);
    if(!shape){
      const b=new Batch();
      drawFitting(b,f,p,m);
      known.set(key,shape=b.finish(`Garden: ${f.k}`));
      shape.traverse(o=>{if(o instanceof Mesh)o.userData.shared=true;});
      separateGlass(shape);
    }
    const piece=shape.clone();
    piece.position.set(f.x,0,-f.y);piece.rotation.y=f.a*Math.PI/180;group.add(piece);
  }
  return group;
}
/** Let go of the shapes that the gardens shared. */
export function disposeFittings(m:YardMaterials){
  for(const g of drawn.get(m)?.values()??[])g.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});
  drawn.delete(m);
}
/** Puts a planting scheme in the ground. */
export function plant({trees,shrubs,climbers,clumps,litter}:Planting,nursery:Nursery){
  const group=new Group(),all=[...trees,...shrubs].map(s=>nursery.tree(s.id,s.x,s.y,s.h,s.r,s.turn));
  group.name='Garden plants';
  for(const c of climbers)all.push(nursery.place(c.id,new Vector3(c.x,-.04,-c.y),new Vector3(c.width,c.height,1),c.turn));
  // Each half of the garden has its own beds, so that the ones behind the visitor can be left out.
  const middle=clumps.length?(Math.min(...clumps.map(c=>c.x))+Math.max(...clumps.map(c=>c.x)))/2:0;
  const beds=[...new Set(clumps.map(c=>c.kind))].flatMap(kind=>[false,true].flatMap(east=>{
    const spots=clumps.filter(c=>c.kind===kind&&c.x>middle===east);
    return spots.length?[nursery.bed(kind,spots)]:[];
  }));
  const fallen=litter.filter(l=>l.spots.length);
  if(fallen.length)beds.push(nursery.litter(fallen));
  group.add(...all.map(t=>t.group),...beds);
  return {group,trees:all,beds,dispose(){
    for(const t of all)t.dispose();
    for(const m of beds)m.geometry.dispose();
  }};
}
