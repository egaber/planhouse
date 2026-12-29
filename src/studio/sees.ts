import type { Pt } from '../house/model';
import type { Walk } from '../house/nav';
import type { State } from '../tour/state';

/** Does the visitor already look at this place? Then a tool that is about it need not take him anywhere. */
export function sees(walk:Walk,s:State,level:number,[x,y]:Pt,{most=7,near=.8}={}){
  if(s.mode!=='walk'||s.level!==level||!walk.plans[level])return false;
  const dx=x-s.x,dy=y-s.y,d=Math.hypot(dx,dy);
  if(d>most||d<near||(-Math.sin(s.yaw)*dx+Math.cos(s.yaw)*dy)/d<.8)return false;
  for(let l=.4;l<d-.5;l+=.15)if(!walk.clearAt(s.x+dx*l/d,s.y+dy*l/d,walk.plans[level].z+1.25))return false;
  return true;
}
