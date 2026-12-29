import { useEffect,useRef,useState } from 'react';
import type { Floor } from '../house/model';

export type SheetSource=(floor:Floor)=>Promise<string|undefined>;
/** The picture of the drawing a floor was read from. Whoever gives out its address also takes it back. */
export function useSheet(floor:Floor|undefined,source?:SheetSource){
  const [found,setFound]=useState<{blob:string;url?:string;failed?:boolean}>(),blob=floor?.sheet?.blob,latest=useRef({floor,source});
  latest.current={floor,source};
  useEffect(()=>{
    const {floor:f,source:from}=latest.current;
    if(!blob||!f||!from)return;
    let gone=false;
    from(f).then(url=>{if(!gone)setFound({blob,url,failed:!url});},()=>{if(!gone)setFound({blob,failed:true});});
    return ()=>{gone=true;};
  },[blob]);
  return blob&&source?found?.blob===blob?{url:found.url,failed:!!found.failed,busy:false}:{url:undefined,failed:false,busy:true}:undefined;
}
