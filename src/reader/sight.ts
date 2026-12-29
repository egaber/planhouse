/** Pictures of drawings and what the network makes of them. Everything is counted in pixels here, with y running down. */
export interface Picture {w:number;h:number;/** Four bytes a pixel. */rgba:Uint8ClampedArray|Uint8Array}

export const objectNames=['none','toilet','basin','bath','shower','counter','sink','hob','fridge','washer','bed','closet','sofa','table','desk','lift','car','pool'] as const;
export type ObjectName=typeof objectNames[number];
/** Order of the masks and points in the output at half size, as in tools/reader/pen.py. */
const coarse=['wall','window','door','swing','stairs','inside','number','word','hinge','tick'] as const;
type Coarse=typeof coarse[number];
export const drawn=56;

/** One byte a place: 255 is certain. The first three are as large as the picture, the others half as large. */
export interface Sight extends Record<Exclude<Coarse,'wall'|'window'|'door'>,Uint8Array> {
  w:number;h:number;
  wall:Uint8Array;window:Uint8Array;door:Uint8Array;
  hw:number;hh:number;
  /** Index in `objectNames`. */
  object:Uint8Array;
  /** Pixels per metre as the network sees it, from walls and furniture alone. */
  guess:number;
}
export interface Engine {run(sheet:Float32Array,w:number,h:number):Promise<{fine:Float32Array;coarse:Float32Array;scale:Float32Array}>}

const byte=(v:number)=>255/(1+Math.exp(-v)),up=(v:number,by:number)=>Math.ceil(v/by)*by;
/** Where to cut a long side into tiles. Each tile answers for `from`..`to`; the rest is there to give it an idea of the surroundings. */
export function cuts(length:number,tile:number,lap:number):{at:number;size:number;from:number;to:number}[]{
  if(length<=tile)return [{at:0,size:length,from:0,to:length}];
  const n=Math.ceil((length-lap)/(tile-lap)),step=up((length-tile)/(n-1),32),out:{at:number;size:number;from:number;to:number}[]=[];
  for(let i=0;i<n;i++){
    const at=Math.min(i*step,up(Math.max(0,length-tile),32));
    if(out.length&&at<=out.at(-1)!.at)break;
    out.push({at,size:Math.min(tile,length-at),from:0,to:length});
  }
  for(let i=1;i<out.length;i++){
    const middle=(out[i].at+out[i-1].at+out[i-1].size)/2,edge=Math.round(middle/2)*2;
    out[i-1].to=out[i].from=edge;
  }
  return out;
}
/** Run the network over a picture of any size. */
export async function look(engine:Engine,{w,h,rgba}:Picture,progress:(share:number)=>void=()=>{},tile=1472,lap=192):Promise<Sight>{
  const hw=Math.ceil(w/2),hh=Math.ceil(h/2),full=w*h,half=hw*hh,wall=new Uint8Array(full),window=new Uint8Array(full),door=new Uint8Array(full);
  const masks=coarse.slice(3).map(()=>new Uint8Array(half)),object=new Uint8Array(half),guesses:number[]=[];
  const rows=cuts(h,tile,lap),cols=cuts(w,tile,lap);
  let done=0;
  for(const r of rows)for(const c of cols){
    const W=up(c.size,32),H=up(r.size,32),input=new Float32Array(3*W*H).fill(1),n=W*H;
    for(let y=0;y<r.size;y++)for(let x=0;x<c.size;x++){
      const i=((r.at+y)*w+c.at+x)*4,o=y*W+x;
      input[o]=rgba[i]/255;input[o+n]=rgba[i+1]/255;input[o+2*n]=rgba[i+2]/255;
    }
    const out=await engine.run(input,W,H),W2=W/2,n2=W2*(H/2);
    for(let y=r.from;y<Math.min(r.to,h);y++)for(let x=c.from;x<Math.min(c.to,w);x++){
      const i=(y-r.at)*W+x-c.at,o=y*w+x;
      wall[o]=byte(out.fine[i]);window[o]=byte(out.fine[i+n]);door[o]=byte(out.fine[i+2*n]);
    }
    for(let y=r.from>>1;y<Math.min(Math.ceil(r.to/2),hh);y++)for(let x=c.from>>1;x<Math.min(Math.ceil(c.to/2),hw);x++){
      const i=(y-(r.at>>1))*W2+x-(c.at>>1),o=y*hw+x;
      masks.forEach((m,k)=>{m[o]=byte(out.coarse[i+(k+3)*n2]);});
      let best=0,high=-Infinity;
      for(let k=0;k<objectNames.length;k++){const v=out.coarse[i+(coarse.length+k)*n2];if(v>high){high=v;best=k;}}
      object[o]=best;
      // The scale is only worth asking for where there is a house.
      if(!(x&15)&&!(y&15)&&masks[2][o]>128)guesses.push(out.scale[((y-(r.at>>1))>>4)*(W/32)+((x-(c.at>>1))>>4)]);
    }
    progress(++done/(rows.length*cols.length));
  }
  guesses.sort((a,b)=>a-b);
  const named=Object.fromEntries(coarse.slice(3).map((k,i)=>[k,masks[i]])) as Record<Exclude<Coarse,'wall'|'window'|'door'>,Uint8Array>;
  return {w,h,wall,window,door,hw,hh,...named,object,guess:guesses.length?drawn*2**guesses[guesses.length>>1]:0};
}
