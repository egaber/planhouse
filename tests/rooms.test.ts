import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pt,Wall } from '../src/house/model';
import { areaOf } from '../src/house/geometry';
import { enclosedAreas,refreshRooms,setUse } from '../src/house/rooms';

let n=0;
const wall=(a:Pt,b:Pt,t=.2):Wall=>({id:`w${n++}`,a,b,t,kind:'wall',openings:[]});
const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const shell=()=>[wall([0,0],[10,0]),wall([10,0],[10,8]),wall([10,8],[0,8]),wall([0,8],[0,0])];

test('partitions divide a floor into its rooms',()=>{
  assert.deepEqual(enclosedAreas(shell()).map(p=>Math.round(areaOf(p)*100)/100),[9.8*7.8]);
  const split=enclosedAreas([...shell(),wall([4,0],[4,8],.1),wall([4,3],[10,3],.1)]).map(areaOf).sort((a,b)=>a-b);
  assert.equal(split.length,3);
  near(split[0],5.85*2.85);near(split[1],5.85*4.85);near(split[2],3.85*7.8);
});
test('a wall that stops short of its neighbour by a centimetre still closes the room',()=>{
  assert.equal(enclosedAreas([...shell(),wall([4,.11],[4,7.88],.1)]).length,2);
  assert.equal(enclosedAreas([...shell(),wall([4,.9],[4,7.88],.1)]).length,1);
});
test('slanted walls and columns are understood',()=>{
  const cut=enclosedAreas([wall([0,0],[10,0]),wall([10,0],[10,5]),wall([10,5],[7,8]),wall([7,8],[0,8]),wall([0,8],[0,0]),wall([4.85,4],[5.15,4],.3)]);
  assert.equal(cut.length,1);
  near(areaOf(cut[0]),9.8*7.8-(17.8-15+.1*Math.SQRT2)**2/2,1e-3);
});
test('rooms keep their identity when a wall moves or a new one divides them',()=>{
  const walls=[...shell(),wall([4,0],[4,8],.1)],first=refreshRooms([],walls);
  assert.equal(first.length,2);
  const kitchen=setUse(first.find(r=>r.poly.every(p=>p[0]>3.9))!,'kitchen'),rest=first.filter(r=>r.id!==kitchen.id);
  const moved=refreshRooms([...rest,kitchen],[...shell(),wall([4.6,0],[4.6,8],.1)]);
  assert.deepEqual(new Set(moved.map(r=>r.id)),new Set(first.map(r=>r.id)));
  assert.equal(moved.find(r=>r.id===kitchen.id)?.name,'Kitchen');
  const divided=refreshRooms([...rest,kitchen],[...walls,wall([4,2],[10,2],.1)]);
  assert.equal(divided.length,3);
  assert.ok(areaOf(divided.find(r=>r.id===kitchen.id)!.poly)>25);
});
