/// <reference lib="webworker" />
import { InferenceSession,Tensor,env } from 'onnxruntime-web/wasm';
import runtime from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { evenLight,onPaper,warp } from './picture';
import { readPicture,type Reading,type Stage } from './read';
import type { Scribe } from './lines';
import type { Engine,Picture } from './sight';

/** Reads drawings beside the page, so that it stays responsive. Nothing leaves the browser. */
export type Ask=
  |{kind:'open';base:string}
  |{kind:'read';id:string;picture?:ImageBitmap;ppm?:number;paper?:number}
  |{kind:'cut';id:string;reading:number;plan:number}
  |{kind:'forget';id:string};
/** The drawing under a plan: `scale` metres a pixel, with its upper left corner at x, y of the plan. */
export interface Underlay {picture:Blob;width:number;height:number;scale:number;x:number;y:number}
export type Answer=
  |{kind:'loading';share:number}
  |{kind:'ready'}
  |{kind:'progress';id:string;stage:Stage;share:number}
  |{kind:'done';id:string;readings:Reading[]}
  |{kind:'cut';id:string;reading:number;plan:number;underlay:Underlay}
  |{kind:'failed';id?:string;message:string};

const say=(a:Answer)=>self.postMessage(a),pictures=new Map<string,{picture:Picture;readings:Reading[]}>();
let tools:Promise<{engine:Engine;scribe:Scribe}>|undefined;

async function fetched(url:string,got:(bytes:number)=>void):Promise<Uint8Array>{
  const r=await fetch(url);
  if(!r.ok||!r.body)throw new Error(`The plan reader could not be loaded (${r.status}). Check your internet connection and try again.`);
  const parts:Uint8Array[]=[];
  for(const reader=r.body.getReader();;){
    const {done,value}=await reader.read();
    if(done)break;
    parts.push(value);got(value.length);
  }
  const all=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));
  let at=0;
  for(const p of parts){all.set(p,at);at+=p.length;}
  return all;
}
async function open(base:string){
  // Sizes of the files to come, so that the bar moves evenly.
  const sizes=[14.9e6,3.1e6,2.4e6],all=sizes.reduce((a,b)=>a+b,0);
  let seen=0;
  const got=(n:number)=>{seen+=n;say({kind:'loading',share:Math.min(.99,seen/all)});};
  const [wasm,plan,words]=await Promise.all([fetched(runtime,got),fetched(base+'reader/plan.onnx',got),fetched(base+'reader/words.onnx',got)]);
  env.wasm.wasmBinary=wasm.buffer as ArrayBuffer;
  // Several threads need a page that is isolated from all others.
  env.wasm.numThreads=self.crossOriginIsolated?Math.min(8,navigator.hardwareConcurrency||4):1;
  const start=(model:Uint8Array)=>InferenceSession.create(model,{executionProviders:['wasm'],graphOptimizationLevel:'all'}),eyes=await start(plan),reading=await start(words);
  const engine:Engine={async run(sheet,w,h){
    const input=new Tensor('float32',sheet,[1,3,h,w]),o=await eyes.run({sheet:input});
    const out={fine:o.fine.data as Float32Array,coarse:o.coarse.data as Float32Array,scale:o.scale.data as Float32Array};
    input.dispose();
    return out;
  }};
  const scribe:Scribe={async read(ink,n,w){return (await reading.run({line:new Tensor('float32',ink,[n,1,40,w])})).letters.data as Float32Array;}};
  say({kind:'ready'});
  return {engine,scribe};
}

function pixels(picture:ImageBitmap):Picture{
  const {width:w,height:h}=picture,c=new OffscreenCanvas(w,h).getContext('2d',{willReadFrequently:true})!;
  c.drawImage(picture,0,0);picture.close();
  return {w,h,rgba:c.getImageData(0,0,w,h).data};
}
async function read(id:string,given:ImageBitmap|undefined,ppm?:number,paper?:number){
  if(!tools)throw new Error('The plan reader is not open yet.');
  const {engine,scribe}=await tools;
  if(given){const picture=evenLight(onPaper(pixels(given)));pictures.set(id,{picture,readings:[]});}
  const kept=pictures.get(id);
  if(!kept)throw new Error('This drawing is no longer here. Add it again.');
  kept.readings=await readPicture(engine,scribe,kept.picture,{ppm,paper},(stage,share)=>say({kind:'progress',id,stage,share}));
  say({kind:'done',id,readings:kept.readings});
}
/** The drawing under one plan with some room around it, straightened like the plan itself. */
async function cut(id:string,reading:number,plan:number){
  const kept=pictures.get(id),r=kept?.readings[reading],p=r?.plans[plan];
  if(!kept||!r||!p)throw new Error('This drawing is no longer here. Add it again.');
  const v=r.view,around=3*p.ppm,x0=Math.max(0,p.box[0]-around),y0=Math.max(0,p.box[1]-around),x1=Math.min(v.w,p.box[2]+around),y1=Math.min(v.h,p.box[3]+around),wide=x1-x0,tall=y1-y0;
  // As sharp as the original, up to a size that every graphics card can show.
  const k=Math.min(1/v.scale,3200/Math.max(wide,tall),110/p.ppm),w=Math.round(wide*k),h=Math.round(tall*k),c=Math.cos(v.angle),s=Math.sin(v.angle),dx=((x0+x1)/2-v.w/2)/v.scale,dy=((y0+y1)/2-v.h/2)/v.scale;
  const part=warp(kept.picture,{w,h,scale:v.scale*k,angle:v.angle,cx:v.cx+c*dx-s*dy,cy:v.cy+s*dx+c*dy}),canvas=new OffscreenCanvas(w,h);
  canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(part.rgba),w,h),0,0);
  const picture=await canvas.convertToBlob({type:'image/webp',quality:.8});
  say({kind:'cut',id,reading,plan,underlay:{picture,width:w,height:h,scale:1/(p.ppm*k),x:(x0-p.origin[0])/p.ppm,y:(p.origin[1]-y0)/p.ppm}});
}

let last:Promise<unknown>=Promise.resolve();
self.onmessage=({data}:MessageEvent<Ask>)=>{
  if(data.kind==='forget'){pictures.delete(data.id);return;}
  // One drawing after the other: each of them takes the whole processor.
  last=last.then(async()=>{
    if(data.kind==='open')await (tools=open(data.base));
    else if(data.kind==='read')await read(data.id,data.picture,data.ppm,data.paper);
    else await cut(data.id,data.reading,data.plan);
  }).catch(e=>{
    if(data.kind==='open')tools=undefined;
    say({kind:'failed',...('id' in data?{id:data.id}:{}),message:e instanceof Error?e.message:String(e)});
  });
};
