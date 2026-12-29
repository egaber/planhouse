import type { DoorStyle } from '../house/model';
import type { Gap } from './plan';

export type { DoorStyle } from '../house/model';
export const doorStyles=[
  ['paneled','Paneled','Charred oak with two framed panels and a long brass pull'],
  ['rustic','Rustic','Country plank door with a six-light window and iron strap hinges'],
  ['modern','Modern','Flush slab with inlaid steel lines and a full-height pull'],
  ['glazed','Glazed','Slim frame with satin glass lights and a brass lever'],
] as const satisfies readonly (readonly [DoorStyle,string,string])[];
export const doorFinishes={
  charred:['Charred oak','#3d3934'],oak:['Natural oak','#b78f5f'],walnut:['Walnut','#6f5340'],
  black:['Black','#26282a'],white:['White','#f2f0ea'],sage:['Sage green','#8c9a84'],
  petrol:['Petrol blue','#2f505a'],oxblood:['Oxblood red','#6c2c27'],
} as const;
export type DoorFinish=keyof typeof doorFinishes;
export const woodFinishes:readonly DoorFinish[]=['charred','oak','walnut'];
/** Centimetres. */
export const doorRanges={width:[80,130],half:[30,70],height:[200,300]} as const;
export const doorHex=(c:string)=>c.startsWith('#')?c:doorFinishes[c as DoorFinish]?.[1]??doorFinishes.charred[1];
export function readDoorColor(value:string):string|undefined{
  if(Object.hasOwn(doorFinishes,value))return value;
  const rgb=value.match(/^#?([0-9a-f]{6})$/i);
  return rgb?`#${rgb[1].toLowerCase()}`:undefined;
}

// Leaves inside the 4.5 cm jambs, measured along the wall. The main leaf hangs on
// the hinge jamb; a half leaf hangs on the other one.
export const doorJamb=.045;
export function doorLeaves(gap:Pick<Gap,'at'|'w'|'h'|'hinge'>,halfWidth:number){
  const hand:1|-1=gap.hinge==='hi'?-1:1,pair=halfWidth>.15&&halfWidth<gap.w-.5,span=pair?gap.w-halfWidth:gap.w;
  const near=hand===1?gap.at:gap.at+gap.w,far=hand===1?gap.at+gap.w:gap.at;
  const meet=near+hand*span,hinge=near+hand*doorJamb;
  const main={hinge,hand,width:pair?span-doorJamb-.0015:gap.w-2*doorJamb,center:near+hand*span/2,span};
  const half=pair?{hinge:far-hand*doorJamb,hand:-hand as 1|-1,width:Math.abs(far-meet)-doorJamb-.0015}:undefined;
  return {main,half,meet,height:gap.h-.052};
}
/** The bolted half leaf is solid when walking: its extent along the wall. */
export function halfLeafSpan(gap:Pick<Gap,'at'|'w'|'h'|'hinge'>,halfWidth:number):[number,number]|undefined{
  const half=doorLeaves(gap,halfWidth).half;
  if(!half)return;
  const a=half.hinge,b=half.hinge+half.hand*half.width;
  return [Math.min(a,b),Math.max(a,b)];
}
