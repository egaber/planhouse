import type { Batch,M,Point3 } from './batch';
import type { Palette } from './materials';
import type { Pt } from './plan';
import { dist,offsetPolygon,unit } from '../house/geometry';
import { layAreas,type Trap } from '../house/regions';
import { tileBed,type Crease,type RoofPart,type RoofPlan,type Side,type Slope } from '../house/roof';

const rafter={depth:.172,drop:.078,wide:.128},tile=.226,course=.36,fascia={low:.157,high:.255,t:.044},/** The lowest tiles reach over the gutter. */drip=.045;
const left=(t:Trap<unknown>,y:number)=>t.x0+(t.x1-t.x0)*(y-t.y)/(t.Y-t.y),right=(t:Trap<unknown>,y:number)=>t.X0+(t.X1-t.X0)*(y-t.y)/(t.Y-t.y);
/** The same colours of clay on every visit. */
function toss(a:number,b:number,c:number){
  let h=a*374761393+b*668265263+c*2147483647|0;
  h=Math.imul(h^h>>>13,1274126177);
  return ((h^h>>>16)>>>0)/4294967296;
}

/** Tiles, boards, rafters and gutters of a pitched roof. Works in the metres of the plan, with heights above the top floor. */
export function tiledRoof(b:Batch,p:Palette,plan:RoofPlan){
  const {pitch,base,eaves:e,vaulted}=plan,grade=Math.hypot(1,pitch),step=course/grade,z=(y:number)=>base+pitch*y;
  const tones=[p.firedClay,p.sunClay,p.firedClay,p.terracotta,p.firedClay,p.deepClay];
  plan.parts.forEach((part,n)=>{
    for(const s of part.slopes){
      const q=part.sides[s.side],clay=(row:number,column:number)=>tones[Math.floor(toss(row+n*97,column,s.side)*tones.length)];
      b.at(q.a[0],q.a[1],0,Math.atan2(q.u[1],q.u[0])*180/Math.PI,()=>slope(b,p,s,tileBands(part,s,q),{z,grade,step,e,vaulted},clay));
    }
    for(const c of part.creases)crease(b,p,plan,part,c,k=>tones[Math.floor(toss(k,n+7,Math.round(c.a[0]*50))*tones.length)]);
    eavesOf(b,p,plan,part);
  });
}

/** Tiles stop a little short of a valley, where the metal below them shows. */
function tileBands(part:RoofPart,s:Slope,q:Side):Trap<1>[]{
  const valleys=part.creases.filter(c=>c.kind==='valley'&&c.sides.includes(s.side));
  if(!valleys.length)return s.bands;
  const own=(x:number,y:number):Pt=>[(x-q.a[0])*q.u[0]+(y-q.a[1])*q.u[1],(x-q.a[0])*q.n[0]+(y-q.a[1])*q.n[1]];
  return layAreas<1>([...s.bands.map(t=>({poly:[[t.x0,t.y],[t.X0,t.y],[t.X1,t.Y],[t.x1,t.Y]] as Pt[],tag:1 as const})),...valleys.map(c=>{
    const a=own(...c.a),z=own(...c.b),[u,v]=unit(a,z),w=.052;
    return {poly:[[a[0]-u*.2+v*w,a[1]-v*.2-u*w],[z[0]+u*.02+v*w,z[1]+v*.02-u*w],[z[0]+u*.02-v*w,z[1]+v*.02+u*w],[a[0]-u*.2-v*w,a[1]-v*.2+u*w]] as Pt[],tag:null};
  })]);
}
interface Lie {z:(y:number)=>number;grade:number;step:number;e:number;vaulted:boolean}
function slope(b:Batch,p:Palette,s:Slope,tiled:readonly Trap<1>[],{z,grade,step,e,vaulted}:Lie,clay:(row:number,column:number)=>M){
  const run=Math.max(...s.bands.map(t=>t.Y)),first=Math.min(...s.bands.flatMap(t=>[t.x0,t.x1])),last=Math.max(...s.bands.flatMap(t=>[t.X0,t.X1]));
  const strip=(y0:number,y1:number,lift:number,m:M,down:boolean)=>{
    for(const t of s.bands){
      const a=Math.max(y0,t.y),c=Math.min(y1,t.Y);
      if(c-a>.002)b.surface(1,1,(u,v)=>{const y=a+(c-a)*v,l=left(t,y);return [l+(right(t,y)-l)*u,y,z(y)+lift];},m,1,1,down,(x,y)=>[y*grade,x]);
    }
  };
  // Boards are only seen under the eaves, unless the room below reaches up to the roof.
  const boarded=(vaulted?run:Math.min(run,.05))+e,boards=Math.max(1,Math.round(boarded*grade/.18)),board=boarded/boards;
  strip(-e,-e+boarded,.012,p.trim,true);
  for(let i=0;i<boards;i++)strip(-e+i*board+.002,-e+(i+1)*board-.002,0,p.whiteTimber,true);
  strip(-e,run,tileBed,p.deepClay,false);
  const pace=vaulted?.95:.62,bays=Math.max(1,Math.round((last-first)/pace));
  for(let k=0;k<bays;k++){
    const x=first+(last-first)*(k+.5)/bays;
    for(const [a,c] of upright(s.bands,x)){
      const from=a<-e+.01?-e+.055:a+.03,to=vaulted?c-.10:Math.min(c-.10,.06);
      if(to-from>.12)b.slope(x,from,z(from)-rafter.drop,x,to,z(to)-rafter.drop,rafter.wide,rafter.depth,p.whiteTimber,.006);
    }
  }
  // A purlin carries the long rafters half way up.
  if(vaulted&&run>2.1)for(const t of s.bands){
    const y=run/2;
    if(y>t.y&&y<=t.Y&&right(t,y)-left(t,y)>.6)b.slope(left(t,y),y,z(y)-.274,right(t,y),y,z(y)-.274,.164,.23,p.whiteTimber,.005);
  }
  tiles(b,tiled,first,last,{z,grade,step,e,vaulted},clay);
}
/** The stretches of an upright line that run through an area. */
function upright(bands:readonly Trap<1>[],x:number):[number,number][]{
  const out:[number,number][]=[];
  for(const t of [...bands].sort((q,r)=>q.y-r.y)){
    const ends=[[t.x0-x,t.x1-x],[x-t.X0,x-t.X1]];
    let lo=0,hi=1;
    // Each side leaves a part of the height on which the line lies within.
    for(const [a,c] of ends){
      if(a>0&&c>0){hi=-1;break;}
      if(a>0)lo=Math.max(lo,a/(a-c));else if(c>0)hi=Math.min(hi,a/(a-c));
    }
    if(hi-lo<1e-6)continue;
    const p=t.y+(t.Y-t.y)*lo,q=t.y+(t.Y-t.y)*hi,before=out.at(-1);
    if(before&&p-before[1]<.004)before[1]=q;else out.push([p,q]);
  }
  return out;
}

/**
 * Each curved pantile ends in its own rolled, overlapping nose. Identical cross-sections between
 * courses keep the water channels in line, and slopes that meet have their courses at the same heights.
 */
function tiles(b:Batch,bands:readonly Trap<1>[],first:number,last:number,{z,grade,step,e}:Lie,clay:(row:number,column:number)=>M){
  const count=Math.max(1,Math.round((last-first)/tile)),w=(last-first)/count,pitch=z(1)-z(0),around=8;
  const heaps=new Map<M,{at:number[];facing:number[];uv:number[]}>();
  const roll=(t:number)=>.051*Math.sin(Math.PI*t)**3,bend=(t:number)=>.051*3*Math.PI*Math.sin(Math.PI*t)**2*Math.cos(Math.PI*t)/w;
  for(const t of bands)for(let k=Math.floor((t.y+e)/step+1e-6);-e+k*step<t.Y-1e-6;k++){
    const row=-e+k*step,y0=Math.max(row,t.y),y1=Math.min(row+step,t.Y);
    if(y1-y0<.003)continue;
    const ends=[left(t,y0),left(t,y1),right(t,y0),right(t,y1)];
    for(let j=Math.max(0,Math.floor((Math.min(ends[0],ends[1])-first)/w));j<count&&first+j*w<Math.max(ends[2],ends[3]);j++){
      const from=first+j*w,m=clay(k,j);
      // Where a hip or a valley cuts through a tile, its outline bends at the sides of the tile.
      const bends=[from,from+w].flatMap(x=>[[ends[0],ends[1]],[ends[2],ends[3]]].flatMap(([a,c])=>(a-x)*(c-x)<-1e-9?[y0+(y1-y0)*(x-a)/(c-a)]:[])),cuts=bends.length?[y0,...bends.sort((a,c)=>a-c),y1]:[y0,y1];
      let heap=heaps.get(m);
      if(!heap)heaps.set(m,heap={at:[],facing:[],uv:[]});
      const {at,facing,uv}=heap;
      for(let i=1;i<cuts.length;i++){
        const ya=cuts[i-1],yb=cuts[i],a0=Math.max(left(t,ya),from),a1=Math.max(left(t,yb),from),c0=Math.min(right(t,ya),from+w),c1=Math.min(right(t,yb),from+w);
        if(yb-ya<.002||c0-a0+c1-a1<.004)continue;
        const low=ya<-e+1e-4?ya-drip:ya;
        const top=(up:boolean,v:number)=>{
          const y=up?yb:low,a=up?a1:a0,x=a+Math.max(0,(up?c1:c0)-a)*v,s=(x-from)/w,nx=-bend(s),ny=-(pitch-.019/step),l=Math.hypot(nx,ny,1);
          at.push(x,y,z(y)+.119+.019*(1-(y-row)/step)+roll(s));facing.push(nx/l,ny/l,1/l);uv.push(y*grade,x);
        };
        const nose=(up:boolean,v:number)=>{
          const x=a0+Math.max(0,c0-a0)*v,h=roll((x-from)/w);
          at.push(x,low,z(low)+.138+h-(up?0:k?.021:.03+h));facing.push(0,-1,0);uv.push(low+(up?.025:0),x);
        };
        for(let q=0;q<around;q++){
          const u=q/around,v=(q+1)/around;
          top(false,u);top(false,v);top(true,v);top(false,u);top(true,v);top(true,u);
          if(ya===row){nose(false,u);nose(false,v);nose(true,v);nose(false,u);nose(true,v);nose(true,u);}
        }
      }
    }
  }
  for(const [m,{at,facing,uv}] of heaps)b.triangles(at,facing,uv,m);
}

/** Rolled caps along a ridge or a hip. */
function caps(b:Batch,a:Point3,c:Point3,clay:(k:number)=>M){
  const n=Math.max(1,Math.ceil(Math.hypot(c[0]-a[0],c[1]-a[1],c[2]-a[2])/.39));
  const at=(t:number):Point3=>[a[0]+(c[0]-a[0])*t,a[1]+(c[1]-a[1])*t,a[2]+(c[2]-a[2])*t];
  for(let j=0;j<n;j++)b.rod(...at(j/n-.045/n),...at((j+1.045)/n),.14,clay(j),.123,24);
}
function crease(b:Batch,p:Palette,plan:RoofPlan,part:RoofPart,c:Crease,clay:(k:number)=>M){
  const {base,pitch,vaulted}=plan,own=part.sides[c.sides[0]],rise=(q:Pt)=>base+pitch*((q[0]-own.a[0])*own.n[0]+(q[1]-own.a[1])*own.n[1]);
  const at=(q:Pt,lift:number):Point3=>[...q,rise(q)+lift],l=dist(c.a,c.b),u=unit(c.a,c.b);
  if(c.kind==='verge'){
    // Barge boards and rolled tiles close the end of the roof above a gable.
    const mid:Pt=[(c.a[0]+c.b[0])/2-u[1]*.05,(c.a[1]+c.b[1])/2+u[0]*.05],hand=part.over(...mid).side===c.sides[0]?1:-1,run=l*Math.hypot(1,(rise(c.b)-rise(c.a))/l);
    const beside=(k:number,by:number):Pt=>[c.a[0]+u[0]*k-u[1]*hand*by,c.a[1]+u[1]*k+u[0]*hand*by],n=Math.max(1,Math.ceil(run/course));
    b.slope(...at(beside(.05,.033),-.021),...at(beside(l+.01,.033),-.021),.067,.292,p.whiteTimber,.005);
    b.slope(...at(beside(.02,.033),.10),...at(beside(l+.01,.033),.10),.078,.043,p.deepClay);
    for(let k=0;k<n;k++)b.rod(...at(beside(l*k/n+.015,0),.128),...at(beside(Math.min(l,l*(k+1)/n+.02),0),.128),.052,clay(k),.038,12);
    return;
  }
  if(c.kind==='valley'){
    for(const side of c.sides){
      const s=part.sides[side!],across=u[0]*s.n[1]-u[1]*s.n[0]>0?1:-1,off=(q:Pt,by:number):Pt=>[q[0]-u[1]*across*by,q[1]+u[0]*across*by];
      const up=(q:Pt)=>base+pitch*((q[0]-s.a[0])*s.n[0]+(q[1]-s.a[1])*s.n[1])+tileBed+.006;
      b.surface(1,1,(i,j)=>{const q=off([c.a[0]+(c.b[0]-c.a[0])*i,c.a[1]+(c.b[1]-c.a[1])*i],j*.12);return [...q,up(q)];},p.gunmetal,l,.12,across<0);
    }
  }else caps(b,at(c.a,c.kind==='hip'?.125:.119),at(c.b,c.kind==='hip'?.125:.119),clay);
  if(vaulted&&l>.5){
    // The beam behind the crease, from wall to wall.
    const inside=(q:Pt)=>part.over(...q).h>.02,from=[0,.1,.2,.3,.4].map(k=>k*Math.min(1,2.4/l)).find(k=>inside([c.a[0]+(c.b[0]-c.a[0])*k+1e-4,c.a[1]+(c.b[1]-c.a[1])*k]))??0;
    const a:Pt=[c.a[0]+(c.b[0]-c.a[0])*from,c.a[1]+(c.b[1]-c.a[1])*from],[drop,w,h]=c.kind==='ridge'?[-.17,.244,.34]:c.kind==='hip'?[-.13,.16,.24]:[-.15,.18,.27];
    b.slope(...at(a,drop),...at(c.b,drop),w,h,p.whiteTimber,.006);
  }
}

/** Fascia boards and half-round gutters along every eave, mitred at the corners. */
function eavesOf(b:Batch,p:Palette,{base,pitch,eaves:e}:RoofPlan,part:RoofPart){
  const z0=base-pitch*e,r=.064,mid=e+.02+r,rim=z0+.062,arc=Array.from({length:9},(_,k)=>Math.PI*(1+k/8));
  for(const ring of part.rings){
    const loop=ring.map(i=>part.sides[i].a),n=loop.length,gable=(i:number)=>part.sides[ring[i]].gable;
    const line=(off:number)=>offsetPolygon(loop,i=>gable(i)?e:off),outer=line(e),inner=line(e-fascia.t);
    const bowl=(q:number)=>arc.map(a=>({at:line(mid+q*Math.cos(a)),h:rim+q*Math.sin(a)})),shell=bowl(r),bed=bowl(r-.006);
    for(let i=0;i<n;i++){
      if(gable(i))continue;
      const j=(i+1)%n,l=dist(outer[i],outer[j]);
      b.treadPrism([outer[i],outer[j],inner[j],inner[i]],z0-fascia.low,fascia.high,p.whiteTimber);
      for(const [from,flip] of [[shell,false],[bed,true]] as const)b.surface(1,8,(u,v)=>{
        const q=from[Math.round(v*8)],a=q.at[i],c=q.at[j];
        return [a[0]+(c[0]-a[0])*u,a[1]+(c[1]-a[1])*u,q.h];
      },p.gunmetal,l,.2,flip);
      for(const k of [0,8])b.surface(1,1,(u,v)=>{
        const s=((k?v<.5:v>.5)?bed:shell)[k].at;
        return [s[i][0]+(s[j][0]-s[i][0])*u,s[i][1]+(s[j][1]-s[i][1])*u,rim];
      },p.gunmetal,l,.006);
      // The gutter is closed where it ends at a gable.
      for(const [end,next,flip] of [[i,(i+n-1)%n,false],[j,j,true]] as const)if(gable(next))b.surface(8,1,(u,v)=>{
        const q=shell[Math.round(u*8)],c=shell[4].at[end];
        return [c[0]+(q.at[end][0]-c[0])*v,c[1]+(q.at[end][1]-c[1])*v,rim+(q.h-rim)*v];
      },p.gunmetal,.1,.1,flip);
    }
  }
}
/** A pipe from the gutter to the wall and down to the ground or a lower roof. `out` points away from the wall. */
export function downpipe(b:Batch,p:Palette,[x,y]:Pt,out:Pt,overhang:number,gutter:number,foot:number){
  const r=.037,wall=.056,far=overhang+.084,at=(off:number,h:number):Point3=>[x+out[0]*off,y+out[1]*off,h],bend=Math.min(.34,Math.max(.16,far*.55));
  b.tube([at(far,gutter+.01),at(far,gutter-.09),at(wall+(far-wall)*.72,gutter-.09-bend*.28),at(wall+(far-wall)*.28,gutter-.09-bend*.72),at(wall,gutter-.09-bend),at(wall,gutter-.2-bend)],r,p.gunmetal,false,28);
  b.rod(...at(wall,gutter-.18-bend),...at(wall,foot+.07),r,p.gunmetal,r,12);
  b.tube([at(wall,foot+.12),at(wall,foot+.075),at(wall+.05,foot+.05),at(wall+.13,foot+.04)],r,p.gunmetal,false,10);
  for(let h=gutter-.5-bend;h>foot+.4;h-=1.7)b.rod(...at(wall,h),...at(wall,h+.03),r+.007,p.gunmetal,r+.007,12);
}

/**
 * Fill a wall up to the underside of the roof. Works in the wall's own metres: x along it from lo to
 * hi, t thick, from height `from` up to `top(x,y)`, which is asked for on both faces of the wall.
 */
export function wallToRoof(b:Batch,lo:number,hi:number,t:number,from:number,top:(x:number,y:number)=>number,faces:{left?:M;right?:M;ends?:M}){
  const n=Math.max(1,Math.ceil((hi-lo)/.4)),cuts=[lo],d=(hi-lo)/n;
  for(let i=0;i<n;i++){
    const a=lo+d*i,c=a+d;
    for(const y of [-t/2,t/2]){
      // The roof changes its slope at one point of this stretch at most: where the lines from both ends meet.
      const f=(x:number)=>top(x,y),g=(f(a+d*.05)-f(a))/(d*.05),k=(f(c)-f(c-d*.05))/(d*.05);
      if(Math.abs(f(a)+g*d-f(c))<1e-5||Math.abs(g-k)<1e-6)continue;
      const x=(f(c)-f(a)+g*a-k*c)/(g-k);
      if(x>a+.002&&x<c-.002)cuts.push(x);
    }
    cuts.push(c);
  }
  cuts.sort((p,q)=>p-q);
  const h=(x:number,y:number)=>Math.max(0,top(x,y)-from);
  for(const [sign,m] of [[1,faces.left],[-1,faces.right]] as const){
    if(!m)continue;
    const y=sign*t/2;
    let a=lo;
    for(let i=1;i<cuts.length;i++){
      const c=cuts[i],next=cuts[i+1];
      // Go on in one piece where the slope does not change.
      if(c-a<.002||next!==undefined&&Math.abs(h(c,y)-h(a,y)-(h(next,y)-h(a,y))*(c-a)/(next-a))<1e-5)continue;
      const s=a;
      if(h(s,y)>.003||h(c,y)>.003)b.surface(1,1,(u,v)=>{const x=s+(c-s)*u;return [x,y,from+v*h(x,y)];},m,1,1,sign===1,(x,_,z):Pt=>[x,z]);
      a=c;
    }
  }
  if(faces.ends)for(const [x,flip] of [[lo,true],[hi,false]] as const)if(h(x,0)>.003)
    b.surface(1,1,(u,v)=>{const y=-t/2+t*u;return [x,y,from+v*h(x,y)];},faces.ends,1,1,flip,(_,y,z):Pt=>[y,z]);
}
