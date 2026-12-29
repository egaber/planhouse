import type { Pt,Room } from './model';
import { inside,toLocal } from './geometry';
import { outdoor,within,type LevelPlan,type Stretch,type WallPlan } from './shell';
import type { Stair } from './stairs';

export type Span=[number,number];
/** The stretches of a wall that stand beside a flight of stairs, along its own axis, on either side of it. */
export interface StairSpans {left:Span[];right:Span[]}

/** A flight this near to a wall runs along it. */
const reach=.30;
/** A finish goes on to the next corner or door, if that is no farther than this. */
const further=1;

/** The part of a polygon on one side of the line v = at. */
function trim(p:readonly Pt[],at:number,above:boolean):Pt[]{
  const keep=(v:number)=>above?v>=at:v<=at;
  return p.flatMap((b,i):Pt[]=>{
    const a=p[(i+p.length-1)%p.length],t=(at-a[1])/(b[1]-a[1]||1),cut:Pt[]=keep(a[1])===keep(b[1])?[]:[[a[0]+(b[0]-a[0])*t,at]];
    return keep(b[1])?[...cut,b]:cut;
  });
}
function merged(spans:Span[]):Span[]{
  const out:Span[]=[];
  for(const [lo,hi] of spans.sort((a,b)=>a[0]-b[0])){
    const last=out.at(-1);
    if(last&&lo<=last[1]+.12)last[1]=Math.max(last[1],hi);else out.push([lo,hi]);
  }
  return out;
}
const middle=([a,b]:readonly [Pt,Pt]):Pt=>[(a[0]+b[0])/2,(a[1]+b[1])/2];

function beside(w:WallPlan,side:readonly Stretch[],sign:1|-1,flights:readonly {room?:Room;area:readonly Pt[][]}[]):Span[]{
  const {frame:f,wall}=w,face=wall.t/2,doors=wall.openings.filter(o=>o.kind!=='window').map((o):Span=>[f.lo+o.at,f.lo+o.at+o.w]);
  return side.flatMap(s=>{
    if(!s.room||outdoor(s.room))return [];
    // From corner to corner, as seen from the room.
    const seen=within(s.room.poly,f,sign*(face+.02),s.lo,s.hi),from=Math.min(...seen.map(p=>p[0])),to=Math.max(...seen.map(p=>p[1]));
    const found=flights.filter(q=>q.room===s.room).flatMap(q=>q.area).flatMap((poly):Span[]=>{
      const near=trim(trim(poly.map(([x,y]):Pt=>{const [u,v]=toLocal(f,x,y);return [u,v*sign];}),face-.08,true),face+reach,false).map(p=>p[0]);
      const lo=Math.max(from,Math.min(...near)),hi=Math.min(to,Math.max(...near));
      return near.length&&hi-lo>.1?[[lo,hi]]:[];
    });
    return merged(found).filter(([lo,hi])=>hi-lo>.4).map(([lo,hi]):Span=>{
      const before=Math.max(from,...doors.map(d=>d[1]).filter(u=>u<=lo+.02)),after=Math.min(to,...doors.map(d=>d[0]).filter(u=>u>=hi-.02));
      return [lo-before<further?before:lo,after-hi<further?after:hi];
    });
  });
}
/**
 * Where the walls of a floor accompany its stairs, by the order of its walls: the flights that start here
 * and the wells of those that arrive. Only the room one climbs in counts, not a cupboard under the stairs.
 */
export function stairWalls(p:LevelPlan):StairSpans[]{
  // The room of the first or the last step.
  const roomOn=(s:Stair,first:boolean)=>{
    const [x,y]=middle(first?s.foot:s.head),{v}=first?s.treads[0]:s.treads.at(-1)!;
    for(const by of first?[.1,-.1]:[-.1,.1]){
      const room=p.floor.rooms.find(r=>!outdoor(r)&&inside(r.poly,x+v[0]*by,y+v[1]*by));
      if(room)return room;
    }
  };
  const flights=[
    ...p.up.filter(s=>s.treads.length).map(s=>({room:roomOn(s,true),area:s.treads.map(t=>t.poly)})),
    ...p.down.filter(s=>s.treads.length).map(s=>({room:roomOn(s,false),area:s.holes})),
  ];
  return p.walls.map((w):StairSpans=>w.wall.kind==='wall'&&flights.length?{left:beside(w,w.left,1,flights),right:beside(w,w.right,-1,flights)}:{left:[],right:[]});
}
