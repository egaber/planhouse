import type { Sight } from './sight';

export type Spot=[number,number];
/** Window or door in a bar: from and to are measured along it, in pixels from its start. */
export interface Gap {kind:'window'|'door';from:number;to:number}
/** A straight stretch of wall in the picture. The axis runs from a to b in the middle of its thickness t. */
export interface Bar {a:Spot;b:Spot;t:number;gaps:Gap[];/** Not a wall: a handrail along an opening in the floor. */rail?:true;/** Marked as the edge of such an opening. */edge?:true}

/** Wall, window or door: a wall goes on through its openings. */
export function solidOf({wall,window,door}:Pick<Sight,'wall'|'window'|'door'>):Uint8Array{
  const p=new Uint8Array(wall.length);
  for(let i=0;i<p.length;i++){const v=wall[i]+window[i]+door[i];p[i]=v>255?255:v;}
  return p;
}
export function transposed(p:Uint8Array,w:number,h:number){
  const q=new Uint8Array(p.length);
  for(let y=0;y<h;y++)for(let x=0;x<w;x++)q[x*h+y]=p[y*w+x];
  return q;
}
const median=(v:readonly number[])=>{const s=[...v].sort((a,b)=>a-b),n=s.length;return n?(s[(n-1)>>1]+s[n>>1])/2:0;};

/** A band that keeps its two edges from station u0 to u1; `lo` and `hi` are the edges across it. */
interface Chain {u0:number;u1:number;lo:number;hi:number;slope:number;rail?:true;edge?:true}
interface Open {u0:number;last:number;lo:number[];hi:number[];at:number[];L:number;H:number}
/** Follow bands no wider than `widest` along the rows' direction of p, which is `across` places wide. */
function chains(p:Uint8Array,across:number,along:number,widest:number):Chain[]{
  let open:Open[]=[];
  const out:Chain[]=[],close=(c:Open)=>{
    if(c.at.length<3)return;
    const n=c.at.length,mid=c.lo.map((v,i)=>(v+c.hi[i])/2),mu=c.at.reduce((s,v)=>s+v,0)/n,mv=mid.reduce((s,v)=>s+v,0)/n;
    let top=0,low=0;
    for(let i=0;i<n;i++){top+=(c.at[i]-mu)*(mid[i]-mv);low+=(c.at[i]-mu)**2;}
    out.push({u0:c.u0,u1:c.last+1,...tapered(c,widest)??{lo:median(c.lo),hi:median(c.hi),slope:low?top/low:0}});
  };
  for(let u=0;u<along;u++){
    const row=u*across,seen:Open[]=[];
    for(let v=0;v<across;){
      if(p[row+v]<128){v++;continue;}
      let e=v+1;
      while(e<across&&p[row+e]>=128)e++;
      const a=p[row+v],b=p[row+e-1],q=v?p[row+v-1]:0,r=e<across?p[row+e]:0,lo=v?v-.5+(128-q)/(a-q):0,hi=e<across?e-.5+(b-128)/(b-r):across;
      v=e;
      if(hi-lo>widest||hi-lo<1.2)continue;
      let best:Open|undefined,least=1.9;
      for(const c of open){const d=Math.max(Math.abs(c.L-lo),Math.abs(c.H-hi));if(d<least&&!seen.includes(c)){least=d;best=c;}}
      if(best){best.last=u;best.lo.push(lo);best.hi.push(hi);best.at.push(u+.5);best.L+=(lo-best.L)*.3;best.H+=(hi-best.H)*.3;seen.push(best);}
      else seen.push({u0:u,last:u,lo:[lo],hi:[hi],at:[u+.5],L:lo,H:hi});
    }
    for(const c of open)if(!seen.includes(c)){if(u-c.last<=2)seen.push(c);else close(c);}
    open=seen;
  }
  open.forEach(close);
  return [...joined(out.filter(c=>!c.rail),p,across),...out.filter(c=>c.rail)];
}
/**
 * Draughtsmen put a black wedge along the edge of an opening in the floor. The band then gets steadily thicker on one
 * side; the other side is the edge. What is left at the thin end is the wall there, or nothing but a rail.
 */
function tapered({at,lo,hi}:Open,widest:number):Omit<Chain,'u0'|'u1'>|undefined{
  const n=at.length,wide=lo.map((v,i)=>hi[i]-v),mu=at.reduce((s,v)=>s+v,0)/n,mw=wide.reduce((s,v)=>s+v,0)/n;
  let uw=0,uu=0,ww=0;
  for(let i=0;i<n;i++){uw+=(at[i]-mu)*(wide[i]-mw);uu+=(at[i]-mu)**2;ww+=(wide[i]-mw)**2;}
  if(n<Math.max(mw*4,widest*2)||Math.abs(uw/uu)*n<mw*.6||uw*uw<uu*ww*.7)return;
  const off=(v:readonly number[],m:number)=>v.reduce((s,q)=>s+Math.abs(q-m),0),l=median(lo),h=median(hi),low=off(lo,l)<off(hi,h),few=Math.max(2,Math.round(n*.12)),thin=median(uw>0?wide.slice(0,few):wide.slice(-few)),rail=thin<widest*.17,t=rail?widest*.08:thin;
  return {lo:low?l:h-t,hi:low?l+t:h,slope:0,edge:true,...(rail?{rail:true as const}:{})};
}
/** Bands on one line that the walls crossing them have cut in pieces. */
function joined(list:Chain[],p:Uint8Array,across:number):Chain[]{
  const all=[...list].sort((a,b)=>a.u0-b.u0),out:Chain[]=[];
  for(const c of all){
    let best:Chain|undefined,least=Infinity;
    for(const o of out){
      const gap=c.u0-o.u1,off=Math.max(Math.abs(o.lo-c.lo),Math.abs(o.hi-c.hi)),short=Math.min(o.u1-o.u0,c.u1-c.u0)<14;
      if(gap<-2||off>(short?2.8:2.1)||Math.abs(o.slope)*(o.u1-o.u0)>3||Math.abs(c.slope)*(c.u1-c.u0)>3)continue;
      const v=Math.floor((o.lo+o.hi+c.lo+c.hi)/4);
      let solid=0;
      for(let u=o.u1;u<c.u0;u++)if(p[u*across+v]>=128)solid++;
      if(gap>3&&solid<gap*.94)continue;
      if(gap<least){least=gap;best=o;}
    }
    if(!best){out.push({...c});continue;}
    const m=best.u1-best.u0,n=c.u1-c.u0;
    best.lo=(best.lo*m+c.lo*n)/(m+n);best.hi=(best.hi*m+c.hi*n)/(m+n);best.u1=Math.max(best.u1,c.u1);best.slope=0;delete best.edge;
  }
  return out;
}

/** Walls parallel to the edges of the picture. `ppm` only has to be roughly right. */
export function straightBars(s:Sight,ppm:number,solid=solidOf(s)):Bar[]{
  const {w,h}=s,widest=.62*ppm,least=.10*ppm,bars:{upright:boolean;c:Chain}[]=[];
  for(const c of chains(solid,w,h,widest))bars.push({upright:true,c});
  for(const c of chains(transposed(solid,w,h),h,w,widest))bars.push({upright:false,c});
  const good=bars.filter(({c})=>{const t=c.hi-c.lo,l=c.u1-c.u0;return l>=Math.max(least,t*.95)&&t>=.022*ppm;});
  // A square blot is found in both directions. The longer one, or the one that goes on as a wall, is right.
  const kept=good.filter(b=>!good.some(o=>o!==b&&o.upright!==b.upright&&covers(o.c,b.c)));
  return kept.map(({upright,c})=>{
    const v=(c.lo+c.hi)/2,l=c.u1-c.u0,lean=Math.abs(c.slope*l)>Math.max(3,.05*ppm)?c.slope*l/2:0;
    const a:Spot=[v-lean,c.u0],b:Spot=[v+lean,c.u1];
    return {a:upright?a:[a[1],a[0]],b:upright?b:[b[1],b[0]],t:c.hi-c.lo,gaps:[],...(c.rail?{rail:true as const}:{}),...(c.edge?{edge:true as const}:{})};
  });
}
/** Does `o`, running the other way, take in most of `b` and more besides? */
function covers(o:Chain,b:Chain){
  const x=Math.min(o.u1,b.hi)-Math.max(o.u0,b.lo),y=Math.min(o.hi,b.u1)-Math.max(o.lo,b.u0);
  if(x<=0||y<=0)return false;
  const mine=(b.u1-b.u0)*(b.hi-b.lo),theirs=(o.u1-o.u0)*(o.hi-o.lo);
  return x*y>mine*.7&&(theirs>mine*1.02||theirs>mine*.98&&o.u1-o.u0>b.u1-b.u0);
}

const less=(p:Spot,q:Spot):Spot=>[p[0]-q[0],p[1]-q[1]],size=(v:Spot)=>Math.hypot(v[0],v[1]);
export const lengthOf=(b:Pick<Bar,'a'|'b'>)=>size(less(b.b,b.a));
export function way(b:Pick<Bar,'a'|'b'>):Spot{const d=less(b.b,b.a),l=size(d)||1;return [d[0]/l,d[1]/l];}

/** What is left when the walls found so far are taken out: slanted and curved ones. */
export function slantedBars(s:Sight,ppm:number,found:readonly Bar[],solid=solidOf(s)):Bar[]{
  const {w,h}=s,rest=new Uint8Array(solid.length);
  for(let i=0;i<rest.length;i++)rest[i]=solid[i]>=128?1:0;
  for(const b of found){
    const u=way(b),l=lengthOf(b),r=b.rail?.3*ppm:b.t/2+2,x0=Math.max(0,Math.floor(Math.min(b.a[0],b.b[0])-r-2)),x1=Math.min(w-1,Math.ceil(Math.max(b.a[0],b.b[0])+r+2)),y0=Math.max(0,Math.floor(Math.min(b.a[1],b.b[1])-r-2)),y1=Math.min(h-1,Math.ceil(Math.max(b.a[1],b.b[1])+r+2));
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const dx=x+.5-b.a[0],dy=y+.5-b.a[1],along=dx*u[0]+dy*u[1],off=Math.abs(dy*u[0]-dx*u[1]);
      if(off<=r&&along>=-2&&along<=l+2)rest[y*w+x]=0;
    }
  }
  const mark=new Int32Array(rest.length),out:Bar[]=[];
  let id=0;
  for(let i=0;i<rest.length;i++){
    if(!rest[i]||mark[i])continue;
    const cells=flood(rest,mark,w,h,i,++id);
    if(cells.length<.035*ppm*ppm)continue;
    out.push(...bent(cells,rest,w,h,ppm).filter(b=>!b.rail||!found.some(f=>alongside(b,f,.12*ppm))));
  }
  return out;
}
function flood(p:Uint8Array,mark:Int32Array,w:number,h:number,from:number,id:number):number[]{
  const cells=[from];
  mark[from]=id;
  for(let k=0;k<cells.length;k++){
    const i=cells[k],x=i%w,y=(i-x)/w;
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
      const X=x+dx,Y=y+dy,j=Y*w+X;
      if(X>=0&&Y>=0&&X<w&&Y<h&&p[j]&&!mark[j]){mark[j]=id;cells.push(j);}
    }
  }
  return cells;
}
/** Does a wall stand along most of this line? */
function alongside(b:Bar,wall:Bar,slack:number){
  const u=way(wall),l=lengthOf(wall),m=lengthOf(b);
  let n=0;
  for(let k=0;k<9;k++){
    const x=b.a[0]+(b.b[0]-b.a[0])*(k+.5)/9-wall.a[0],y=b.a[1]+(b.b[1]-b.a[1])*(k+.5)/9-wall.a[1],s=x*u[0]+y*u[1];
    if(s>-2&&s<l+2&&Math.abs(y*u[0]-x*u[1])<wall.t/2+slack)n++;
  }
  return m>0&&n>4;
}
/**
 * The black wedge that draughtsmen put along the edge of an opening in the floor: a wall does not get thinner
 * and thinner. Its straight side is that edge, with a rail on it.
 */
function wedge(path:readonly Spot[],half:readonly number[]):{edge?:[Spot,Spot]}|undefined{
  const n=path.length,mean=(from:number,to:number)=>{const v=half.slice(Math.floor(n*from),Math.max(Math.floor(n*from)+1,Math.ceil(n*to)));return v.reduce((s,q)=>s+q+.5,0)/v.length;};
  const a=mean(.08,.3),m=mean(.4,.6),b=mean(.7,.92),l=size(less(path[n-1],path[0]));
  if(Math.min(a,b)>Math.max(a,b)*.55||m<Math.min(a,b)||m>Math.max(a,b)||l<5*Math.max(a,b))return;
  const [p,q]=fitted(path),u=way({a:p,b:q}),k=Math.abs(u[0])>Math.abs(u[1])?0:1,o=1-k as 0|1;
  for(const side of [1,-1]){
    // Follow one side of the wedge and see whether it keeps to a line of the drawing.
    const at=path.map((c,i)=>c[o]+side*(half[i]+.5)).slice(Math.floor(n*.1),Math.ceil(n*.9)),mid=median(at);
    if(at.filter(v=>Math.abs(v-mid)<1.6).length<at.length*.85)continue;
    const from=Math.min(path[0][k],path[n-1][k]),to=Math.max(path[0][k],path[n-1][k]),spot=(v:number):Spot=>k?[mid,v]:[v,mid];
    return {edge:[spot(from),spot(to)]};
  }
  return {};
}
/** Chords along the middle of a bent band. */
function bent(cells:readonly number[],p:Uint8Array,w:number,h:number,ppm:number):Bar[]{
  let x0=w,y0=h,x1=0,y1=0;
  for(const i of cells){const x=i%w,y=(i-x)/w;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}
  if(Math.hypot(x1-x0,y1-y0)<.45*ppm)return [];
  const W=x1-x0+3,H=y1-y0+3,g=new Uint8Array(W*H),out:Bar[]=[];
  for(const i of cells){const x=i%w,y=(i-x)/w;g[(y-y0+1)*W+x-x0+1]=1;}
  const thick=inner(g,W,H),line=longest(thinned(g.slice(),W,H),W);
  if(line.length<.4*ppm)return [];
  const path=line.map((i):Spot=>[i%W+x0-.5,Math.floor(i/W)+y0-.5]),wide=line.map(i=>thick[i]);
  const corners=simple(path,.045*ppm);
  for(let k=1;k<corners.length;k++){
    const i=corners[k-1],j=corners[k],t=2*median(wide.slice(i,j+1)),sign=wedge(path.slice(i,j+1),wide.slice(i,j+1));
    if(sign){
      if(sign.edge)out.push({a:sign.edge[0],b:sign.edge[1],t:.05*ppm,gaps:[],rail:true});
      continue;
    }
    if(t<.03*ppm||t>.75*ppm||size(less(path[j],path[i]))<Math.max(.2*ppm,t*.8))continue;
    const [a,b]=fitted(path.slice(i,j+1));
    out.push({a,b,t,gaps:[]});
  }
  return out;
}
/** Distance to the edge for every place of a blot, counted in steps of 3 and 4. */
function inner(g:Uint8Array,W:number,H:number){
  const d=new Float32Array(g.length);
  for(let i=0;i<g.length;i++)d[i]=g[i]?1e6:0;
  for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){const i=y*W+x;if(d[i])d[i]=Math.min(d[i],d[i-1]+3,d[i-W]+3,d[i-W-1]+4,d[i-W+1]+4);}
  for(let y=H-2;y>0;y--)for(let x=W-2;x>0;x--){const i=y*W+x;if(d[i])d[i]=Math.min(d[i],d[i+1]+3,d[i+W]+3,d[i+W+1]+4,d[i+W-1]+4);}
  for(let i=0;i<d.length;i++)d[i]=Math.max(0,d[i]/3-.5);
  return d;
}
/** Thin a blot down to lines one pixel wide (Zhang and Suen). */
function thinned(g:Uint8Array,W:number,H:number){
  const drop:number[]=[];
  for(let again=true;again;){
    again=false;
    for(let step=0;step<2;step++){
      drop.length=0;
      for(let y=1;y<H-1;y++)for(let x=1;x<W-1;x++){
        const i=y*W+x;
        if(!g[i])continue;
        const n=[g[i-W],g[i-W+1],g[i+1],g[i+W+1],g[i+W],g[i+W-1],g[i-1],g[i-W-1]];
        let count=0,turns=0;
        for(let k=0;k<8;k++){count+=n[k];if(!n[k]&&n[(k+1)%8])turns++;}
        if(count<2||count>6||turns!==1)continue;
        if(step?n[0]*n[2]*n[6]||n[0]*n[4]*n[6]:n[0]*n[2]*n[4]||n[2]*n[4]*n[6])continue;
        drop.push(i);
      }
      for(const i of drop)g[i]=0;
      if(drop.length)again=true;
    }
  }
  return g;
}
/** The longest way along a net of lines. */
function longest(g:Uint8Array,W:number):number[]{
  const start=g.indexOf(1);
  if(start<0)return [];
  const walk=(from:number)=>{
    const before=new Map<number,number>([[from,-1]]),queue=[from];
    for(let k=0;k<queue.length;k++)for(const d of [1,-1,W,-W,W+1,W-1,1-W,-1-W]){const j=queue[k]+d;if(g[j]&&!before.has(j)){before.set(j,queue[k]);queue.push(j);}}
    return {before,end:queue.at(-1)!};
  };
  const {end}=walk(start),{before,end:other}=walk(end),path:number[]=[];
  for(let i=other;i>=0;i=before.get(i)!)path.push(i);
  return path;
}
/** Indices of the points that a line within `eps` of all the others needs. */
export function simple(path:readonly Spot[],eps:number):number[]{
  const keep=new Set([0,path.length-1]),todo:[number,number][]=[[0,path.length-1]];
  while(todo.length){
    const [i,j]=todo.pop()!,u=less(path[j],path[i]),l=size(u)||1;
    let far=eps,at=-1;
    for(let k=i+1;k<j;k++){const d=less(path[k],path[i]),off=Math.abs(d[0]*u[1]-d[1]*u[0])/l;if(off>far){far=off;at=k;}}
    if(at>0){keep.add(at);todo.push([i,at],[at,j]);}
  }
  return [...keep].sort((a,b)=>a-b);
}
/** The straight line through points that lies closest to all of them, as long as they reach. */
function fitted(path:readonly Spot[]):[Spot,Spot]{
  const n=path.length,mx=path.reduce((s,p)=>s+p[0],0)/n,my=path.reduce((s,p)=>s+p[1],0)/n;
  let xx=0,xy=0,yy=0;
  for(const [x,y] of path){xx+=(x-mx)**2;xy+=(x-mx)*(y-my);yy+=(y-my)**2;}
  const a=Math.atan2(2*xy,xx-yy)/2,c=Math.cos(a),s=Math.sin(a),at=(p:Spot)=>(p[0]-mx)*c+(p[1]-my)*s,u=at(path[0]),v=at(path[n-1]);
  return [[mx+c*u,my+s*u],[mx+c*v,my+s*v]];
}
