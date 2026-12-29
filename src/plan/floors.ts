import type { Floor,House,Piece,Pt,Room,Wall } from '../house/model';
import { boundsOf,lengthOf,mid,mm,normalOf,offsetPolygon,signedArea,unit,wallQuad,type Rect } from '../house/geometry';
import { enclosedAreas,refreshRooms,shared } from '../house/rooms';
import { cross,dirOf,dot,go,less,offLine,round } from './joints';

export const floorOf=(h:House,level:string)=>h.floors.find(f=>f.id===level);
/** Change one floor. All others, and one that comes out the same, stay the same objects. */
export function onFloor(h:House,level:string,change:(f:Floor)=>Floor):House{
  let hit=false;
  const floors=h.floors.map(f=>{
    if(f.id!==level)return f;
    const next=change(f);
    if(next!==f)hit=true;
    return next;
  });
  return hit?{...h,floors}:h;
}
/** Rooms follow the walls, and so does furniture with its back to them. Without new walls nothing changes. */
export function withWalls(f:Floor,walls:readonly Wall[]|undefined):Floor{
  if(!walls||walls===f.walls||walls.length===f.walls.length&&walls.every((w,i)=>w===f.walls[i]))return f;
  const now=new Map(walls.map(w=>[w.id,w])),pieces=f.pieces.map(p=>leaning(p,f.walls,now));
  return {...f,walls,rooms:roomsAfter(f,walls),pieces:pieces.every((p,i)=>p===f.pieces[i])?f.pieces:pieces};
}
function leaning(p:Piece,before:readonly Wall[],now:ReadonlyMap<string,Wall>):Piece{
  const a=p.a*Math.PI/180,back:Pt=[-Math.sin(a),Math.cos(a)];
  for(const w of before){
    const v=now.get(w.id),n=normalOf(w),facing=dot(back,n);
    if(!v||v===w||Math.abs(facing)<.999)continue;
    const off=offLine([p.x,p.y],w),side=Math.sign(off),gap=Math.abs(off)-w.t/2-p.d/2,k=dot(less([p.x,p.y],w.a),dirOf(w));
    if(side!==-Math.sign(facing)||Math.abs(gap)>.04||k<0||k>lengthOf(w))continue;
    const m=normalOf(v),by=side*(v.t/2+p.d/2+gap)-offLine([p.x,p.y],v),turn=Math.atan2(cross(n,m),dot(n,m))*180/Math.PI;
    if(Math.abs(by)<.0005&&Math.abs(turn)<.005)return p;
    return {...p,x:mm(p.x+m[0]*by),y:mm(p.y+m[1]*by),...(Math.abs(turn)<.005?{}:{a:Math.round((p.a+turn)*100)/100})};
  }
  return p;
}
/** Only the openings of a wall changed: the rooms stay as they are. */
export const withWall=(f:Floor,wall:Wall):Floor=>({...f,walls:f.walls.map(w=>w.id===wall.id?wall:w)});

function roomsAfter(f:Floor,walls:readonly Wall[]):readonly Room[]{
  const closed=refreshRooms(f.rooms,walls),place=new Map(f.rooms.map((r,i)=>[r.id,i]));
  let gone=f.rooms.filter(r=>!closed.some(q=>q.id===r.id));
  if(gone.length){
    const were=enclosedAreas(f.walls);
    gone=gone.filter(r=>!were.some(p=>shared(r.poly,p)>.5&&shared(p,r.poly)>.5));
  }
  // In the order the owner knows, with new rooms at the end.
  const order=closed.sort((a,b)=>(place.get(a.id)??1e6)-(place.get(b.id)??1e6));
  const rooms=[...order,...gone.map(r=>follow(r,f.walls,walls))].sort((a,b)=>Number(gone.some(g=>g.id===a.id))-Number(gone.some(g=>g.id===b.id)));
  return rooms.length===f.rooms.length&&rooms.every((r,i)=>r===f.rooms[i])?f.rooms:rooms;
}
/** An area that no walls enclose, like an open terrace, keeps to the walls it lies against. */
function follow(r:Room,before:readonly Wall[],walls:readonly Wall[]):Room{
  const by=r.poly.map((a,i)=>{
    const b=r.poly[(i+1)%r.poly.length],u=unit(a,b),out:Pt=[u[1],-u[0]];
    for(const w of before){
      const v=walls.find(q=>q.id===w.id),off=offLine(mid(a,b),w),side=Math.sign(off);
      if(!v||v===w||Math.abs(cross(u,dirOf(w)))>.02||Math.abs(Math.abs(off)-w.t/2)>.04)continue;
      const s=dirOf(w),at=[a,b].map(p=>dot(less(p,w.a),s)),end=dot(less(w.b,w.a),s);
      if(Math.min(end,Math.max(...at))-Math.max(0,Math.min(...at))<.05)continue;
      return dot(less(go(v.a,normalOf(v),side*v.t/2),go(w.a,normalOf(w),side*w.t/2)),out);
    }
    return 0;
  });
  if(by.every(d=>Math.abs(d)<.0005))return r;
  const poly=offsetPolygon(r.poly,i=>by[i]).map(round);
  return signedArea(poly)>.3?{...r,poly}:r;
}

const empty:Rect={x:0,y:0,X:12,Y:9};
/** Everything that stands on a floor. An empty floor is as large as a small house. */
export function planBounds(floor:Pick<Floor,'walls'|'rooms'|'pieces'>):Rect{
  const points:Pt[]=[...floor.walls.flatMap(w=>wallQuad(w)),...floor.rooms.flatMap(r=>r.poly)];
  for(const p of floor.pieces){
    const a=p.a*Math.PI/180,x=(Math.abs(p.w*Math.cos(a))+Math.abs(p.d*Math.sin(a)))/2,y=(Math.abs(p.d*Math.cos(a))+Math.abs(p.w*Math.sin(a)))/2;
    points.push([p.x-x,p.y-y],[p.x+x,p.y+y]);
  }
  return points.length?boundsOf(points):empty;
}
