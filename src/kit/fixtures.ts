import type { Batch } from './batch';
import { spinPendant } from './kitchen';
import type { Palette } from './materials';
import type { Pt } from './plan';

/** Light fittings of a level, in its own metres. `height` is above the finished floor. */
export interface Spot {at:Pt;aim:Pt;height:number;intensity:number;mount:number;kind:'downlight'|'pair'|'pendant'|'cylinder'}
export interface Slot {at:Pt;length:number;angle:number;mount:number}
export interface Wash {at:Pt;length:number;angle:number;height:number;source:'hearth'|'niche'|'slot'|'globe'|'perimeter'}
export interface Speaker {at:Pt;mount:number}

export const globeBase=1.23;
const slotHalo=1.58;
export function opalFloorLamp(b:Batch,w:number,d:number,p:Pick<Palette,'black'|'travertine'|'bronze'|'opal'>){
  const foot=d*.49,bottom=1.50-w,rim=.009,r=w/2-rim;
  b.cyl(0,0,0,foot-.010,foot-.010,.012,p.black,36);
  b.turned(0,0,0,[[0,.012],[foot-.005,.012],[foot,.018],[foot,.222],[foot-.004,.228],[0,.228]],p.travertine,48);
  b.cyl(0,0,.228,.022,.025,.012,p.bronze,32);
  b.cyl(0,0,.24,.009,.012,bottom-.24,p.black,20);
  b.cyl(0,0,bottom-.025,.013,.013,.033,p.bronze,24);
  b.tube(Array.from({length:40},(_,j)=>{
    const a=j*Math.PI/20;
    return [r*Math.cos(a),0,bottom+w/2+r*Math.sin(a)];
  }),rim,p.black,true,80);
  b.turned(0,0,globeBase,[[.027,.201],[.027,.211],[.014,.218],[.014,.261],[0,.261]],p.bronze,28);
  b.ball(0,0,globeBase,.208,.208,.208,p.opal,48);
}


export function spotFittings(b:Batch,p:Palette,spots:readonly Spot[],ceilingAt:(at:Pt)=>number){
  for(const {at:[x,y],mount:z,kind} of spots){
    if(kind==='pendant'){
      b.at(x,y,0,0,()=>spinPendant(b,0,ceilingAt([x,y]),.18,p,p.brass,z));
      continue;
    }
    if(kind==='cylinder')b.cyl(x,y,z-.008,.058,.058,.177,p.white,32);
    for(const u of kind==='pair'?[-.113,.113]:[0]){
      b.cyl(x+u,y,z-.008,.061,.059,.008,p.trim,32);
      b.cyl(x+u,y,z-.011,.049,.048,.006,p.black,32);
      b.cyl(x+u,y,z-.013,.033,.030,.004,p.bronze,32);
      b.cyl(x+u,y,z-.014,.024,.026,.003,p.led,28);
      b.disc(x+u,y,z-.017,.46,.46,p.halo);
    }
  }
}
export function speakerFittings(b:Batch,p:Palette,speakers:readonly Speaker[]){
  for(const {at:[x,y],mount} of speakers){
    b.cyl(x,y,mount-.012,.12,.12,.012,p.white,40);
    b.cyl(x,y,mount-.014,.106,.106,.003,p.gunmetal,40);
    for(let n=0;n<9;n++){
      const r=.01+n*.011;
      b.turned(x,y,mount-.015,[[r-.003,0],[r+.003,0],[r+.003,.002]],p.trim,40);
    }
  }
}
export function slotFittings(b:Batch,p:Palette,slots:readonly Slot[]){
  for(const {at:[x,y],angle,length,mount} of slots)b.at(x,y,mount,angle,()=>{
    b.box(0,0,-.011,length,.046,.011,p.gunmetal,.002);
    b.box(0,0,-.013,length-.014,.029,.005,p.led,.002);
    b.disc(0,0,-.015,length*slotHalo,.50,p.halo);
  });
}
/** A strip on the edge of the lowered ceiling, washing the gap above it. */
export function coveFittings(b:Batch,p:Palette,washes:readonly Wash[],clear:number){
  for(const {at:[x,y],angle,length,height,source} of washes)if(source==='perimeter')b.at(x,y,height,angle,()=>{
    b.box(0,0,-.012,length,.014,.012,p.trim);
    b.box(0,0,-.019,length,.011,.007,p.led);
    b.disc(0,0,-.021,length,.19,p.coveGlow);
    b.disc(0,0,clear-height-.001,length,.34,p.coveGlow);
  });
}
