import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultRoof,type House,type Pt,type Roof,type Room } from '../src/house/model';
import { areaOf,boundsOf,dist,inside,offsetPolygon } from '../src/house/geometry';
import { inTrap,totalArea } from '../src/house/regions';
import { plainOutline,roofPart,roofPlan,roofTop,type RoofPart } from '../src/house/roof';
import { refreshRooms } from '../src/house/rooms';
import { dice,floorOf,footprint,houseOf,pick,randomHouse,shapes,shell,span,turned,union } from './entryHouses';

const near=(a:number,b:number,eps=1e-6,what='')=>assert.ok(Math.abs(a-b)<eps,`${what} ${a} is not ${b}`);
const box=(x:number,y:number,X:number,Y:number):Pt[]=>[[x,y],[X,y],[X,Y],[x,Y]];
const roof=(more:Partial<Roof>={}):Roof=>({...defaultRoof,kind:'gable',...more});
const make=(rings:Pt[][],more:Partial<Roof>={})=>roofPart(rings,roof(more)).part;
const kinds=(p:RoofPart)=>p.creases.map(c=>c.kind).sort();
const count=(p:RoofPart,kind:string)=>p.creases.filter(c=>c.kind===kind).length;
/** Any point of an area, thrown at random. */
function somewhere(r:()=>number,ring:readonly Pt[]):Pt{
  const b=boundsOf(ring);
  for(;;){const p:Pt=[b.x+(b.X-b.x)*r(),b.y+(b.Y-b.y)*r()];if(inside(ring,...p))return p;}
}

test('a gable roof over a rectangle has one ridge along its length, or across it when asked',()=>{
  const p=make([box(0,0,10,6)]),r=p.creases.find(c=>c.kind==='ridge')!;
  assert.deepEqual(p.sides.map(s=>s.gable),[false,true,false,true]);
  assert.deepEqual(kinds(p),['ridge','verge','verge','verge','verge']);
  near(p.over(5,3).h,3);near(p.over(.1,3).h,3);near(r.a[1],3);
  near(Math.abs(r.a[0]-r.b[0]),10+2*defaultRoof.eaves);
  const y=make([box(0,0,10,6)],{ridge:'y'});
  assert.deepEqual(y.sides.map(s=>s.gable),[true,false,true,false]);
  near(y.over(5,.2).h,5);
});
test('a hip roof slopes on every side',()=>{
  const p=make([box(0,0,10,6)],{kind:'hip'});
  assert.deepEqual(kinds(p),['hip','hip','hip','hip','ridge']);
  near(p.over(.5,3).h,.5);near(p.over(5,3).h,3);
  const square=make([box(0,0,6,6)],{kind:'hip'});
  assert.equal(count(square,'hip'),4);near(square.over(3,3).h,3);
});
test('wings meet in a valley and a hip, and end in gables',()=>{
  const l=make([union([box(0,0,10,5),box(0,0,4,9)])]);
  assert.equal(l.sides.filter(s=>s.gable).length,2);
  // The lower ridge reaches the higher one over a second, short hip.
  assert.equal(count(l,'valley'),1);assert.equal(count(l,'hip'),2);
  assert.deepEqual(kinds(make([union([box(0,0,10,4),box(0,0,4,9)])])).filter(k=>k!=='verge'),['hip','ridge','ridge','valley']);
  // Each wing is as high as half its width.
  near(l.over(8,2.5).h,2.5);near(l.over(2,8).h,2);near(l.over(9.99,2.5).h,2.5);
  const t=make([union([box(0,6,12,10),box(4,0,8,8)])]);
  assert.equal(t.sides.filter(s=>s.gable).length,3);assert.equal(count(t,'valley'),2);
  const u=make([union([box(0,0,11,4),box(0,0,4,9),box(7,0,11,9)])]);
  assert.equal(u.sides.filter(s=>s.gable).length,2);assert.equal(count(u,'valley'),2);assert.equal(count(u,'hip'),2);
  assert.ok(u.sides.filter(s=>s.gable).every(s=>s.a[1]===9));
});
test('a courtyard stays open, with eaves all around it',()=>{
  const p=make([box(0,0,14,12),[[5,4],[5,8],[9,8],[9,4]]],{kind:'hip'});
  near(p.over(2.5,6).h,2.5);near(p.over(4.9,6).h,.1);
  assert.equal(count(p,'valley'),4);
  assert.ok(!p.slopes.some(s=>s.loops.some(l=>inside(l,7,6))));
});
test('small steps, niches and cut corners of the walls do not show in the roof',()=>{
  assert.equal(plainOutline(union([box(0,0,10,6),box(2,-.3,5,1)])).length,4);
  assert.equal(plainOutline([[0,0],[4,0],[4,.5],[4.4,.5],[4.4,0],[10,0],[10,6],[0,6]]).length,4);
  assert.equal(plainOutline([[0,0],[10,0],[10,5.7],[9.7,6],[0,6]]).length,4);
  // A real wing stays.
  assert.equal(plainOutline(union([box(0,0,10,6),box(2,-1.5,6,1)])).length,8);
  for(let k=0;k<200;k++){
    const ring=footprint(dice(k)),plain=plainOutline(ring);
    assert.ok(areaOf(plain)>areaOf(ring)-1e-6,`outline ${k} lost ${areaOf(ring)-areaOf(plain)}`);
  }
});
test('over any outline the roof is whole, sheds the rain and rests on its walls',()=>{
  for(let k=0;k<160;k++){
    const r=dice(k+1),shape=shapes[k%shapes.length],kind=pick(r,['gable','hip'] as const),ridge=pick(r,['auto','x','y'] as const),ring=turned(footprint(r,shape),k%3?0:span(r,0,90,1)),name=`${shape} ${k} ${kind}`;
    const {part:p,eaves}=roofPart([ring],roof({kind,ridge,eaves:span(r,0,.8)})),edge=offsetPolygon(ring,eaves),longest=Math.max(...p.sides.map(s=>s.l))+3;
    // Nothing is left out and nothing lies twice.
    near(p.slopes.reduce((s,q)=>s+totalArea(q.bands),0),areaOf(edge),areaOf(edge)*2e-3,name);
    for(const s of p.sides)for(const t of [.1,.3,.6,.9]){
      const [x,y]=[s.a[0]+s.u[0]*s.l*t+s.n[0]*1e-4,s.a[1]+s.u[1]*s.l*t+s.n[1]*1e-4],{h}=p.over(x,y);
      if(s.gable)assert.ok(h>0&&h<s.l*.8,`${name}: gable ${h} high`);else near(h,0,2e-3,`${name}: eave`);
    }
    for(let i=0;i<40;i++){
      const [x,y]=somewhere(r,ring),o=p.over(x,y),a=r()*7,q=p.over(x+.01*Math.cos(a),y+.01*Math.sin(a));
      assert.ok(o.h>0&&Number.isFinite(o.h)&&o.h<longest/2+.01,`${name}: ${o.h} high at ${x},${y}`);
      assert.ok(Math.abs(o.h-q.h)<.0102,`${name}: the roof breaks off at ${x},${y}`);
      // A drop of rain rolls down until it leaves the house.
      let [u,v]=[x,y],h=o.h;
      for(let n=0;n<4000&&inside(ring,u,v);n++){
        const s=p.sides[p.over(u,v).side],next=p.over(u-s.n[0]*.02,v-s.n[1]*.02);
        if(next.h>h-1e-6){const b=p.sides[next.side];u-=(s.n[0]+b.n[0])*.01;v-=(s.n[1]+b.n[1])*.01;}else{u-=s.n[0]*.02;v-=s.n[1]*.02;}
        h=p.over(u,v).h;
      }
      assert.ok(!inside(ring,u,v),`${name}: rain stays at ${u.toFixed(2)},${v.toFixed(2)}`);
    }
    // The mesh of a slope agrees with the height at any point.
    for(const s of p.slopes)for(const t of s.bands){
      const x=(t.x0+t.X0+t.x1+t.X1)/4,y=(t.y+t.Y)/2,q=p.sides[s.side],w:Pt=[q.a[0]+q.u[0]*x+q.n[0]*y,q.a[1]+q.u[1]*x+q.n[1]*y];
      if(inTrap(t,x,y)&&t.Y-t.y>.01)near(p.over(...w).h,y,2e-3,`${name}: slope`);
    }
    for(const c of p.creases){
      const rise=p.over(...c.b).h-p.over(...c.a).h;
      assert.ok(dist(c.a,c.b)>.005&&(c.kind==='ridge'?Math.abs(rise)<.02:c.kind==='verge'||rise>-1e-3),`${name}: ${c.kind} falls by ${rise}`);
    }
  }
});
test('the roof of a house leaves its terraces open and stands on the top floor',()=>{
  const ring=union([box(0,0,12,6),box(0,0,7,10)]),walls=shell(ring,.3),base=floorOf(walls,{index:1,above:1});
  const terrace:Room={id:'t',name:'Terrace',use:'terrace',poly:box(7,6,12,10)},top={...base,rooms:[...base.rooms,terrace]};
  const h:House=houseOf([floorOf(shell(box(0,0,12,10)),{above:1}),top],{roof:roof({pitch:50,eaves:.4})}),plan=roofPlan(h)!;
  assert.equal(plan.parts.length,1);
  assert.ok(!plan.parts[0].slopes.some(s=>s.loops.some(l=>inside(l,9.5,8))));
  near(plan.height(6,0),top.rise-.02,1e-2);
  // The wing is 6 m wide and 10 m long, the other 7 m: the ridge lies half a width above the walls.
  near(plan.top,top.rise-.02+.5*3.5,.02);
  assert.ok(roofTop(h)>3.1+plan.top);
  assert.equal(roofPlan({...h,roof:{...h.roof,kind:'flat'}}),undefined);
  assert.equal(roofPlan(h),plan);
  const open=roofPlan({...h,roof:{...h.roof,vaulted:true}})!;
  near(open.height(6,0),top.clear,1e-2);
});
test('houses whose walls were read a little crooked get a sound roof too',()=>{
  for(let k=1;k<90;k++){
    const r=dice(k),even=randomHouse(k,k%2?pick(r,shapes):undefined),by=k%3?.004:0,shake=([x,y]:Pt):Pt=>[x+by*(r()-.5),y+by*(r()-.5)],deg=k%5?0:span(r,-1,1,.01);
    const top=even.floors[1],walls=top.walls.map(w=>({...w,a:shake(turned([w.a],deg)[0]),b:shake(turned([w.b],deg)[0])})),rooms=refreshRooms(top.rooms,walls);
    const h={...even,floors:[even.floors[0],{...top,walls,rooms}],roof:{...even.roof,ridge:pick(r,['auto','x','y'] as const)}},plan=roofPlan(h);
    assert.ok(plan,`house ${k} has no roof`);
    for(const p of plan.parts){
      const ring=p.rings[0].map(i=>p.sides[i].a),covered=p.slopes.reduce((s,q)=>s+totalArea(q.bands),0);
      near(covered/areaOf(offsetPolygon(ring,plan.eaves)),1,3e-3,`house ${k}: covered`);
      assert.ok(!ring.some((a,i)=>dist(a,ring[(i+1)%ring.length])<.3),`house ${k} has a splinter in its outline`);
    }
    for(const w of walls){
      const m:Pt=[(w.a[0]+w.b[0])/2,(w.a[1]+w.b[1])/2],z=plan.height(...m);
      assert.ok(z>plan.base-.02&&z<plan.top+.01,`house ${k}: a wall ${z} high`);
    }
  }
});
