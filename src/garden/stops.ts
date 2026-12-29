import { boundsOf,clamp,dist,mid,rect,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';
import type { Stop } from '../house/views';
import { bayRect } from './arrive';
import type { GardenPlan } from './compose';
import type { Boundary } from './photos';

export type StopId='garden-terrace'|'garden-pool'|'garden-far'|'garden-above'|'front-street'|'front-door'|'parking-near'|'parking-above';
/** Where one can stand on this plot, and what is seen from there. */
function lookout(p:GardenPlan){
  const {F,aim,survey:s}=p,room=F.distance(p.taken,true),tall=F.mask();
  for(const b of s.built)F.fill(tall,b);
  const crowns=F.mask(),square=(m:Uint8Array,x:number,y:number,r:number)=>F.fill(m,[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]]);
  for(const t of p.trees){square(tall,t.x,t.y,t.r*(t.crown==='screen'?.75:.4));square(crowns,t.x,t.y,t.r*.8);}
  const leaves=F.distance(crowns),free=([x,y]:Pt,need=.34,among=.35)=>{const k=F.at(x,y);return k>=0&&room[k]>=need&&leaves[k]>=among;};
  /** Metres that one sees from a point before a wall or a tree is in the way. */
  const sight=(a:Pt,b:Pt,by=tall)=>{
    const l=dist(a,b);
    for(let t=.3;t<l;t+=.15){const k=F.at(a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l);if(k>=0&&by[k])return t;}
    return l;
  };
  /** The best free place of a rectangle in the metres of the garden, if possible not among leaves. */
  const best=(r:Rect,score:(at:Pt,u:number,v:number)=>number):Pt|undefined=>look(r,score,.6)??look(r,score,.2)??look(r,score,-1);
  const look=(r:Rect,score:(at:Pt,u:number,v:number)=>number,among:number)=>{
    let top=-Infinity,at:Pt|undefined;
    const step=Math.max(.3,Math.sqrt((r.X-r.x)*(r.Y-r.y)/900));
    for(let v=r.y;v<=r.Y+1e-6;v+=step)for(let u=r.x;u<=r.X+1e-6;u+=step){
      const q=aim.pt(u,v);
      if(!free(q,.34,among))continue;
      const n=score(q,u,v);
      if(n>top){top=n;at=q;}
    }
    return at;
  };
  return {sight,best,crowns,tall};
}
/** Good places to look at the garden, the house and the cars from. Only those that make sense on this plot. */
export function gardenStops(p:GardenPlan,level:number):Stop[]{
  const {aim,survey:s,pool,terraces,area}=p,{plot,house}=s,h=aim.box(house),{sight,best}=lookout(p),out:Stop[]=[];
  const add=(id:StopId,name:string,pos:Pt,look:Pt,pitch:number,fov:number)=>out.push({id,name,level,pos,look,pitch,fov,kind:'outside'});
  const a=aim.box(area),far=Math.min(a.Y,h.Y+16),yard=rect(Math.max(a.x,h.x-7),Math.max(a.y,h.Y+.2),Math.min(a.X,h.X+7),far),basin=pool&&aim.box(pool.water);
  const goal:Pt=basin?[(basin.x+basin.X)/2,(basin.y+basin.Y)/2]:[(yard.x+yard.X)/2,yard.Y];

  const seat=[...terraces].sort((q,r)=>size(r.box)-size(q.box))[0]?.box??rect(Math.max(a.x,h.x),h.Y+.2,Math.min(a.X,h.X),Math.min(a.Y,h.Y+3));
  if(yard.Y-h.Y>1){
    const target=aim.pt(...goal),deep=seat.Y-seat.y,start=best(rect(seat.x+.3,seat.y+.35,seat.X-.3,seat.y+Math.max(.5,Math.min(deep-.3,1.9))),q=>sight(q,target)*.8+Math.min(6,dist(q,target))*.5-Math.abs(dist(q,target)-9)*.1);
    if(start)add('garden-terrace','Garden',start,target,-.09,92);
  }
  if(basin){
    // Across the water, from the side of the house.
    const corners:Pt[]=[[basin.x+.3,basin.Y-.3],[basin.X-.3,basin.Y-.3]];
    let pick:{at:Pt;look:Pt;n:number}|undefined;
    for(const c of corners){
      const look=aim.pt(...c),n=(q:Pt,u:number,v:number)=>Math.min(8,dist([u,v],c))+Math.min(0,sight(q,look)-dist(q,look))*2-Math.abs(gap(basin,u,v)-1.25)*1.4;
      const at=best(rect(basin.x-2.6,Math.max(h.Y+.2,basin.y-2.8),basin.X+2.6,basin.y+.4),n);
      if(at){const [u,v]=aim.local(at),m=n(at,u,v);if(!pick||m>pick.n)pick={at,look,n:m};}
    }
    if(pick)add('garden-pool','Pool',pick.at,pick.look,-.16,90);
  }
  if(yard.Y-h.Y>3.4){
    const face:Pt=[clamp(goal[0],h.x+1,h.X-1),h.Y],look=aim.pt(face[0]*.35+(h.x+h.X)/2*.65,h.Y-.5);
    const at=best(rect(yard.x+.5,h.Y+3,yard.X-.5,yard.Y-.4),(q,u,v)=>Math.min(11,v-h.Y)*.9+Math.min(0,sight(q,look)-dist(q,look)+1.2)*1.5-Math.abs(Math.abs(u-(h.x+h.X)/2)-3.4)*.35);
    if(at)add('garden-far','Back of the house',at,look,.05,92);
  }

  const {welcome}=s,path=p.ways[0]&&welcome?p.ways[0].line:undefined,front=mid([house.x,house.y],[house.X,house.y]);
  if(plot.y<house.y-.1||p.gates.length){
    // The gate belongs in the picture, also where it is far to one side.
    const wide=house.X-house.x,gate=path?.at(-1)?.[0]??front[0],middle=gate*.4+front[0]*.6,x=clamp(clamp(middle+Math.min(3,wide*.2),gate-4.6,gate+4.6),plot.x+1,plot.X-1);
    add('front-street','From the street',[x,plot.y-clamp(9.5-(house.y-plot.y)*.6,3.2,8.2)],[Math.abs(gate-front[0])>4?middle:front[0],house.y],.055,88);
  }
  if(welcome&&path&&path.length>1){
    // Three metres before the door, on the way to it.
    let left=3.1,at=path[path.length-1];
    for(let i=1;i<path.length;i++){
      const l=dist(path[i-1],path[i]);
      if(l>=left){at=[path[i-1][0]+(path[i][0]-path[i-1][0])*left/l,path[i-1][1]+(path[i][1]-path[i-1][1])*left/l];break;}
      left-=l;
    }
    const to=welcome.door.at,ahead=clamp((at[0]-to[0])*welcome.out[0]+(at[1]-to[1])*welcome.out[1],0,9);
    add('front-door','Front door',at,to,ahead>2?-.02:-.05,ahead>2?74:88);
  }
  if(p.bays.length){
    const used=p.bays.slice(0,2).map(bayRect),r=boundsOf(used.flatMap((q):Pt[]=>[[q.x,q.y],[q.X,q.Y]])),x=(r.x+r.X)/2,side=x>(plot.x+plot.X)/2?-1:1;
    add('parking-near','Parking',[clamp(x+side*((r.X-r.x)/2+1.6),plot.x-3,plot.X+3),plot.y-2.6],[x,(r.y+r.Y)/2],-.12,84);
    const all=boundsOf([[front[0],plot.y],...p.bays.map(bayRect).flatMap((q):Pt[]=>[[q.x,q.y-2.4],[q.X,q.Y]])]);
    out.push(above('parking-above','Parking from above',level,all,9,5));
  }
  if(yard.Y-h.Y>2)out.push(above('garden-above','Garden from above',level,boundsOf([aim.pt(yard.x,Math.min(seat.y,h.Y)),aim.pt(yard.X,yard.Y)]),12));
  return out;
}
/** A place in the garden that shows as much as possible of one side of the plot. */
export function boundaryStop(p:GardenPlan,level:number,side:Boundary,name:string):Stop|undefined{
  const {aim,survey:{plot,house}}=p,{sight,best,crowns,tall}=lookout(p),yard=aim.box(plot),h=aim.box(house);
  // Look at the middle of the side along the garden.
  const y=side==='rear'?plot.Y:aim.side==='rear'?(house.Y+plot.Y)/2:aim.side==='front'?(plot.y+house.y)/2:(plot.y+plot.Y)/2,look:Pt=[side==='left'?plot.x:side==='right'?plot.X:(plot.x+plot.X)/2,y];
  const along:Pt=side==='rear'?[1,0]:[0,1],marks=[-6,-4,-2,0,2,4,6].map((l):Pt=>[clamp(look[0]+along[0]*l,plot.x,plot.X),clamp(look[1]+along[1]*l,plot.y,plot.Y)]);
  // Seven rays: a wall in the way counts more than leaves, and near the picture one sees little of it.
  const hidden=(q:Pt,e:Pt)=>sight(q,e,tall)<dist(q,e)-.6?1.6:sight(q,e,crowns)<dist(q,e)-2.2?1:0;
  const pos=best(rect(yard.x+.6,yard.y+.6,yard.X-.6,yard.Y-.6),(q,_,v)=>-marks.reduce((sum,e)=>sum+hidden(q,e),0)-Math.abs(dist(q,look)-9)*.45-(v>h.Y?0:6));
  return pos&&{id:`boundary-${side}`,name,level,pos,look,pitch:.03,fov:92,kind:'outside'};
}
const size=(r:Rect)=>(r.X-r.x)*(r.Y-r.y);
/** From a point to the nearest side of a rectangle. */
const gap=(r:Rect,u:number,v:number)=>Math.hypot(Math.max(r.x-u,0,u-r.X),Math.max(r.y-v,0,v-r.Y));
/** From above, high enough to see all of it: straight down, or from `back` metres nearer to the street. */
function above(id:StopId,name:string,level:number,r:Rect,least:number,back=0):Stop{
  const look:Pt=[(r.x+r.X)/2,(r.y+r.Y)/2];
  return {id,name,level,pos:[look[0],look[1]-back],look,pitch:-1.5,fov:60,kind:'above',high:Math.max(least,(r.Y-r.y+1.6)/.72,(r.X-r.x+1.6)/1.25)};
}
