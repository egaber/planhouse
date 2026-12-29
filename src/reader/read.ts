import { clamp } from '../house/geometry';
import { slantedBars,solidOf,straightBars,type Bar } from './bars';
import { plansOf,type FoundPlan } from './floor';
import { aligned,connected,mended,single } from './frame';
import { readLines,type Line,type Scribe } from './lines';
import { evenLight,fromSource,greyOf,leanOf,onPaper,toSource,warp,wholeOf,type Warp } from './picture';
import { scaleOf,type Scale } from './scale';
import { drawn,look,type Engine,type Picture,type Sight } from './sight';
import { scaleNote,storeyOf } from './vocab';

export interface Reading {
  /** The part of the picture that was read, and how it was turned and scaled for that. */
  view:Warp;
  /** Pixels per metre in the original picture. */
  ppm:number;
  sure:number;
  /** Where the scale comes from. */
  from:'numbers'|'areas'|'shapes'|'person';
  agree:number;
  plans:FoundPlan[];
}
export interface ReadOptions {
  /** Pixels per metre of the original, when a person knows better. */
  ppm?:number;
  /** Pixels per metre of paper, where the size of the sheet is known. Then 1:100 in the title says everything. */
  paper?:number;
}
export type Stage='look'|'words'|'walls';
const most=3.4e6;

/** Blocks of the sheet where the network sees the inside of a house, in pixels of the picture it looked at. */
export function blocksOf(s:Sight):{x:number;y:number;X:number;Y:number}[]{
  const cell=12,W=Math.ceil(s.hw/cell),H=Math.ceil(s.hh/cell),on=new Uint8Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    let n=0,all=0;
    for(let y=j*cell;y<Math.min(s.hh,(j+1)*cell);y+=2)for(let x=i*cell;x<Math.min(s.hw,(i+1)*cell);x+=2){all++;if(s.inside[y*s.hw+x]>127)n++;}
    if(n>all*.4)on[j*W+i]=1;
  }
  const out:{x:number;y:number;X:number;Y:number;n:number}[]=[];
  for(let k=0;k<on.length;k++){
    if(on[k]!==1)continue;
    const list=[k],b={x:W,y:H,X:0,Y:0,n:0};
    on[k]=2;
    for(let q=0;q<list.length;q++){
      const i=list[q]%W,j=(list[q]-i)/W;
      b.x=Math.min(b.x,i);b.X=Math.max(b.X,i+1);b.y=Math.min(b.y,j);b.Y=Math.max(b.Y,j+1);b.n++;
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const I=i+di,J=j+dj;if(I>=0&&J>=0&&I<W&&J<H&&on[J*W+I]===1){on[J*W+I]=2;list.push(J*W+I);}}
    }
    out.push(b);
  }
  const big=Math.max(...out.map(b=>b.n),0),kept=out.filter(b=>b.n>big*.12&&b.n>5).map(({x,y,X,Y})=>({x:x*cell*2,y:y*cell*2,X:X*cell*2,Y:Y*cell*2}));
  // Parts of one house that a strip of white keeps apart.
  for(let again=true;again;){
    again=false;
    for(let i=0;i<kept.length&&!again;i++)for(let j=0;j<i;j++){
      const a=kept[i],b=kept[j],gap=Math.max(Math.max(a.x,b.x)-Math.min(a.X,b.X),Math.max(a.y,b.y)-Math.min(a.Y,b.Y));
      if(gap>cell*2)continue;
      kept[j]={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),X:Math.max(a.X,b.X),Y:Math.max(a.Y,b.Y)};kept.splice(i,1);again=true;break;
    }
  }
  return kept;
}

/** Bring a picture into the shape the network knows: dark on white, evenly lit. */
export const prepared=(p:Picture)=>evenLight(onPaper(p));

interface Seen {b:{x:number;y:number;X:number;Y:number};v:Warp;s:Sight;lines:Line[];scale:Scale}
/** The plans on one sheet are drawn at one scale. What most figures say goes for all of them, and a scale in the title is exact. */
function agreed(looked:Seen[],paper:number|undefined,titles:readonly Line[]){
  const known=looked.filter(q=>q.scale.sure>.3).map(q=>({ppm:q.scale.ppm/q.v.scale,n:q.scale.agree})),close=(a:number,b:number,by:number)=>Math.abs(Math.log2(a/b))<by;
  const share=(c:number)=>known.filter(o=>close(o.ppm,c,.06)),votes=(c:number)=>share(c).reduce((n,o)=>n+o.n,0),most=[...known].sort((a,b)=>votes(b.ppm)-votes(a.ppm))[0];
  let common=most?share(most.ppm).reduce((n,o)=>n+o.ppm*o.n,0)/votes(most.ppm):0;
  const count=most?votes(most.ppm):1,said=[...new Set([...titles,...looked.flatMap(q=>q.lines)].flatMap(l=>l.sure>.5?scaleNote(l.text)??[]:[]))],exact=paper&&said.length===1?paper/said[0]:0;
  // Printed to fit the page, a drawing has another scale than its title says.
  if(exact&&(common?close(exact,common,.045):looked.every(q=>close(exact,q.scale.ppm/q.v.scale,.42))))common=exact;
  if(!common)return;
  for(const q of looked){
    const own=q.scale.ppm/q.v.scale;
    if(close(own,common,q.scale.sure>.3?.06:.42))q.scale={...q.scale,ppm:common*q.v.scale,sure:Math.max(q.scale.sure,.5),agree:count};
  }
}
/** Read all plans in one picture. */
export async function readPicture(engine:Engine,scribe:Scribe,p:Picture,{ppm,paper}:ReadOptions={},progress:(stage:Stage,share:number)=>void=()=>{}):Promise<Reading[]>{
  const room=(k:number)=>Math.min(k,Math.sqrt(most/(p.w*p.h)),3),k=ppm?room(drawn/ppm):Math.min(1.6,1500/Math.max(p.w,p.h));
  let view=wholeOf(p,k),sight=await look(engine,warp(p,view),s=>progress('look',s*.2));
  const lean=leanOf(sight,sight.wall);
  if(Math.abs(lean)>.002){view=wholeOf(p,k,lean);sight=await look(engine,warp(p,view),s=>progress('look',.2+s*.1));}
  const blocks=blocksOf(sight),out:Reading[]=[];
  if(!blocks.length)return out;
  const area=blocks.reduce((n,b)=>n+(b.X-b.x)*(b.Y-b.y),0),sheets=blocks.length>1||area<sight.w*sight.h*.45?blocks:[{x:0,y:0,X:sight.w,Y:sight.h}];
  const guess=ppm?ppm*k:clamp(sight.guess||drawn,14,140),original=ppm??guess/k;
  // Leave room around the walls for the dimensions.
  const wide=3.2*guess,cuts=sheets.map(b=>({x:Math.max(0,b.x-wide),y:Math.max(0,b.y-wide),X:Math.min(sight.w,b.X+wide),Y:Math.min(sight.h,b.Y+wide)})),away=(c:typeof cuts[number],q:{x:number;y:number})=>Math.hypot(Math.max(0,c.x-q.x,q.x-c.X),Math.max(0,c.y-q.y,q.y-c.Y));
  // The title and the scale often stand far away from the plan.
  const found=await readLines(scribe,sight,p,(a,c)=>toSource(view,a,c),1/k,undefined,q=>cuts.every(c=>away(c,q)>0)),titles=found.map(l=>({l,at:toSource(view,l.x,l.y)}));
  /** Look at a part of the sheet for nothing but writing. */
  const search=async(x:number,y:number,X:number,Y:number,sharp:number)=>{
    if(X-x<20||Y-y<12)return;
    const f=Math.min(sharp,Math.sqrt(1.2e6/((X-x)*(Y-y)/(k*k)))),[cx,cy]=toSource(view,(x+X)/2,(y+Y)/2),z:Warp={scale:f,angle:lean,cx,cy,w:Math.max(64,Math.round((X-x)/k*f)),h:Math.max(64,Math.round((Y-y)/k*f))};
    for(const l of await readLines(scribe,await look(engine,warp(p,z)),p,(a,c)=>toSource(z,a,c),1/f))titles.push({l,at:toSource(z,l.x,l.y)});
  },says=(l:Line)=>l.sure>.45&&storeyOf(l.text)!==undefined;
  const looked:Seen[]=[];
  for(const [i,b] of sheets.entries()){
    const part=(s:number)=>progress('look',.3+.4*(i+s)/sheets.length),{x,y,X,Y}=cuts[i],[cx,cy]=toSource(view,(x+X)/2,(y+Y)/2),{x:left,X:right}=b;
    const cutAt=(target:number):Warp=>{const f=Math.min(target,3,Math.sqrt(most/((X-x)*(Y-y)/(k*k)))),W=Math.max(64,Math.round((X-x)/k*f)),H=Math.max(64,Math.round((Y-y)/k*f));return {scale:f,angle:lean,cx,cy,w:W,h:H};};
    let v=view,s=sight,scale:Scale={ppm:guess,sure:0,agree:0};
    if(sheets.length>1||b.X-b.x<sight.w*.7||Math.abs(Math.log2(guess/drawn))>.12){v=cutAt(drawn/original);s=await look(engine,warp(p,v),part);}
    if(!ppm&&s.guess&&Math.abs(Math.log2(s.guess/drawn))>.2){const next=cutAt(v.scale*drawn/s.guess);if(Math.abs(Math.log2(next.scale/v.scale))>.1){v=next;s=await look(engine,warp(p,v),part);}}
    const read=(w:Warp,q:Sight)=>readLines(scribe,q,p,(a,c)=>toSource(w,a,c),1/w.scale,share=>progress('words',(i+share)/sheets.length));
    let lines:Line[]=await read(v,s);
    if(ppm)scale={ppm:ppm*v.scale,sure:1,agree:0};
    else{
      scale=scaleOf(s,lines);
      // The figures know better than the shapes. Look again if everything was much too large or small.
      if(scale.sure>.3&&Math.abs(Math.log2(scale.ppm/drawn))>.3){
        const next=cutAt(v.scale*drawn/scale.ppm);
        if(Math.abs(Math.log2(next.scale/v.scale))>.2){v=next;s=await look(engine,warp(p,v),part);lines=await read(v,s);const again=scaleOf(s,lines,scale.ppm*v.scale/(v.scale*scale.ppm/drawn));if(again.sure>.3)scale=again;else scale={...scale,ppm:drawn};}
      }
    }
    if(!lines.some(says)&&(sheets.length>1||!titles.some(t=>says(t.l)))){
      // Titles stand below a plan, or above it, up to the plan that comes next.
      const beside=sheets.filter(c=>c!==b&&c.x<right&&c.X>left),low=Math.min(sight.h,Y+16*guess,...beside.filter(c=>c.y>=b.Y-1).map(c=>c.y)),high=Math.max(0,y-10*guess,...beside.filter(c=>c.Y<=b.y+1).map(c=>c.Y)),seen=titles.length;
      await search(Math.max(0,left-guess),Y-2,Math.min(sight.w,right+guess),low,v.scale);
      if(!titles.slice(seen).some(t=>says(t.l)))await search(Math.max(0,left-guess),high,Math.min(sight.w,right+guess),y+2,v.scale);
    }
    looked.push({b,v,s,lines,scale});
  }
  if(!ppm)agreed(looked,paper,titles.map(t=>t.l));
  for(const [i,{b,v,s,lines,scale:first}] of looked.entries()){
    let scale=first;
    progress('walls',i/sheets.length);
    const mine=titles.map(({l,at}):Line=>{const [a,c]=fromSource(v,...at);return {...l,x:a,y:c};}),ink=greyOf(warp(p,v)),build=()=>plansOf(s,ink,barsOf(s,scale.ppm),lines,scale,mine);
    let plans=build(),from:Reading['from']=ppm?'person':scale.sure>.3?'numbers':'shapes';
    if(from==='shapes'){
      // Areas written in the rooms tell the scale as well.
      const said=plans.flatMap(q=>q.areas).filter(f=>f>.6&&f<1.7).sort((a,b)=>a-b),middle=said[said.length>>1],agree=said.filter(f=>Math.abs(f/middle-1)<.04).length;
      if(agree>1||agree&&said.length===1&&Math.abs(middle-1)<.09){scale={ppm:scale.ppm*middle,sure:.5,agree};from='areas';plans=build();}
    }
    // What reaches in from the plan next to this one is read with that one.
    const own=(q:FoundPlan)=>{
      const [x0,y0,x1,y1]=q.box.map((c,j)=>(j%2?v.cy+(c-v.h/2)/v.scale:v.cx+(c-v.w/2)/v.scale)*k),px=(x0+x1)/2+view.w/2-view.cx*k,py=(y0+y1)/2+view.h/2-view.cy*k,far=(c:typeof b)=>Math.hypot(Math.max(0,c.x-px,px-c.X),Math.max(0,c.y-py,py-c.Y));
      return sheets.every(c=>c===b||far(c)>=far(b)-1);
    };
    plans=plans.filter(own);
    out.push({view:v,ppm:scale.ppm/v.scale,sure:scale.sure,agree:scale.agree,from,plans});
  }
  progress('walls',1);
  return out;
}
export function barsOf(s:Sight,ppm:number):Bar[]{
  const solid=solidOf(s),straight=straightBars(s,ppm,solid);
  return connected(aligned(mended(single([...straight,...slantedBars(s,ppm,straight,solid)],s,ppm),ppm),ppm),ppm);
}
