import assert from 'node:assert/strict';
import test from 'node:test';
import type { CarSpot,House } from '../src/house/model';
import { bayRect } from '../src/garden/arrive';
import { baysOf,carFits,carModels,carOf,clearances,doorRoom,freeBay,moveCar,overlaps,settle,tidyCars } from '../src/garden/cars';
import { gardenPlan } from '../src/garden/compose';
import { outlineOf } from '../src/garden/sheet';
import { cars as catalogue } from '../src/plan/catalog';
import { holds,near } from './gardenCheck';
import { angled,anyHouse,cellar,random,smallFlat } from './plots';

const spot=(id:string,x:number,y:number,a=0,model='tesla'):CarSpot=>({id,model,x,y,a}),withCars=(h:House,...cars:CarSpot[]):House=>({...h,site:{...h.site,cars}});
const outline=(c:CarSpot)=>outlineOf({...c,w:carOf(c.model).w,d:carOf(c.model).d});

test('cars have their real sizes, the same as in the plan editor',()=>{
  assert.deepEqual(carModels.map(c=>[c.id,c.w,c.d]),catalogue.map(c=>[c.id,c.w,c.d]));
  for(const c of carModels)assert.ok(c.d>3.4&&c.d<5.2&&c.w>1.55&&c.w<2&&c.h>1.4&&c.h<1.75&&c.axles>c.d*.55&&c.axles<c.d*.68,c.name);
  // A plan from elsewhere may name a car that is not on the list.
  assert.ok(carOf('some-car').w>1.5);
});
test('places lie on the plot, side by side, with room for the longest car',()=>{
  const longest=[...carModels].sort((a,b)=>b.d-a.d)[0];
  let several=0;
  for(let i=0;i<60;i++){
    const h=withCars(anyHouse(i)),bays=baysOf(h),{plot}=gardenPlan(h).survey;
    assert.ok(bays.length<=4);
    if(bays.length>2)several++;
    bays.forEach((b,k)=>{
      const r=bayRect(b);
      assert.ok(holds(near(plot,.01),[r.x,r.y])&&holds(near(plot,.01),[r.X,r.Y]),`house ${i}: a place leaves the plot`);
      assert.ok(carFits(h,spot('c',b.x,b.y,b.a,longest.id)),`house ${i}: ${longest.name} does not fit into place ${k}`);
      for(const q of bays.slice(k+1).map(bayRect))assert.ok(r.X<=q.x+.01||q.X<=r.x+.01||r.Y<=q.y+.01||q.Y<=r.y+.01,`house ${i}: places overlap`);
    });
  }
  assert.ok(several>4);
});
test('cars fill the free places one after the other',()=>{
  let h=withCars(angled());
  const n=baysOf(h).length;
  for(let i=0;i<n;i++){
    const b=freeBay(h);
    assert.ok(b);
    h=withCars(h,...h.site.cars,settle(h,spot(`c${i}`,b.x,b.y,b.a),.4)!);
  }
  assert.equal(freeBay(h),undefined);
  assert.ok(h.site.cars.every(c=>carFits(h,c)));
  assert.equal(freeBay(withCars(h,...h.site.cars.slice(1)))?.x,baysOf(h)[0].x);
});
test('a dragged car stops at walls and cars, and slides along them',()=>{
  const h=withCars(angled(),spot('a',2,-2.7),spot('b',5,-2.7,0,'i20'));
  assert.ok(h.site.cars.every(c=>carFits(h,c)));
  // Not through the car beside it, but as far as one can go back and forth.
  const pushed=moveCar(h,'a',5,-2.9).site.cars[0];
  assert.deepEqual([pushed.x,pushed.y],[2,-2.9]);
  assert.equal(moveCar(h,'a',5,-2.7),h);
  assert.equal(moveCar(h,'nobody',0,0),h);
  // Wherever one drags them, cars that stand well never end up inside something.
  for(const make of [angled,cellar]){
    const r=random(5);
    let now=withCars(make(),spot('a',2,-3),spot('b',6.5,-3,90,'picanto')),moves=0;
    const {plot}=gardenPlan(now).survey;
    for(let i=0;i<160;i++){
      assert.ok(now.site.cars.every(c=>carFits(now,c)),`${make.name}: a car was pushed into something`);
      const next=moveCar(now,r()<.5?'a':'b',plot.x-1+r()*(plot.X-plot.x+2),plot.y-1+r()*(plot.Y-plot.y+2));
      if(next!==now)moves++;
      now=next;
    }
    assert.ok(moves>40);
  }
  // One that is stuck may go anywhere, or it could never get out.
  const stuck=withCars(angled(),spot('a',3,4)),out=moveCar(stuck,'a',2,-3);
  assert.ok(!carFits(stuck,stuck.site.cars[0])&&carFits(out,out.site.cars[0]));
});
test('free space is measured to walls, to the street and to other cars',()=>{
  const h=withCars(angled(),spot('a',2,-3,0),spot('b',4.7,-3,0,'i20')),[a,b]=h.site.cars,{plot}=gardenPlan(h).survey;
  const gaps=clearances(h,a),between=4.7-2-(carOf('tesla').w+carOf('i20').w)/2;
  assert.equal(gaps.right.to,'car');assert.ok(Math.abs(gaps.right.gap-between)<.002);
  assert.equal(gaps.back.to,'street');assert.ok(Math.abs(gaps.back.gap-(-3-carOf('tesla').d/2-plot.y))<.002);
  assert.equal(gaps.front.to,'wall');assert.ok(Math.abs(gaps.front.gap-(-.125+3-carOf('tesla').d/2))<.03);
  assert.ok(Math.abs(clearances(h,b).left.gap-between)<.002);
  // Turned around, left becomes right.
  assert.ok(Math.abs(clearances(withCars(h,{...a,a:180},b),{...a,a:180}).left.gap-between)<.002);
  assert.deepEqual([.8,.7,.6,.5,.4].map(doorRoom),['easy','easy','tight','tight','blocked']);
});
test('a car that is turned or exchanged moves aside a little, or not at all',()=>{
  const h=withCars(angled(),spot('a',2,-2.75)),turned=settle(h,{...h.site.cars[0],a:20},1.2);
  assert.ok(turned&&carFits(withCars(h,turned),turned)&&Math.hypot(turned.x-2,turned.y+2.75)<1.21);
  assert.equal(settle(withCars(smallFlat()),spot('a',4,3),.6),undefined);
});
test('all cars go back into the middle of their places, each facing as it did',()=>{
  const h=withCars(angled()),bays=baysOf(h),mixed=withCars(h,spot('a',bays[1].x+.2,bays[1].y-.1,bays[1].a+176),spot('b',bays[0].x-.1,bays[0].y+.2,bays[0].a+5,'i20')),tidy=tidyCars(mixed);
  assert.deepEqual(tidy.site.cars.map(c=>[c.x,c.y,c.a-bays[0].a]),[[bays[1].x,bays[1].y,180],[bays[0].x,bays[0].y,0]]);
  assert.ok(tidy.site.cars.every(c=>carFits(tidy,c)));
  // More cars than places: the rest stay where they are.
  const many=withCars(h,...Array.from({length:bays.length+1},(_,i)=>spot(`c${i}`,i,-3))),kept=tidyCars(many).site.cars;
  assert.equal(kept.filter(c=>bays.some(b=>b.x===c.x&&b.y===c.y)).length,bays.length);
});
test('the garden makes room for a car outside the places, and a way to the street',()=>{
  const h=withCars(angled()),plain=gardenPlan(h),parked=gardenPlan(withCars(h,spot('a',3,-2.8)));
  const car=outline(spot('a',3,-2.8));
  assert.ok(parked.paving.filter(p=>p.kind==='drive').length>plain.paving.filter(p=>p.kind==='drive').length);
  assert.ok(parked.gates.some(g=>g.cars&&g.x<3&&g.X>3)&&!plain.gates.some(g=>g.cars&&g.x<3&&g.X>3));
  assert.ok(!parked.trees.some(t=>holds(near({x:3-1,X:3+1,y:-2.8-2.4,Y:-2.8+2.4},.1),[t.x,t.y])));
  assert.ok(!parked.fittings.some(f=>overlaps(outlineOf(f),car)));
});
