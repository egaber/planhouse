import type { House,PieceKind,Pt,Room } from './model';
import { areaOf,dist,heartOf,inside,offsetPolygon,unit } from './geometry';
import type { Walk } from './nav';
import { outdoor,type LevelPlan } from './shell';

/** A place to look from. `look` is a point on the plan; `fov` is the least horizontal angle that frames the view. */
export interface Stop {id:string;name:string;level:number;pos:Pt;look:Pt;pitch:number;fov:number;kind:'room'|'outside'|'above';/** Height above the floor, for somebody on a landing. */h?:number;/** Metres above the ground, for a view from above. */high?:number}

/** Free view from a point to the walls of its room, in one direction. */
function sight(poly:readonly Pt[],[x,y]:Pt,dx:number,dy:number){
  let best=Infinity;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[j],[c,d]=poly[i],ex=c-a,ey=d-b,det=dx*ey-dy*ex;
    if(Math.abs(det)<1e-9)continue;
    const t=((a-x)*ey-(b-y)*ex)/det,s=((a-x)*dy-(b-y)*dx)/det;
    if(t>1e-6&&s>=-1e-9&&s<=1+1e-9)best=Math.min(best,t);
  }
  return Number.isFinite(best)?best:0;
}
const worth:Partial<Record<PieceKind,number>>={sofa:5,media:7,wallTv:3,cinema:6,island:6,kitchen:6,dining:5,bed:9,bath:5,vanity:4,shower:3,toilet:1,desk:4,closet:1,washer:3,armchair:2,plant:1,shelf:2,coffee:1};
interface View {pos:Pt;look:Pt;score:number;reach:number}
function views(p:LevelPlan,r:Room,walk:Walk):View[]{
  const heart=heartOf(r.poly),candidates:Pt[]=[],inset=Math.min(.55,heart.room*.55);
  if(heart.room>.5)candidates.push(...offsetPolygon(r.poly,-inset));
  for(const w of p.walls)for(const o of w.wall.openings){
    if(o.kind==='window')continue;
    const u=o.at+o.w/2,c=w.frame.c,s=w.frame.s,m:Pt=[w.wall.a[0]+c*u,w.wall.a[1]+s*u];
    for(const side of [1,-1]){const q:Pt=[m[0]-s*side*(w.wall.t/2+.42),m[1]+c*side*(w.wall.t/2+.42)];if(inside(r.poly,...q))candidates.push(q);}
  }
  const pieces=p.floor.pieces.filter(i=>worth[i.k]&&inside(r.poly,i.x,i.y)),out:View[]=[];
  for(const q of candidates){
    if(!inside(r.poly,...q))continue;
    const pos=walk.near(p.index,q[0],q[1],.6,(x,y)=>inside(r.poly,x,y));
    if(!pos)continue;
    const towards=dist(pos,heart.at)>.35?Math.atan2(heart.at[1]-pos[1],heart.at[0]-pos[0]):0,round=dist(pos,heart.at)>.35?[-.5,-.25,0,.25,.5]:[0,.8,1.6,2.4,3.2,4,4.8,5.6];
    for(const turn of round){
      const a=towards+turn;
      let open=0,reach=0;
      for(let k=-4;k<=4;k++){const d=Math.min(9,sight(r.poly,pos,Math.cos(a+k*.16),Math.sin(a+k*.16)));open+=d**1.4;if(!k)reach=d;}
      for(const i of pieces){
        const d=dist(pos,[i.x,i.y]),off=Math.abs(Math.atan2(Math.sin(Math.atan2(i.y-pos[1],i.x-pos[0])-a),Math.cos(Math.atan2(i.y-pos[1],i.x-pos[0])-a)));
        if(off<.62&&d>1.1)open+=worth[i.k]!*(1-off*.7)*(d<7?1:.5);
      }
      out.push({pos,look:[pos[0]+Math.cos(a)*Math.max(1,reach*.8),pos[1]+Math.sin(a)*Math.max(1,reach*.8)],score:open,reach});
    }
  }
  return out.sort((a,b)=>b.score-a.score);
}
const rank:readonly string[]=['living','kitchen','dining','hall','stairs','cinema','bedroom','bath','office','gym','wc','closet','laundry','terrace','garage','storage','tech','safe','room','well'];
/** The best places in every room of a floor, the largest living space first. */
export function roomStops(p:LevelPlan,walk:Walk):Stop[]{
  const rooms=p.floor.rooms.filter(r=>r.use!=='void'&&r.use!=='lift'&&areaOf(r.poly)>.9);
  const order=[...rooms].sort((a,b)=>rank.indexOf(a.use)-rank.indexOf(b.use)||areaOf(b.poly)-areaOf(a.poly)),used=new Map<string,number>(),stops:Stop[]=[];
  for(const r of order){
    const all=views(p,r,walk),first=all[0],area=areaOf(r.poly);
    if(!first)continue;
    const n=(used.get(r.name)??0)+1;
    used.set(r.name,n);
    const name=n>1?`${r.name} ${n}`:r.name,add=(v:View,suffix='')=>stops.push({id:r.id+suffix,name:name+(suffix?' · other side':''),level:p.index,pos:v.pos,look:v.look,
      pitch:outdoor(r)?-.05:v.reach<2.2?-.30:v.reach<3.4?-.16:-.085,fov:area<4?88:area<9?80:area<18?74:68,kind:'room'});
    add(first);
    // A large room deserves a look back from the opposite side.
    const a=unit(first.pos,first.look),other=area>22&&all.find(v=>{const b=unit(v.pos,v.look);return a[0]*b[0]+a[1]*b[1]<-.2&&dist(v.pos,first.pos)>2.4;});
    if(other)add(other,'/2');
  }
  return stops;
}
/** Where to begin on each floor: `stops` in the order of the floors. */
export const allStops=(h:House,walk:Walk)=>h.floors.map((_,i)=>roomStops(walk.plans[i],walk));
