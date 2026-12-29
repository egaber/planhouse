import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pt } from '../src/house/model';
import { areaOf,boundsOf,corners,frameOf,heartOf,inside,offsetPolygon,rect,signedArea,solidSpans,tidy,toLocal,toWorld,wallQuad } from '../src/house/geometry';
import { cornersIn,layAreas,loops,outline,totalArea,trapAt } from '../src/house/regions';

const box=(x:number,y:number,X:number,Y:number)=>corners(rect(x,y,X,Y));
const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);

test('later areas cover earlier ones and holes stay open',()=>{
  const t=layAreas([{poly:box(0,0,10,8),tag:'oak'},{poly:box(2,2,5,5),tag:'tile'},{poly:box(4,4,6,6),tag:null}]);
  near(totalArea(t),80-4);
  assert.equal(trapAt(t,1,1)?.tag,'oak');
  assert.equal(trapAt(t,3,3)?.tag,'tile');
  assert.equal(trapAt(t,5,5),undefined);
});
test('slanted areas keep their size, also where their sides cross',()=>{
  const kite:Pt[]=[[3,0],[6,3],[3,6],[0,3]];
  near(totalArea(layAreas([{poly:kite,tag:1}])),18);
  const t=layAreas([{poly:kite,tag:1},{poly:[[0,0],[6,0],[6,6]],tag:2}]);
  near(totalArea(t),18+9,1e-3);
  assert.equal(trapAt(t,2,3)?.tag,1);
  assert.equal(trapAt(t,5,2)?.tag,2);
});
test('meshes share every corner with their neighbours',()=>{
  const t=layAreas([{poly:box(0,0,10,8),tag:'a'},{poly:box(2,2,5,5),tag:'b'},{poly:[[5,3],[9,4],[7,7]],tag:'c'}]);
  const all=t.map(q=>cornersIn(q,t));
  near(all.reduce((s,p)=>s+areaOf(p),0),80,1e-3);
  // No corner of one piece may lie inside the side of another.
  for(const p of all)for(const [x,y] of p)for(const q of all)q.forEach((a,i)=>{
    const b=q[(i+1)%q.length],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u=((x-a[0])*(b[0]-a[0])+(y-a[1])*(b[1]-a[1]))/l,v=Math.abs((x-a[0])*(b[1]-a[1])-(y-a[1])*(b[0]-a[0]))/l;
    assert.ok(!(v<1e-5&&u>1e-4&&u<l-1e-4),`corner ${x},${y} splits an edge`);
  });
});
test('the outline runs once around an L-shaped area and its courtyard',()=>{
  const t=layAreas([{poly:box(0,0,6,6),tag:1},{poly:box(6,0,10,3),tag:1},{poly:box(2,2,4,4),tag:null}]);
  const edges=outline(t),length=edges.reduce((s,e)=>s+Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1]),0);
  near(length,6+6+3+4+3+10+8,1e-6);
  assert.equal(edges.length,6+4);
  for(const {a,b,out} of edges){
    const x=(a[0]+b[0])/2,y=(a[1]+b[1])/2;
    assert.ok(trapAt(t,x-out[0]*.01,y-out[1]*.01));
    assert.ok(!trapAt(t,x+out[0]*.01,y+out[1]*.01));
  }
  const rings=loops(edges);
  assert.equal(rings.length,2);
  assert.deepEqual(rings.map(r=>Math.round(signedArea(r))).sort((a,b)=>a-b),[-4,48]);
});
test('a wall frame measures along the wall from the foot of the origin',()=>{
  for(const w of [{a:[2,3],b:[9,3]},{a:[4,1],b:[4,-6]},{a:[1,1],b:[5,4]}] as {a:Pt;b:Pt}[]){
    const f=frameOf(w),[u,v]=toLocal(f,...w.a),[x,y]=toWorld(f,f.hi,0);
    near(u,f.lo);near(v,0);near(x,w.b[0]);near(y,w.b[1]);
    const [p,q]=toLocal(f,...toWorld(f,1.7,.4));
    near(p,1.7);near(q,.4);
  }
  // Collinear walls agree on the measure, so courses of stone continue.
  near(toLocal(frameOf({a:[0,2],b:[3,2]}),7,2)[0],toLocal(frameOf({a:[5,2],b:[9,2]}),7,2)[0]);
});
test('rooms grow to the middle of their walls and keep their shape',()=>{
  const l:Pt[]=[[0,0],[6,0],[6,3],[3,3],[3,5],[0,5]];
  const out=offsetPolygon(l,.1);
  assert.deepEqual(boundsOf(out),{x:-.1,y:-.1,X:6.1,Y:5.1});
  near(areaOf(out),areaOf(l)+.1*22+4*.01*(5-1)/4,1e-9);
  const uneven=offsetPolygon(box(0,0,4,4),e=>e===1?.3:.1);
  near(boundsOf(uneven).X,4.3);
  assert.equal(tidy([[0,0],[2,0],[4,0],[4,4],[4,4],[0,4]]).length,4);
});
test('a label finds the open part of an L-shaped room',()=>{
  const l:Pt[]=[[0,0],[8,0],[8,2],[2,2],[2,9],[0,9]],h=heartOf(l);
  assert.ok(inside(l,...h.at));
  assert.ok(h.room>.9);
});
test('solid parts of a wall skip its openings in order',()=>{
  const w={id:'w',a:[0,0] as Pt,b:[10,0] as Pt,t:.2,kind:'wall' as const,openings:[{id:'2',kind:'window' as const,at:6,w:2,h:1,sill:1},{id:'1',kind:'door' as const,at:0,w:1,h:2.1,sill:0}]};
  assert.deepEqual(solidSpans(w),[[1,6],[8,10]]);
  near(areaOf(wallQuad(w)),2);
});
