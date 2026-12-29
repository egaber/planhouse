import assert from 'node:assert/strict';
import test from 'node:test';
import type { Flight,Pt } from '../src/house/model';
import { areaOf } from '../src/house/geometry';
import { onTread,openSides,stairOf } from '../src/house/stairs';

const flight=(path:Pt[],w=1,winders=false):Flight=>({id:'s',path,w,winders,rail:1});
const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
/** Walk up the middle and note every surface. */
function climb(f:Flight,total:number){
  const s=stairOf(f,total),heights:number[]=[];
  for(let i=1;i<f.path.length;i++){
    const [a,b]=[f.path[i-1],f.path[i]],n=Math.ceil(Math.hypot(b[0]-a[0],b[1]-a[1])/.01);
    for(let j=1;j<n;j++){
      const x=a[0]+(b[0]-a[0])*j/n,y=a[1]+(b[1]-a[1])*j/n,on=s.treads.filter(t=>onTread(t,x,y));
      assert.ok(on.length,`no tread at ${x.toFixed(2)},${y.toFixed(2)}`);
      const h=on[0].h;
      if(heights.at(-1)!==h)heights.push(h);
    }
  }
  return {s,heights};
}
test('a straight flight climbs evenly to one riser below the floor',()=>{
  const {s,heights}=climb(flight([[0,0],[4.5,0]]),3.1);
  assert.ok(s.step>.155&&s.step<.185);
  heights.forEach((h,i)=>near(h,s.step*(i+1)));
  near(heights.at(-1)!+s.step,3.1);
  assert.deepEqual(s.head[0].map(v=>Math.round(v*1e6)/1e6),[4.5,-.5]);
  // The well starts where a head would touch the slab.
  assert.ok(s.holes.length<s.treads.length&&s.holes.length>8);
});
test('landings and winders take their share of the climb',()=>{
  for(const winders of [false,true]){
    const {s,heights}=climb(flight([[0,0],[0,3],[2.8,3]],.9,winders),3);
    heights.forEach((h,i)=>near(h,s.step*(i+1)));
    near(heights.at(-1)!+s.step,3);
    assert.equal(s.treads.filter(t=>t.turn).length,winders?2:1);
    near(s.treads.filter(t=>t.turn).reduce((a,t)=>a+areaOf(t.poly),0),.81,1e-6);
  }
});
test('a switchback has one level landing and one open well',()=>{
  const {s,heights}=climb(flight([[0,0],[0,3.2],[1.1,3.2],[1.1,0]],1),3.2);
  heights.forEach((h,i)=>near(h,s.step*(i+1)));
  assert.equal(s.holes.length,1);
  near(areaOf(s.holes[0]),2.1*3.7,.02);
  assert.equal(new Set(s.treads.filter(t=>t.turn).map(t=>t.h.toFixed(4))).size,1);
});
test('a curved flight follows its arc without gaps',()=>{
  const path=Array.from({length:13},(_,i):Pt=>{const a=i*Math.PI/12;return [1.6*Math.cos(a),1.6*Math.sin(a)];});
  const {s,heights}=climb(flight(path,.9),2.9);
  heights.forEach((h,i)=>near(h,s.step*(i+1)));
  near(s.treads.reduce((a,t)=>a+areaOf(t.poly),0),Math.PI/2*(2.05**2-1.15**2),.06);
});
test('rails run only along the open edges and rise with the steps',()=>{
  const s=stairOf(flight([[0,0],[0,3],[2.8,3]],.9),3),all=openSides(s,()=>false);
  assert.equal(all.length,2);
  for(const {line} of all){
    near(line[0][2],0);near(line.at(-1)![2],3);
    line.forEach((p,i)=>assert.ok(!i||p[2]>=line[i-1][2]-1e-9));
    // No splinters between two posts.
    line.forEach((p,i)=>{if(i){const l=Math.hypot(p[0]-line[i-1][0],p[1]-line[i-1][1]);assert.ok(l<1e-6||l>.2,`run of ${l}`);}});
  }
  const half=openSides(s,x=>x<-.3);
  assert.ok(half.every(r=>r.line.every(p=>p[0]>-.5)));
});
