import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pt,Wall } from '../src/house/model';
import { areaOf } from '../src/house/geometry';
import { layAreas,outline,totalArea } from '../src/house/regions';
import { footOf,wallPlans } from '../src/house/shell';

let n=0;
const wall=(a:Pt,b:Pt,t=.2):Wall=>({id:`w${n++}`,a,b,t,kind:'wall',openings:[]});
const near=(a:number,b:number,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const feet=(walls:Wall[])=>wallPlans({walls,rooms:[]}).map(w=>footOf(w,0));

test('corners of a rectangle are closed without overlap, whatever way the walls run',()=>{
  const f=feet([wall([0,0],[6,0],.3),wall([6,0],[6,4],.3),wall([0,4],[6,4],.3),wall([0,4],[0,0],.3)]);
  const sum=f.reduce((s,p)=>s+areaOf(p),0),union=layAreas(f.map(poly=>({poly,tag:1})));
  near(sum,6.3*4.3-5.7*3.7,1e-6);near(totalArea(union),sum,1e-4);
  assert.equal(outline(union).length,8);
});
test('walls of different thickness and slanted walls meet in sharp corners',()=>{
  const f=feet([wall([0,0],[6,0],.3),wall([6,0],[9,3],.1),wall([9,3],[0,3],.3),wall([0,3],[0,0],.2)]);
  const union=layAreas(f.map(poly=>({poly,tag:1})));
  near(totalArea(union),f.reduce((s,p)=>s+areaOf(p),0),2e-3);
  assert.equal(outline(union).length,8);
});
test('a partition that starts at the joint of two walls leaves no hole',()=>{
  const walls=[wall([0,0],[4,0],.3),wall([4,0],[8,0],.3),wall([4,0],[4,3],.1)],plan=wallPlans({walls,rooms:[]});
  near(areaOf(footOf(plan[0],0))+areaOf(footOf(plan[1],0))+areaOf(footOf(plan[2],0)),8*.3+2.85*.1-.05*.3,1e-3);
});
