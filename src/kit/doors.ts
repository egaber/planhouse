import { DoubleSide,Group,MathUtils,MeshPhysicalMaterial,MeshStandardMaterial,type Object3D } from 'three';
import type { Leaf } from '../house/model';
import type { Frame } from '../house/geometry';
import { Batch,type M } from './batch';
import { frontLeaf,leafThickness,type LeafPalette } from './entranceLeaves';
import { doorFinishes,doorHex,doorJamb,doorLeaves,type DoorFinish } from './frontDoor';
import type { Frame as FrameStyle,LeafProfile } from './designLibrary';
import { grille } from './styleGeometry';
import { doorSpan,type DoorKind,type Gap,type Wall } from './plan';
import { paneGlass,type Palette } from './materials';

interface Pivot {mesh:Group;closed:number;swing:number}
type Finish=Pick<Palette,'lacquer'|'inset'|'black'|'brass'|'bronze'|'gunmetal'|'glass'|'reeded'|'frosted'>;
/** A door seen along its wall: x runs with the wall, `swingSide` is the side its leaves open to. */
export interface Doorway {
  frame:Frame;id:string;
  center:number;width:number;
  kind:DoorKind;swingSide:1|-1;pivots:Pivot[];
}

export function interiorFrame(b:Batch,w:Wall,g:Gap,cap:number,p:Finish,profile?:LeafProfile){
  const center=g.at+g.w/2,h=g.h,country=profile==='beaded';
  const {lo,hi}=doorSpan(g),inset=lo-g.at,ext=country?.054:.036,top=Math.min(h,cap),stopSide=-(g.swingSide??1);
  b.at(center,w.line,0,0,()=>{
    for(const s of [-1,1]){
      b.box(s*(g.w-inset)/2,0,0,inset,w.t+.005,top,p.lacquer);
      b.box(s*(g.w/2+(ext-.012)/2),0,0,ext+.012,w.t+.032,top,p.lacquer,.003);
      b.box(s*((hi-lo)/2-.006),stopSide*.032,0,.012,.019,top,p.inset);
      if(country){
        b.box(s*(g.w/2+ext-.008),0,.135,.014,w.t+.044,Math.max(0,top-.135),p.lacquer,.003);
        b.box(s*(g.w/2+.018),0,0,.082,w.t+.050,.135,p.lacquer,.002);
      }
    }
    if(h>=cap)return;
    b.box(0,0,h,g.w+2*ext,w.t+.032,country?.084:.053,p.lacquer,.003);
    if(country){
      b.box(0,0,h+.081,g.w+2*ext+.014,w.t+.048,.016,p.inset,.003);
      b.box(0,0,h+.097,g.w+2*ext+.026,w.t+.066,.019,p.lacquer,.004);
    }
  });
}

function whiteLeaf(b:Batch,w:number,h:number,p:Finish,profile?:LeafProfile){
  const country=profile==='beaded';
  const stile=country?.102:.09,field=w-2*stile,center=w/2;
  if(profile==='frosted'||profile==='reeded'){
    const hinge=Math.min(.052,w*.12),clear=w-hinge-stile,mid=hinge+clear/2;
    b.box(hinge/2,0,0,hinge,.042,h,p.lacquer,.002);
    b.box(w-stile/2,0,0,stile,.042,h,p.lacquer,.002);
    b.box(mid,0,0,clear,.042,.096,p.lacquer,.002);
    b.box(mid,0,h-.052,clear,.042,.052,p.lacquer,.002);
    b.box(mid,0,.096,clear,.010,h-.148,p[profile]);
  }else if(profile==='flush'||profile==='fluted'||profile==='inlay'){
    b.box(center,0,0,w,.042,h,p.lacquer,.002);
    if(profile==='inlay')for(const side of [-1,1])for(const z of [.32,h-.32])b.box(center,side*.021,z,w-.012,.003,.009,p.brass);
  }else panelFields(b,w,h,field,stile,country,p);
  const x=w-.063,z=.994,m=country?p.brass:p.gunmetal;
  for(const s of [-1,1]){
    if(country){
      b.box(x,s*.024,z-.105,.048,.009,.151,p.bronze,.004);
      b.rod(x,s*.027,z-.067,x,s*.031,z-.067,.014,m,.014,20);
      b.box(x,s*.032,z-.075,.004,.002,.016,p.black);
    }
    b.rod(x,s*.021,z,x,s*.032,z,.027,m,.027,24);
    b.rod(x,s*.031,z,x,s*.072,z,.012,m,.010,12);
    b.rod(x,s*.072,z,x-.122,s*.072,z,.011,m,country?.015:.011,16);
    if(country)b.ball(x-.124,s*.072,z-.016,.036,.032,.032,m);
  }
}
function panelFields(b:Batch,w:number,h:number,field:number,stile:number,country:boolean,p:Finish){
  const center=w/2;
  for(const s of [-1,1])b.box(center+s*(w-stile)/2,0,0,stile,.042,h,p.lacquer,.002);
  for(const [base,top] of [[0,.144],[.914,1.06],[h-.10,h]])
    b.box(center,0,base,field,.042,top-base,p.lacquer,.002);
  for(const [base,top] of [[.144,.914],[1.06,h-.10]]){
    const height=top-base;
    b.box(center,0,base,field,.024,height,p.inset);
    if(!country)continue;
    // Beaded frames and tongue-and-groove fields on both faces of the pair.
    for(const s of [-1,1]){
      b.box(center+s*(field/2-.010),0,base,.020,.052,height,p.lacquer,.005);
      b.box(center,0,s<0?base:top-.020,field-.040,.052,.020,p.lacquer,.005);
    }
    const board=(field-.052)/3;
    for(const k of [-1,0,1])b.box(center+k*board,0,base+.026,board-.003,.034,height-.052,p.lacquer,.004);
  }
}

/** One leaf, or a pair meeting in the middle. The pivots stand in the wall's own metres. */
export function roomDoor(w:Wall,g:Gap,frame:Frame,p:Finish,profile?:LeafProfile):Doorway{
  const {lo,hi}=doorSpan(g),swingSide=g.swingSide??1,pair=!!g.pair;
  const hands:(1|-1)[]=pair?[1,-1]:[g.hinge==='hi'?-1:1],width=(hi-lo)/hands.length;
  const pivots=hands.map(hand=>{
    const b=new Batch(),sense=hand*swingSide;
    // Rotate about the face of the stile so the open leaf clears its own jamb.
    const offset=.023,closed=hand===1?0:Math.PI;
    b.at(.003,-sense*offset,0,0,()=>{
      whiteLeaf(b,width-.006,g.h,p,profile);
      if(pair&&hand===1)b.box(width-.003,-sense*.027,.006,.033,.012,g.h-.012,p.lacquer,.003);
    });
    for(const z of [.19,g.h/2,g.h-.265])b.cyl(0,0,z,.006,.006,.082,profile==='beaded'?p.brass:p.black,12);
    const mesh=b.finish('Interior door');
    mesh.position.set(hand===1?lo:hi,0,-(w.line+swingSide*offset));
    mesh.rotation.y=closed;
    return {mesh,closed,swing:sense*Math.PI/2};
  });
  return {frame,id:g.id??'',center:g.at+g.w/2,width:hi-lo,kind:g.leaf??'interior',swingSide,pivots};
}

/** A framed glass door to a terrace or a garden, divided like the windows beside it. */
export function glazedDoor(w:Wall,g:Gap,frame:Frame,p:Palette,style?:{style:FrameStyle;material:M}):Doorway{
  const swingSide=g.swingSide??1,jamb=.035,lo=g.at+jamb,hi=g.at+g.w-jamb;
  const hands:(1|-1)[]=g.pair?[1,-1]:[g.hinge==='hi'?-1:1],width=(hi-lo)/hands.length,metal=style?.material??p.coal,h=g.h-jamb-.006,stile=.052;
  const pivots=hands.map(hand=>{
    const b=new Batch(),sense=hand*swingSide,closed=hand===1?0:Math.PI,w0=width-.005;
    for(const x of [stile/2,w0-stile/2])b.box(x,0,.012,stile,.048,h-.012,metal,.002);
    for(const [z,top] of [[.012,.09],[h-stile,h]])b.box(w0/2,0,z,w0-2*stile,.048,top-z,metal,.002);
    b.box(w0/2,0,.09,w0-2*stile,.012,h-stile-.09,paneGlass(p,g.glass));
    if(style)grille(b,{axis:'x',line:0,lo:0,hi:w0,t:.05,gaps:[]},stile,w0-stile,.09,h-stile,h,style,true);
    for(const s of [-1,1]){
      b.rod(w0-stile/2,s*.024,1.02,w0-stile/2,s*.034,1.02,.020,p.gunmetal,.020,20);
      b.rod(w0-stile/2,s*.034,1.02,w0-stile/2,s*.066,1.02,.009,p.gunmetal,.009,10);
      b.rod(w0-stile/2,s*.066,1.02,w0-stile/2-.115,s*.066,1.02,.010,p.gunmetal,.008,12);
    }
    for(const z of [.22,h/2,h-.3])b.cyl(0,-sense*.024,z,.008,.008,.09,metal,12);
    const mesh=b.finish('Glazed door');
    mesh.position.set(hand===1?lo:hi,0,-w.line);
    mesh.rotation.y=closed;
    return {mesh,closed,swing:sense*Math.PI/2*.96};
  });
  return {frame,id:g.id??'',center:g.at+g.w/2,width:hi-lo,kind:'glazed',swingSide,pivots};
}

export type FrontPalette=LeafPalette&Pick<Palette,'charredOak'|'brushedOak'|'walnut'|'glass'>;
// Timber finishes keep their scanned grain. Paint keeps only the grain relief.
export function paintDoor(m:MeshStandardMaterial,p:FrontPalette,color:string){
  const wood=color==='charred'?p.charredOak:color==='oak'?p.brushedOak:color==='walnut'?p.walnut:undefined;
  m.copy(wood??p.brushedOak);
  if(!wood){m.map=null;m.color.set(doorHex(color));m.roughness=.44;m.metalness=0;}
  m.name=`Front door · ${color.startsWith('#')?color:doorFinishes[color as DoorFinish]?.[0]??color}`;
  m.needsUpdate=true;
}
/** `outside` is the side of the wall that faces the street. The leaf opens away from it, unless the gap says otherwise. */
export function entranceDoor(w:Wall,g:Gap,frame:Frame,outside:1|-1,leaf:Leaf,p:FrontPalette,m:MeshStandardMaterial):Doorway{
  const {main,half,height}=doorLeaves(g,leaf.half/100),t=leafThickness[leaf.style],swingSide=g.swingSide??(outside===1?-1:1);
  const satin=leaf.style==='glazed'?new MeshPhysicalMaterial({name:'Satin etched glass',color:0xf4f7f5,roughness:.48,
    transparent:true,opacity:.6,depthWrite:false,side:DoubleSide}):p.glass;
  function hang(spec:{hinge:number;hand:1|-1;width:number},active:boolean):Pivot{
    const b=new Batch(),o=spec.hand*outside;
    b.at(spec.width/2,0,0,0,()=>{
      frontLeaf(leaf.style,b,spec.width,height,o,p,m,satin,active);
      // The astragal on the opening leaf laps the fixed half leaf outside.
      if(active&&half)b.box(spec.width/2+.002,o*(t/2+.004),.03,.04,.008,height-.05,m,.002);
    });
    const mesh=b.finish(active?'Entrance door':'Entrance half leaf'),closed=spec.hand===1?0:Math.PI;
    mesh.position.set(spec.hinge,0,-w.line);
    mesh.rotation.y=closed;
    return {mesh,closed,swing:swingSide*spec.hand*Math.PI/2};
  }
  const pivots=[hang(main,true)];
  // The half leaf stays bolted, so only the main leaf opens on approach.
  if(half)pivots.push({...hang(half,false),swing:0});
  return {frame,id:g.id??'',center:main.center,width:main.span,kind:'entrance',swingSide,pivots};
}
export { doorJamb };

/** How far a door opens by itself for somebody who stands here, from 0 to 1. x and y are in level metres. */
export function swingAt(d:Doorway,x:number,y:number){
  const {c,s,line}=d.frame,across=c*x+s*y-d.center,normal=-s*x+c*y-line;
  const towardLeaf=d.swingSide*normal>0,hung=d.kind==='entrance'?1:d.pivots.length;
  const range=towardLeaf?d.width/hung+.09:.18;
  const distance=Math.hypot(normal,Math.max(0,Math.abs(across)-d.width/2)*2);
  return 1-MathUtils.smoothstep(distance,range,range+(d.kind==='entrance'?.68:.46));
}
/** Position-driven swing also works with map placement, touch, photos and low frame rates. A door that somebody holds stands as he left it. */
export function positionDoors(doors:readonly Doorway[],walking:boolean,x:number,y:number,leaves?:Object3D[],held:readonly {door:Doorway;at:number}[]=[]){
  let moved=false;
  for(const d of doors){
    const open=held.find(h=>h.door===d)?.at??(walking?swingAt(d,x,y):0);
    for(const leaf of d.pivots){
      const angle=leaf.closed+open*leaf.swing;
      if(leaf.mesh.rotation.y!==angle){leaf.mesh.rotation.y=angle;moved=true;leaves?.push(leaf.mesh);}
    }
  }
  return moved;
}
