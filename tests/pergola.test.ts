import assert from 'node:assert/strict';
import test from 'node:test';
import { inside,toOutline } from '../src/house/geometry';
import type { House,PergolaChoice,Pt } from '../src/house/model';
import { gardenPlan } from '../src/garden/compose';
import { layouts } from '../src/garden/layouts';
import { leanOf,onSheet,pergolaOn } from '../src/garden/lean';
import { outlineOf } from '../src/garden/sheet';
import { surveyOf } from '../src/garden/survey';
import { defaultPergola,pergolaLayout,pergolaOf,pergolaRanges } from '../src/kit/pergolaDesign';
import { checkGarden,holds,near } from './gardenCheck';
import { angled,anyHouse,cellar,floorOf,houseOf,opening,ring,rowHouse,smallFlat } from './plots';

const shaded=(h:House,p:Partial<PergolaChoice>={}):House=>({...h,design:{...h.design,pergola:{on:true,...p}}});
const glass=(at:number,w:number)=>opening('sliding',at,w,{h:2.4});
/** The ground under a pergola, on the sheet. */
function under(h:House,n=9){
  const lean=leanOf(h)!,{bounds:r}=pergolaLayout(pergolaOf(h.design.pergola,lean.at),lean.at),out:Pt[]=[];
  for(let i=0;i<=n;i++)for(let j=0;j<=n;j++)out.push(onSheet(lean,r.x+.02+(r.X-r.x-.04)*i/n,.04+(r.Y-.06)*j/n));
  return out;
}

test('a pergola leans on the wall with the most glass towards the garden',()=>{
  for(const [name,h,x,y,width] of [['row house',rowHouse(),.1,10.625,5.2],['angled house',angled(),0,15.125,14],['cellar',cellar(),0,9.125,11]] as const){
    const lean=leanOf(h);
    assert.ok(lean,name);
    assert.deepEqual([lean.x,lean.y,lean.deg].map(v=>+v.toFixed(3)),[x,y,0],name);
    assert.ok(Math.abs(lean.at.width-width)<.3&&lean.at.depth>4,name);
  }
});
test('it stands on open ground around any house, and nothing stands where its feet are',()=>{
  let some=0,none=0;
  for(let i=0;i<70;i++){
    const h=shaded(anyHouse(i),{align:(['west','center','east'] as const)[i%3],width:[800,1400,300][i%3]}),id=layouts[i%layouts.length].id,lean=leanOf(h);
    if(!lean){none++;assert.equal(pergolaOn(h),undefined);continue;}
    some++;
    const {built,plot,fences}=surveyOf(h),p=checkGarden(h,id,`house ${i} with a pergola`),{feet,roof}=pergolaOn(h)!;
    for(const q of under(h))assert.ok(holds(plot,q)&&!built.some(b=>inside(b,...q))&&!fences.some(b=>inside(b,...q))&&!p.walls.some(w=>holds(w.r,q)),`house ${i}: the pergola meets something at ${q}`);
    assert.ok(feet.length>=2);
    for(const t of p.trees)assert.ok(!inside(roof,t.x,t.y)&&toOutline(roof,[t.x,t.y])>.7,`house ${i}: a tree grows through the roof`);
    for(const q of feet){
      assert.ok(!(p.pool&&holds(near(p.pool.water,.05),q)),`house ${i}: a foot in the water`);
      assert.ok(!p.fittings.some(f=>inside(outlineOf(f),...q)),`house ${i}: furniture on a foot`);
      assert.ok(!p.trees.some(t=>Math.hypot(t.x-q[0],t.y-q[1])<.2),`house ${i}: a tree on a foot`);
    }
  }
  assert.ok(some>45&&none>0,`${some} with, ${none} without`);
});
test('it follows a garden beside or before the house',()=>{
  const plan:Pt[]=[[0,0],[12,0],[12,8],[0,8]],site={front:6,rear:0,left:0,right:0};
  const right=leanOf(houseOf([floorOf(0,0,0,ring(plan,{0:[opening('entrance',5,1)],1:[glass(2,4)]}))],0,{...site,right:9}))!;
  assert.equal(right.deg,-90);
  assert.deepEqual(onSheet(right,0,2).map(v=>+v.toFixed(1)),[14.1,7.9]);
  const left=leanOf(houseOf([floorOf(0,0,0,ring(plan,{0:[opening('entrance',5,1)],3:[glass(2,4)]}))],0,{...site,left:9}))!;
  assert.equal(left.deg,90);
  assert.deepEqual(onSheet(left,1,2).map(v=>+v.toFixed(1)),[-2.1,1]);
});
test('between two wings it takes the width between them, and over a terrace it starts at the wall behind it',()=>{
  const court:Pt[]=[[0,0],[14,0],[14,10],[10,10],[10,6],[4,6],[4,10],[0,10]],site={front:5,rear:6,left:2,right:2};
  const nook=houseOf([floorOf(0,0,0,ring(court,{0:[opening('entrance',6,1)],4:[glass(1,4)]}))],0,site),lean=leanOf(nook)!;
  assert.ok(Math.abs(lean.y-6.125)<.01&&Math.abs(lean.at.width-5.75)<.1&&Math.abs(lean.x-4.125)<.1,JSON.stringify(lean));
  for(const q of under(shaded(nook,{width:1400,depth:500})))assert.ok(!surveyOf(nook).built.some(b=>inside(b,...q)));
  // The same nook as an outdoor room of the house.
  const base=nook.floors[0],porch:House={...nook,floors:[{...base,rooms:[...base.rooms,{id:'t',name:'Terrace',use:'terrace',poly:[[4.125,6.125],[9.875,6.125],[9.875,10],[4.125,10]]}]}]},same=leanOf(porch)!;
  assert.deepEqual([same.x,same.y,same.at.width].map(v=>+v.toFixed(2)),[lean.x,lean.y,lean.at.width].map(v=>+v.toFixed(2)));
  checkGarden(shaded(porch),'plan','a covered terrace');
});
test('without a straight wall towards open ground there is none',()=>{
  assert.equal(leanOf(smallFlat()),undefined);
  assert.equal(leanOf(houseOf([floorOf(0,0,0,ring([[0,0],[9,0],[9,7],[0,7]],{0:[opening('entrance',4,1)]}))],0,{front:0,rear:0,left:0,right:0})),undefined);
  assert.equal(leanOf(houseOf([],0,{})),undefined);
});
test('sizes stay within what the wall and the garden allow, and what is hidden keeps its settings',()=>{
  const lean=leanOf(rowHouse())!,wide=pergolaOf({on:true,width:1400,depth:500},lean.at);
  assert.equal(wide.width,Math.floor(lean.at.width*100));assert.ok(wide.depth<=lean.at.depth*100);
  assert.deepEqual(pergolaOf(undefined,{width:20,depth:9}),defaultPergola);
  for(const align of ['west','center','east'] as const){
    const at={width:12,depth:5},{bounds:r,posts,clear}=pergolaLayout(pergolaOf({align,width:600},at),at);
    assert.equal(r.x,{west:0,center:3,east:6}[align]);
    assert.ok(posts.every(q=>q.x>=r.x&&q.X<=r.X&&q.Y<=r.Y)&&clear>2.2);
  }
  // An open bay in the middle, however wide it is.
  for(const width of [240,460,600,960,1400]){
    const at={width:14,depth:5},{posts,bounds}=pergolaLayout(pergolaOf({width},at),at);
    assert.ok(posts.length>=2&&posts.length<=5&&(bounds.X-bounds.x)/(posts.length-1)<4.7);
  }
  assert.ok(pergolaRanges.width[0]<pergolaRanges.width[1]);
  const h=shaded(rowHouse(),{on:false,type:'fabric'});
  assert.equal(pergolaOn(h),undefined);assert.equal(gardenPlan(h),gardenPlan({...h,design:{}}));
});
test('it stays below a balcony, and is left out where that is too low',()=>{
  const plan:Pt[]=[[0,0],[10,0],[10,8],[0,8]],wide:Pt[]=[[0,0],[10,0],[10,9.8],[0,9.8]],make=(rise:number,top:readonly Pt[])=>houseOf([
    {...floorOf(0,0,1,ring(plan,{0:[opening('entrance',4,1)],2:[glass(1,4)]})),rise,clear:rise-.3},floorOf(1,0,1,ring(top))],0,{front:5,rear:11,left:3,right:3});
  assert.equal(leanOf(make(3.1,plan))!.at.under,undefined);
  const low=leanOf(make(3.1,wide))!.at,{height,clear}=pergolaLayout(pergolaOf({on:true},low),low);
  assert.equal(low.under,2.9);assert.ok(height<=2.9&&clear>2.6);
  assert.equal(leanOf(make(2.5,wide)),undefined);
});
test('only its place on the ground matters to the garden',()=>{
  const h=shaded(angled()),plan=gardenPlan(h);
  assert.equal(gardenPlan(shaded(angled(),{})).fittings.length,plan.fittings.length);
  assert.equal(gardenPlan({...h,design:{pergola:{on:true,type:'fabric',roofColor:'white',height:280,extension:40}}}),plan);
  assert.notEqual(gardenPlan({...h,design:{pergola:{on:true,width:500}}}),plan);
});
