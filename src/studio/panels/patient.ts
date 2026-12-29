import { useEffect,useRef,useState } from 'react';

/** Lets a slider run ahead: the garden follows as soon as the hand rests. */
export function usePatient(value:number,commit:(v:number)=>void):[number,(v:number)=>void]{
  const [draft,setDraft]=useState<number>(),last=useRef(commit),timer=useRef(0);
  last.current=commit;
  useEffect(()=>setDraft(undefined),[value]);
  useEffect(()=>()=>window.clearTimeout(timer.current),[]);
  return [draft??value,v=>{setDraft(v);window.clearTimeout(timer.current);timer.current=window.setTimeout(()=>last.current(v),110);}];
}
