import { readFileSync,writeFileSync } from 'node:fs';
import { networks,raw } from './networks';
import { fromSource } from '../../src/reader/picture';
import { prepared,readPicture } from '../../src/reader/read';
import { roomAt } from '../../src/house/rooms';
import { inside,wallQuad } from '../../src/house/geometry';
import { planSvg } from '../../src/plan/PlanDrawing';

/** How well the reader does on the sheets of exam.py, whose answers are known: npx tsx tools/reader/exam.ts <folder> <from> <to> */
const [folder,from,to]=process.argv.slice(2),{engine,scribe}=await networks();
const pct=(v:number)=>(v*100).toFixed(0).padStart(3)+'%',sum={scale:0,cover:0,exact:0,rooms:0,windows:0,doors:0,n:0};
for(let i=+from;i<+to;i++){
  const base=`${folder}/e${String(i).padStart(2,'0')}`,p=raw(base+'.raw'),key=JSON.parse(readFileSync(base+'.json','utf8')),b=readFileSync(base+'.key'),kind=new Uint8Array(b.buffer,b.byteOffset,p.w*p.h),rooms=new Uint8Array(b.buffer,b.byteOffset+p.w*p.h,p.w*p.h),t=performance.now();
  let r;
  try{r=await readPicture(engine,scribe,prepared(p));}catch(x){console.log(i,'FAILED',x);continue;}
  const all=r.flatMap(q=>q.plans.map(plan=>({plan,q}))).sort((a,c)=>c.plan.area-a.plan.area)[0];
  if(!all){console.log(i,'nothing found',key.style,key.wall);sum.n++;continue;}
  const {plan,q}=all,f=plan.floor,at=(x:number,y:number):[number,number]=>{const [u,v]=fromSource(q.view,x,y);return [(u-plan.origin[0])/plan.ppm,(plan.origin[1]-v)/plan.ppm];},quads=f.walls.map(z=>wallQuad(z,.03)),lean=f.walls.map(z=>wallQuad(z,-.02));
  let truth=0,hit=0,mine=0,right=0;
  const match=new Map<number,Map<string,number>>(),size=new Map<number,number>(),got=new Map<string,number>();
  for(let y=2;y<p.h;y+=4)for(let x=2;x<p.w;x+=4){
    const k=kind[y*p.w+x],g=rooms[y*p.w+x],[X,Y]=at(x+.5,y+.5);
    if(k){truth++;if(quads.some(z=>inside(z,X,Y)))hit++;}
    if(lean.some(z=>inside(z,X,Y))){mine++;let near=false;for(let d=-2;d<=2&&!near;d+=2)for(let c=-2;c<=2;c+=2)if(kind[(y+d)*p.w+x+c])near=true;if(near)right++;}
    const o=roomAt(f,X,Y)?.id;
    if(g)size.set(g,(size.get(g)??0)+1);
    if(o)got.set(o,(got.get(o)??0)+1);
    if(g&&o){const m=match.get(g)??new Map();m.set(o,(m.get(o)??0)+1);match.set(g,m);}
  }
  const good=[...size].filter(([g,n])=>[...match.get(g)??[]].some(([o,c])=>c/(n+got.get(o)!-c)>.7)).length;
  const openings=f.walls.flatMap(z=>z.openings.map(o=>{const s=(o.at+o.w/2)/Math.hypot(z.b[0]-z.a[0],z.b[1]-z.a[1]);return {o,x:z.a[0]+(z.b[0]-z.a[0])*s,y:z.a[1]+(z.b[1]-z.a[1])*s};}));
  const found=(glass:boolean)=>{const list=key.opens.filter((o:any)=>o.kind!=='gap'&&(o.kind==='window')===glass);return list.length?list.filter((o:any)=>{const [X,Y]=at(o.x,o.y);return openings.some(q=>(glass?q.o.kind==='window'||q.o.kind==='sliding':q.o.kind!=='window')&&Math.hypot(q.x-X,q.y-Y)<Math.max(.25,o.w*.3));}).length/list.length:1;};
  const scale=q.ppm/key.ppm-1,ws=found(true),ds=found(false);
  console.log(String(i).padStart(2),'scale',(scale*100).toFixed(1).padStart(6)+'%',q.from,q.agree,'walls',pct(hit/truth),'right',pct(right/mine),'rooms',good+'/'+size.size,'windows',pct(ws),'doors',pct(ds),Math.round(performance.now()-t)+'ms',key.style,key.wall,'ppm',key.ppm.toFixed(0),'ticks',key.sized);
  sum.n++;sum.scale+=Math.abs(scale)<.03?1:0;sum.cover+=hit/truth;sum.exact+=right/mine;sum.rooms+=good/size.size;sum.windows+=ws;sum.doors+=ds;
  writeFileSync(base+'.svg',planSvg(f,700));
}
console.log('of',sum.n,': scale within 3%',pct(sum.scale/sum.n),'walls',pct(sum.cover/sum.n),'right',pct(sum.exact/sum.n),'rooms',pct(sum.rooms/sum.n),'windows',pct(sum.windows/sum.n),'doors',pct(sum.doors/sum.n));
