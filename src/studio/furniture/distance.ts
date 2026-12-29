import type { Vector3 } from 'three';
import type { Pt } from '../../house/model';
import type { Annotator } from '../../kit/measure';

/** A distance in a picture of the given size in pixels. Its label makes way for those that are there already. */
export function drawDistance(m:Annotator,[w,h]:Pt,a:Vector3,b:Vector3,text:string){
  m.line(a,b,'dim',undefined,{ticks:true});
  const s=m.segment(a,b);
  if(!s)return;
  const [[x,y],[X,Y]]=s,step=Math.max(.1,26/Math.max(1,Math.hypot(X-x,Y-y)));
  // From the middle of the line to both sides.
  for(let i=0;i<9;i++){
    const k=.5+(i%2?1:-1)*Math.ceil(i/2)*step,p=x+(X-x)*k,q=y+(Y-y)*k;
    if(p>14&&q>14&&p<w-14&&q<h-14&&m.tag([p,q],text,'dimTag'))return;
  }
}
