import assert from 'node:assert/strict';
import test from 'node:test';
import { Group } from 'three';
import { pullStools } from '../src/kit/islands';
import { item } from '../src/kit/plan';
import { Chairs } from '../src/tour/chairs';
import { builtFloor } from './builtFloor';

const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const wait=(c:Chairs)=>{let n=0;while(c.advance(1/60).length&&n<400)n++;assert.ok(n<400,'The chair never comes to rest');};

test('every chair of a table and of a desk is a part of its own',()=>{
  const m=builtFloor(0),count=(k:string)=>{const id=m.pieces.find(p=>p.k===k)!.id;let n=0;m.furniture.children.find(o=>o.userData.piece===id)!.traverse(o=>{if(o.userData.chair!==undefined)n++;});return n;};
  assert.equal(count('dining'),8);assert.equal(count('desk'),1);
});
test('a chair slides out from its table and back again, and then rests',()=>{
  const c=new Chairs(),node=new Group();
  node.position.set(1,0,-2);
  // Turned by a quarter: its back is to the left of the sheet.
  c.use(node,90,.2);wait(c);near(node.position.x,.8);near(node.position.z,-2);assert.ok(c.busy);
  c.use();wait(c);near(node.position.x,1);assert.ok(!c.busy);
});
test('a stool that the owner pulls meanwhile stays where he wants it',()=>{
  const c=new Chairs(),island={...item('island',0,0,2.4,.95,0,1),fit:'oak' as const},g=new Group(),stool=new Group();
  stool.userData.stool=0;g.add(stool);pullStools(g,island);
  const home=stool.position.clone();
  c.use(stool,180,.2);wait(c);assert.ok(stool.position.distanceTo(home)>.19);
  pullStools(g,island,[30]);c.tidy();near(stool.position.distanceTo(home),.3);
  pullStools(g,island);c.use(stool,180,.2);wait(c);c.tidy();near(stool.position.distanceTo(home),0);
});