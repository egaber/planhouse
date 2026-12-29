import { corners,rect,toWorld } from '../house/geometry';
import type { House,Pt } from '../house/model';
import { levelPlan,outdoor } from '../house/shell';
import { pergolaLayout,pergolaOf,type Terrace } from '../kit/pergolaDesign';
import { groundsOf,reachOf,stretches } from './arrive';
import { aimAt,clip,gardenSide } from './sheet';
import { surveyOf } from './survey';

/**
 * Where a pergola can lean on the garden side of the house: the left end of the wall as one sees it
 * from the house, and the angle of the wall, 0 for a garden up the sheet.
 */
export interface Lean {at:Terrace;x:number;y:number;deg:number}
const known=new WeakMap<House['floors'],{key:string;lean?:Lean}>();
/** The best straight stretch of wall towards the garden, or none. */
export function leanOf(h:House):Lean|undefined{
  const {front,rear,left,right}=h.site,key=[front,rear,left,right,h.ground].join(),last=known.get(h.floors);
  if(last?.key===key)return last.lean;
  const lean=find(h);
  known.set(h.floors,{key,lean});
  return lean;
}
function find(h:House):Lean|undefined{
  if(!h.floors[h.ground])return;
  const s=surveyOf(h),g=groundsOf(s),{F}=g,{out,deg}=aimAt(gardenSide(g,h.site)),t:Pt=[out[1],-out[0]],plan=levelPlan(h,h.ground);
  // A terrace of the house is open ground too.
  const beside=[...s.walls,...plan.floor.rooms.filter(r=>r.use!=='terrace').map(r=>r.poly),...s.fences,...g.walls.map(w=>corners(w.r))],solid=F.mask();
  for(const p of [...beside,...s.pits.filter(q=>!q.grate).map(q=>q.poly)])F.fill(solid,p);
  // The slab of a floor above starts here.
  const under=Math.floor((h.floors[h.ground].rise-.2)*100)/100;
  let best:Lean|undefined,most=0;
  for(const w of plan.walls){
    if(w.wall.kind!=='wall'||(w.wall.h??9)<2.2)continue;
    for(const [side,list] of [[1,w.left],[-1,w.right]] as const){
      const n:Pt=[-side*w.frame.s,side*w.frame.c];
      if(n[0]*out[0]+n[1]*out[1]<.9995)continue;
      for(const q of list){
        if(!outdoor(q.room))continue;
        const face=(u:number)=>toWorld(w.frame,u,side*w.wall.t/2),depth=(u:number)=>{const [x,y]=face(u);return reachOf(F,solid,[x+out[0]*.06,y+out[1]*.06],out,9)-.35;};
        // Another wing may stand before a part of this wall.
        for(const [a,b] of stretches(q.lo,q.hi,u=>depth(u)>1.6,1.9)){
          const [from]=[face(a),face(b)].sort((p,r)=>p[0]*t[0]+p[1]*t[1]-r[0]*t[0]-r[1]*t[1]),n=Math.max(2,Math.round((b-a)/.6)),deep=Math.min(5,...Array.from({length:n},(_,i)=>depth(a+(b-a)*(i+.5)/n)));
          const local=([x,y]:Pt):Pt=>[(x-from[0])*t[0]+(y-from[1])*t[1],(x-from[0])*out[0]+(y-from[1])*out[1]];
          /** How far a shape reaches along the wall, where the pergola will be. */
          const span=(p:readonly Pt[],near:number)=>{const us=clip(p.map(local),rect(-1e3,near,1e3,deep)).map(v=>v[0]);return us.length?[Math.min(...us),Math.max(...us)]:undefined;};
          let lo=0,hi=b-a;
          for(const p of beside){
            const r=span(p,.1);
            if(r&&r[1]<(b-a)/2)lo=Math.max(lo,r[1]+.02);else if(r&&r[0]>(b-a)/2)hi=Math.min(hi,r[0]-.02);
          }
          const width=hi-lo,low=s.over.some(p=>{const r=span(p,.2);return r&&r[1]>lo+.05&&r[0]<hi-.05;});
          if(width<1.9||low&&under<2.35)continue;
          const glass=s.doors.reduce((sum,{kind,at,w:wide})=>{const [u,v]=local(at);return sum+(kind!=='window'&&Math.abs(v)<.3&&u>lo&&u<hi?wide:0);},0),score=(width+1.5*glass)*Math.min(deep,3.2);
          if(score>most){most=score;best={at:{width,depth:deep,...low&&{under}},x:from[0]+t[0]*lo,y:from[1]+t[1]*lo,deg};}
        }
      }
    }
  }
  return best;
}
/** A point in the metres of the pergola, on the sheet. */
export function onSheet({x,y,deg}:Lean,u:number,v:number):Pt{
  const a=deg*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
  return [x+c*u-s*v,y+s*u+c*v];
}
/** The ground below the pergola and where its feet stand, if there is one. */
export function pergolaOn(h:House):{roof:Pt[];feet:Pt[]}|undefined{
  const {pergola}=h.design,lean=pergola?.on?leanOf(h):undefined;
  if(!lean)return;
  const {bounds,posts}=pergolaLayout(pergolaOf(pergola,lean.at),lean.at);
  return {roof:corners(bounds).map(([u,v])=>onSheet(lean,u,v)),feet:posts.map(r=>onSheet(lean,(r.x+r.X)/2,(r.y+r.Y)/2))};
}
