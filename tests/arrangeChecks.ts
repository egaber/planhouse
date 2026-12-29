import { airy,seatsAround,shownPieces,spaceOf,type Sized } from '../src/arrange/space';
import { inside,toOutline } from '../src/house/geometry';
import type { House,Pt,Room } from '../src/house/model';
// The tests of Kitchen, Living and Dining measure in another way than the tools do.
const rad=Math.PI/180;
const local=(p:Sized,[x,y]:Pt):Pt=>{const c=Math.cos(p.a*rad),s=Math.sin(p.a*rad),k=p.scale??1;return [((x-p.x)*c+(y-p.y)*s)/k,((y-p.y)*c-(x-p.x)*s)/k];};
export const corners=(p:Sized):Pt[]=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{const u=i*p.w/2,v=j*p.d/2,c=Math.cos(p.a*rad)*(p.scale??1),s=Math.sin(p.a*rad)*(p.scale??1);return [p.x+c*u-s*v,p.y+s*u+c*v];});
/** Points of a fine grid in one piece that lie in the other. */
function common(a:Sized,b:Sized,inset=.012){
  const n=14;
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++){
    const u=(i/n-.5)*(a.w-2*inset),v=(j/n-.5)*(a.d-2*inset),c=Math.cos(a.a*rad),s=Math.sin(a.a*rad),[x,y]=local(b,[a.x+c*u-s*v,a.y+s*u+c*v]);
    if(Math.abs(x)<b.w/2-inset&&Math.abs(y)<b.d/2-inset)return true;
  }
  return false;
}
export const collide=(a:Sized,b:Sized)=>common(a,b)||common(b,a);
export const solids=(h:House,level:number,room:Room)=>shownPieces(h,level).filter(p=>!airy(p.k)&&inside(room.poly,p.x,p.y)).flatMap(p=>[{id:p.id,k:p.k,box:p as Sized},...seatsAround(p,h.design.stools?.[p.id]).map(box=>({id:p.id,k:'seat',box}))]);
/** How far a point is from a piece. */
export const away=(p:Sized,q:Pt)=>{const [x,y]=local(p,q);return Math.hypot(Math.max(0,Math.abs(x)-p.w/2),Math.max(0,Math.abs(y)-p.d/2));};
/** Doors that one can reach from the first one, 56 cm wide, with some things in the room. */
export function reached(h:House,level:number,room:Room,boxes:readonly Sized[]){
  const s=spaceOf(h,level,room,()=>true),step=.1,key=(i:number,j:number)=>i*1000+j,doors=s.doors.map(d=>d.at),free=([x,y]:Pt)=>inside(room.poly,x,y)&&toOutline(room.poly,[x,y])>.28&&!boxes.some(b=>away(b,[x,y])<.28);
  if(!doors.length)return [];
  const near=(p:Pt)=>{for(let r=0;r<4;r++)for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++){const q:Pt=[Math.round(p[0]/step+i)*step,Math.round(p[1]/step+j)*step];if(free(q))return q;}};
  const starts=doors.map(near),from=starts.find(p=>p);
  if(!from)return [];
  const seen=new Set([key(Math.round(from[0]/step),Math.round(from[1]/step))]),queue=[from];
  while(queue.length){
    const [x,y]=queue.pop()!;
    for(const [i,j] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const q:Pt=[x+i*step,y+j*step],k=key(Math.round(q[0]/step),Math.round(q[1]/step));
      if(!seen.has(k)&&free(q)){seen.add(k);queue.push(q);}
    }
  }
  return starts.map(p=>!!p&&seen.has(key(Math.round(p[0]/step),Math.round(p[1]/step))));
}
export const living=(h:House)=>h.floors[h.ground].rooms.find(r=>r.use==='living')!;
