import type { Floor,Opening,Piece,Pt,Wall } from '../house/model';
import { boundsOf,clamp,dist,frameOf,lengthOf,mid,normalOf,rotate,toSegment,unit,wallQuad } from '../house/geometry';
import { roomAt } from '../house/rooms';
import { flat,kinds } from './catalog';
import { clearSpan,cross,dirOf,dot,go,holders,less,offLine,round,sameWay } from './joints';
import { freeSpans,spotFor } from './openings';
import { cornersOf } from './pieces';

/** A dashed line that explains why a point went where it did. */
export type Guide=readonly [Pt,Pt];
export interface Snap {at:Pt;/** What caught the point. */on?:'end'|'middle'|'wall'|'corner'|'face'|'line';guides:Guide[]}
export interface Grip {/** Metres within which things attract. */reach:number;/** Grid in metres, or 0 for none. */step:number;/** Nothing attracts while Alt is held. */free?:boolean}
export const toStep=(v:number,step:number)=>step>0?Math.round(Math.round(v/step)*step*1e6)/1e6:Math.round(v*1000)/1000;

interface Line {o:Pt;u:Pt;kind:'ray'|'wall'|'align'|'beside';off:number;/** Where its guide starts. */from:Pt;wall?:Wall}
export interface DrawGrip extends Grip {
  walls:readonly Wall[];
  /** The point the line starts from. */
  from?:Pt;
  /** Only directions of 45 degrees. */
  lock?:boolean;
  /** Thickness of what is being drawn, so that clear distances come out even. */
  t?:number;
  /** Half the width of a flight that runs along the walls instead of joining them. */
  beside?:number;
}
/** Where the next corner of a wall or a flight goes: ends, middles, walls, right angles, alignment, grid. */
export function snapDraw(p:Pt,{walls,step,reach,free,from,lock,t=0,beside}:DrawGrip):Snap{
  if(free)return {at:round(p),guides:[]};
  const guides:Guide[]=[],apart=(q:Pt)=>!from||dist(q,from)>.02;
  if(!lock&&beside===undefined){
    const ends=walls.flatMap(w=>[w.a,w.b]),near=(list:Pt[],r:number)=>list.filter(q=>apart(q)&&dist(p,q)<r).sort((a,b)=>dist(p,a)-dist(p,b))[0];
    const end=near(ends,reach);
    if(end)return {at:end,on:'end',guides};
    const middle=near(walls.map(w=>mid(w.a,w.b)),reach*.6);
    if(middle)return {at:round(middle),on:'middle',guides};
  }
  const lines:Line[]=[],offer=(o:Pt,u:Pt,kind:Line['kind'],limit:number,start:Pt,wall?:Wall)=>{
    const off=Math.abs(cross(u,less(p,o)));
    if(off<limit)lines.push({o,u,kind,off,from:start,wall});
  };
  if(from){
    for(const a of [0,45,90,135])offer(from,rotate([1,0],a),'ray',a%90?reach*.7:reach,from);
    if(!lock)for(const w of walls)if(beside===undefined&&toSegment(from,w.a,w.b).distance<w.t/2+.01&&!lines.some(l=>l.kind==='ray'&&Math.abs(cross(l.u,dirOf(w)))<.01)){
      offer(from,dirOf(w),'ray',reach,from);offer(from,normalOf(w),'ray',reach,from);
    }
  }
  if(!lock)for(const w of walls){
    const u=dirOf(w),k=dot(less(p,w.a),u),l=lengthOf(w),n=normalOf(w);
    if(beside!==undefined){
      if(k>-reach&&k<l+reach)for(const s of [1,-1])offer(go(w.a,n,s*(w.t/2+beside)),u,'beside',reach,go(w.a,n,s*(w.t/2+beside)),w);
      continue;
    }
    if(k>-reach&&k<l+reach)offer(w.a,u,'wall',Math.max(reach,w.t/2),w.a,w);
    for(const e of [w.a,w.b])if(apart(e)){offer(e,[1,0],'align',reach*.45,e);offer(e,[0,1],'align',reach*.45,e);}
  }
  const cost=(l:Line)=>l.off+(l.kind==='align'?reach*.25:0),order=lines.sort((a,b)=>cost(a)-cost(b)).slice(0,14),best=order[0];
  let cut:{at:Pt;d:number;l:Line;m:Line}|undefined;
  for(let i=0;i<order.length;i++)for(let j=i+1;j<order.length;j++){
    const l=order[i],m=order[j],s=cross(l.u,m.u);
    if(Math.abs(s)<.2||l.kind==='align'&&m.kind==='align'&&!from)continue;
    const at=go(l.o,l.u,cross(less(m.o,l.o),m.u)/s),d=dist(at,p)+(l.kind==='align'?reach*.2:0)+(m.kind==='align'?reach*.2:0);
    if(d<reach*1.4&&apart(at)&&(!cut||d<cut.d))cut={at,d,l,m};
  }
  if(cut){
    for(const l of [cut.l,cut.m])if(l.kind==='align'||l.kind==='ray')guides.push([l.from,cut.at]);
    return {at:round(cut.at),on:cut.l.kind==='wall'||cut.m.kind==='wall'?'wall':'line',guides};
  }
  if(best){
    const k=dot(less(p,best.o),best.u);
    let along=toStep(k,step);
    if(best.kind==='wall'&&best.wall&&step){
      // Even clear distances from the corner count, not those between the middles of the walls.
      const [lo,hi]=clearSpan(walls,best.wall),even=(x:number)=>Math.max(0,toStep(x,step));
      along=k-lo<hi-k?lo+t/2+even(k-lo-t/2):hi-t/2-even(hi-k-t/2);
    }else if(best.kind==='align'){const q=go(best.o,best.u,k);along=k+dot(less([toStep(q[0],step),toStep(q[1],step)],q),best.u);}
    const at=go(best.o,best.u,along);
    if(best.kind!=='wall')guides.push([best.from,at]);
    return {at:round(at),on:best.kind==='wall'?'wall':'line',guides};
  }
  if(from){
    const deg=Math.round(Math.atan2(p[1]-from[1],p[0]-from[0])*180/Math.PI);
    return {at:round(go(from,rotate([1,0],deg),toStep(dist(from,p),step))),guides};
  }
  return {at:[toStep(p[0],step),toStep(p[1],step)],guides};
}

export interface Beside {/** 1 is the left side of the wall. */side:1|-1;a:Pt;b:Pt;gap:number}
/** Clear distances from both faces of a wall across the rooms beside it. */
export function besideWall(f:Pick<Floor,'rooms'>,w:Wall):Beside[]{
  const n=normalOf(w),u=dirOf(w),l=lengthOf(w);
  return ([1,-1] as const).flatMap(side=>{
    let best:{a:Pt;b:Pt;long:number}|undefined;
    for(const r of f.rooms)r.poly.forEach((a,i)=>{
      const b=r.poly[(i+1)%r.poly.length],m=mid(a,b),off=offLine(m,w)*side,k=dot(less(m,w.a),u),long=dist(a,b);
      if(Math.abs(off-w.t/2)>.03||Math.abs(cross(unit(a,b),u))>.03||k<-.05||k>l+.05||best&&long<=best.long)return;
      const hit=ray(r.poly,go(m,n,side*.02),[n[0]*side,n[1]*side]);
      if(hit)best={a:m,b:hit,long};
    });
    return best?[{side,a:best.a,b:best.b,gap:dist(best.a,best.b)}]:[];
  });
}
/** First point of an outline that a line from inside meets. */
export function ray(poly:readonly Pt[],from:Pt,u:Pt):Pt|undefined{
  let best=Infinity;
  poly.forEach((a,i)=>{
    const b=poly[(i+1)%poly.length],v=less(b,a),s=cross(u,v);
    if(Math.abs(s)<1e-9)return;
    const k=cross(less(a,from),v)/s,m=cross(less(a,from),u)/s;
    if(k>1e-6&&m>=-1e-9&&m<=1+1e-9&&k<best)best=k;
  });
  return Number.isFinite(best)?go(from,u,best):undefined;
}
/** How far a wall that is pushed sideways goes: in line with others, or to an even clear distance. */
export function snapSideways(f:Pick<Floor,'walls'|'rooms'>,w:Wall,by:number,{reach,step,free}:Grip):{by:number;guides:Guide[]}{
  if(free)return {by:Math.round(by*1000)/1000,guides:[]};
  const u=dirOf(w),n=normalOf(w);
  let best:{by:number;to:Wall}|undefined;
  for(const v of f.walls){
    if(v.id===w.id||Math.abs(cross(u,dirOf(v)))>.004)continue;
    const off=offLine(v.a,w);
    for(const k of [off,off+(v.t-w.t)/2,off-(v.t-w.t)/2])if(Math.abs(k-by)<reach*.55&&Math.abs(k)>.004&&(!best||Math.abs(k-by)<Math.abs(best.by-by)))best={by:k,to:v};
  }
  if(best){
    const at=go(w.a,n,best.by),k=(p:Pt)=>dot(less(p,at),u),ks=[0,lengthOf(w),k(best.to.a),k(best.to.b)];
    return {by:Math.round(best.by*1000)/1000,guides:[[go(at,u,Math.min(...ks)),go(at,u,Math.max(...ks))]]};
  }
  const near=besideWall(f,w).sort((a,b)=>a.gap-b.gap)[0];
  if(!near||!step)return {by:toStep(by,step),guides:[]};
  return {by:Math.round((near.gap-Math.max(0,toStep(near.gap-by*near.side,step)))*near.side*1000)/1000,guides:[]};
}

/** Where an opening goes on a wall: the middle of the free stretch, in line with others, or an even distance. */
export function snapOpening(walls:readonly Wall[],w:Wall,o:Opening,at:number,{reach,step,free}:Grip):{at:number;guides:Guide[]}|undefined{
  const spans=freeSpans(walls,w,o),spot=spotFor(spans,o.w,at);
  if(spot===undefined)return;
  if(free)return {at:Math.round(spot*1000)/1000,guides:[]};
  const [a,b]=spans.find(([p,q])=>spot>=p-.001&&spot+o.w<=q+.001)!,u=dirOf(w),centre=spot+o.w/2,targets:{at:number;guide?:Guide}[]=[{at:(a+b-o.w)/2}];
  for(const v of walls)for(const q of v.openings){
    if(q.id===o.id||v.id===w.id||Math.abs(cross(u,dirOf(v)))>.03)continue;
    const c=go(v.a,dirOf(v),q.at+q.w/2),k=dot(less(c,w.a),u);
    if(Math.abs(k-centre)<reach*.6)targets.push({at:k-o.w/2,guide:[c,go(w.a,u,k)]});
  }
  const hit=targets.filter(t=>Math.abs(t.at-spot)<reach*.6&&t.at>=a-.001&&t.at+o.w<=b+.001).sort((p,q)=>Math.abs(p.at-spot)-Math.abs(q.at-spot))[0];
  if(hit)return {at:Math.round(hit.at*1000)/1000,guides:hit.guide?[hit.guide]:[]};
  const left=spot-a,right=b-spot-o.w;
  return {at:clamp(left<right?a+toStep(left,step):b-o.w-toStep(right,step),a,b-o.w),guides:[]};
}

interface Face {a:Pt;b:Pt;/** Away from the wall. */out:Pt}
const facesOf=(walls:readonly Wall[]):Face[]=>walls.flatMap(w=>{
  const [a,b,c,d]=wallQuad(w),n=normalOf(w);
  return w.kind==='glass'&&w.t<.03?[]:[{a,b,out:[-n[0],-n[1]] as Pt},{a:c,b:d,out:n}];
});
export interface PieceSnap {x:number;y:number;a:number;guides:Guide[]}
/** Furniture puts its back to a wall, stands flush with walls and neighbours, or in the middle of a room. */
export function snapPiece(f:Floor,piece:Omit<Piece,'id'>&{id?:string},to:Pt,{reach,step,free}:Grip,turn=true):PieceSnap{
  if(free)return {x:round(to)[0],y:round(to)[1],a:piece.a,guides:[]};
  const {w,d,k}=piece,faces=facesOf(f.walls),guides:Guide[]=[];
  let at=to,a=piece.a,held=false;
  if(turn&&kinds[k].wall){
    let best=Infinity;
    for(const face of faces){
      const u=unit(face.a,face.b),s=dot(less(at,face.a),face.out),along=dot(less(at,face.a),u),miss=Math.abs(s-d/2);
      if(s<-reach*.5||s>d/2+reach*1.8||along<-.05||along>dist(face.a,face.b)+.05||miss>=best)continue;
      best=miss;held=true;
      const c=go(at,face.out,d/2-s),deg=Math.atan2(face.out[0],-face.out[1])*180/Math.PI;
      a=Math.abs(((deg-piece.a)%360+540)%360-180)<.05?piece.a:Math.round(deg*100)/100;
      to=c;
    }
    at=to;
  }
  // Along each of its own axes, an edge or the middle finds a line to stand on.
  const u=rotate([1,0],a),v=rotate([0,1],a),room=roomAt(f,...at),shift:number[]=[0,0];
  const others=flat(k)?[]:f.pieces.filter(p=>p.id!==piece.id&&!flat(p.k)&&Math.hypot(p.x-at[0],p.y-at[1])<4&&Math.abs(((p.a-a)%90+135)%90-45)<.5);
  ([[u,w/2,v,d/2],[v,d/2,u,w/2]] as const).forEach(([axis,half,side,wide],i)=>{
    if(i===1&&held)return;
    const c=dot(at,axis),s=dot(at,side);
    let best:{by:number;guide?:Guide}|undefined;
    const offer=(by:number,limit:number,guide?:Guide)=>{if(Math.abs(by)<limit&&(!best||Math.abs(by)<Math.abs(best.by)))best={by,guide};};
    for(const face of faces){
      const q=dot(face.out,axis);
      if(Math.abs(q)<.999)continue;
      const ends=[dot(face.a,side),dot(face.b,side)];
      if(Math.max(...ends)<s-wide||Math.min(...ends)>s+wide)continue;
      offer(dot(face.a,axis)+Math.sign(q)*half-c,reach);
    }
    for(const p of others){
      const list=cornersOf(p).map(q=>dot(q,axis)),lo=Math.min(...list),hi=Math.max(...list),m=(lo+hi)/2,touching=Math.abs(dot([p.x,p.y],side)-s)<wide+Math.max(p.w,p.d)/2+.05;
      const from:Pt=[p.x,p.y],line=(x:number):Guide=>[go(from,axis,x-m),go(from,axis,x-m).map((q,j)=>q+side[j]*(s-dot(from,side))) as Pt];
      if(touching){offer(hi+half-c,reach*.7);offer(lo-half-c,reach*.7);}
      offer(m-c,reach*.5,line(m));offer(lo+half-c,reach*.4,line(lo));offer(hi-half-c,reach*.4,line(hi));
    }
    if(room){
      const b=boundsOf(room.poly.map(q=>[dot(q,axis),dot(q,side)])),m=(b.x+b.X)/2,p=(q:number,r:number):Pt=>[axis[0]*q+side[0]*r,axis[1]*q+side[1]*r];
      offer(m-c,reach*.4,[p(m,b.y),p(m,b.Y)]);
    }
    shift[i]=best?best.by:held?0:toStep(c,step)-c;
    if(best?.guide)guides.push(best.guide);
  });
  const [x,y]=round(go(go(at,u,shift[0]),v,shift[1]));
  return {x,y,a,guides};
}

interface Edges {corners:Pt[];sides:[Pt,Pt][]}
const known=new WeakMap<readonly Wall[],Edges&{rooms:Floor['rooms']}>();
/** Faces and corners of everything built, as one would put a tape measure to them. */
export function edgesOf(f:Pick<Floor,'walls'|'rooms'>):Edges{
  const old=known.get(f.walls);
  if(old&&old.rooms===f.rooms)return old;
  const e:Edges={corners:[],sides:[]};
  const add=(p:readonly Pt[])=>p.forEach((a,i)=>{e.corners.push(a);e.sides.push([a,p[(i+1)%p.length]]);});
  for(const r of f.rooms)add(r.poly);
  for(const w of f.walls){
    const quad=wallQuad(w),fr=frameOf(w);
    e.sides.push([quad[0],quad[1]],[quad[2],quad[3]]);
    // The corners of a free end, and the jambs of the openings.
    if(!holders(f.walls,w,'a').length)e.corners.push(quad[0],quad[3]);
    if(!holders(f.walls,w,'b').length)e.corners.push(quad[1],quad[2]);
    for(const v of f.walls)if(v.id>w.id&&!sameWay(v,w)){const c=outerCorner(w,v);if(c)e.corners.push(...c);}
    for(const o of w.openings)for(const u of [o.at,o.at+o.w])for(const s of [1,-1])e.corners.push([w.a[0]+fr.c*u-fr.s*s*w.t/2,w.a[1]+fr.s*u+fr.c*s*w.t/2]);
  }
  known.set(f.walls,{...e,rooms:f.rooms});
  return e;
}
/** Where the faces of two walls cross near a common corner. */
function outerCorner(w:Wall,v:Wall):Pt[]|undefined{
  const [p,q]=[w.a,w.b].flatMap(a=>[v.a,v.b].map(b=>[a,b] as const)).sort((x,y)=>dist(...x)-dist(...y))[0];
  if(dist(p,q)>(w.t+v.t)/2+.04)return;
  const u=dirOf(w),r=dirOf(v),s=cross(u,r),n=normalOf(w),m=normalOf(v),out:Pt[]=[];
  for(const i of [1,-1])for(const j of [1,-1]){
    const a=go(w.a,n,i*w.t/2),b=go(v.a,m,j*v.t/2);
    out.push(go(a,u,cross(less(b,a),r)/s));
  }
  return out;
}
/** A point for the tape measure or a floor area: corners first, then faces, square to where it started. */
export function snapFace(p:Pt,f:Pick<Floor,'walls'|'rooms'>,{reach,step,free}:Grip,from?:Pt):Snap{
  if(free)return {at:round(p),guides:[]};
  const {corners,sides}=edgesOf(f),corner=corners.filter(q=>dist(p,q)<reach).sort((a,b)=>dist(p,a)-dist(p,b))[0];
  if(corner)return {at:corner,on:'corner',guides:[]};
  const near=sides.map(([a,b])=>({a,b,...toSegment(p,a,b)})).filter(s=>s.distance<reach).sort((a,b)=>a.distance-b.distance)[0];
  if(near){
    const u=unit(near.a,near.b),l=dist(near.a,near.b);
    let at=near.point;
    if(from){
      // Square across from the first point, if that is close.
      const k=dot(less(from,near.a),u),foot=go(near.a,u,k);
      if(k>=0&&k<=l&&dist(foot,at)<reach*1.5)return {at:foot,on:'face',guides:dist(foot,from)>.01?[[from,foot]]:[]};
      for(const r of [[1,0],[0,1]] as Pt[]){
        const s=cross(r,u);
        if(Math.abs(s)<.2)continue;
        const q=go(from,r,cross(less(near.a,from),u)/s);
        if(dist(q,at)<reach&&dot(less(q,near.a),u)>=0&&dot(less(q,near.a),u)<=l)at=q;
      }
    }
    return {at,on:'face',guides:[]};
  }
  if(from)for(const i of [0,1] as const)if(Math.abs(p[i]-from[i])<reach*.7){
    const at:Pt=i?[toStep(p[0],step),from[1]]:[from[0],toStep(p[1],step)];
    return {at,on:'line',guides:[[from,at]]};
  }
  return {at:step?[toStep(p[0],step),toStep(p[1],step)]:round(p),guides:[]};
}
