import type { Picture,Sight } from './sight';

/** A line of writing on the drawing. The angle is that of its baseline, in radians as they turn on the screen. */
export interface Line {x:number;y:number;w:number;h:number;angle:number;number:boolean;text:string;/** 0 to 1 */sure:number}
/** Reads `n` lines side by side: n × height × width of ink from 0 to 1 becomes n × (width/4) × letters. */
export interface Scribe {read(ink:Float32Array,n:number,width:number):Promise<Float32Array>}

/** The alphabet of tools/reader/words.py. Place 0 is the pause between two letters. */
export const letters='0123456789abcdefghijklmnopqrstuvwxyzאבגדהוזחטיךכלםמןנסעףפץצקרשת .,:+-=/%()\'"&²±';
const height=40,widest=560;

interface Box {x:number;y:number;w:number;h:number;angle:number;number:boolean}
/** Turned rectangles around everything that looks like writing, in pixels of the full picture. */
export function writing({hw,hh,number,word}:Pick<Sight,'hw'|'hh'|'number'|'word'>):Box[]{
  const seen=new Uint8Array(number.length),out:Box[]=[];
  for(let i=0;i<number.length;i++){
    if(seen[i]||number[i]<128&&word[i]<128)continue;
    const cells=[i];
    let numbers=0;
    seen[i]=1;
    for(let k=0;k<cells.length;k++){
      const j=cells[k],x=j%hw,y=(j-x)/hw;
      numbers+=number[j]-word[j];
      for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1]]){
        const X=x+dx,Y=y+dy,q=Y*hw+X;
        if(X>=0&&Y>=0&&X<hw&&Y<hh&&!seen[q]&&(number[q]>=128||word[q]>=128)){seen[q]=1;cells.push(q);}
      }
    }
    if(cells.length<10)continue;
    out.push(...split(around(cells,hw),cells,hw).map(b=>({...b,number:numbers>0})));
  }
  return out;
}
/** The smallest rectangle around some places, with its longer side as the direction of the writing. */
function around(cells:readonly number[],hw:number):Omit<Box,'number'>{
  const step=Math.PI/90;
  let best={area:Infinity,a:0,u0:0,u1:0,v0:0,v1:0};
  for(let k=0;k<45;k++){
    const a=k*step,c=Math.cos(a),s=Math.sin(a);
    let u0=Infinity,u1=-Infinity,v0=Infinity,v1=-Infinity;
    for(const i of cells){const x=i%hw,y=Math.floor(i/hw),u=x*c+y*s,v=y*c-x*s;if(u<u0)u0=u;if(u>u1)u1=u;if(v<v0)v0=v;if(v>v1)v1=v;}
    // Upright writing is the rule. Another angle has to fit clearly better.
    const area=(u1-u0+1)*(v1-v0+1)*(k?1.12:1);
    if(area<best.area)best={area,a,u0,u1,v0,v1};
  }
  const {a,u0,u1,v0,v1}=best,c=Math.cos(a),s=Math.sin(a),u=(u0+u1)/2+.5,v=(v0+v1)/2+.5,w=(u1-u0+1)*2,h=(v1-v0+1)*2,x=(u*c-v*s)*2,y=(u*s+v*c)*2;
  if(h<=w*1.15)return {x,y,w,h,angle:a>Math.PI/4?a-Math.PI/2:a};
  // Reads upwards, as on vertical dimension lines.
  return {x,y,w:h,h:w,angle:a-Math.PI/2};
}
/** Two or more lines of writing that touch each other are taken apart where the blot is narrow. */
function split(b:Omit<Box,'number'>,cells:readonly number[],hw:number):Omit<Box,'number'>[]{
  if(cells.length*4>b.w*b.h*.72||b.h<16)return [b];
  const c=Math.cos(b.angle),s=Math.sin(b.angle),rows=Math.max(1,Math.round(b.h/2)),lo=new Float64Array(rows).fill(Infinity),hi=new Float64Array(rows).fill(-Infinity),n=new Uint32Array(rows);
  for(const i of cells){
    const x=(i%hw+.5)*2-b.x,y=(Math.floor(i/hw)+.5)*2-b.y,u=x*c+y*s,r=Math.max(0,Math.min(rows-1,Math.floor((y*c-x*s+b.h/2)/2)));
    n[r]++;lo[r]=Math.min(lo[r],u);hi[r]=Math.max(hi[r],u);
  }
  const most=Math.max(...n),cutsAt:number[]=[];
  for(let r=3;r<rows-3;r++)if(n[r]<most*.35&&n[r]<=n[r-1]&&n[r]<=n[r+1]&&(!cutsAt.length||r-cutsAt.at(-1)!>4))cutsAt.push(r);
  if(!cutsAt.length)return [b];
  const edges=[0,...cutsAt,rows];
  return edges.slice(1).flatMap((to,k)=>{
    const from=edges[k];
    let a=Infinity,z=-Infinity;
    for(let r=from;r<to;r++)if(n[r]>1){a=Math.min(a,lo[r]);z=Math.max(z,hi[r]);}
    if(z-a<6)return [];
    const u=(a+z)/2,v=(from+to)-b.h/2,h=(to-from)*2;
    return [{x:b.x+u*c-v*s,y:b.y+u*s+v*c,w:z-a+2,h,angle:b.angle}];
  });
}

/** One line of the picture, forty pixels high, as ink on white. `turn` reads it upside down. */
function strip({w,h,rgba}:Picture,b:Omit<Box,'number'>,place:(x:number,y:number)=>[number,number],scale:number,turn:boolean):{ink:Float32Array;width:number}|undefined{
  const tall=b.h*1.16,long=b.w+b.h*.24,k=height/tall,width=Math.min(widest,Math.round(long*k));
  if(width<8)return;
  const a=b.angle+(turn?Math.PI:0),c=Math.cos(a)/k,s=Math.sin(a)/k,n=Math.max(1,Math.min(4,Math.round(scale/k))),grey=new Float32Array(width*height),count=new Uint32Array(256);
  for(let y=0;y<height;y++)for(let x=0;x<width;x++){
    let sum=0;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      const u=x+(i+.5)/n-width/2,v=y+(j+.5)/n-height/2,[X,Y]=place(b.x+c*u-s*v,b.y+s*u+c*v);
      const px=Math.max(0,Math.min(w-1.001,X-.5)),py=Math.max(0,Math.min(h-1.001,Y-.5)),x0=Math.floor(px),y0=Math.floor(py),fx=px-x0,fy=py-y0,q=(y0*w+x0)*4,r=q+w*4;
      const at=(o:number)=>rgba[o]*.299+rgba[o+1]*.587+rgba[o+2]*.114;
      sum+=(at(q)*(1-fx)+at(q+4)*fx)*(1-fy)+(at(r)*(1-fx)+at(r+4)*fx)*fy;
    }
    const v=sum/(n*n);
    grey[y*width+x]=v;count[Math.min(255,Math.round(v))]++;
  }
  const at=(share:number)=>{let sum=0;for(let i=0;i<256;i++)if((sum+=count[i])>=share*grey.length)return i;return 255;};
  const lo=at(.02),hi=at(.95),range=Math.max(24,hi-lo),dark=(at(.5)-lo)/range<.4;
  for(let i=0;i<grey.length;i++){const v=Math.max(0,Math.min(1,(grey[i]-lo)/range));grey[i]=dark?v:1-v;}
  return {ink:grey,width};
}

/** The most likely letters, and how sure the network is about the least certain of them. */
export function decode(out:Float32Array,from:number,steps:number):{text:string;sure:number}{
  const n=letters.length+1;
  let text='',last=0,sum=0,seen=0,worst=1;
  for(let t=0;t<steps;t++){
    const o=from+t*n;
    let best=0,high=-Infinity,all=0;
    for(let k=0;k<n;k++)if(out[o+k]>high){high=out[o+k];best=k;}
    for(let k=0;k<n;k++)all+=Math.exp(out[o+k]-high);
    const p=1/all;
    if(best&&best!==last){text+=letters[best-1];sum+=p;seen++;worst=Math.min(worst,p);}
    else if(best&&p>.5&&seen)worst=Math.max(worst,Math.min(p,worst));
    last=best;
  }
  return {text:text.trim(),sure:seen?(sum/seen+worst)/2:0};
}

/**
 * Read everything that is written on a drawing. The picture may be larger than the one the network
 * has looked at; `place` leads from there to the picture, and `scale` is how much larger it is.
 */
export async function readLines(scribe:Scribe,sight:Sight,picture:Picture,place:(x:number,y:number)=>[number,number],scale:number,progress:(share:number)=>void=()=>{},wanted:(b:Box)=>boolean=()=>true):Promise<Line[]>{
  const boxes=writing(sight).filter(b=>b.h>5&&b.h<140&&b.w<2400&&wanted(b));
  const jobs=boxes.flatMap((b,i)=>{
    // Vertical writing can run up or down, and a few letters in a square can lie on their side.
    const ways:{b:Omit<Box,'number'>;turn:boolean}[]=[{b,turn:false}],steep=Math.abs(Math.sin(b.angle))>.6;
    if(steep)ways.push({b,turn:true});
    if(b.w<b.h*1.5)ways.push({b:{...b,w:b.h,h:b.w,angle:b.angle-Math.PI/2},turn:false});
    return ways.flatMap(v=>{const s=strip(picture,v.b,place,scale,v.turn);return s?[{i,b:v.b,turn:v.turn,...s}]:[];});
  }).sort((a,b)=>a.width-b.width);
  const best=new Map<number,Line>();
  for(let k=0;k<jobs.length;){
    let n=1;
    while(n<24&&k+n<jobs.length&&jobs[k+n].width<=jobs[k].width*1.25+12)n++;
    const some=jobs.slice(k,k+n),W=Math.ceil(some.at(-1)!.width/16)*16,ink=new Float32Array(n*height*W);
    some.forEach((j,q)=>{for(let y=0;y<height;y++)ink.set(j.ink.subarray(y*j.width,(y+1)*j.width),(q*height+y)*W);});
    const out=await scribe.read(ink,n,W),steps=W/4;
    some.forEach((j,q)=>{
      const {text,sure}=decode(out,q*steps*(letters.length+1),steps),old=best.get(j.i),fair=sure*(j.turn?.97:1)*(j.b.angle===boxes[j.i].angle?1:.94);
      if(text&&(!old||fair>old.sure))best.set(j.i,{x:j.b.x,y:j.b.y,w:j.b.w,h:j.b.h,angle:j.b.angle+(j.turn?Math.PI:0),number:boxes[j.i].number,text,sure:fair});
    });
    k+=n;
    progress(k/jobs.length);
  }
  return [...best.values()];
}

/** Hebrew comes from the network as it stands on the paper, from left to right. Put it in the order of reading. */
export function spoken(text:string):string{
  if(!/[א-ת]/.test(text))return text;
  const turned=[...text].reverse().map(c=>c==='('?')':c===')'?'(':c).join('');
  // Numbers keep their direction.
  return turned.replace(/[0-9][0-9.,:%/=+-]*[0-9%]|[0-9]+/g,n=>[...n].reverse().join(''));
}
