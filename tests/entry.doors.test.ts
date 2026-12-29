import assert from 'node:assert/strict';
import test from 'node:test';
import type { House,Opening,Pt } from '../src/house/model';
import { inside,lengthOf,openingCentre } from '../src/house/geometry';
import { levelPlan,outdoor,outsideAt,sidesAt } from '../src/house/shell';
import { freeSpans } from '../src/plan/openings';
import { onFloor } from '../src/plan/floors';
import { editPiece } from '../src/plan/pieces';
import { outlineOf,spaceOf,waysOf } from '../src/arrange/space';
import { furnishFloor } from '../src/house/furnish';
import { addEntrance,dress,entrancesOf,fitDoor,leafOf,pairOf,resize,roomFor,sizeOf,turn,turnOf } from '../src/studio/entry/doors';
import { addWardrobe,asPlanned,benchAt,depthFits,isPlain,moveBench,setDepth,setOak,sizesOf,wardrobesOf } from '../src/studio/entry/wardrobe';
import { floorOf,gap,houseOf,randomHouse,shell } from './entryHouses';

const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const door=(more:Partial<Opening>={})=>gap('entrance',3,1.1,{h:2.3,...more});
/** One room of 8 by 6 metres with a front door in the wall towards the street. */
function hut(o:Opening,...others:Opening[]):House{
  const walls=shell([[0,0],[8,0],[8,6],[0,6]],.2);
  return houseOf([floorOf([{...walls[0],openings:[o,...others]},...walls.slice(1)])]);
}
const first=(h:House)=>{const e=entrancesOf(h)[0];assert.ok(e,'no entrance');return e;};
/** Openings stay in their walls and off each other. */
function sound(h:House){
  for(const f of h.floors)for(const w of f.walls)[...w.openings].sort((a,b)=>a.at-b.at).forEach((o,i,all)=>{
    assert.ok(o.at>-1e-6&&o.at+o.w<lengthOf(w)+1e-6&&o.sill+o.h<=(w.h??f.clear)+1e-6,`${o.kind} leaves its wall`);
    if(i)assert.ok(o.at>=all[i-1].at+all[i-1].w-1e-6,'openings overlap');
  });
}

test('a door grows away from its hinges, as far as the wall allows',()=>{
  const h=hut(door({hinge:'a'}),gap('window',5.2,1.2)),e=first(h),wide=resize(h,e,{width:125}),o=first(wide).opening;
  near(o.at,3);near(o.w,1.25);assert.equal(roomFor(h,e).width,Math.floor((5.2-freeSpans(h.floors[0].walls,e.wall,e.opening)[0][0])*100));
  const b=hut(door({hinge:'b'}),gap('window',5.2,1.2)),turned=first(resize(b,first(b),{width:125})).opening;
  near(turned.at+turned.w,4.1);
  // The window on the hinge side stops it, so the door moves over.
  const tight=hut(door({hinge:'a',at:3}),gap('window',4.3,1.2)),far=resize(tight,first(tight),{width:130});
  sound(far);near(first(far).opening.w,1.3);
  near(first(resize(h,e,{height:300})).opening.h,2.8);
});
test('a half leaf is added, kept in its limits and left out again',()=>{
  const h=hut(door()),e=first(h),pair=resize(h,e,pairOf(sizeOf(e.opening),roomFor(h,e).width)),size=sizeOf(first(pair).opening);
  assert.deepEqual(size,{width:110,half:45,height:230});near(first(pair).opening.w,1.55);
  assert.deepEqual(sizeOf(first(resize(pair,first(pair),{half:0})).opening),{width:110,half:0,height:230});
  assert.deepEqual(fitDoor({width:120,half:60},150),{width:90,half:60});
  assert.deepEqual(fitDoor({width:120,half:60},105),{width:105,half:0});
  assert.deepEqual(pairOf({width:160,half:0,height:230},160),{width:100,half:60});
});
test('left, right, in and out are what somebody sees from outside',()=>{
  const h=hut(door({hinge:'a',side:1})),e=first(h);
  // The wall runs to the right along the street, so its start is on the left of somebody who comes home.
  assert.equal(e.out,-1);assert.deepEqual(turnOf(e),{hinge:'left',opens:'in'});
  for(const hinge of ['left','right'] as const)for(const opens of ['in','out'] as const)assert.deepEqual(turnOf(first(turn(h,e,{hinge,opens}))),{hinge,opens});
  assert.equal(first(turn(h,e,{hinge:'right'})).opening.hinge,'b');
  const back=houseOf([floorOf(shell([[0,0],[8,0],[8,6],[0,6]],.2).map((w,i)=>i===2?{...w,a:w.b,b:w.a,openings:[door({hinge:'a',side:-1})]}:w))]),b=first(back);
  assert.equal(b.out,1);assert.deepEqual(turnOf(b),{hinge:'right',opens:'in'});
});
test('a colour of one\'s own takes the place of a look from Styles, and keeps the rest of it',()=>{
  const h=hut(door({leaf:{style:'rustic',color:'sage',half:0}})),e=first(h),styled:House={...h,design:{styles:{entry:{[e.id]:'glass'},wall:{G:'x'}}}};
  assert.deepEqual(leafOf(styled,e.opening).leaf,{style:'glazed',color:'walnut',half:0});
  const own=dress(styled,first(styled),{color:'white'});
  assert.deepEqual(first(own).opening.leaf,{style:'glazed',color:'white',half:0});
  assert.deepEqual(own.design.styles,{wall:{G:'x'}});
});

const without=(h:House,kind:'entrance')=>({...h,floors:h.floors.map(f=>({...f,walls:f.walls.map(w=>({...w,openings:w.openings.filter(o=>o.kind!==kind)}))}))});
test('a house without a front door gets one that leads from the street into a room',()=>{
  let made=0;
  for(let k=1;k<60;k++){
    const h=without(randomHouse(k),'entrance'),out=addEntrance(h);
    if(!out)continue;
    made++;sound(out.house);
    const e=first(out.house),w=levelPlan(out.house,0).walls.find(q=>q.wall.id===e.wall.id)!,{left,right}=sidesAt(w,e.opening);
    assert.equal(e.id,out.id);assert.equal(outsideAt(w,e.opening),e.out);assert.ok(!outdoor(e.out===1?right:left));
    assert.deepEqual(turnOf(e).opens,'in');
  }
  assert.ok(made>50,`only ${made} of 59 houses`);
  assert.equal(addEntrance(houseOf([floorOf([])])),undefined);
});
test('a wardrobe is added where it blocks no door and no way, with its bench by the front door',()=>{
  let made=0;
  for(let k=1;k<40;k++){
    const bare=randomHouse(k),h=k%2?bare:onFloor(bare,bare.floors[0].id,f=>({...f,pieces:furnishFloor(f).filter(p=>p.k!=='entryCloset')})),e=entrancesOf(h)[0],out=e&&addWardrobe(h,e);
    if(!out)continue;
    made++;
    const [w]=wardrobesOf(out.house,0,entrancesOf(out.house)),ring=outlineOf(w.piece,-.01);
    assert.ok(ring.every(([x,y])=>inside(e.room!.poly,x,y)),`house ${k}: outside of its room`);
    assert.ok(waysOf(spaceOf(h,0,e.room!)).open([outlineOf(w.piece)]),`house ${k}: closes a way`);
    assert.equal(benchAt(w,out.house.design),'door');assert.ok(isPlain(w,{}));
    for(const v of h.floors[0].walls)for(const o of v.openings){const [x,y]:Pt=openingCentre(v,o);assert.ok(!ring.some(p=>Math.hypot(p[0]-x,p[1]-y)<.12),`house ${k}: before an opening`);}
  }
  assert.ok(made>25,`only ${made} houses`);
});
test('bench, shelves and depth of the wardrobe change and go back',()=>{
  const bare=hut(door()),h=addWardrobe(bare,first(bare))!.house,find=(q:House)=>wardrobesOf(q,0,entrancesOf(q))[0],w=find(h);
  for(const place of ['far','door','after'] as const)assert.equal(benchAt(find(moveBench(h,w,place)),moveBench(h,w,place).design),place);
  const oak=setOak(h,w,true);
  assert.equal(sizesOf(oak,find(oak)).oak,48);
  assert.equal(depthFits(h,w,30),true);
  const shallow=editPiece(h,'G',w.id,{d:.4}),deep=setDepth(shallow,60),p=find(deep).piece;
  assert.equal(sizesOf(deep,find(deep)).depth,60);near(p.d,.6);
  // The back has not moved.
  const back=(q:typeof p)=>[q.x-Math.sin(q.a*Math.PI/180)*q.d/2,q.y+Math.cos(q.a*Math.PI/180)*q.d/2];
  back(p).forEach((v,i)=>near(v,back(find(shallow).piece)[i],.002));
  const thin=setDepth(h,30);
  assert.equal(find(thin).piece.d,w.piece.d);assert.equal(sizesOf(thin,find(thin)).depth,30);assert.ok(sizesOf(thin,find(thin)).freed>.5);
  const home=asPlanned(setOak(thin,find(thin),true),find(thin));
  assert.ok(isPlain(find(home),home.design));
});
