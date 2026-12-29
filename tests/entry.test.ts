import assert from 'node:assert/strict';
import test from 'node:test';
import type { PieceKind } from '../src/house/model';
import { benchRight,builtEntry,cubbyLayout,entryRoom,entryStyle,entryUnit,oakEnd,type EntryDesign } from '../src/house/entryUnit';

const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const widths=[1.5,1.7,1.8,2.2,2.6,3.2,5],storages=['all','bench','bench-plus'] as const;
const all=function*():Generator<[number,number,EntryDesign]>{
  for(const w of widths)for(const style of [0,1,2,3])for(const entryStorage of storages)for(const entryBench of ['door','after'] as const)for(const entryDepth of [undefined,30,60] as const)yield [w,style,{entryStorage,entryBench,entryDepth}];
};

test('every choice for the entry wardrobe stays within its piece, without gaps or overlaps',()=>{
  for(const [w,style,design] of all()){
    const u=entryUnit({w,d:.45,style},2.8,design),what=JSON.stringify([w,style,design]),spans=[[u.x+u.bench.left,u.x+u.bench.right],...u.oak?[[u.oak.x-u.oak.w/2,u.oak.x+u.oak.w/2]]:[]].sort((a,b)=>a[0]-b[0]);
    assert.ok(u.left>-w/2-1e-6&&u.right<w/2+1e-6,`${what} sticks out: ${u.left} to ${u.right}`);
    near(spans[0][0],u.left);near(spans.at(-1)![1],u.right);
    if(spans[1])near(spans[0][1],spans[1][0]);
    // Cupboards that somebody can open, and a seat that somebody fits on.
    for(const t of u.bench.towers)assert.ok((t.r.X-t.r.x)/t.doors>.29&&(t.r.X-t.r.x)/t.doors<.72,`${what}: doors of ${(t.r.X-t.r.x)/t.doors}`);
    assert.ok(u.bench.opening>.62&&u.bench.opening<1.25);
    if(design.entryStorage==='all')near(u.right-u.left,w);
    // The back always stands against the wall.
    near(u.y+u.depth/2,.225);
  }
});
test('the bench stands at the end it should, or one cupboard further in',()=>{
  for(const right of [false,true])for(const oak of [false,true]){
    const style=entryStyle(right,oak),at=(design:EntryDesign)=>entryUnit({w:3,d:.45,style},2.8,design).seat*(right?-1:1);
    assert.equal(benchRight(style),right);assert.equal(oakEnd(style),oak);
    assert.ok(at({})<-.6&&at({entryBench:'after'})-at({})>.55&&at({entryBench:'after'})-at({})<.62);
    const unit=entryUnit({w:3,d:.45,style},2.8,{});
    if(oak)assert.ok(unit.oak!.x*(right?-1:1)>1.2);
  }
  assert.deepEqual(entryRoom(1.5),{after:false,oak:true});
  near(entryUnit({w:1.5,d:.45,style:0},2.8,{entryBench:'after'}).seat,entryUnit({w:1.5,d:.45,style:0},2.8,{}).seat);
  assert.equal(entryRoom(1.5,'bench-plus').oak,false);assert.equal(entryRoom(2.6,'bench-plus').oak,true);
});
test('what is built of a turned wardrobe lies inside of its place, at its back',()=>{
  const p={k:'entryCloset' as PieceKind,x:4,y:2,w:3,d:.6,a:90,style:0},b=builtEntry(p,2.8,{entryStorage:'bench',entryDepth:40});
  // At 90 degrees the back faces the left of the sheet, and the left end lies below.
  near(b.x,4-.1);assert.ok(b.y<2&&b.y-b.w/2>=.5-1e-6);near(b.y-b.w/2,.5);near(b.d,.4);
  assert.deepEqual(builtEntry(p,2.8,{}),p);
});
test('shelves keep a hand of room under any ceiling',()=>{
  for(let c=1.9;c<3.6;c+=.05){
    const {tops,h,lit,light}=cubbyLayout(.45,c);
    tops.forEach((z,i)=>assert.ok(!i||z-tops[i-1]>.29,`shelves at ${tops} under ${c}`));
    near(tops.at(-1)!,h);assert.ok(light<h&&(lit===0||tops[lit-1]===1.49));
  }
});
