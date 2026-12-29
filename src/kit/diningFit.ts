import type { Item } from './plan';

// Where people sit at a table: without anything to draw, so that plans and editors can ask too.
export const tableHeight=.76,chairSize={w:.46,d:.52};
export const round=(i:Pick<Item,'w'|'d'>)=>Math.abs(i.w-i.d)<.06;
/** As many places as the table has room for, unless the owner chose a number. */
export function placesAt(i:Pick<Item,'w'|'d'|'seats'>):4|6|8{
  if(round(i))return i.seats===8?6:i.seats??(i.w>=1.3?6:4);
  return i.seats??(i.w>=1.95?8:i.w>=1.55?6:4);
}
export interface Chair {x:number;y:number;a:number}
export function chairsAt(i:Pick<Item,'w'|'d'|'seats'>):Chair[]{
  const n=placesAt(i);
  if(round(i)){
    const r=i.w/2+(n===6?.10:.02);
    return Array.from({length:n},(_,j)=>{
      const phi=90+j*360/n,rad=phi*Math.PI/180;
      return {x:Math.cos(rad)*r,y:Math.sin(rad)*r,a:phi-90};
    });
  }
  const along=n===4?2:n===6&&i.w<1.75?2:3,ends=n-2*along;
  const pitch=Math.min(.65,(i.w-.08)/along);
  return [-1,1].flatMap(sign=>[
    ...Array.from({length:along},(_,j)=>({x:(j-(along-1)/2)*pitch,y:sign*(i.d/2+.06),a:sign===1?0:180})),
    ...ends?[{x:sign*(i.w/2+.06),y:0,a:-sign*90}]:[],
  ]);
}
