import type { House,Piece,Pt } from '../house/model';
import { areaOf,boundsOf,dist,inside,lengthOf,mid,normalOf,rotate,unit } from '../house/geometry';
import { onTread,stairOf } from '../house/stairs';
import { carSize,fixedSize,flat,mounted } from './catalog';
import type { Dim } from './dims';
import {
  arcOf,cornersOf,editArea,editCar,editOpening,editPiece,findOpening,floorOf,gripsOf,isOpen,moveAll,moveEnd,moveOpening,movePoint,moveWalls,placeOf,resizeOpening,setLength,sizeRoom,spanOf,standsFree,stationOf,takesOpenings,
  freeSpans,turnAngle,type Picked,
} from './edit';
import { bothEnds,dirOf,dot,go,less,offLine,type End } from './joints';
import { inCm } from './units';
import { besideWall,ray,snapDraw,snapFace,snapOpening,snapPiece,snapSideways,toStep,type Grip,type Guide } from './snap';

/** Keys held during a gesture: Alt lets go of everything that attracts, Shift keeps to right angles or single walls. */
export interface Keys {alt:boolean;shift:boolean}
/** What a gesture has made of the house so far, and how it is explained. */
export interface Trace {house:House;note:string;guides:readonly Guide[]}
export type Gesture=(p:Pt,keys:Keys)=>Trace|undefined;
/** A distance that can be typed over. */
export interface Live extends Dim {set?:(metres:number)=>House}
export interface Handle {key:string;at:Pt;shape:'square'|'round'|'add'}
type Corner='keep'|'bend';

/** What lies under the pointer. `reach` is the size of a fingertip in metres. */
export function pickAt(h:House,level:string,p:Pt,reach:number,{furniture=true}:{furniture?:boolean}={}):Picked|undefined{
  const f=floorOf(h,level);
  if(!f)return;
  const [x,y]=p,close=(q:Piece)=>inside(cornersOf({...q,w:Math.max(q.w,1.4*reach),d:Math.max(q.d,1.4*reach)}),x,y),smallest=(list:readonly Piece[])=>[...list].filter(close).sort((a,b)=>a.w*a.d-b.w*b.d)[0];
  const device=furniture&&smallest(f.pieces.filter(q=>mounted(q.k)&&q.k!=='gypsum'));
  if(device)return {kind:'piece',id:device.id};
  for(const w of f.walls){
    const u=dot(less(p,w.a),dirOf(w)),off=Math.abs(offLine(p,w)),o=w.openings.find(q=>u>=q.at&&u<=q.at+q.w);
    if(o&&off<=Math.max(w.t/2,reach*.6))return {kind:'opening',id:o.id};
  }
  const wall=f.walls.map(w=>{const u=dot(less(p,w.a),dirOf(w)),l=lengthOf(w);return {w,off:u>-w.t/2-.01&&u<l+w.t/2+.01?Math.abs(offLine(p,w))-w.t/2:Infinity};}).sort((a,b)=>a.off-b.off)[0];
  if(wall?.off<=0)return {kind:'wall',id:wall.w.id};
  const piece=furniture&&smallest(f.pieces.filter(q=>!flat(q.k)));
  if(piece)return {kind:'piece',id:piece.id};
  if(wall?.off<reach*.45)return {kind:'wall',id:wall.w.id};
  const flight=f.flights.find(s=>s.path.length>1&&stairOf(s,f.rise).treads.some(t=>onTread(t,x,y)));
  if(flight)return {kind:'flight',id:flight.id};
  if(h.floors[h.ground]===f&&furniture){
    const car=h.site.cars.find(c=>inside(cornersOf({...c,...carSize(c.model)}),x,y));
    if(car)return {kind:'car',id:car.id};
  }
  const rug=furniture&&smallest(f.pieces.filter(q=>flat(q.k)&&(q.k!=='gypsum'||onRim(q,p,reach))));
  if(rug)return {kind:'piece',id:rug.id};
  const room=f.rooms.filter(r=>inside(r.poly,x,y)).sort((a,b)=>areaOf(a.poly)-areaOf(b.poly))[0];
  return room&&{kind:'room',id:room.id};
}
/** A ceiling panel may cover the whole floor: only its edge takes hold. */
function onRim(q:Piece,p:Pt,reach:number){
  const [u,v]=rotate(less(p,[q.x,q.y]),-q.a);
  return Math.abs(u)>q.w/2-reach||Math.abs(v)>q.d/2-reach;
}

/** Things inside or across a rectangle. Rooms are left out: they follow their walls. */
export function pickIn(h:House,level:string,a:Pt,b:Pt):Picked[]{
  const f=floorOf(h,level),x=Math.min(a[0],b[0]),X=Math.max(a[0],b[0]),y=Math.min(a[1],b[1]),Y=Math.max(a[1],b[1]),within=([p,q]:Pt)=>p>=x&&p<=X&&q>=y&&q<=Y;
  if(!f)return [];
  return [...f.walls.filter(w=>within(w.a)&&within(w.b)).map((w):Picked=>({kind:'wall',id:w.id})),
    ...f.pieces.filter(p=>within([p.x,p.y])).map((p):Picked=>({kind:'piece',id:p.id})),
    ...f.flights.filter(s=>s.path.every(within)).map((s):Picked=>({kind:'flight',id:s.id})),
    ...f.rooms.filter(r=>r.poly.every(within)&&isOpen(f,r)).map((r):Picked=>({kind:'room',id:r.id})),
    ...h.floors[h.ground]===f?h.site.cars.filter(c=>within([c.x,c.y])).map((c):Picked=>({kind:'car',id:c.id})):[]];
}

export function handlesFor(h:House,level:string,{kind,id}:Picked,px:number):Handle[]{
  const f=floorOf(h,level);
  if(!f)return [];
  if(kind==='wall'){const w=f.walls.find(q=>q.id===id);return w?bothEnds.map(e=>({key:e,at:w[e],shape:'square'})):[];}
  if(kind==='opening'){
    const found=findOpening(f,id);
    if(!found)return [];
    const {wall:w,opening:o}=found,u=dirOf(w);
    return [{key:'a',at:go(w.a,u,o.at),shape:'square'},{key:'b',at:go(w.a,u,o.at+o.w),shape:'square'}];
  }
  if(kind==='flight'){
    const s=f.flights.find(q=>q.id===id);
    if(!s)return [];
    const points=gripsOf(s).map((i):Handle=>({key:`p${i}`,at:s.path[i],shape:'square'}));
    return arcOf(s.path)?points:[...points,...s.path.slice(1).flatMap((q,i):Handle[]=>dist(q,s.path[i])>60*px?[{key:`+${i}`,at:mid(q,s.path[i]),shape:'add'}]:[])];
  }
  if(kind==='room'){
    const r=f.rooms.find(q=>q.id===id);
    if(!r||!isOpen(f,r))return [];
    return r.poly.flatMap((a,i):Handle[]=>[{key:`p${i}`,at:a,shape:'square'},{key:`e${i}`,at:mid(a,r.poly[(i+1)%r.poly.length]),shape:'add'}]);
  }
  const piece=kind==='car'?carAsPiece(h,id):f.pieces.find(q=>q.id===id);
  if(!piece||mounted(piece.k)&&piece.k!=='gypsum')return [];
  const knob:Handle={key:'turn',at:placeOf(piece,0,piece.d/2+26*px),shape:'round'},small=Math.min(piece.w,piece.d)<34*px;
  if(kind==='car')return [knob];
  const sides:Handle[]=fixedSize(piece.k)||small?[]:([['w+',piece.w/2,0],['w-',-piece.w/2,0],['d-',0,-piece.d/2],['d+',0,piece.d/2]] as const).map(([key,x,y])=>({key,at:placeOf(piece,x,y),shape:'square'}));
  return piece.k==='gypsum'?sides:[...sides,knob];
}
export function carAsPiece(h:House,id:string):Piece|undefined{
  const c=h.site.cars.find(q=>q.id===id);
  return c&&{id,k:'media',x:c.x,y:c.y,a:c.a,style:0,w:carSize(c.model).w,d:carSize(c.model).d};
}

const distance=(a:Pt,b:Pt,off:Pt,set?:(m:number)=>House):Live=>({a,b,off,text:inCm(dist(a,b)),...(set?{set}:{})});
/** Dimensions of what is selected and of the free space around it. Typing over one moves or resizes the selection. */
export function dimsFor(h:House,level:string,{kind,id}:Picked,px:number):Live[]{
  const f=floorOf(h,level),none:Pt=[0,0];
  if(!f)return [];
  if(kind==='wall'){
    const w=f.walls.find(q=>q.id===id);
    if(!w)return [];
    const n=normalOf(w),beside=besideWall(f,w),side=beside.length===1?-beside[0].side:1;
    return [distance(w.a,w.b,[n[0]*side*(w.t/2+17*px),n[1]*side*(w.t/2+17*px)],m=>setLength(h,level,id,m)),
      ...beside.map(b=>distance(b.a,b.b,none,m=>moveWalls(h,level,[id],[n[0]*(b.gap-m)*b.side,n[1]*(b.gap-m)*b.side])))];
  }
  if(kind==='opening'){
    const found=findOpening(f,id);
    if(!found)return [];
    const {wall:w,opening:o}=found,u=dirOf(w),n=normalOf(w),span=freeSpans(f.walls,w,o).find(([a,b])=>a<=o.at+.002&&b>=o.at+o.w-.002)??[0,lengthOf(w)] as const,at=(k:number)=>go(w.a,u,k);
    // On the side where the leaf does not open.
    const side=-(o.side??1),off:Pt=[n[0]*side*(w.t/2+20*px),n[1]*side*(w.t/2+20*px)];
    return [...o.at-span[0]>.004?[distance(at(span[0]),at(o.at),off,m=>moveOpening(h,level,id,w.id,span[0]+m))]:[],
      distance(at(o.at),at(o.at+o.w),off,m=>editOpening(h,level,id,{w:m})),
      ...span[1]-o.at-o.w>.004?[distance(at(o.at+o.w),at(span[1]),off,m=>moveOpening(h,level,id,w.id,span[1]-m-o.w))]:[]];
  }
  if(kind==='room'){
    const r=f.rooms.find(q=>q.id===id);
    if(!r)return [];
    // Beside an open area, where its handles are not in the way, and inside of a room.
    const s=spanOf(r.poly),v:Pt=[-s.u[1],s.u[0]],open=isOpen(f,r),gap=(open?-22:18)*px;
    if(open&&!s.square)return r.poly.map((a,i)=>distance(a,r.poly[(i+1)%r.poly.length],none));
    return [distance(s.from,go(s.from,s.u,s.w),[v[0]*gap,v[1]*gap],m=>sizeRoom(h,level,id,0,m)),distance(s.from,go(s.from,v,s.d),[s.u[0]*gap,s.u[1]*gap],m=>sizeRoom(h,level,id,1,m))];
  }
  if(kind==='flight'){
    const s=f.flights.find(q=>q.id===id);
    if(!s||arcOf(s.path))return [];
    const {x,y,X,Y}=boundsOf(s.path),centre=mid([x,y],[X,Y]);
    return s.path.slice(1).map((b,i)=>{
      // Outside of the turn, where nothing else is written.
      const a=s.path[i],u=unit(a,b),k=(s.w/2+15*px)*(dot(less(centre,a),[u[1],-u[0]])>.01?-1:1);
      // The rest of the flight moves with the point.
      return distance(a,b,[u[1]*k,-u[0]*k],m=>{const by:Pt=[u[0]*(m-dist(a,b)),u[1]*(m-dist(a,b))];return s.path.slice(i+1).reduce((house,p,j)=>movePoint(house,level,id,i+1+j,go(p,by)),h);});
    });
  }
  const p=kind==='piece'?f.pieces.find(q=>q.id===id):undefined;
  if(!p||p.k==='gypsum')return [];
  const room=f.rooms.find(r=>inside(r.poly,p.x,p.y));
  if(!room)return [];
  return ([[1,0,p.w/2],[-1,0,p.w/2],[0,1,p.d/2],[0,-1,p.d/2]] as const).flatMap(([i,j,half])=>{
    const from=placeOf(p,i*half,j*half),u=rotate([i,j],p.a);
    if(!inside(room.poly,...go(from,u,-Math.min(half,.02))))return [];
    const hit=ray(room.poly,go(from,u,-.01),u);
    if(!hit||dist(hit,from)<.006||dist(hit,from)>9)return [];
    return [distance(from,hit,none,m=>{const by=dist(from,hit)-m;return editPiece(h,level,id,{x:p.x+u[0]*by,y:p.y+u[1]*by});})];
  });
}

const cm=(m:number)=>`${Math.round(Math.abs(m)*100)} cm`;
/** Take hold of what was picked and move it. Every step starts from the house as it was. */
export function grab(h:House,level:string,picks:readonly Picked[],from:Pt,grip:Grip):Gesture{
  const f=floorOf(h,level)!,[first]=picks,at=(p:Pt):Pt=>less(p,from);
  if(picks.length===1&&first.kind==='wall'){
    const w=f.walls.find(q=>q.id===first.id)!,n=normalOf(w);
    if(!standsFree(f.walls,w))return (p,{alt})=>{
      const {by,guides}=snapSideways(f,w,dot(at(p),n),{...grip,free:alt});
      return {house:moveWalls(h,level,[w.id],[n[0]*by,n[1]*by]),note:`Moved a wall by ${cm(by)}`,guides};
    };
  }
  if(picks.length===1&&first.kind==='opening'){
    const {wall,opening:o}=findOpening(f,first.id)!,hold=dot(less(from,wall.a),dirOf(wall))-o.at-o.w/2;
    return (p,{alt})=>{
      // Another wall takes the opening as soon as the pointer is on it.
      const near=f.walls.filter(w=>takesOpenings(w)&&w.id!==wall.id).map(w=>({w,off:Math.abs(offLine(p,w)),u:dot(less(p,w.a),dirOf(w))})).filter(q=>q.off<q.w.t/2+grip.reach*.8&&q.u>0&&q.u<lengthOf(q.w)).sort((a,b)=>a.off-b.off)[0];
      const own=Math.abs(offLine(p,wall))<wall.t/2+grip.reach*2.5,to=near&&!own?near.w:wall,centre=dot(less(p,to.a),dirOf(to))-(to===wall?hold:0),snap=snapOpening(f.walls,to,o,centre-o.w/2,{...grip,free:alt});
      return {house:snap?moveOpening(h,level,o.id,to.id,snap.at):h,note:snap?'Moved an opening':'This wall has no room for it',guides:snap?.guides??[]};
    };
  }
  if(picks.length===1&&first.kind==='piece'){
    const piece=f.pieces.find(q=>q.id===first.id)!;
    return (p,{alt,shift})=>{
      const to=go([piece.x,piece.y],at(p)),s=mounted(piece.k)&&piece.k!=='outlet'?{x:toStep(to[0],alt?0:grip.step),y:toStep(to[1],alt?0:grip.step),a:piece.a,guides:[]}:snapPiece(f,piece,to,{...grip,free:alt},!shift);
      return {house:editPiece(h,level,piece.id,{x:s.x,y:s.y,a:s.a}),note:'Moved',guides:s.guides};
    };
  }
  const lead=picks.find(q=>q.kind==='wall'),w=lead&&f.walls.find(q=>q.id===lead.id);
  return (p,{alt,shift})=>{
    let d=at(p);
    if(shift)d=Math.abs(d[0])>Math.abs(d[1])?[d[0],0]:[0,d[1]];
    const step=alt?0:grip.step;
    d=[toStep(d[0],step),toStep(d[1],step)];
    return {house:moveAll(h,level,picks,d),note:picks.length>1?`Moved ${picks.length} things`:w?'Moved a wall':'Moved',guides:[]};
  };
}
/** Take hold of a handle of the selection. */
export function grabHandle(h:House,level:string,{kind,id}:Picked,key:string,grip:Grip,corner:Corner='keep'):Gesture{
  const f=floorOf(h,level)!;
  if(kind==='wall'){
    const w=f.walls.find(q=>q.id===id)!,e=key as End,other=w[e==='a'?'b':'a'],rest=f.walls.filter(q=>q.id!==id);
    return (p,{alt,shift})=>{
      const {at,guides}=snapDraw(p,{...grip,walls:rest,from:other,free:alt,lock:shift,t:w.t});
      const house=moveEnd(h,level,id,e,at,alt?'alone':corner),now=floorOf(house,level)!.walls.find(q=>q.id===id);
      return {house,note:now?`Wall ${cm(lengthOf(now))} long`:'Moved the end of a wall',guides};
    };
  }
  if(kind==='opening'){
    const {wall}=findOpening(f,id)!;
    return (p,{alt})=>{
      const house=resizeOpening(h,level,id,key as 'a'|'b',toStep(stationOf(wall,p),alt?0:Math.min(grip.step||.01,.05))),o=findOpening(floorOf(house,level)!,id)!.opening;
      return {house,note:`${cm(o.w)} wide`,guides:[]};
    };
  }
  if(kind==='flight'){
    const s=f.flights.find(q=>q.id===id)!,add=key[0]==='+',i=Number(key.slice(1))+(add?1:0),base=add?{...h,floors:h.floors.map(q=>q===f?{...f,flights:f.flights.map(x=>x===s?{...s,path:[...s.path.slice(0,i),mid(s.path[i-1],s.path[i]),...s.path.slice(i)]}:x)}:q)}:h;
    return (p,{alt,shift})=>{
      const {at,guides}=snapDraw(p,{...grip,walls:f.walls,from:(add?s.path[i-1]:s.path[i-1]??s.path[1]),free:alt,lock:shift,beside:s.w/2});
      return {house:movePoint(base,level,id,i,at),note:'Changed the stairs',guides};
    };
  }
  if(kind==='room'){
    const r=f.rooms.find(q=>q.id===id)!,i=Number(key.slice(1)),n=r.poly.length,rest={walls:f.walls,rooms:f.rooms.filter(q=>q.id!==id)};
    if(key[0]==='p')return (p,{alt})=>{const {at,guides}=snapFace(p,rest,{...grip,free:alt});return {house:editArea(h,level,id,r.poly.map((q,j)=>j===i?at:q)),note:'Changed an area',guides};};
    const a=r.poly[i],b=r.poly[(i+1)%n],u=unit(a,b),v:Pt=[u[1],-u[0]];
    return (p,{alt})=>{
      const {at}=snapFace(p,rest,{...grip,free:alt}),by=dot(less(at,a),v);
      return {house:editArea(h,level,id,r.poly.map((q,j)=>j===i||j===(i+1)%n?go(q,v,by):q)),note:'Changed an area',guides:[]};
    };
  }
  const piece=kind==='car'?carAsPiece(h,id)!:f.pieces.find(q=>q.id===id)!;
  if(key==='turn')return (p,{alt})=>{
    const raw=Math.atan2(p[1]-piece.y,p[0]-piece.x)*180/Math.PI-90,a=turnAngle(alt?Math.round(raw):Math.round(raw/15)*15);
    return {house:kind==='car'?editCar(h,id,{a}):editPiece(h,level,id,{a}),note:`Turned to ${a}°`,guides:[]};
  };
  const across=key[0]==='w',sign=key[1]==='+'?1:-1,u=rotate(across?[1,0]:[0,1],piece.a),half=(across?piece.w:piece.d)/2,far=go([piece.x,piece.y],u,-sign*half);
  return (p,{alt})=>{
    // The opposite side stays where it is.
    const size=toStep(dot(less(p,far),u)*sign,alt?0:Math.min(grip.step||.01,.05)),house=editPiece(h,level,id,across?{w:size}:{d:size}),next=floorOf(house,level)!.pieces.find(q=>q.id===id)!,s=across?next.w:next.d,[x,y]=go(far,u,sign*s/2);
    return {house:editPiece(house,level,id,{x,y}),note:`${cm(next.w)} × ${cm(next.d)}`,guides:[]};
  };
}
