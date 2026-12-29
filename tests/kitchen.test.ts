import assert from 'node:assert/strict';
import test from 'node:test';
import { addIsland,atGap,counterGap,findIsland,gapRange,islandSpace,pullRoom,pullsOf,pullTo,putIsland,removeIsland,restoreIsland,setStools,slideIsland,slotsOf,walkway,walkways,wayHint } from '../src/arrange/island';
import { addUnit,behind,lightOf,moveUnit,partsOf,runFit,runHint,setParts,swapSides,tallUnit,unitWidth,worktops,type RunPart,type RunPlace } from '../src/arrange/run';
import { seatsAround,shownPieces } from '../src/arrange/space';
import type { House } from '../src/house/model';
import { baysOf,mostStools,settle } from '../src/kit/kitchenFit';
import { collide,reached,solids } from './arrangeChecks';
import { anyKitchen,anyLiving,dice,floorOf,houseOf,open,piece,wall } from './arrangeHouses';

const ends=(p:RunPlace):[number,number]=>[p.at-unitWidth[p.k]/2,p.at+unitWidth[p.k]/2];
/** Side by side within the run, and nothing tall before a window. */
function tidy(name:string,parts:readonly RunPlace[],w:number,light:readonly (readonly [number,number])[]){
  const row=[...parts].sort((a,b)=>a.at-b.at);
  row.forEach((p,i)=>{
    const [lo,hi]=ends(p);
    assert.ok(lo>-.006&&hi<w+.006,`${name}: ${p.k} leaves the run`);
    if(i)assert.ok(lo>ends(row[i-1])[1]-.006,`${name}: ${p.k} overlaps ${row[i-1].k}`);
    if(tallUnit(p.k))for(const [a,b] of light)assert.ok(hi<a+.02||lo>b-.02,`${name}: ${p.k} hides a window`);
  });
}
const all:readonly RunPart[]=['sink','hob','fridge','oven','pantry','coffee'];

test('units settle side by side, clear of the windows, near to where they are wanted',()=>{
  let placed=0,denied=0;
  for(let seed=1;seed<=400;seed++){
    const r=dice(seed),w=Math.round(r.of(1.2,6.5)*100)/100,parts=all.filter(()=>r.next()<.55).map(k=>({k,at:r.of(0,w)})),light=r.next()<.6?[[r.of(0,w*.6),0] as [number,number]].map(([a]):[number,number]=>[a,Math.min(w,a+r.of(.5,1.6))]):[];
    const done=settle(parts,w,light);
    if(!done){denied++;continue;}
    placed++;
    tidy(`run ${seed}`,done,w,light);
    assert.deepEqual(done.map(p=>p.k),parts.map(p=>p.k));
    // Built and drawn, the units stand exactly there.
    const fit=runFit({w,parts:done});
    for(const p of done){
      const unit=[...fit.tall,...[fit.sink,fit.hob].flatMap(u=>u?[u]:[])].find(u=>u.kind===p.k);
      assert.ok(unit&&Math.abs((unit.lo+unit.hi)/2+w/2-p.at)<.006,`run ${seed}: ${p.k}`);
    }
    // The fronts fill the rest without gaps.
    for(const base of fit.bases){
      const bays=baysOf(base,fit);
      let mark=base.lo;
      for(const b of bays){assert.ok(Math.abs(b.lo-mark)<.006&&b.hi>b.lo);mark=b.hi;}
      assert.ok(Math.abs(mark-base.hi)<.006,`run ${seed}: gap in the fronts`);
    }
  }
  assert.ok(placed>250&&denied>5,`${placed} placed, ${denied} denied`);
});
test('a unit in the hand goes where it is wanted, and the others make room or change places',()=>{
  const parts:RunPlace[]=[{k:'fridge',at:.4},{k:'oven',at:1.11},{k:'sink',at:2.2},{k:'hob',at:3.6}],w=4.6;
  const right=moveUnit(parts,w,[],0,4.5)!;
  tidy('fridge to the right',right,w,[]);
  assert.ok(Math.abs(right[0].at-4.2)<.006,`${right[0].at}`);
  assert.ok(right[1].at<right[2].at&&right[2].at<right[3].at&&right[3].at<right[0].at);
  // Held over the window it stops beside it.
  const window=[[1.6,2.8]] as const,beside=moveUnit(parts,w,window,0,2.2)!;
  tidy('fridge before a window',beside,w,window);
  for(let at=0;at<=w;at+=.05)for(let i=0;i<4;i++){
    const next=moveUnit(parts,w,window,i,at);
    if(next)tidy(`${parts[i].k} at ${at.toFixed(2)}`,next,w,window);
    if(next&&!tallUnit(parts[i].k))assert.ok(Math.abs(next[i].at-Math.max(.3,Math.min(w-.3,at)))<.05||next[i].at<=.35||next[i].at>=w-.35||Math.abs(next[i].at-at)<.9);
  }
});
test('units come, go and change sides',()=>{
  const w=4.6,base:RunPlace[]=[{k:'fridge',at:.4},{k:'sink',at:2.2},{k:'hob',at:3.6}],coffee=addUnit(base,w,[],'coffee')!;
  tidy('with a coffee station',coffee,w,[]);
  assert.equal(coffee.length,4);
  const swapped=swapSides(coffee,w,[])!;
  tidy('from the other side',swapped,w,[]);
  assert.deepEqual([...swapped].sort((a,b)=>a.at-b.at).map(p=>p.k),[...coffee].sort((a,b)=>b.at-a.at).map(p=>p.k));
  assert.equal(addUnit([{k:'fridge',at:.4},{k:'oven',at:1.1}],1.5,[],'coffee'),undefined);
  // Tall units keep out of the light, unless the plan has one there already.
  assert.equal(addUnit(base,w,[[.85,4.6]],'coffee'),undefined);
  assert.equal(swapSides(base,w,[[.85,4.6]]),undefined);
  assert.equal(addUnit(base,w,[[0,4.6]],'coffee')?.length,4);
});
test('every furnished kitchen can be used, and its windows stay free',()=>{
  let ran=0,swapped=0;
  for(let seed=1;seed<=60;seed++){
    const h=anyKitchen(seed),run=shownPieces(h,0).find(p=>p.k==='kitchen');
    if(!run)continue;
    ran++;
    const wall=behind(h,0,run),parts=partsOf(run);
    tidy(`kitchen ${seed}`,parts,run.w,lightOf(wall));
    assert.ok(parts.some(p=>p.k==='sink'),`kitchen ${seed} has no sink`);
    if(run.w>=1.5)assert.ok(parts.some(p=>p.k==='hob'),`kitchen ${seed} has no hob`);
    assert.ok(!/window/.test(runHint(run,wall)));
    const free=worktops(run).reduce((s,t)=>s+t.hi-t.lo,0),taken=parts.reduce((s,p)=>s+unitWidth[p.k],0);
    assert.ok(Math.abs(free+taken-run.w)<.05,`kitchen ${seed}: ${free} free of ${run.w}`);
    const other=swapSides(parts,run.w,lightOf(wall));
    if(!other)continue;
    swapped++;
    const h2=setParts(h,0,run.id,other);
    tidy(`kitchen ${seed} swapped`,partsOf(shownPieces(h2,0).find(p=>p.id===run.id)!),run.w,lightOf(behind(h2,0,run)));
  }
  assert.ok(ran>50&&swapped>20,`${swapped} of ${ran} swapped`);
});
test('a counter knows the windows behind it, whichever way the walls were drawn',()=>{
  for(const flip of [false,true]){
    const a=[0,4] as [number,number],b=[5,4] as [number,number],o=open('window',flip?1:2.6,1.4,{sill:1,h:1.2});
    const h=houseOf([floorOf(0,0,[wall([0,0],[5,0],.2),wall([5,0],[5,4],.2),wall(...(flip?[b,a]:[a,b]) as [[number,number],[number,number]],.2,[o]),wall([0,4],[0,0],.2)],[[2,2,'kitchen']],{pieces:[piece('kitchen',2.4,3.6,4,.6,0,{fit:'run'})]})]);
    const [found]=behind(h,0,h.floors[0].pieces[0]);
    // The window runs from x = 2.6 to 4.0, the counter from 0.4.
    assert.ok(Math.abs(found.lo-2.2)<.001&&Math.abs(found.hi-3.6)<.001,`${found.lo} ${found.hi}`);
    assert.deepEqual([found.sill,found.top,found.door],[1,2.2,false]);
  }
});

const islandOf=(h:House)=>shownPieces(h,0).find(p=>p.k==='island');
test('an island finds room for a walkway on every side, or there is none',()=>{
  let made=0,none=0;
  for(let seed=1;seed<=80;seed++){
    const first=seed%2?anyKitchen(seed):anyLiving(seed,{all:true}),old=islandOf(first),h=old?removeIsland(first,0,old.id):first,run=shownPieces(h,0).find(p=>p.k==='kitchen');
    if(!run)continue;
    const room=h.floors[0].rooms.find(r=>r.use==='kitchen'||r.use==='living')!,put=findIsland(h,0,room,[run]);
    if(!put){none++;continue;}
    made++;
    const after=addIsland(h,0,put),p=islandOf(after)!,s=islandSpace(after,0,room,p.id),ways=walkways(s,p);
    for(const w of ways)assert.ok(w.way>walkway-.01,`${seed}: only ${w.way.toFixed(2)} on the ${w.side}`);
    assert.equal(wayHint(ways),'');
    const now=solids(after,0,room),mine=now.filter(q=>q.id===p.id),rest=now.filter(q=>q.id!==p.id);
    for(const a of mine)for(const b of rest)assert.ok(!collide(a.box,b.box),`${seed}: runs into ${b.k}`);
    const was=reached(h,0,room,rest.map(q=>q.box)),still=reached(after,0,room,now.map(q=>q.box));
    was.forEach((ok,i)=>assert.ok(!ok||still[i],`${seed}: a door is cut off`));
    assert.deepEqual(removeIsland(after,0,p.id).floors,h.floors);
    // Along its way to and from the counter nothing collides, and the hint speaks up in time.
    const range=gapRange(s,p);
    if(!range)continue;
    const near=putIsland(after,0,p.id,atGap(s,p,range[0])),close=islandOf(near)!,t=islandSpace(near,0,room,p.id);
    assert.ok(Math.abs(counterGap(t,close)!-range[0])<.011);
    assert.equal(!!wayHint(walkways(t,close)),Math.min(...walkways(t,close).map(w=>w.way))<walkway-.005);
    const far=slideIsland(s,p,[p.x+9,p.y-7]);
    for(const a of solids(putIsland(after,0,p.id,far),0,room).filter(q=>q.id===p.id))for(const b of rest)assert.ok(!collide(a.box,b.box),`${seed}: slides into ${b.k}`);
  }
  assert.ok(made>15&&none>10,`${made} made, ${none} without room`);
});
test('stools are counted, pulled out and tucked in, and take room from the walkway',()=>{
  const walls=[wall([0,0],[7,0],.2),wall([7,0],[7,5],.2,[open('door',1,.9)]),wall([7,5],[0,5],.2),wall([0,5],[0,0],.2)];
  const h=houseOf([floorOf(0,0,walls,[[3,3,'kitchen']],{pieces:[piece('kitchen',3,4.59,4,.6,0,{fit:'run'}),piece('island',3,2.6,2.4,1,0,{fit:'oak',style:1})]})]),room=h.floors[0].rooms[0],p=islandOf(h)!;
  assert.equal(mostStools(p),4);
  const three=setStools(h,0,p,3),q=islandOf(three)!;
  assert.equal(seatsAround(q).length,3);
  assert.equal(setStools(three,0,q,4).floors[0].pieces.find(i=>i.id===p.id)!.stools,undefined);
  assert.equal(seatsAround(islandOf(setStools(h,0,p,0))!).length,0);
  const s=islandSpace(h,0,room,p.id),front=(house:House)=>walkways(s,p,pullsOf(house,p.id)).find(w=>w.side==='front')!;
  const out=pullTo(h,p.id,slotsOf(p),30);
  assert.ok(Math.abs(front(h).way-front(out).way-.3)<.001);
  assert.deepEqual(pullsOf(out,p.id),[30,30,30,30,0,0]);
  const one=pullTo(out,p.id,[2],0);
  assert.deepEqual(pullsOf(one,p.id),[30,30,0,30,0,0]);
  assert.equal(pullTo(out,p.id,slotsOf(p),0).design.stools,undefined);
  // 1.85 m lie before the island; a stool never goes through the wall behind it.
  assert.equal(pullRoom(s,p,0,34),34);
  const low=putIsland(h,0,p.id,{x:3,y:1.0,a:0});
  assert.ok(pullRoom(s,islandOf(low)!,0,34)<30);
});
test('in a layout of its own an island is only moved or hidden',()=>{
  const plan=anyLiving(6,{all:true}),old=islandOf(plan)!;
  assert.ok(old);
  const h:House={...plan,layouts:{active:'B',A:{},B:{}}},moved=putIsland(h,0,old.id,{x:old.x+.1,y:old.y,a:old.a});
  assert.equal(moved.floors,h.floors);
  assert.deepEqual(moved.layouts.B[old.id],{dx:10,dy:0,turn:0,scale:100});
  const gone=removeIsland(moved,0,old.id);
  assert.equal(islandOf(gone),undefined);
  assert.equal(gone.floors,h.floors);
  assert.deepEqual(restoreIsland(gone,old.id).layouts.B,moved.layouts.B);
  assert.deepEqual(restoreIsland(removeIsland(h,0,old.id),old.id).layouts.B,{});
});
