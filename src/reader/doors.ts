import { lengthOf,way,type Bar,type Gap,type Spot } from './bars';
import type { Sight } from './sight';

/** How a door opens: the side is 1 for the left of the wall's direction as seen on the finished plan. */
export interface Leaf {side:1|-1;/** Jamb with the hinges; 'both' for a pair of leaves. */hinge:'a'|'b'|'both';sure:number}

const at=(map:Uint8Array,hw:number,hh:number,x:number,y:number)=>{const X=Math.floor(x/2),Y=Math.floor(y/2);return X<0||Y<0||X>=hw||Y>=hh?0:map[Y*hw+X];};
/** Look for the quarter circle that a door sweeps on either side of its wall. */
export function leafOf(b:Bar,g:Gap,{swing,hw,hh}:Pick<Sight,'swing'|'hw'|'hh'>,ppm:number):Leaf|undefined{
  const u=way(b),w=g.to-g.from,l=lengthOf(b);
  if(w<=0||g.from<-1||g.to>l+1)return;
  let best:Leaf|undefined;
  for(const side of [1,-1] as const){
    // Left of the direction, once y is turned to run up.
    const n:Spot=[u[1]*side,-u[0]*side],cells=16;
    let near=0,far=0,farAt=0,farAll=0,nearAll=0,half=[0,0];
    for(let i=0;i<cells;i++)for(let j=0;j<cells;j++){
      const s=(i+.5)/cells,v=(j+.5)/cells,x=b.a[0]+u[0]*(g.from+w*s)+n[0]*(b.t/2+w*v),y=b.a[1]+u[1]*(g.from+w*s)+n[1]*(b.t/2+w*v),on=at(swing,hw,hh,x,y)>127;
      if(v<.5){nearAll++;if(on){near++;half[s<.5?0:1]++;}}
      else if(v>.56){farAll++;if(on){far++;farAt+=s;}}
    }
    const cover=near/nearAll,deep=far/farAll;
    if(cover<.3)continue;
    // The sweep of a pair of leaves is only half as deep as the opening is wide.
    const pair=w>1.05*ppm&&deep<.12&&Math.min(...half)>nearAll*.15,sure=pair?cover:cover*.5+Math.min(1,deep/.5)*.5;
    if(!best||sure>best.sure)best={side,sure,hinge:pair?'both':(far>4?farAt/far:half[0]>half[1]?.3:.7)<.5?'a':'b'};
  }
  return best;
}
