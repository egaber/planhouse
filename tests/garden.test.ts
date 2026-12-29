import assert from 'node:assert/strict';
import test from 'node:test';
import { corners,inside,rect } from '../src/house/geometry';
import type { Pt } from '../src/house/model';
import { inTrap,totalArea } from '../src/house/regions';
import { gardenPlan } from '../src/garden/compose';
import { overlaps } from '../src/garden/cars';
import { Field,simplify } from '../src/garden/field';
import { layouts } from '../src/garden/layouts';
import { boundaries,framePhoto } from '../src/garden/photos';
import { boundaryStop,gardenStops } from '../src/garden/stops';
import { GroundMap,layPaving } from '../src/kit/yardPlans';
import { checkGarden,holds,near } from './gardenCheck';
import { angled,anyHouse,cellar,rowHouse,smallFlat } from './plots';

const ids=layouts.map(l=>l.id);

test('gardens of many houses keep out of the house, off each other and inside the plot',()=>{
  for(let i=0;i<90;i++)checkGarden(anyHouse(i),ids[i%ids.length],`house ${i}`);
});
test('every layout suits a row house, a small flat, an angled house and one with a cellar',()=>{
  for(const [name,h] of [['row house',rowHouse()],['flat',smallFlat()],['angled house',angled()],['cellar',cellar()]] as const)for(const id of ids)checkGarden(h,id,name);
});
test('the path leads from the street to the front door, wherever that is',()=>{
  for(const [h,x] of [[rowHouse(),4.1],[angled(),-1],[cellar(),5.05]] as const){
    const {ways:[path],survey:{plot,welcome},gates}=gardenPlan(h);
    assert.ok(path&&welcome);
    assert.ok(Math.hypot(path.line[0][0]-welcome.at[0],path.line[0][1]-welcome.at[1])<.9);
    assert.equal(path.line.at(-1)![1],plot.y);
    assert.ok(Math.abs(path.line.at(-1)![0]-x)<1.2,`the path ends at ${path.line.at(-1)}`);
    assert.ok(gates.some(g=>path.line.at(-1)![0]>g.x&&path.line.at(-1)![0]<g.X));
  }
});
test('light wells and outside stairs stay open to the sky, with a rail or a grating',()=>{
  const p=gardenPlan(cellar()),{pits}=p.survey;
  assert.equal(pits.length,2);
  const [grate,stairs]=[pits.find(q=>q.grate)!,pits.find(q=>!q.grate)!];
  // The one before the garden door is walked on; the stairs beside the house are guarded, but not where they arrive.
  assert.ok(inside(grate.poly,7.6,9.6)&&!grate.guards.length);
  assert.ok(inside(stairs.poly,11.9,4));
  const length=stairs.guards.reduce((s,[a,b])=>s+Math.hypot(b[0]-a[0],b[1]-a[1]),0);
  assert.ok(length>5&&length<7,`${length} m of rail`);
  for(const [x,y] of [[7.6,9.6],[11.9,4]] as Pt[])assert.ok(!layPaving(p).some(t=>inTrap(t,x,y))&&!new GroundMap(p).at(x,y));
});
test('a pool that does not fit is left out, and a small one keeps its steps',()=>{
  for(const id of ids){
    const p=gardenPlan(smallFlat(),id);
    assert.equal(p.pool,undefined);assert.equal(p.dry,id!=='lawn');
  }
  const row=gardenPlan(rowHouse(),'compact');
  assert.ok(row.pool&&row.pool.steps.length>=4);
  assert.equal(gardenPlan(angled(),'lawn').pool,undefined);
});
test('there are places for two cars where there is room, and at most four',()=>{
  const roomy=gardenPlan(angled()),tight=gardenPlan(smallFlat());
  assert.ok(roomy.bays.length>=2&&roomy.bays.length<=4);
  assert.equal(tight.bays.length,0);
  for(const b of roomy.bays){
    const q=corners(rect(b.x-b.w/2,b.y-b.l/2,b.x+b.w/2,b.y+b.l/2));
    assert.ok(q.every(c=>holds(near(roomy.survey.plot,.01),c))&&!roomy.survey.built.some(p=>overlaps(q,p)));
  }
});
test('the same plot always gets the same garden, and only once',()=>{
  const h=angled(),a=gardenPlan(h);
  assert.equal(gardenPlan({...h,design:{rail:'white'}}),a);
  const again=angled(),b=gardenPlan(again);
  assert.deepEqual([b.fittings,b.trees,b.paving,b.lawns],[a.fittings,a.trees,a.paving,a.lawns]);
  // A car in its bay changes nothing. Another place needs paving of its own.
  const bay=a.bays[0],at=(x:number,y:number)=>gardenPlan({...h,site:{...h.site,cars:[{id:'c',model:'i20',x,y,a:0}]}});
  assert.equal(at(bay.x+.1,bay.y),at(bay.x,bay.y-.1));
  assert.notEqual(at(3,-3).paving.length,a.paving.length);
});
test('viewpoints stand on open ground, outside the water, and only where they show something',()=>{
  for(let i=0;i<60;i++){
    const h=i<4?[rowHouse(),smallFlat(),angled(),cellar()][i]:anyHouse(i),p=gardenPlan(h,ids[i%ids.length]),{built,plot}=p.survey,stops=gardenStops(p,0),has=(id:string)=>stops.some(s=>s.id===id);
    assert.equal(new Set(stops.map(s=>s.id)).size,stops.length);
    if(!p.pool)assert.ok(!has('garden-pool'));
    if(!p.bays.length)assert.ok(!has('parking-near')&&!has('parking-above'));
    for(const s of [...stops,...boundaries.flatMap(b=>boundaryStop(p,0,b,'Side')??[])])if(s.kind==='outside'){
      assert.ok(!built.some(b=>inside(b,...s.pos))&&!(p.pool&&holds(p.pool.water,s.pos)),`house ${i}: ${s.id} in the house or the water at ${s.pos}`);
      assert.ok(holds(plot,s.pos)||s.id==='front-street'||s.id==='parking-near',`house ${i}: ${s.id} off the plot`);
      assert.ok(Math.hypot(s.look[0]-s.pos[0],s.look[1]-s.pos[1])>.2,`house ${i}: ${s.id} looks at itself`);
    }
  }
});
test('a photograph of any shape fills its side without being stretched',()=>{
  for(const length of [4,12,27.6,60])for(const aspect of [.6,1.5,2.8,6]){
    const {height,x,y,w,h}=framePhoto(length,aspect);
    assert.ok(height>=2.6&&height<=6.4&&x>=0&&y>=0&&x+w<=1.0001&&y+h<=1.0001);
    assert.ok(Math.abs(length/height-aspect*w/h)<1e-6);
  }
});
test('the ground map agrees with the plan',()=>{
  const p=gardenPlan(angled()),map=new GroundMap(p),{water:wet,coping,...dry}=map.areas();
  const {water}=p.pool!;
  assert.equal(map.at((water.x+water.X)/2,(water.y+water.Y)/2),'water');
  assert.ok(Math.abs(wet-(water.X-water.x)*(water.Y-water.y))<.8&&coping>2);
  const open=(p.area.X-p.area.x)*(p.area.Y-p.area.y)-(7*9+14*6);
  assert.ok(Math.abs(Object.values(dry).reduce((s,v)=>s+v,0)+wet+coping-open)<9);
  assert.ok(Math.abs(dry.tile+dry.drive+dry.flag+dry.deck-totalArea(layPaving(p)))<1.5);
  assert.equal(map.at(-500,0),undefined);
});
test('distances and outlines on the sheet are right',()=>{
  const F=new Field(rect(0,0,6,4),.1),m=F.mask();
  F.fill(m,corners(rect(2,1,3,2)));
  assert.equal(m.reduce((s,v)=>s+v,0),100);
  const d=F.distance(m);
  assert.ok(Math.abs(d[F.at(.05,1.5)]-2)<.06&&Math.abs(d[F.at(5.95,3.95)]-Math.hypot(3,2))<.1);
  assert.ok(F.distance(m,true)[F.at(.15,3)]<.25);
  assert.equal(F.count(F.sums(m),rect(1.5,.5,2.5,1.5)),25);
  assert.equal(F.count(F.sums(m),rect(-1,0,1,1)),Infinity);
  const [loop]=F.contour(Float32Array.from(m,v=>v?.05:-.05)),line=simplify(loop,.04);
  const xs=line.map(p=>p[0]);
  assert.ok(Math.abs(Math.min(...xs)-2)<.06&&Math.abs(Math.max(...xs)-3)<.06&&line.length<14);
});
