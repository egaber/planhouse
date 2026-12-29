import type { Pt,Wall } from './model';
import { dist,lengthOf,unit } from './geometry';

/** Where the two faces of a wall end, in lengths from its start `a`. They differ at a corner. */
export interface Ends {left:[number,number];right:[number,number]}
/** Fills the middle of a corner where three or more walls meet. */
export interface Knot {poly:Pt[];walls:number[]}
interface Arm {wall:number;at:'a'|'b';/** Away from the corner. */dir:Pt;half:number;angle:number}
const reach=.045;

/** Join walls whose ends meet, at any angle: every face runs on until it meets the next one. */
export function joinWalls(walls:readonly Wall[]):{ends:Ends[];knots:Knot[]}{
  const ends=walls.map((w):Ends=>{const l=lengthOf(w);return {left:[0,l],right:[0,l]};}),knots:Knot[]=[];
  const nodes:{at:Pt;arms:Arm[]}[]=[];
  walls.forEach((w,i)=>{
    if(w.kind==='glass'||lengthOf(w)<.02)return;
    for(const at of ['a','b'] as const){
      const p=w[at],dir=unit(p,at==='a'?w.b:w.a),arm:Arm={wall:i,at,dir,half:w.t/2,angle:Math.atan2(dir[1],dir[0])};
      const node=nodes.find(n=>dist(n.at,p)<reach);
      if(node)node.arms.push(arm);else nodes.push({at:p,arms:[arm]});
    }
  });
  for(const {arms} of nodes){
    if(arms.length<2)continue;
    arms.sort((p,q)=>p.angle-q.angle);
    const points:Pt[]=[];
    arms.forEach((p,i)=>{
      const q=arms[(i+1)%arms.length];
      // The wedge between an arm and the next one anticlockwise: p's left face meets q's right face.
      const meet=wedge(walls,p,q);
      if(!meet)return;
      points.push(meet);
      cut(walls,ends,p,meet,'left');cut(walls,ends,q,meet,'right');
    });
    if(arms.length>2&&points.length>2)knots.push({poly:points,walls:arms.map(a=>a.wall)});
  }
  return {ends,knots};
}
const origin=(walls:readonly Wall[],{wall,at}:Arm)=>walls[wall][at];
function wedge(walls:readonly Wall[],p:Arm,q:Arm):Pt|undefined{
  const turn=p.dir[0]*q.dir[1]-p.dir[1]*q.dir[0],along=p.dir[0]*q.dir[0]+p.dir[1]*q.dir[1];
  const [px,py]=origin(walls,p),[qx,qy]=origin(walls,q),a:Pt=[px-p.dir[1]*p.half,py+p.dir[0]*p.half],b:Pt=[qx+q.dir[1]*q.half,qy-q.dir[0]*q.half];
  // Walls that run straight on butt against each other.
  if(Math.abs(turn)<.08)return along<0?a:undefined;
  const t=((b[0]-a[0])*q.dir[1]-(b[1]-a[1])*q.dir[0])/turn,limit=(Math.abs(turn)<.5?1.4:3)*(p.half+q.half);
  return Math.abs(t)>limit?undefined:[a[0]+p.dir[0]*t,a[1]+p.dir[1]*t];
}
function cut(walls:readonly Wall[],ends:Ends[],arm:Arm,to:Pt,side:'left'|'right'){
  const w=walls[arm.wall],u=unit(w.a,w.b),s=(to[0]-w.a[0])*u[0]+(to[1]-w.a[1])*u[1];
  // Seen from the far end of the wall, left and right change places.
  if(arm.at==='a')ends[arm.wall][side][0]=s;
  else ends[arm.wall][side==='left'?'right':'left'][1]=s;
}
