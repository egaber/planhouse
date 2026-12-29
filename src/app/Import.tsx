import './import.css';
import { ArrowLeft,Check as Tick,FileUp,Layers,Plus,Ruler,ScanLine,Trash2,TriangleAlert } from 'lucide-react';
import { useCallback,useEffect,useMemo,useRef,useState,type DragEvent } from 'react';
import { newPlanId } from '../accounts/plans';
import type { StoredPlan,Vault } from '../accounts/types';
import { boundsOf } from '../house/geometry';
import { defaultLayouts,defaultRoof,defaultSite,type Floor,type House,type Pt } from '../house/model';
import { floorArea } from '../house/rooms';
import { PlanDrawing } from '../plan/PlanDrawing';
import { houseOf,storeysOf,type Chosen } from '../reader/assemble';
import { PlanReader,type Progress,type Reading,type Underlay } from '../reader/client';
import { accepts,pagesOf,readable } from '../reader/files';
import type { FoundPlan } from '../reader/floor';
import { Alert,Button,Dialog,Field,Mark,useToast } from './ui';

interface Found {key:string;reading:number;index:number;plan:FoundPlan;use:boolean;storey?:number;underlay?:Underlay;url?:string}
interface Sheet {id:string;name:string;thumb?:string;state:'waiting'|'reading'|'done'|'failed';progress?:Progress;error?:string;readings:readonly Reading[];found:readonly Found[]}
const stages={load:'Opening the plan reader…',look:'Looking for walls, windows and doors…',words:'Reading sizes and room names…',walls:'Putting the walls together…'};
const storeyName=(n:number)=>n===0?'Ground floor':n===-1?'Basement':n<0?`Basement ${-n}`:n===1?'First floor':n===2?'Second floor':n===3?'Third floor':`Floor ${n}`;
const metres=(v:number)=>`${v.toFixed(2)} m`;
const outer=(f:Floor)=>boundsOf(f.walls.flatMap((w):Pt[]=>{const h=w.t/2;return [[Math.min(w.a[0],w.b[0])-h,Math.min(w.a[1],w.b[1])-h],[Math.max(w.a[0],w.b[0])+h,Math.max(w.a[1],w.b[1])+h]];}));

/** From pictures of plans to a house: add drawings, check what was read, build. */
export default function Import({vault,onDone,onEmpty,onCancel}:{
  vault:Vault;
  /** The plan is in the vault. `notes` are things worth a look. */
  onDone(id:string,notes:readonly string[]):void;
  /** The drawing could not be read, or there is none: trace it by hand in the plan editor. */
  onEmpty(id:string):void;
  onCancel():void;
}){
  const [sheets,setSheets]=useState<readonly Sheet[]>([]),[name,setName]=useState(''),[typed,setTyped]=useState(false),[over,setOver]=useState(false),[busy,setBusy]=useState(false),[sizing,setSizing]=useState<{sheet:string;key:string}>();
  const input=useRef<HTMLInputElement>(null),reader=useRef<PlanReader|undefined>(undefined),alive=useRef(true),id=useMemo(newPlanId,[]),{toast,complain}=useToast();
  const change=useCallback((sheet:string,to:Partial<Sheet>|((s:Sheet)=>Partial<Sheet>))=>{if(alive.current)setSheets(all=>all.map(s=>s.id===sheet?{...s,...typeof to==='function'?to(s):to}:s));},[]);
  useEffect(()=>{alive.current=true;return ()=>{alive.current=false;reader.current?.close();reader.current=undefined;};},[]);
  const urls=useRef(new Set<string>()),link=(b:Blob)=>{const u=URL.createObjectURL(b);urls.current.add(u);return u;};
  useEffect(()=>()=>{for(const u of urls.current)URL.revokeObjectURL(u);},[]);

  async function read(sheet:string,picture?:ImageBitmap,ppm?:number,paper?:number){
    change(sheet,{state:'reading',error:undefined,progress:undefined});
    try{
      const r=reader.current??=new PlanReader(),readings=await r.read(sheet,picture,progress=>change(sheet,{progress}),ppm,paper);
      const found=readings.flatMap((q,reading)=>q.plans.map((plan,index):Found=>({key:`${sheet}/${reading}/${index}/${Date.now()}`,reading,index,plan,use:index===0})));
      if(!found.length){change(sheet,{state:'failed',readings:[],found:[],error:'No floor plan was found on this drawing.'});return;}
      // The same plan at another scale keeps what was chosen for it.
      change(sheet,s=>({state:'done',readings,found:found.map(f=>{const old=s.found.find(q=>q.reading===f.reading&&q.index===f.index);return old?{...f,use:old.use,storey:old.storey}:f;})}));
      for(const f of found){
        const underlay=await r.underlay(sheet,f.reading,f.index),url=link(underlay.picture);
        change(sheet,s=>({found:s.found.map(q=>q.key===f.key?{...q,underlay,url}:q)}));
      }
    }catch(e){
      if(alive.current)change(sheet,{state:'failed',error:e instanceof Error?e.message:String(e)});
      if(!reader.current||String(e).includes('reload'))reader.current=undefined;
    }
  }
  async function add(files:readonly File[],called?:string){
    const good=files.filter(readable);
    if(files.length&&!good.length){complain(new Error('Add pictures or PDF files of floor plans.'));return;}
    if(called)setName(called);
    else if(!typed&&!name&&good[0])setName(good[0].name.replace(/\.[^.]+$/,'').replace(/[_-]+/g,' ').slice(0,60));
    for(const file of good){
      const wait=crypto.randomUUID();
      setSheets(all=>[...all,{id:wait,name:file.name,state:'waiting',readings:[],found:[]}]);
      try{
        const pages=await pagesOf(file);
        if(!alive.current)return;
        const made=await Promise.all(pages.map(async(p,i)=>({id:i?crypto.randomUUID():wait,page:p,thumb:link(await small(p.picture))})));
        setSheets(all=>all.flatMap(s=>s.id===wait?made.map(({id,page,thumb}):Sheet=>({id,name:page.name,thumb,state:'waiting',readings:[],found:[]})):[s]));
        for(const {id,page} of made)void read(id,page.picture,undefined,page.paper);
      }catch(e){change(wait,{state:'failed',error:e instanceof Error?e.message:String(e)});}
    }
  }
  /** Drawings of the sample house, printed and read like anybody else's. */
  async function example(){
    setBusy(true);
    try{
      const [{sampleHouse},{paperOf,paperPng}]=await Promise.all([import('./sample'),import('../plan/paper')]),h=sampleHouse();
      const files=await Promise.all(h.floors.map(async(f,i)=>new File([await paperPng(paperOf(f,{dims:true,below:h.floors[i-1],site:h.site}))],`${f.name}.png`,{type:'image/png'})));
      void add(files,'Example house');
    }catch(e){complain(e);}
    finally{setBusy(false);}
  }
  const addNow=useRef(add);addNow.current=add;
  useEffect(()=>{
    const paste=(e:ClipboardEvent)=>{const files=[...e.clipboardData?.files??[]];if(files.length){e.preventDefault();void addNow.current(files);}};
    window.addEventListener('paste',paste);
    return ()=>window.removeEventListener('paste',paste);
  },[]);
  function drop(sheet:string){reader.current?.forget(sheet);setSheets(all=>all.filter(s=>s.id!==sheet));}

  // The sheets say which floor they show. What a person has chosen counts more.
  const all=sheets.flatMap(s=>s.found.map(f=>({sheet:s,...f}))),used=all.filter(f=>f.use),guessed=storeysOf(used.map(f=>f.plan)),storeys=new Map<string,number>();
  for(const f of used)if(f.storey!==undefined)storeys.set(f.key,f.storey);
  used.forEach((f,i)=>{
    if(storeys.has(f.key))return;
    let n=guessed[i];
    while([...storeys.values()].includes(n))n+=n<0?-1:1;
    storeys.set(f.key,n);
  });
  const working=sheets.some(s=>s.state==='waiting'||s.state==='reading'),twice=new Set([...storeys.values()].filter((v,i,a)=>a.indexOf(v)!==i)),order=[...all].sort((a,b)=>(storeys.get(b.key)??-99)-(storeys.get(a.key)??-99)),ready=used.length>0&&!working&&!twice.size;

  async function save(house:House,cover?:Blob){
    const now=Date.now(),plan:StoredPlan={id,name:name.trim()||'My house',address:'',created:now,updated:now,floors:house.floors.length,area:Math.round(house.floors.reduce((s,f)=>s+floorArea(f),0)*10)/10,house,versions:[],...(cover?{cover:await vault.putFile(id,cover)}:{})};
    await vault.save(plan);
  }
  async function build(){
    if(busy||!ready)return;
    setBusy(true);
    try{
      const chosen:Chosen[]=[];
      for(const f of used){
        const u=f.underlay??await reader.current!.underlay(f.sheet.id,f.reading,f.index),blob=await vault.putFile(id,u.picture);
        chosen.push({plan:f.plan,storey:storeys.get(f.key)!,sheet:{blob,width:u.width,height:u.height,scale:u.scale,x:u.x,y:u.y}});
      }
      await save(houseOf(chosen));
      onDone(id,[...new Set(used.flatMap(f=>f.plan.doubts))]);
    }catch(e){complain(e);setBusy(false);}
  }
  /** A plan that nobody could read still helps when it lies under the editor. */
  async function trace(sheet?:Sheet){
    setBusy(true);
    try{
      let under:Floor['sheet'];
      if(sheet?.thumb){
        const picture=await fetch(sheet.thumb).then(r=>r.blob()),size=await createImageBitmap(picture),scale=14/Math.max(size.width,size.height);
        under={blob:await vault.putFile(id,picture),width:size.width,height:size.height,scale,x:0,y:size.height*scale};
        size.close();
      }
      const ground:Floor={id:'G',name:'Ground floor',tag:'G',rise:3.1,clear:2.8,walls:[],rooms:[],pieces:[],flights:[],...(under?{sheet:under}:{})};
      await save({version:1,floors:[ground],ground:0,roof:defaultRoof,site:defaultSite,layouts:defaultLayouts,design:{}});
      onEmpty(id);
    }catch(e){complain(e);setBusy(false);}
  }
  const target=sizing&&all.find(f=>f.sheet.id===sizing.sheet&&f.key===sizing.key);
  return <div className="ph-page ph-import" data-over={over||undefined} onDragOver={e=>{e.preventDefault();setOver(true);}} onDragLeave={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setOver(false);}}
    onDrop={(e:DragEvent)=>{e.preventDefault();setOver(false);void add([...e.dataTransfer.files]);}}>
    <header className="ph-top">
      <div className="ph-brand"><Mark/>Planhouse</div>
      <Button look="quiet" icon={<ArrowLeft/>} onClick={onCancel}>My plans</Button>
    </header>
    <main>
      <div className="ph-import-head">
        <h1 className="ph-title-small">{sheets.length?'Check the floors':'Add the drawings of your house'}</h1>
        <p className="ph-lead">{sheets.length?'Compare each floor with your drawing. Walls, doors and rooms can also be corrected later.':'One picture or PDF for each floor, or a sheet with several plans. Scans, photographs and screenshots all work.'}</p>
      </div>
      <input ref={input} type="file" multiple accept={accepts} hidden aria-label="Drawings" onChange={e=>{const files=[...e.target.files??[]];e.target.value='';void add(files);}}/>
      {!sheets.length?<>
        <button type="button" className="ph-dropzone" onClick={()=>input.current?.click()}>
          <span><FileUp/></span><strong>Choose files or drop them here</strong><small>PNG, JPEG, WebP, PDF · or paste a screenshot</small>
        </button>
        <ul className="ph-tips">
          <li><ScanLine/><span><b>Straight and sharp.</b> Lay a print flat and take the picture from above, without shadows.</span></li>
          <li><Ruler/><span><b>With dimensions.</b> Written sizes tell the reader the exact scale. Otherwise you enter one length.</span></li>
          <li><Layers/><span><b>All floors.</b> Basement to attic, in any order. They are placed on top of each other by their walls and stairs.</span></li>
        </ul>
        <div className="ph-row">
          <Button look="quiet" busy={busy} onClick={()=>void example()}>Try it with example drawings</Button>
          <Button look="quiet" busy={busy} onClick={()=>void trace()}>Start with an empty plan instead</Button>
        </div>
      </>:<>
        <div className="ph-import-bar">
          <Field label="Name of the house" value={name} maxLength={80} dir="auto" onChange={e=>{setName(e.target.value);setTyped(true);}}/>
          <Button icon={<Plus/>} onClick={()=>input.current?.click()}>Add drawings</Button>
        </div>
        <ul className="ph-floors">
          {sheets.filter(s=>s.state!=='done').map(s=><li key={s.id} className="ph-floor" data-state={s.state}>
            <div className="ph-floor-picture">{s.thumb&&<img src={s.thumb} alt=""/>}{s.state!=='failed'&&<i className="ph-scan"/>}</div>
            <div className="ph-floor-text">
              <h2 dir="auto">{s.name}</h2>
              {s.state==='failed'?<>
                <Alert>{s.error}</Alert>
                <p className="ph-note">Crop the picture to the plan and use one where the lines are clear. You can also trace this drawing by hand.</p>
                <div className="ph-row"><Button busy={busy} onClick={()=>void trace(s)}>Trace it by hand</Button><Button look="quiet" icon={<Trash2/>} onClick={()=>drop(s.id)}>Remove</Button></div>
              </>:<div role="status"><p>{s.progress?stages[s.progress.stage]:s.state==='waiting'?'Opening the file…':'Waiting for its turn…'}</p>
                <progress max={1} value={s.progress?({load:0,look:.05,words:.7,walls:.95}[s.progress.stage]+s.progress.share*({load:.05,look:.65,words:.25,walls:.05}[s.progress.stage])):undefined} aria-label={`Reading ${s.name}`}/></div>}
            </div>
          </li>)}
          {order.map(f=>{
            const b=outer(f.plan.floor),r=f.sheet.readings[f.reading],windows=f.plan.floor.walls.flatMap(w=>w.openings),doors=windows.filter(o=>o.kind==='door'||o.kind==='double'||o.kind==='entrance').length,n=storeys.get(f.key),u=f.underlay,m=1.6;
            return <li key={f.key} className="ph-floor" data-state={f.use?'done':'off'}>
              <div className="ph-floor-picture">
                <svg viewBox={`${b.x-m} ${-b.Y-m} ${b.X-b.x+2*m} ${b.Y-b.y+2*m}`} role="img" aria-label={`Walls and openings read from ${f.sheet.name}`}>
                  {f.url&&u&&<image href={f.url} x={u.x} y={-u.y} width={u.width*u.scale} height={u.height*u.scale} preserveAspectRatio="none"/>}
                  <PlanDrawing floor={f.plan.floor} detail="plain" tone="overlay" labels={false}/>
                </svg>
              </div>
              <div className="ph-floor-text">
                <div className="ph-floor-name">
                  {f.use?<select aria-label="Which floor is this?" value={n} data-twice={n!==undefined&&twice.has(n)||undefined} onChange={e=>change(f.sheet.id,s=>({found:s.found.map(q=>q.key===f.key?{...q,storey:+e.target.value}:q)}))}>
                    {[-3,-2,-1,0,1,2,3,4,5,6].map(k=><option key={k} value={k}>{storeyName(k)}</option>)}
                  </select>:<h2>Not used</h2>}
                  <label className="ph-check"><input type="checkbox" checked={f.use} onChange={e=>change(f.sheet.id,s=>({found:s.found.map(q=>q.key===f.key?{...q,use:e.target.checked}:q)}))}/><span>Use</span></label>
                </div>
                <p dir="auto" className="ph-floor-file">{f.sheet.name}</p>
                <p>{Math.round(f.plan.area)} m² · {f.plan.floor.rooms.length} rooms · {doors} doors · {windows.filter(o=>o.kind==='window'||o.kind==='sliding').length} windows{f.plan.floor.flights.length?' · stairs':''}</p>
                {n!==undefined&&twice.has(n)&&<Alert>Two drawings have the same floor. Choose another one.</Alert>}
                <div className="ph-size" data-doubt={r.from==='shapes'||undefined}>
                  {r.from==='shapes'?<TriangleAlert/>:<Tick/>}
                  <span><b>{metres(b.X-b.x)} × {metres(b.Y-b.y)}</b> {r.from==='numbers'?`outside · from ${r.agree} sizes on the drawing`:r.from==='areas'?'outside · from the areas written in the rooms':r.from==='person'?'outside · at the length you gave':'is only an estimate. No sizes could be read.'}</span>
                  <Button look="quiet" icon={<Ruler/>} onClick={()=>setSizing({sheet:f.sheet.id,key:f.key})}>{r.from==='shapes'?'Set the size':'Change'}</Button>
                </div>
              </div>
            </li>;
          })}
        </ul>
        <div className="ph-import-foot">
          <p className="ph-note">Your drawings are read in this browser. They are not sent to anybody.</p>
          <Button look="primary" busy={busy} disabled={!ready} onClick={()=>void build()}>{busy?'Building…':used.length>1?`Build the house · ${used.length} floors`:'Build the house'}</Button>
        </div>
      </>}
    </main>
    {target?.underlay&&target.url&&<SizeDialog floor={target.plan.floor} underlay={target.underlay} url={target.url} onClose={()=>setSizing(undefined)} onSize={factor=>{
      // The same number of pixels is now a different number of metres.
      const r=target.sheet.readings[target.reading];
      setSizing(undefined);void read(target.sheet.id,undefined,r.ppm*factor);
    }}/>}
    {over&&<div className="ph-drop"><strong>Drop the drawings here</strong></div>}
    {toast}
  </div>;
}
async function small(p:ImageBitmap):Promise<Blob>{
  // Large enough to trace by hand.
  const k=Math.min(1,2400/Math.max(p.width,p.height)),c=new OffscreenCanvas(Math.round(p.width*k),Math.round(p.height*k)),g=c.getContext('2d')!;
  g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.imageSmoothingQuality='high';g.drawImage(p,0,0,c.width,c.height);
  return c.convertToBlob({type:'image/webp',quality:.85});
}

/** Two points on the drawing and the real distance between them. */
function SizeDialog({floor,underlay:u,url,onSize,onClose}:{floor:Floor;underlay:Underlay;url:string;onSize:(factor:number)=>void;onClose:()=>void}){
  const w=u.width*u.scale,h=u.height*u.scale,[view,setView]=useState({x:u.x,y:-u.y,w,h}),[points,setPoints]=useState<Pt[]>([]),[length,setLength]=useState(''),svg=useRef<SVGSVGElement>(null),drag=useRef<{x:number;y:number;moved:boolean;view:typeof view;point?:number}|undefined>(undefined);
  const at=(e:{clientX:number;clientY:number}):Pt=>{const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.current!.getScreenCTM()!.inverse());return [p.x,p.y];};
  const zoom=useCallback((k:number,[x,y]:Pt)=>setView(v=>{const W=Math.max(w/14,Math.min(w,v.w*k)),q=W/v.w;return {x:x-(x-v.x)*q,y:y-(y-v.y)*q,w:W,h:v.h*q};}),[w]);
  useEffect(()=>{
    const s=svg.current!,wheel=(e:WheelEvent)=>{e.preventDefault();zoom(e.deltaY>0?1.18:1/1.18,at(e));};
    s.addEventListener('wheel',wheel,{passive:false});
    return ()=>s.removeEventListener('wheel',wheel);
  },[zoom]);
  const [a,b]=points,now=a&&b?Math.hypot(a[0]-b[0],a[1]-b[1]):0,real=(()=>{const v=+length.replace(',','.').replace(/[^\d.]/g,'');return /cm/i.test(length)||v>60?v/100:v;})(),good=now>0&&real>=.2&&real<200;
  const r=view.w/90;
  return <Dialog title="Set the size" onClose={onClose}>
    <p className="ph-note">Click both ends of a length that you know, for example a wall with its size written beside it. Scroll or use the buttons to zoom, and drag to move the drawing.</p>
    <svg ref={svg} className="ph-size-view" viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} onPointerDown={e=>{
      e.currentTarget.setPointerCapture(e.pointerId);
      const p=at(e),near=points.findIndex(q=>Math.hypot(q[0]-p[0],q[1]-p[1])<r*2);
      drag.current={x:e.clientX,y:e.clientY,moved:false,view,point:near<0?undefined:near};
    }} onPointerMove={e=>{
      const d=drag.current;if(!d)return;
      if(!d.moved&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;
      d.moved=true;
      if(d.point!==undefined){const p=at(e);setPoints(all=>all.map((q,i)=>i===d.point?p:q));return;}
      const k=d.view.w/svg.current!.getBoundingClientRect().width;
      setView({...d.view,x:d.view.x-(e.clientX-d.x)*k,y:d.view.y-(e.clientY-d.y)*k});
    }} onPointerUp={e=>{const d=drag.current;drag.current=undefined;if(d&&!d.moved){const p=at(e);setPoints(all=>all.length===1?[all[0],p]:[p]);}}} role="img" aria-label="The drawing. Click two points.">
      <image href={url} x={u.x} y={-u.y} width={w} height={h} preserveAspectRatio="none"/>
      <g opacity=".35"><PlanDrawing floor={floor} detail="plain" tone="overlay" labels={false}/></g>
      {a&&b&&<line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} className="ph-size-line" strokeWidth={r*.28}/>}
      {points.map((p,i)=><g key={i} className="ph-size-end" transform={`translate(${p[0]} ${p[1]})`}><circle r={r} fillOpacity=".25"/><path d={`M${-r*1.6} 0H${r*1.6}M0 ${-r*1.6}V${r*1.6}`} strokeWidth={r*.16}/></g>)}
    </svg>
    <div className="ph-row"><Button onClick={()=>zoom(1/1.5,[view.x+view.w/2,view.y+view.h/2])}>Zoom in</Button><Button onClick={()=>zoom(1.5,[view.x+view.w/2,view.y+view.h/2])}>Zoom out</Button></div>
    <form className="ph-form" onSubmit={e=>{e.preventDefault();if(good)onSize(now/real);}}>
      <Field label="Real length in metres" inputMode="decimal" value={length} placeholder="3.50" disabled={!b} onChange={e=>setLength(e.target.value)} hint={!a?'Click the first point.':!b?'Click the second point.':`These points are ${metres(now)} apart at the moment.`}/>
      <div className="ph-pair"><Button onClick={onClose}>Cancel</Button><Button type="submit" look="primary" disabled={!good}>Read again at this size</Button></div>
    </form>
  </Dialog>;
}
