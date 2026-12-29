import { useEffect,useRef,useState } from 'react';
import type { House } from '../house/model';
import type { PanelProps } from './panels/types';

type Change=(h:House)=>House;
/**
 * A slider moves faster than a house can be built. Its change shows in the numbers and drawings of a tool
 * at once, and becomes part of the document when the hand rests for a moment.
 */
export function useTrial(house:House,edit:PanelProps['edit']){
  const [trial,setTrial]=useState<House>(),timer=useRef<ReturnType<typeof setTimeout>>(undefined),next=useRef<[Change,string,string]>(undefined),write=useRef(edit);
  write.current=edit;
  const settle=()=>{
    clearTimeout(timer.current);
    const now=next.current;
    next.current=undefined;
    if(now)write.current(...now);
  };
  useEffect(()=>{if(!next.current)setTrial(undefined);},[house]);
  useEffect(()=>settle,[]);
  function attempt(change:Change,note:string,gesture:string){
    if(next.current&&next.current[2]!==gesture)settle();
    next.current=[change,note,gesture];setTrial(change(house));
    clearTimeout(timer.current);timer.current=setTimeout(settle,120);
  }
  return [trial??house,attempt] as const;
}
