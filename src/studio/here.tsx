import { useSyncExternalStore,type ReactNode } from 'react';

/** Where the visitor stands and looks. It changes with every step, so only the maps follow it, not the whole page. */
export interface Place {level:number;x:number;y:number;yaw:number}
let place:Place={level:0,x:0,y:0,yaw:0};
const followers=new Set<()=>void>();
function follow(f:()=>void){followers.add(f);return ()=>{followers.delete(f);};}
export function moveTo({level,x,y,yaw}:Place){
  place={level,x,y,yaw};
  for(const f of followers)f();
}
export const Here=({children}:{children:(p:Place)=>ReactNode})=>children(useSyncExternalStore(follow,()=>place));