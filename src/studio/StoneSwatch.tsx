import { useEffect,useRef,useState } from 'react';
import { stoneSheet } from '../kit/stoneMaps';
import { recipeOf,stoneById,type StonePick } from '../kit/stones';
import { drawLater } from './StylePreview';
import './stoneSwatch.css';

const drawn=new Map<string,string>();
function draw(pick:StonePick,wide:boolean){
  const size=wide?512:256,{color}=stoneSheet(recipeOf(pick),size),c=document.createElement('canvas'),g=c.getContext('2d')!;
  // A small sample shows about 1.1 × 0.8 m, large enough to read both the dressing and the joints. The wide one is twice that.
  if(wide){c.width=448;c.height=210;g.drawImage(color,32,132,448,210,0,0,c.width,c.height);}
  else{c.width=176;c.height=132;g.drawImage(color,34,62,117,88,0,0,c.width,c.height);}
  return c.toDataURL('image/jpeg',.86);
}
/** A stone as it will look on the wall. It is drawn here, from its colours, once it comes into view. */
export function StoneSwatch({pick,alt='',wide=false}:{pick:StonePick;alt?:string;wide?:boolean}){
  const key=`${pick.stone}.${pick.finish}.${pick.laying}.${wide}`,ref=useRef<HTMLSpanElement>(null),[url,setUrl]=useState(()=>drawn.get(key)??'');
  useEffect(()=>{
    setUrl(drawn.get(key)??'');
    if(drawn.has(key))return;
    let live=true;
    const sight=new IntersectionObserver(entries=>{
      if(!entries.some(e=>e.isIntersecting))return;
      sight.disconnect();
      drawLater(()=>{
        if(!live)return;
        if(!drawn.has(key))drawn.set(key,draw(pick,wide));
        setUrl(drawn.get(key)!);
      });
    },{rootMargin:'160px'});
    sight.observe(ref.current!);
    return ()=>{live=false;sight.disconnect();};
  },[key]);
  return <span ref={ref} className="stonePhoto" data-wide={wide||undefined} style={{background:`#${stoneById(pick.stone)!.tones[0].toString(16).padStart(6,'0')}`}}>{url&&<img src={url} alt={alt}/>}</span>;
}
