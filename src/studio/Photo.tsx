import { useEffect,useRef,useState } from 'react';
import { Aperture,Copy,CopyCheck,Download } from 'lucide-react';
import { formats,png,refinePhoto,type Format,type PhotoProgress } from '../kit/photograph';
import { clock } from '../kit/solar';
import type { State } from '../tour/state';
import type { Tour } from '../tour/tour';

export const lightLabels={day:'Daylight',late:'Golden hour',night:'Night'} as const;
const slug=(text:string)=>text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-|-$/g,'');
function photoName(plan:string,{spot,light,solar}:State){
  return [plan,spot,solar?`${solar.date}-${clock(solar.minute).replace(':','')}`:light].map(slug).filter(Boolean).join('-')+'.png';
}
export function download(data:Blob,name:string){
  const link=document.createElement('a'),url=URL.createObjectURL(data);
  link.download=name;link.href=url;link.click();
  // Give the browser time to start reading before the picture is released.
  window.setTimeout(()=>URL.revokeObjectURL(url),10000);
}
const reason=(e:unknown)=>e instanceof Error?e.message:String(e);

export function SaveImageButton({tour,plan,onError}:{tour:Tour;plan:string;onError:(text:string)=>void}){
  const [saving,setSaving]=useState(false);
  async function save(){
    setSaving(true);
    try{download(await tour.snapshot(),photoName(plan,tour.state));}
    catch(e){onError(`The picture could not be saved: ${reason(e)}`);}
    finally{setSaving(false);}
  }
  return <button className="saveImage" aria-label="Save image" title="Download this view as a PNG without controls (1920 px)"
    disabled={saving} aria-busy={saving} onClick={save}><Download/><span>{saving?'Saving…':'Save image'}</span></button>;
}

export function CopyImageButton({tour,onError}:{tour:Tour;onError:(text:string)=>void}){
  const [status,setStatus]=useState<'ready'|'copying'|'copied'>('ready'),reset=useRef(0);
  useEffect(()=>()=>window.clearTimeout(reset.current),[]);
  async function copy(){
    window.clearTimeout(reset.current);setStatus('copying');
    let refused=false,trouble:unknown;
    try{
      if(!navigator.clipboard?.write||typeof ClipboardItem==='undefined')throw new Error('this browser cannot put pictures on the clipboard. Use Save image instead.');
      // Start the write within the click, then draw once the busy label is on the screen.
      // Some browsers withdraw clipboard access if a long drawing delays the request.
      const image=new Promise<void>(paint=>requestAnimationFrame(()=>window.setTimeout(paint))).then(()=>{
        if(refused)throw new Error('the clipboard refused the picture.');
        return tour.snapshot();
      }).catch(e=>{trouble=e;throw e;});
      image.catch(()=>{});
      await navigator.clipboard.write([new ClipboardItem({'image/png':image})]);
      setStatus('copied');reset.current=window.setTimeout(()=>setStatus('ready'),2000);
    }catch(e){
      refused=true;setStatus('ready');
      onError(`The picture could not be copied: ${reason(trouble??e)}`);
    }
  }
  return <button className="copyImage" aria-label={status==='copied'?'Image copied':'Copy image'} title="Copy this view to the clipboard as a PNG without controls (1920 px)"
    disabled={status==='copying'} aria-busy={status==='copying'} onClick={copy}>
    {status==='copied'?<CopyCheck/>:<Copy/>}<span>{status==='copying'?'Copying…':status==='copied'?'Copied':'Copy'}</span>
  </button>;
}

/** The clean picture of the current view, and a ray-traced one for whoever has the time. */
export function PhotoStudio({tour,plan}:{tour:Tour;plan:string}){
  const [url,setUrl]=useState(''),[format,setFormat]=useState<Format>('gallery'),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const [progress,setProgress]=useState<PhotoProgress|null>(null),[caption,setCaption]=useState('Preparing a clean snapshot');
  const preview=useRef<HTMLCanvasElement>(null),abort=useRef<AbortController|null>(null),alive=useRef(false),last=useRef('');
  function show(blob:Blob){const next=URL.createObjectURL(blob);if(last.current)URL.revokeObjectURL(last.current);last.current=next;setUrl(next);}
  useEffect(()=>{
    alive.current=true;tour.pause(true);
    const timer=setTimeout(()=>{tour.snapshot().then(blob=>{
      if(alive.current){show(blob);setCaption('Clean snapshot · 1920 px');}
    }).catch(e=>{if(alive.current)setError(`No snapshot: ${reason(e)}`);});},0);
    return ()=>{alive.current=false;clearTimeout(timer);abort.current?.abort();if(last.current)URL.revokeObjectURL(last.current);};
  },[tour]);
  async function refine(){
    if(abort.current||!preview.current)return;
    const ctl=new AbortController();abort.current=ctl;setError('');setBusy(true);setProgress({stage:'Starting the photo renderer',samples:0,target:formats[format].samples});
    try{
      const count=await refinePhoto(tour.photoSet(),preview.current,format,ctl.signal,p=>{if(alive.current)setProgress(p);});
      if(count&&alive.current){
        const blob=await png(preview.current);
        if(alive.current){show(blob);setCaption(`${formats[format].edge} px · ${count} ray-traced samples${ctl.signal.aborted?' · stopped early':''}`);}
      }
    }catch(e){if(alive.current)setError(`${reason(e)} The previous picture is unchanged.`);}
    finally{abort.current=null;if(alive.current){setBusy(false);setProgress(null);}}
  }
  const tracing=busy&&(progress?.samples??0)>0,{spot,solar,light}=tour.state;
  return <section className="studio">
    <figure className="photoFrame">
      {url&&<img hidden={tracing} src={url} alt={`The house in 3D: ${spot}`}/>}
      <canvas hidden={!tracing} ref={preview} aria-label="Ray-traced photograph in progress"/>
      {!url&&!error&&<p>Drawing this view without the controls…</p>}
    </figure>
    <div className="photoCaption"><span>{spot} <b>/</b> {solar?`${solar.date} · ${clock(solar.minute)}`:lightLabels[light]}</span><span>{caption}</span></div>
    <div className="photoControls"><label>Refinement <select aria-label="Photo quality" value={format} disabled={busy} onChange={e=>{const v=e.target.value;if(Object.hasOwn(formats,v))setFormat(v as Format);}}>
      {Object.entries(formats).map(([v,f])=><option key={v} value={v}>{f.label}</option>)}</select></label>
      {busy?<button onClick={()=>abort.current?.abort()}>{tracing?'Finish early':'Cancel refinement'}</button>:<button disabled={!url} onClick={refine}><Aperture/>Refine lighting</button>}
      {url&&!busy&&<a className="savePhoto" href={url} download={photoName(plan,tour.state)}><Download/>Save PNG</a>}
    </div>
    <p className="photoStatus" role="status">{error||(busy?`${progress?.stage} · ${progress?.samples??0} / ${progress?.target??0} samples`:'Save this view now, or refine it here for bounced light, soft shadows and reflections of the actual room. Higher settings take longer.')}</p>
    {busy&&progress&&<progress value={progress.samples} max={progress.target} aria-label="Photo refinement"/>}
  </section>;
}