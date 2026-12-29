import assert from 'node:assert/strict';
import { corners,inside,rect,toOutline,type Rect } from '../src/house/geometry';
import type { House,Pt,YardLayout } from '../src/house/model';
import { overlaps } from '../src/garden/cars';
import { gardenPlan,type GardenPlan } from '../src/garden/compose';
import type { Field } from '../src/garden/field';
import { outlineOf } from '../src/garden/sheet';
import { layPaving } from '../src/kit/yardPlans';

export const near=(r:Rect,by:number)=>rect(r.x-by,r.y-by,r.X+by,r.Y+by);
export const holds=(r:Rect,[x,y]:Pt)=>x>=r.x&&x<=r.X&&y>=r.y&&y<=r.Y;
/** Where a visitor can go: open ground without anything that stands on it. */
function free(p:GardenPlan){
  const {F}=p,m=F.mask();
  for(let k=0;k<F.size;k++){const x=F.x(k%F.nx),y=F.y(Math.floor(k/F.nx));if(!holds(p.survey.plot,[x,y])||p.survey.built.some(b=>inside(b,x,y))||p.survey.pits.some(q=>!q.grate&&inside(q.poly,x,y)))m[k]=1;}
  for(const {r} of p.walls)F.fill(m,corners(r));
  for(const f of p.survey.fences)F.fill(m,f);
  if(p.pool)F.fill(m,corners(p.pool.water));
  const bare=m.slice();
  for(const f of p.fittings)F.fill(m,outlineOf(f));
  for(const t of p.trees)F.fill(m,corners(near(rect(t.x,t.y,t.x,t.y),.16)));
  return {full:m,bare};
}
/** Everything that somebody half a metre wide can reach from a point. */
function reached(F:Field,m:Uint8Array,from:Pt,wide:number){
  const room=F.distance(m,true),seen=F.mask(),list:number[]=[];
  for(let k=0;k<F.size;k++)if(room[k]>=wide&&Math.hypot(F.x(k%F.nx)-from[0],F.y(Math.floor(k/F.nx))-from[1])<.7){seen[k]=1;list.push(k);}
  while(list.length){
    const k=list.pop()!,i=k%F.nx;
    for(const q of [i?k-1:-1,i<F.nx-1?k+1:-1,k-F.nx,k+F.nx])if(q>=0&&q<F.size&&!seen[q]&&room[q]>=wide){seen[q]=1;list.push(q);}
  }
  return (p:Pt)=>{for(let k=0;k<F.size;k++)if(seen[k]&&Math.hypot(F.x(k%F.nx)-p[0],F.y(Math.floor(k/F.nx))-p[1])<.75)return true;return false;};
}
/** What has to be true for every garden. */
export function checkGarden(h:House,id:YardLayout,name:string){
  const p=gardenPlan(h,id),{survey:s,pool}=p,at=`${name}, ${id}`,own=s.pits.filter(q=>!q.grate).map(q=>q.poly);
  const solid=(q:Pt)=>s.built.some(b=>inside(b,...q))||own.some(b=>inside(b,...q))||s.fences.some(b=>inside(b,...q));
  const points=(poly:readonly Pt[])=>poly.flatMap((a,i)=>{const b=poly[(i+1)%poly.length];return [0,.25,.5,.75].map((t):Pt=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);});
  const inPlot=(poly:readonly Pt[],what:string)=>{for(const q of poly)assert.ok(holds(near(s.plot,.002),q),`${at}: ${what} leaves the plot at ${q}`);};
  // Paving and grass only on open ground.
  for(const t of layPaving(p)){
    const x=(t.x0+t.x1+t.X0+t.X1)/4,y=(t.y+t.Y)/2;
    if(t.Y-t.y>.02&&t.X0-t.x0+t.X1-t.x1>.04)assert.ok(!solid([x,y])&&!s.pits.some(q=>inside(q.poly,x,y)),`${at}: paving inside the house at ${x}, ${y}`);
  }
  for(const q of [...p.paving,...p.stones])inPlot(q.shape,q.kind);
  if(pool)for(const q of p.stones)assert.ok(!overlaps(q.shape,corners(near(pool.water,-.02))),`${at}: slabs across the water at ${q.shape[0]}`);
  for(const l of p.lawns){
    inPlot(l.shape,'a lawn');
    for(const q of l.shape)assert.ok(!p.holes.some(b=>inside(b,...q)&&toOutline(b,q)>.11),`${at}: grass in the house at ${q}`);
    if(pool)for(const q of l.shape)assert.ok(!holds(near(pool.water,-.01),q),`${at}: grass on the water at ${q}`);
  }
  // What stands: not in the house, not in the water, not on each other.
  const pieces=p.fittings.map(f=>({f,poly:outlineOf(f)}));
  for(const {f,poly} of pieces){
    inPlot(poly,f.k);
    for(const q of points(outlineOf(f,-.03)))assert.ok(!solid(q),`${at}: ${f.k} in the house or a wall at ${q}`);
    if(pool)assert.ok(!overlaps(outlineOf(f,-.02),corners(pool.water)),`${at}: ${f.k} in the pool`);
    for(const g of pieces)if(g.f!==f&&!(f.k==='chair'||g.f.k==='chair'||f.k==='stool'||g.f.k==='stool'))
      assert.ok(!overlaps(outlineOf(f,-.03),outlineOf(g.f,-.03)),`${at}: ${f.k} on ${g.f.k}`);
  }
  for(const t of p.trees){
    assert.ok(holds(p.area,[t.x,t.y])&&!solid([t.x,t.y]),`${at}: a tree in a wall`);
    assert.ok(!pieces.some(q=>inside(q.poly,t.x,t.y))&&!(pool&&holds(pool.outer,[t.x,t.y])),`${at}: a tree in the way`);
  }
  if(pool){
    inPlot(corners(pool.outer),'the pool');
    for(const q of points(corners(near(pool.outer,-.01))))assert.ok(!solid(q),`${at}: the pool cuts into the house at ${q}`);
    for(const {r} of pool.steps)assert.ok(r.x>=pool.water.x-1e-6&&r.X<=pool.water.X+1e-6&&r.y>=pool.water.y-1e-6&&r.Y<=pool.water.Y+1e-6&&r.X>r.x&&r.Y>r.y,`${at}: steps beside the pool`);
  }
  // One can open every door and step out.
  for(const d of s.doors)if(d.pass){
    const [u,v]=d.out,ahead=[.15,.45,.8].flatMap(q=>[-.35,0,.35].map((k):Pt=>[d.at[0]+u*q+v*k*d.w,d.at[1]+v*q-u*k*d.w]));
    for(const q of ahead){
      assert.ok(!pieces.some(k=>inside(k.poly,...q)),`${at}: something stands before a door`);
      assert.ok(!(pool&&holds(pool.water,q)),`${at}: water before a door`);
      assert.ok(!p.trees.some(t=>Math.hypot(t.x-q[0],t.y-q[1])<.16),`${at}: a tree before a door`);
    }
  }
  // Whoever could cross the bare plot from the street to a door still can.
  const {full,bare}=free(p),street:Pt=p.ways[0]&&s.welcome?p.ways[0].line.at(-1)!:[(s.plot.x+s.plot.X)/2,s.plot.y];
  if(p.ways.length&&s.welcome){
    const before=reached(p.F,bare,[street[0],street[1]+.3],.27),now=reached(p.F,full,[street[0],street[1]+.3],.22);
    for(const d of s.doors)if(d.pass){
      const q:Pt=[d.at[0]+d.out[0]*.45,d.at[1]+d.out[1]*.45];
      if(before(q))assert.ok(now(q),`${at}: no way to the ${d.kind} at ${d.at.map(c=>c.toFixed(1))}`);
    }
  }
  return p;
}
