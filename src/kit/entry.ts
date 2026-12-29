import { Batch } from './batch';
import { drawer,hinged,wardrobeCase } from './cabinets';
import type { M } from './batch';
import { cushion } from './atelier';
import type { Palette } from './materials';
import { wardrobeHeight,interiorHeight } from './plan';
import { benchLayout } from '../house/entryUnit';

export { benchLayout,cubbyLayout,entryBay,entryDepths,entryUnit,type EntryDesign } from '../house/entryUnit';

type BenchPalette=Pick<Palette,'lacquer'|'inset'|'brushedOak'|'black'|'whiteLinen'|'throwFlax'|'glow'|'leaf'|'leafLight'|'chalk'|'bark'>;
type FrontPalette=Pick<BenchPalette,'lacquer'|'inset'|'black'>;
function pull(b:Batch,x:number,y:number,z:number,length:number,vertical:boolean,m:M){
  const dx=vertical?0:length/2,dz=vertical?length/2:0;
  for(const s of [-1,1])b.rod(x+s*dx,y,z+s*dz,x+s*dx,y-.016,z+s*dz,.005,m);
  b.rod(x-dx,y-.016,z-dz,x+dx,y-.016,z+dz,.006,m,.006,10);
}
function panel(b:Batch,x:number,y:number,base:number,w:number,h:number,p:FrontPalette,omitRail=0){
  const rail=Math.min(.047,w*.12,h*.16);
  b.box(x,y+.010,base,w,.017,h,p.inset,.003);
  for(const s of [-1,1]){
    b.box(x+s*(w/2-rail/2),y-.003,base,rail,.019,h,p.lacquer,.002);
    if(s!==omitRail)b.box(x,y-.003,base+(s===1?h-rail:0),w-2*rail,.019,rail,p.lacquer,.002);
  }
}
// Real storage, concealed leaves and their fixed headers share the same rails.
export function wardrobeFace(b:Batch,x:number,face:number,w:number,h:number,hand:number,p:FrontPalette,part:'full'|'leaf'|'header'='full'){
  if(part!=='header'){
    panel(b,x,face+.013,.073,w-.005,.92-.073,p);
    pull(b,x+hand*(w/2-.052),face-.001,1.135,.228,true,p.black);
  }
  // A fine joint, not a second pair of rails, hides the fixed panel over the passage.
  const bottom=part==='header'?interiorHeight+.002:.925,top=part==='leaf'?h-.002:h-.021;
  panel(b,x,face+.013,bottom,w-.005,top-bottom,p,part==='header'?-1:part==='leaf'?1:0);
}
export function wardrobePanels(w:number){
  const count=Math.max(1,Math.round(w/.53)),span=w/count;
  return Array.from({length:count},(_,j)=>{
    const center=(j+.5)*span-w/2,hand=j%2||j===count-1?-1:1;
    return {center,span,hand,hinge:center-hand*span/2};
  });
}
export function paneledCloset(b:Batch,w:number,d:number,ceil:number,p:FrontPalette){
  const h=wardrobeHeight(ceil);
  wardrobeCase(b,w,d,h,p.lacquer,p.inset);
  b.box(0,.024,0,w-.016,d-.048,.066,p.inset);
  for(const {center,span,hand} of wardrobePanels(w)){
    hinged(b,center,-d/2,span,hand,(leaf,x)=>wardrobeFace(leaf,x,0,span,h,hand,p));
  }
}
export function welcomeBench(b:Batch,w:number,d:number,p:BenchPalette,v:ReturnType<typeof benchLayout>){
  const cx=(v.seat.x+v.seat.X)/2,height=v.soffit-v.seatTop,{reverse}=v;
  for(const s of v.parts)if(!s.storage)b.block(s.r,s.low,s.high-s.low,p[s.finish]);
  for(const {r,doors} of v.towers){
    b.at((r.x+r.X)/2,0,0,0,()=>wardrobeCase(b,r.X-r.x,d,v.h,p.lacquer,p.inset));
    const dw=(r.X-r.x-.018)/doors;
    for(let j=0;j<doors;j++){
      const x=r.x+.009+(j+.5)*dw,hand=j%2?-1:1;
      hinged(b,x,-d/2,dw,hand,(leaf,u)=>wardrobeFace(leaf,u,0,dw,v.h,hand,p));
    }
  }
  b.box(cx,d/2-.009,.066,v.opening,.018,v.seatTop-.10,p.inset);
  b.box(cx,d/2-.009,v.soffit,v.opening,.018,v.h-v.soffit,p.inset);
  for(const z of [.066,v.soffit,v.h-.018])b.box(cx,.009,z,v.opening,d-.054,.018,p.lacquer);
  const drawers=v.opening>.95?2:1,sw=v.opening/drawers;
  for(let j=0;j<drawers;j++){
    const x=v.seat.x+(j+.5)*sw;
    drawer(b,x,-d/2,-1,sw,.075,v.seatTop-.039,d-.065,p.brushedOak,face=>{
      panel(face,0,.013,.075,sw-.005,v.seatTop-.114,p);
      pull(face,0,-.001,v.seatTop-.117,Math.min(.235,sw*.48),false,p.black);
    });
    hinged(b,x,-d/2,sw,j?-1:1,(leaf,u)=>{
      panel(leaf,u,.013,v.soffit+.004,sw-.005,v.h-v.soffit-.025,p);
      pull(leaf,u,-.001,v.soffit+.083,Math.min(.18,sw*.42),false,p.black);
    });
  }
  const boards=Math.round(v.opening/.144);
  for(let j=0;j<boards;j++){
    const dx=v.opening/boards;
    b.box(v.seat.x+(j+.5)*dx,d/2-.035,v.seatTop,dx-.002,.016,height,p.brushedOak,.002);
  }
  for(const side of [-1,1])b.box(cx+side*(v.opening/2-.006),0,v.seatTop,.012,d-.014,height,p.brushedOak,.002);
  b.box(cx,0,v.soffit-.020,v.opening,d-.012,.020,p.brushedOak);
  b.box(cx,-d/2+.008,v.soffit-.044,v.opening,.016,.044,p.brushedOak,.002);
  b.box(cx,-d*.28,v.soffit-.024,v.opening-.074,.016,.004,p.glow);
  if(w>2){
    const X=reverse?v.seat.x+.112:v.seat.X-.112,Y=Math.min(d*.22,d/2-.15),Z=v.seatTop;
    b.cyl(X,Y,Z,.067,.053,.114,p.chalk,28);
    for(let j=0;j<8;j++){
      const a=j*2.39,x=X+.034*Math.cos(a),y=Y+.034*Math.sin(a),h=.195+.031*Math.cos(j);
      b.rod(X,Y,Z+.103,x,y,Z+h,.0024,p.bark,.0016,5);
      b.leaf(x,y,Z+h,a,.070,.034,.024,j%2?p.leaf:p.leafLight);
      b.leaf(x,y,Z+h*.90,a+2.3,.054,.027,.039,p.leaf);
    }
  }
  const sign=reverse?-1:1,px=v.end+sign*(v.opening>.95?.245:.155);
  const shallow=d<.45,back=Math.min(d*.22,d/2-(shallow?.15:.18));
  b.at(px,back,v.seatTop+.009,-sign*8,()=>cushion(b,0,0,0,v.opening>.95?.39:.248,shallow?.12:.15,v.opening>.95?.37:.265,p.whiteLinen,shallow?.024:.045,true));
  if(v.opening>.95&&!shallow)b.at(px+sign*.115,Math.min(d*.045,back-.105),v.seatTop+.012,sign*10,()=>cushion(b,0,0,0,.305,.132,.225,p.throwFlax,.022,true));
}
