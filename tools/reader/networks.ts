import { readFileSync } from 'node:fs';
import { InferenceSession,Tensor,env } from 'onnxruntime-web';
import type { Scribe } from '../../src/reader/lines';
import type { Engine,Picture } from '../../src/reader/sight';

/** The two networks outside the browser, for work on the reader. NET names another plan network than the one that ships. */
const session=async(file:string)=>InferenceSession.create(new Uint8Array(readFileSync(file)),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
export async function networks():Promise<{engine:Engine;scribe:Scribe}>{
  env.wasm.numThreads=4;
  const eyes=await session(process.env.NET??'public/reader/plan.onnx'),letters=await session('public/reader/words.onnx');
  return {
    engine:{async run(sheet,w,h){const o=await eyes.run({sheet:new Tensor('float32',sheet,[1,3,h,w])});return {fine:o.fine.data as Float32Array,coarse:o.coarse.data as Float32Array,scale:o.scale.data as Float32Array};}},
    scribe:{async read(ink,n,w){return (await letters.run({line:new Tensor('float32',ink,[n,1,40,w])})).letters.data as Float32Array;}},
  };
}
/** Width, height and RGBA, as `raw.py` and `exam.py` write them. */
export function raw(file:string):Picture{const b=readFileSync(file);return {w:b.readInt32LE(0),h:b.readInt32LE(4),rgba:new Uint8Array(b.buffer,b.byteOffset+8,b.length-8)};}
