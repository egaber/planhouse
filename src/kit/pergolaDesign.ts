import type { PergolaChoice } from '../house/model';
import { rect,type Rect } from './plan';

export type PergolaMaterial=PergolaChoice['frame'];
/** Centimetres, except for the angle in degrees and the extension in percent. */
export const pergolaRanges={width:[240,1400],depth:[180,500],height:[250,320],gap:[2,25],angle:[0,85],extension:[0,100]} as const;
export type PergolaMeasure=keyof typeof pergolaRanges;
export const defaultPergola:PergolaChoice={
  on:false,type:'slats',align:'center',frame:'aluminum',roof:'oak',frameColor:'black',roofColor:'natural',
  width:800,depth:320,height:300,gap:7,angle:35,extension:100,
};
/** The stretch of the house that the pergola leans on: x along the wall, y = 0 at its face, the garden towards +y. */
export interface Terrace {width:number;depth:number;/** Underside of what reaches out over it, such as a balcony. */under?:number}
export function pergolaOf(d:Partial<PergolaChoice>|undefined,at:Terrace):PergolaChoice{
  const c={...defaultPergola,...d},most={width:Math.floor(at.width*100),depth:Math.floor(at.depth*100),height:Math.round((at.under??9)*100)};
  return {...c,width:Math.max(180,Math.min(c.width,most.width)),depth:Math.max(150,Math.min(c.depth,most.depth)),height:Math.min(c.height,most.height)};
}
// The wall-side rail hangs from the slab. Only the garden edge needs feet.
export function pergolaLayout(d:PergolaChoice,at:Terrace){
  const width=d.width/100,depth=d.depth/100,height=d.height/100;
  const x=Math.max(0,at.width-width)*({west:0,center:.5,east:1}[d.align]);
  const bounds=rect(x,0,x+width,depth);
  // Keep an open central bay even on the full-width design.
  const bays=width>9.6?4:width>6?3:width>4.6?2:1;
  const supports=Array.from({length:bays+1},(_,i)=>x+.09+(width-.18)*i/bays);
  const posts:Rect[]=supports.map(u=>rect(u-.065,bounds.Y-.155,u+.065,bounds.Y-.025));
  return {bounds,posts,supports,width,depth,height,clear:height-.26};
}
