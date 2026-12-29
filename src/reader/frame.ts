import { lengthOf,way,type Bar,type Gap,type Spot } from './bars';
import { offAxis } from './groups';
import type { Sight } from './sight';

const less=(p:Spot,q:Spot):Spot=>[p[0]-q[0],p[1]-q[1]],cross=(u:Spot,v:Spot)=>u[0]*v[1]-u[1]*v[0],dot=(u:Spot,v:Spot)=>u[0]*v[0]+u[1]*v[1];
const go=(p:Spot,u:Spot,k:number):Spot=>[p[0]+u[0]*k,p[1]+u[1]*k];
export const upright=(b:Bar)=>Math.abs(b.a[0]-b.b[0])<.01,level=(b:Bar)=>Math.abs(b.a[1]-b.b[1])<.01;

/** One wall is one bar. The tracks and leaves of sliding doors are drawn beside it or partly on it. */
export function single(bars:readonly Bar[],s:Pick<Sight,'wall'|'window'|'door'|'w'|'h'>,ppm:number):Bar[]{
  const glassy=(b:Bar)=>{
    const u=way(b),l=lengthOf(b);
    let glass=0,wall=0;
    for(let i=2;i<l-2;i+=2){const x=Math.floor(b.a[0]+u[0]*i),y=Math.floor(b.a[1]+u[1]*i);if(x<0||y<0||x>=s.w||y>=s.h)continue;const j=y*s.w+x;glass+=s.window[j]+s.door[j];wall+=s.wall[j];}
    return glass>wall*2.5;
  };
  return bars.filter((b,i)=>!bars.some((o,j)=>{
    const u=way(o),l=lengthOf(o),m=lengthOf(b);
    if(i===j||Math.abs(cross(u,way(b)))>.05||m>l||m===l&&j>i)return false;
    const [p,q]=[b.a,b.b].map(e=>dot(less(e,o.a),u)).sort((x,y)=>x-y),shared=Math.min(q,l)-Math.max(p,0),off=Math.abs(cross(u,less([(b.a[0]+b.b[0])/2,(b.a[1]+b.b[1])/2],o.a))),gap=off-(o.t+b.t)/2;
    return shared>m*.8&&(gap<-.04*ppm&&(gap<-.6*Math.min(o.t,b.t)||glassy(b))||gap<.13*ppm&&glassy(b));
  }));
}
/** Where a wall turns to glass, only slivers of it are seen. They belong on its line. */
export function mended(bars:readonly Bar[],ppm:number):Bar[]{
  const out=bars.map(b=>({...b})),short=out.filter(b=>lengthOf(b)<.6*ppm&&b.t<.07*ppm).sort((a,b)=>b.t-a.t);
  // From the wall outwards, sliver by sliver.
  for(let round=0,again=true;again&&round<4;round++){
    again=false;
    for(const b of short){
      const u=way(b),mid:Spot=[(b.a[0]+b.b[0])/2,(b.a[1]+b.b[1])/2];
      let best:{off:number;n:Spot}|undefined,least=.35*ppm;
      for(const o of out){
        if(o===b||lengthOf(o)*o.t<=lengthOf(b)*b.t*1.4)continue;
        const v=way(o),l=lengthOf(o);
        if(Math.abs(cross(u,v))>.08)continue;
        const d=less(mid,o.a),along=dot(d,v),off=cross(v,d),gap=Math.max(-along,along-l)-lengthOf(b)/2;
        if(Math.abs(off)<Math.max(o.t/2+.02*ppm,.07*ppm)&&Math.abs(off)>.25&&gap>-.05*ppm&&gap<least){least=gap;best={off,n:[-v[1],v[0]]};}
      }
      if(!best)continue;
      const {off,n}=best;
      b.a=[b.a[0]-n[0]*off,b.a[1]-n[1]*off];b.b=[b.b[0]-n[0]*off,b.b[1]-n[1]*off];again=true;
    }
  }
  return out;
}
/** Walls on almost the same line were drawn on the same line. */
export function aligned(bars:readonly Bar[],ppm:number):Bar[]{
  const out=bars.map(b=>({...b}));
  for(const axis of [0,1] as const){
    const test=axis?level:upright,mine=out.filter(test).sort((p,q)=>p.a[axis]-q.a[axis]);
    let group:Bar[]=[];
    const settle=()=>{
      if(group.length>1){
        const sum=group.reduce((s,b)=>s+lengthOf(b),0),at=group.reduce((s,b)=>s+b.a[axis]*lengthOf(b),0)/sum;
        for(const b of group){b.a=axis?[b.a[0],at]:[at,b.a[1]];b.b=axis?[b.b[0],at]:[at,b.b[1]];}
      }
      group=[];
    };
    for(const b of mine){
      const last=group.at(-1);
      if(last&&(b.a[axis]-group[0].a[axis]>.03*ppm||Math.abs(b.t-last.t)>.04*ppm))settle();
      group.push(b);
    }
    settle();
  }
  return out;
}

/** Carry every wall to the axis of the wall it runs into, so that corners and T-junctions close. */
export function connected(bars:readonly Bar[],ppm:number):Bar[]{
  // Again from the same start, now that the walls around are longer.
  const first=joinEnds(bars,joinEnds(bars,bars,ppm,.12*ppm),ppm,.12*ppm);
  // What still hangs loose may have lost a little more at a messy corner.
  return joinEnds(first,first,ppm,.34*ppm,(b,e)=>!first.some(o=>o!==b&&offAxis(b[e],o)<o.t/2+.05*ppm)).filter(b=>lengthOf(b)>.06*ppm);
}
function joinEnds(bars:readonly Bar[],around:readonly Bar[],ppm:number,slack:number,wanted:(b:Bar,end:'a'|'b')=>boolean=()=>true):Bar[]{
  return bars.map((b,i)=>{
    const u=way(b),ends={a:b.a,b:b.b};
    for(const e of ['a','b'] as const){
      if(!wanted(b,e))continue;
      const out:Spot=e==='a'?[-u[0],-u[1]]:u,from=b[e];
      // Where two walls run close side by side, the end reaches the farther one and so touches both.
      let best:Spot|undefined,most=-Infinity,next:Spot|undefined,least=Infinity;
      around.forEach((o,j)=>{
        if(i===j)return;
        const v=way(o),l=lengthOf(o),k=cross(out,v),d=less(o.a,from);
        if(Math.abs(k)<.2){
          // The same wall going on with another thickness.
          const near=[o.a,o.b].map(q=>({q,along:dot(less(q,from),out),off:Math.abs(cross(out,less(q,from)))})).sort((p,q)=>Math.abs(p.along)-Math.abs(q.along))[0];
          if(near.off<Math.max(b.t,o.t)/2&&Math.abs(near.along)<slack&&Math.abs(near.along)<least){least=Math.abs(near.along);next=go(from,out,near.along/2);}
          return;
        }
        const along=cross(d,v)/k,at=cross(d,out)/k,reach=o.t/2/Math.abs(k)+slack,side=b.t/2/Math.abs(k)+slack;
        if(Math.abs(along)>reach||at<-side||at>l+side)return;
        if(along>most){most=along;best=go(from,out,along);}
      });
      const to=best??next;
      if(to)ends[e]=to;
    }
    return {...b,a:ends.a,b:ends.b};
  });
}

/** The openings of a wall, read along its axis. */
export function gapsOf(b:Bar,s:Sight,ppm:number):Gap[]{
  const u=way(b),n:Spot=[-u[1],u[0]],l=lengthOf(b),steps=Math.max(1,Math.floor(l)),{w,h}=s,open=new Float32Array(steps),doors=new Float32Array(steps);
  for(let i=0;i<steps;i++){
    let glass=0,door=0,solid=0;
    for(let k=-2;k<=2;k++){
      const x=Math.floor(b.a[0]+u[0]*(i+.5)+n[0]*k*b.t*.15),y=Math.floor(b.a[1]+u[1]*(i+.5)+n[1]*k*b.t*.15);
      if(x<0||y<0||x>=w||y>=h)continue;
      const j=y*w+x;
      glass+=s.window[j];door+=s.door[j];solid+=s.wall[j];
    }
    const all=Math.max(255,glass+door+solid);
    open[i]=(glass+door)/all;doors[i]=door-glass;
  }
  const runs:Gap[]=[];
  for(let i=0;i<steps;){
    if(open[i]<.5){i++;continue;}
    let j=i,sum=0;
    while(j<steps&&open[j]>=.5)sum+=doors[j++];
    const from=i?i-.5+(.5-open[i-1])/(open[i]-open[i-1]):0,to=j<steps?j-.5+(open[j-1]-.5)/(open[j-1]-open[j]):l;
    runs.push({kind:sum>0?'door':'window',from,to});
    i=j;
  }
  // A door beside a window reads as one opening: cut it where the kind changes.
  const parts=runs.flatMap(g=>{
    const out:Gap[]=[],a=Math.max(0,Math.ceil(g.from)),z=Math.min(steps,Math.floor(g.to)),least=.42*ppm;
    let from=g.from,kind:Gap['kind']|undefined;
    for(let i=a;i<z;i++){
      let v=0;
      for(let k=Math.max(a,i-6);k<=Math.min(z-1,i+6);k++)v+=doors[k];
      const now=v>0?'door':'window';
      if(kind&&now!==kind&&i-from>least&&g.to-i>least){out.push({kind,from,to:i});from=i;}
      if(!kind||i-from<2)kind=now;
    }
    return [...out,{kind:out.length?kind!:g.kind,from,to:g.to}];
  });
  const out:Gap[]=[];
  for(const g of parts){
    const last=out.at(-1);
    // A thin post between two panes is part of the window.
    if(last&&last.kind==='window'&&g.kind==='window'&&g.from-last.to<.07*ppm&&g.from>last.to)last.to=g.to;
    else if(last&&last.kind===g.kind&&g.from-last.to<.03*ppm)last.to=g.to;
    else out.push({...g});
  }
  return out.filter(g=>g.to-g.from>=(g.kind==='window'?.24:.42)*ppm);
}
