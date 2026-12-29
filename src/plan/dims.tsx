import type { Floor,Pt,Room } from '../house/model';
import { dist,mid,signedArea,tidy,unit,wallQuad } from '../house/geometry';
import { layAreas,loops,outline } from '../house/regions';
import { outdoor } from '../house/shell';
import { spanOf } from './areas';
import { trace,type Ink } from './ink';
import { cornerFills,cross,dirOf,dot,go } from './joints';
import { metres } from './labels';

/** A distance on the drawing: from a to b, with its line pushed aside. */
export interface Dim {a:Pt;b:Pt;off:Pt;text:string}

const known=new WeakMap<Floor['walls'],{rooms:Floor['rooms'];rings:Pt[][]}>();
/** The outside of the house, anticlockwise, without gardens and terraces. */
export function shellOf(f:Pick<Floor,'walls'|'rooms'>):Pt[][]{
  const old=known.get(f.walls);
  if(old&&old.rooms===f.rooms)return old.rings;
  const walls=f.walls.filter(w=>w.kind==='wall'),parts=[...walls.map(w=>wallQuad(w)),...cornerFills(walls),...f.rooms.filter(r=>!outdoor(r)).map(r=>r.poly)];
  const rings=parts.length?loops(outline(layAreas(parts.map(poly=>({poly,tag:1}))))).filter(p=>signedArea(p)>1).map(p=>tidy(p,.01)):[];
  known.set(f.walls,{rooms:f.rooms,rings});
  return rings;
}
const sort=(list:number[],least=.02)=>list.sort((a,b)=>a-b).filter((v,i,all)=>!i||v-all[i-1]>least);

/** Chains of dimensions on all sides of the house: openings, corners, and the whole length. `gap` lies between them. */
export function outerDims(f:Pick<Floor,'walls'|'rooms'>,gap=.5):Dim[]{
  const out:Dim[]=[];
  for(const ring of shellOf(f)){
    const main=spanOf(ring),edges=ring.map((a,i)=>({a,b:ring[(i+1)%ring.length]})).filter(e=>dist(e.a,e.b)>.02);
    for(const u of [main.u,[-main.u[1],main.u[0]],[-main.u[0],-main.u[1]],[main.u[1],-main.u[0]]] as Pt[]){
      // Edges that run this way have the open air on their right.
      const away:Pt=[u[1],-u[0]],facing=edges.filter(e=>dot(unit(e.a,e.b),u)>.9998).map(e=>({lo:dot(e.a,u),hi:dot(e.b,u),far:dot(e.a,away)}));
      const seen=facing.filter(e=>!facing.some(q=>q.far>e.far+.05&&Math.min(q.hi,e.hi)-Math.max(q.lo,e.lo)>.05));
      if(!seen.length)continue;
      const rim=Math.max(...ring.map(p=>dot(p,away))),all=ring.map(p=>dot(p,u)),corners=sort([...seen.flatMap(e=>[e.lo,e.hi]),Math.min(...all),Math.max(...all)]);
      const jambs:number[]=[];
      for(const w of f.walls){
        if(w.kind!=='wall'||!w.openings.length||Math.abs(cross(dirOf(w),u))>.01)continue;
        const off=dot(w.a,away),at=dot(w.a,u),way=Math.sign(dot(dirOf(w),u));
        for(const o of w.openings){
          const [lo,hi]=[at+way*o.at,at+way*(o.at+o.w)].sort((a,b)=>a-b);
          if(seen.some(e=>Math.abs(off+w.t/2-e.far)<.06&&lo>e.lo-.02&&hi<e.hi+.02))jambs.push(lo,hi);
        }
      }
      const point=(s:number,v:number):Pt=>[u[0]*s+away[0]*v,u[1]*s+away[1]*v],depth=(s:number)=>Math.max(...seen.filter(e=>s>e.lo-.03&&s<e.hi+.03).map(e=>e.far),-Infinity);
      let level=1;
      const chain=(stops:number[])=>{
        for(let i=1;i<stops.length;i++){
          const [s,t]=[stops[i-1],stops[i]],from=Number.isFinite(depth(s))?depth(s):rim,to=Number.isFinite(depth(t))?depth(t):rim,near=Math.max(from,to);
          out.push({a:point(s,near),b:point(t,near),off:[away[0]*(rim+gap*level-near),away[1]*(rim+gap*level-near)],text:metres(t-s)});
        }
        level++;
      };
      if(jambs.length)chain(sort([...corners,...jambs]));
      if(corners.length>2)chain(corners);
      chain([corners[0],corners.at(-1)!]);
    }
    // Slanted walls are measured along themselves.
    for(const {a,b} of edges){
      const u=unit(a,b);
      if(Math.max(Math.abs(dot(u,main.u)),Math.abs(cross(u,main.u)))>.9998||dist(a,b)<.4)continue;
      out.push({a,b,off:[u[1]*gap*.8,-u[0]*gap*.8],text:metres(dist(a,b))});
    }
  }
  return out;
}
/** Clear lengths along the walls of a room, on the inside. */
export function roomDims(r:Room,gap=.2):Dim[]{
  return r.poly.flatMap((a,i)=>{
    const b=r.poly[(i+1)%r.poly.length],u=unit(a,b),l=dist(a,b);
    return l<.8?[]:[{a,b,off:[-u[1]*gap,u[0]*gap] as Pt,text:metres(l)}];
  });
}

/** Dimension lines with slanted ticks. `px` is the size of a pixel in metres; text that does not fit its line is left out. */
export function Dims({dims,ink,px,size=11.5,faint=false}:{dims:readonly Dim[];ink:Ink;px:number;size?:number;faint?:boolean}){
  const h=size*px,tick=4.5*px,d=(p:readonly Pt[])=>trace(p,false),colour=faint?ink.muted:ink.accent;
  return <g pointerEvents="none">
    <path d={dims.map(({a,b,off})=>{
      const l=Math.hypot(...off),o=l>1e-6?[off[0]/l,off[1]/l] as Pt:[0,0] as Pt;
      return l>6*px?d([go(a,o,Math.min(l*.3,.12)),go(a,off)])+d([go(b,o,Math.min(l*.3,.12)),go(b,off)]):'';
    }).join('')} fill="none" stroke={ink.soft} {...ink.pen(.7)}/>
    <path d={dims.map(({a,b,off})=>{
      const p=go(a,off),q=go(b,off),u=unit(a,b),s:Pt=[(u[0]-u[1])*Math.SQRT1_2,(u[1]+u[0])*Math.SQRT1_2];
      return d([go(p,u,-tick*.6),go(q,u,tick*.6)])+[p,q].map(c=>d([go(c,s,-tick),go(c,s,tick)])).join('');
    }).join('')} fill="none" stroke={colour} {...ink.pen(.9)}/>
    {dims.map(({a,b,off,text},i)=>{
      const l=dist(a,b);
      if(text.length*h*.56+4*px>l)return null;
      const [x,y]=go(mid(a,b),off),u=unit(a,b);
      let deg=Math.atan2(u[1],u[0])*180/Math.PI;
      if(deg>90.5||deg<=-89.5)deg+=180;
      return <text key={i} transform={`translate(${x} ${y}) rotate(${deg}) scale(1 -1)`} y={-h*.34} fontSize={h} fontWeight="600" textAnchor="middle" fill={colour} stroke={ink.halo} strokeWidth={h*.28} strokeLinejoin="round" paintOrder="stroke">{text}</text>;
    })}
  </g>;
}
