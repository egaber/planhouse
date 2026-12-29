import { newId,type Opening,type Pt,type Wall } from '../house/model';
import { areaOf,boundsOf,cm,dist,heartOf,inside,lengthOf,unit,wallQuad } from '../house/geometry';
import { enclosedAreas } from '../house/rooms';
import type { Bar } from './bars';
import type { Leaf } from './doors';

/** A wall on its way from the picture to the plan. */
export interface Wip {wall:Wall;bar:Bar;leaves:Map<string,Leaf>;/** Not seen as a wall, but needed to close a room. */guess?:true}
/** How much of an area the network takes for the inside of the house. */
export type Indoors=(poly:readonly Pt[])=>number;
/** How much of the way between two points one of the lines beside it runs along: 1 for a line all the way. */
export type Drawn=(a:Pt,b:Pt,t:number)=>number;

/** Ends of walls that meet nothing. */
function looseEnds(walls:readonly Wall[]):{wall:Wall;at:Pt;out:Pt}[]{
  return walls.flatMap(w=>([[w.a,w.b],[w.b,w.a]] as const).filter(([p])=>!walls.some(v=>v!==w&&near(p,v,.06))).map(([p,q])=>({wall:w,at:p,out:unit(q,p)})));
}
export function near(p:Pt,w:Wall,slack:number){
  const u=unit(w.a,w.b),l=lengthOf(w),d:Pt=[p[0]-w.a[0],p[1]-w.a[1]],s=Math.max(0,Math.min(l,d[0]*u[0]+d[1]*u[1]));
  return Math.hypot(d[0]-u[0]*s,d[1]-u[1]*s)<w.t/2+slack;
}
/** The first wall that a line from a point runs into. */
function ahead(from:Pt,out:Pt,walls:readonly Wall[],skip:Wall,reach:number):{at:Pt;far:number;wall:Wall}|undefined{
  let best:{at:Pt;far:number;wall:Wall}|undefined;
  for(const w of walls){
    if(w===skip)continue;
    const u=unit(w.a,w.b),k=out[0]*u[1]-out[1]*u[0],d:Pt=[w.a[0]-from[0],w.a[1]-from[1]];
    if(Math.abs(k)<.25){
      // The same line goes on behind a gap.
      const off=Math.abs(d[0]*out[1]-d[1]*out[0]),ends=[w.a,w.b].map(p=>({p,far:(p[0]-from[0])*out[0]+(p[1]-from[1])*out[1]})).filter(e=>e.far>.02).sort((a,b)=>a.far-b.far)[0];
      if(off<Math.max(.05,w.t/2)&&ends&&ends.far<(best?.far??reach))best={at:ends.p,far:ends.far,wall:w};
      continue;
    }
    const far=(d[0]*u[1]-d[1]*u[0])/k,along=(d[0]*out[1]-d[1]*out[0])/k;
    if(far>.02&&far<(best?.far??reach)&&along>-.05&&along<lengthOf(w)+.05)best={at:[from[0]+out[0]*far,from[1]+out[1]*far],far,wall:w};
  }
  return best;
}
const added=(a:Pt,b:Pt,t:number,openings:Opening[]):Wip=>({bar:{a:[0,0],b:[0,0],t:0,gaps:[]},leaves:new Map(),guess:true,wall:{id:newId('w'),a,b,t,kind:'wall',openings}});
/**
 * Wide panes are drawn as hairlines that nobody takes for a wall. Where two walls end on one line, and
 * the drawing goes on from one to the other, there is glass between them.
 */
function glazed(list:Wip[],drawn:Drawn):Wip[]{
  let all=list;
  for(let round=0;round<40;round++){
    const ends=looseEnds(all.map(w=>w.wall)),jobs=ends.flatMap((e,i)=>ends.slice(i+1).flatMap(o=>{
      const d:Pt=[o.at[0]-e.at[0],o.at[1]-e.at[1]],far=d[0]*e.out[0]+d[1]*e.out[1],off=Math.abs(d[0]*e.out[1]-d[1]*e.out[0]),facing=e.out[0]*o.out[0]+e.out[1]*o.out[1];
      return o.wall!==e.wall&&facing<-.98&&far>.02&&far<9&&off<.09?[{e,o,far}]:[];
    })).sort((a,b)=>a.far-b.far);
    // The two ends may lie a little beside each other. The lines run straight on from either of them.
    const job=jobs.find(({e,o,far})=>{const t=Math.max(e.wall.t,o.wall.t);return Math.max(...[e,o].map(q=>drawn(q.at,[q.at[0]+q.out[0]*far,q.at[1]+q.out[1]*far],t)))>(far<1?.7:.82);});
    if(!job)break;
    const {e,o,far}=job,t=Math.max(e.wall.t,o.wall.t);
    all=[...all,added(e.at,o.at,t,far>.5?[{id:newId('o'),kind:'window',at:.01,w:cm(far-.02),h:1.3,sill:.95}]:[])];
  }
  return all;
}
/** Does the house end along this line? 1 if the network sees the inside of it on one side, and nothing on the other. */
function edgeOf(a:Pt,b:Pt,indoors:Indoors){
  const u=unit(a,b),side=(k:1|-1)=>{const p=(q:Pt,v:number):Pt=>[q[0]-u[1]*v*k,q[1]+u[0]*v*k];return indoors([p(a,.12),p(b,.12),p(b,.7),p(a,.7)]);};
  return Math.abs(side(1)-side(-1));
}
/** Close the outline where a wall stops short, and mark passages between rooms that no door separates. */
export function closeGaps(list:Wip[],indoors:Indoors,drawn:Drawn,doubts:string[]):Wip[]{
  let all=joinedPanes(glazed(list,drawn)),rooms=enclosedAreas(all.map(w=>w.wall));
  const tried=new Set<string>();
  for(let round=0;round<30;round++){
    const walls=all.map(w=>w.wall),jobs=looseEnds(walls).flatMap(e=>{
      const hit=ahead(e.at,e.out,walls,e.wall,7);
      if(!hit)return [];
      const gap=hit.far-(Math.abs(unit(hit.wall.a,hit.wall.b)[0]*e.out[1]-unit(hit.wall.a,hit.wall.b)[1]*e.out[0])>.25?hit.wall.t/2:0),key=[...e.at,...hit.at].map(v=>v.toFixed(1)).join();
      return gap>.01&&!tried.has(key)?[{...e,hit,gap,key}]:[];
    }).sort((a,b)=>a.gap-b.gap);
    const job=jobs[0];
    if(!job)break;
    tried.add(job.key);
    const line=job.gap>.5?drawn(job.at,job.hit.at,job.wall.t):0,rim=job.gap>1.75&&line<.82?edgeOf(job.at,job.hit.at,indoors):0;
    if(job.gap>1.75&&line<.82&&rim<.5)continue;
    const next=enclosedAreas([...walls,added(job.at,job.hit.at,job.wall.t,[]).wall]);
    if(next.length<=rooms.length)continue;
    const fresh=next.filter(p=>!rooms.some(q=>Math.abs(areaOf(q)-areaOf(p))<.05&&dist(heartOf(q).at,heartOf(p).at)<.1)),small=Math.min(...fresh.map(areaOf)),glass=(line>.82||rim>.5)&&(rim>.5||fresh.some(p=>indoors(p)<.4)||edgeOf(job.at,job.hit.at,indoors)>.5);
    // Short gaps are holes in the reading. Wider ones are passages, and only between rooms worth the name.
    const passage=job.gap>=.55;
    if(small<(passage?1.1:.4)||fresh.every(p=>indoors(p)<.4))continue;
    const from=job.at,length=dist(from,job.hit.at),opening:Opening={id:newId('o'),kind:glass?'window':'opening',at:.01,w:cm(Math.max(.3,job.gap-.02)),h:glass?1.3:2.2,sill:glass?.95:0};
    all=[...all,added(from,job.hit.at,job.wall.t,passage&&opening.w<length?[opening]:[])];
    rooms=next;
    if(!passage)doubts.push('A small gap in a wall was closed.');
  }
  return tight(all,indoors,drawn,doubts);
}
/** Several panes and the bits of frame between them are one wall with one wide window. */
function joinedPanes(list:Wip[]):Wip[]{
  const out=[...list];
  for(let again=true;again;){
    again=false;
    for(const g of out){
      if(!g.guess)continue;
      const next=out.find(w=>w!==g&&(w.guess||lengthOf(w.wall)<.9&&!w.wall.openings.length)&&([w.wall.a,w.wall.b] as Pt[]).some(p=>dist(p,g.wall.a)<.03||dist(p,g.wall.b)<.03)&&Math.abs(unit(w.wall.a,w.wall.b)[0]*unit(g.wall.a,g.wall.b)[1]-unit(w.wall.a,w.wall.b)[1]*unit(g.wall.a,g.wall.b)[0])<.12);
      if(!next)continue;
      const u=unit(g.wall.a,g.wall.b),along=(p:Pt)=>(p[0]-g.wall.a[0])*u[0]+(p[1]-g.wall.a[1])*u[1],points=[g.wall.a,g.wall.b,next.wall.a,next.wall.b].sort((p,q)=>along(p)-along(q)),a=points[0],b=points[3],l=dist(a,b);
      // Other walls that end here still have something to stand against.
      out.splice(out.indexOf(g),1);out.splice(out.indexOf(next),1);
      out.push(added(a,b,Math.max(g.wall.t,next.wall.t),[...g.wall.openings,...next.wall.openings].length?[{id:newId('o'),kind:'window',at:.01,w:cm(l-.02),h:1.3,sill:.95}]:[]));
      again=true;break;
    }
  }
  return out;
}

interface Patch {a:Pt;b:Pt;t:number;cost:number}
const cell=.12;
/** Places indoors that belong to no room, in patches that hang together. */
function open(walls:readonly Wall[],areas:readonly (readonly Pt[])[],indoors:Indoors):Pt[][]{
  const b=boundsOf(walls.flatMap(w=>[w.a,w.b])),w=Math.ceil((b.X-b.x)/cell),h=Math.ceil((b.Y-b.y)/cell),free=new Uint8Array(w*h),quads=walls.map(q=>wallQuad(q,.02)),out:Pt[][]=[],r=cell/2;
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=b.x+(i+.5)*cell,y=b.y+(j+.5)*cell;
    if(!areas.some(p=>inside(p,x,y))&&!quads.some(q=>inside(q,x,y))&&indoors([[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]])>.5)free[j*w+i]=1;
  }
  for(let k=0;k<free.length;k++){
    if(free[k]!==1)continue;
    const list=[k];
    free[k]=2;
    for(let q=0;q<list.length;q++){
      const i=list[q]%w,j=(list[q]-i)/w;
      for(const [I,J] of [[i+1,j],[i-1,j],[i,j+1],[i,j-1]])if(I>=0&&J>=0&&I<w&&J<h&&free[J*w+I]===1){free[J*w+I]=2;list.push(J*w+I);}
    }
    if(list.length*cell*cell>2.5)out.push(list.map((q):Pt=>[b.x+(q%w+.5)*cell,b.y+(Math.floor(q/w)+.5)*cell]));
  }
  return out;
}
/**
 * One gap that nobody has noticed, and a whole room is gone. Where the network sees the inside of the house but no room,
 * close everything around it that could be a gap, and then take away again what is not needed.
 */
function tight(list:Wip[],indoors:Indoors,drawn:Drawn,doubts:string[]):Wip[]{
  let all=list;
  for(const spot of open(all.map(w=>w.wall),enclosedAreas(all.map(w=>w.wall)),indoors)){
    const walls=all.map(w=>w.wall),beside=(p:Pt)=>spot.some(q=>dist(p,q)<.5),ends=looseEnds(walls),patches:Patch[]=[];
    const add=(a:Pt,b:Pt,t:number,bend=0)=>{
      const l=dist(a,b),mid:Pt=[(a[0]+b[0])/2,(a[1]+b[1])/2];
      if(l>.012&&l<9&&(beside(mid)||beside(a)||beside(b)))patches.push({a,b,t,cost:l*(l>.4?1.3-Math.max(drawn(a,b,t),edgeOf(a,b,indoors)):.2)+bend});
    };
    // Cracks beside walls that seem to touch.
    for(const w of walls)for(const p of [w.a,w.b]){
      if(walls.some(v=>v!==w&&inside(wallQuad(v,.004),...p)))continue;
      for(const v of walls){
        if(v===w)continue;
        const u=unit(v.a,v.b),s=Math.max(0,Math.min(lengthOf(v),(p[0]-v.a[0])*u[0]+(p[1]-v.a[1])*u[1])),q:Pt=[v.a[0]+u[0]*s,v.a[1]+u[1]*s];
        if(dist(p,q)<v.t/2+.32)add(p,q,Math.min(w.t,v.t));
      }
    }
    for(const [i,e] of ends.entries()){
      const hit=ahead(e.at,e.out,walls,e.wall,9);
      if(hit)add(e.at,hit.at,e.wall.t);
      for(const o of ends.slice(i+1)){
        if(o.wall===e.wall)continue;
        const k=e.out[0]*o.out[1]-e.out[1]*o.out[0],d:Pt=[o.at[0]-e.at[0],o.at[1]-e.at[1]];
        if(Math.abs(k)<.3){if(e.out[0]*o.out[0]+e.out[1]*o.out[1]<0&&Math.abs(d[0]*e.out[1]-d[1]*e.out[0])<.5)add(e.at,o.at,e.wall.t,.3);continue;}
        // Two walls that would meet in a corner.
        const far=(d[0]*o.out[1]-d[1]*o.out[0])/k,its=(d[0]*e.out[1]-d[1]*e.out[0])/k,at:Pt=[e.at[0]+e.out[0]*far,e.at[1]+e.out[1]*far];
        if(far>0&&its>0&&far+its<9){add(e.at,at,e.wall.t,.4);add(o.at,at,o.wall.t,.4);}
      }
    }
    const closed=(some:readonly Patch[])=>{
      const areas=enclosedAreas([...walls,...some.map(p=>added(p.a,p.b,p.t,[]).wall)]).filter(p=>indoors(p)>.5);
      return spot.filter(q=>areas.some(p=>inside(p,...q))).length>spot.length*.7;
    };
    let needed=patches.sort((a,b)=>b.cost-a.cost).slice(-40);
    if(!needed.length||!closed(needed))continue;
    for(const p of [...needed]){const rest=needed.filter(q=>q!==p);if(closed(rest))needed=rest;}
    all=[...all,...needed.map(({a,b,t})=>{
      const l=dist(a,b),glass=edgeOf(a,b,indoors)>.5;
      return added(a,b,t,l>.55?[{id:newId('o'),kind:glass?'window':'opening',at:.01,w:cm(l-.02),h:glass?1.3:2.2,sill:glass?.95:0}]:[]);
    })];
    doubts.push('A gap in the outline of a room was closed. Compare the walls with the drawing.');
  }
  return all;
}
