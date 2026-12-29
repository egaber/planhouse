import type { Floor,Pt,Room } from '../../house/model';
import { boundsOf,dist,heartOf,inside,unit } from '../../house/geometry';
import type { Placed } from '../../house/nav';
import { flat,kinds,type Look } from '../../plan/catalog';
import { go } from '../../plan/joints';
import { turnAngle } from '../../plan/pieces';
import { snapPiece,type Grip,type PieceSnap } from '../../plan/snap';
import { clashesOf,gapsAround,heightsOf,type Around,type Space } from './space';

/** Where furniture goes: by hand, and by itself when it is new. */

const real=(p:Placed):Placed=>(p.scale??1)===1?p:{...p,w:p.w*p.scale!,d:p.d*p.scale!,scale:1};
/** A floor as a layout furnishes it, with every piece at its real size. */
export const furnished=(f:Floor,pieces:readonly Placed[]):Floor=>({...f,pieces:pieces.filter(p=>!p.gone).map(real)});
/** Where a piece ends up when it is dragged to a point: flush with a wall or a neighbour, in the middle of the room, or just there. */
export const settle=(around:Floor,p:Placed,to:Pt,grip:Grip,turn:boolean):PieceSnap=>snapPiece(around,real(p),to,grip,turn);

/** Every 15 degrees, or along a wall that runs at another angle. */
export function snapTurn(f:Pick<Floor,'walls'>,at:Pt,a:number,free=false):number{
  if(free)return turnAngle(Math.round(a));
  const apart=(b:number)=>Math.abs(turnAngle(b-a)),round=Math.round(a/15)*15;
  const walls=f.walls.filter(w=>dist(at,w.a)<9||dist(at,w.b)<9).flatMap(w=>{const [c,s]=unit(w.a,w.b),own=Math.atan2(s,c)*180/Math.PI;return [0,90,180,270].map(q=>own+q);}).filter(b=>apart(b)<4&&Math.abs(b/15-Math.round(b/15))>.01);
  return turnAngle(walls.sort((p,q)=>apart(p)-apart(q))[0]??round);
}

export interface Place {x:number;y:number;a:number;/** False if every place in the room is taken. */free:boolean}
/** A free place for a new piece in a room: with its back to a wall if that suits it, and near a point if there is one. */
export function placeFor(s:Space,pieces:readonly Placed[],room:Room,look:Look,near?:Pt,around:Around={}):Place{
  const {w,d,k}=look,heart=heartOf(room.poly).at,at=near??heart,tall=heightsOf({...look,id:'',x:0,y:0,a:0})[1]>1.2;
  const clear=(x:number,y:number,a:number)=>!clashesOf(s,pieces,{...look,id:'',x,y,a},around).length;
  let best:Place|undefined,most=-Infinity;
  const offer=(x:number,y:number,a:number,score:number)=>{
    if(score>most&&clear(x,y,a)){best={x,y,a,free:true};most=score;}
  };
  if(k==='rug')offer(...heart,0,0);
  else if(kinds[k].wall)room.poly.forEach((a,i)=>{
    const b=room.poly[(i+1)%room.poly.length],l=dist(a,b),u=unit(a,b),n:Pt=[-u[1],u[0]],turn=turnAngle(Math.atan2(n[0],-n[1])*180/Math.PI);
    if(l<w)return;
    // Wardrobes and shelves do not belong in front of a window.
    const panes=!tall?[]:s.plan.walls.flatMap(p=>p.wall.openings.filter(o=>o.kind==='window'||o.kind==='sliding').map(o=>go(p.wall.a,[p.frame.c,p.frame.s],o.at+o.w/2))).filter(q=>Math.abs((q[0]-a[0])*n[0]+(q[1]-a[1])*n[1])<.6);
    for(let t=w/2;t<=l-w/2+1e-6;t+=Math.max(.02,Math.min(.15,l-w))){
      const q=go(go(a,u,t),n,d/2+.005),corner=Math.min(t,l-t)-w/2<.1?.4:0;
      offer(q[0],q[1],turn,-dist(q,at)*.5+corner-(panes.some(v=>Math.abs((v[0]-a[0])*u[0]+(v[1]-a[1])*u[1]-t)<w/2+.3)?3:0));
    }
  });
  // In the middle of the room, unless it has to hang on a wall.
  if(!best&&k!=='art'&&k!=='wallTv'&&k!=='cinema'){
    const r=boundsOf(room.poly),step=Math.max(.2,Math.sqrt((r.X-r.x)*(r.Y-r.y))/28);
    for(let x=r.x+step/2;x<r.X;x+=step)for(let y=r.y+step/2;y<r.Y;y+=step)if(inside(room.poly,x,y))for(const a of w-d>.2?[0,90]:[0]){
      const score=-dist([x,y],at)-(a?.1:0);
      if(score<=most)continue;
      // Room to walk around it counts more than the shortest way.
      const tight=flat(k)?0:gapsAround(s,pieces,{...look,id:'',x,y,a},1).filter(g=>g.gap<.6).length;
      offer(x,y,a,score-tight*.8);
    }
  }
  return best??{x:heart[0],y:heart[1],a:0,free:false};
}
