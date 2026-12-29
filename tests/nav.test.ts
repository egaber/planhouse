import assert from 'node:assert/strict';
import test from 'node:test';
import type { Pt } from '../src/house/model';
import { Walk } from '../src/house/nav';
import { layAreas } from '../src/house/regions';
import { sample } from './shell.test';

const garden=()=>({ground:layAreas([{poly:[[-6,-6],[16,-6],[16,14],[-6,14]] as Pt[],tag:1},{poly:[[-.15,-.15],[10.15,-.15],[10.15,8.15],[-.15,8.15]] as Pt[],tag:null}]),blocks:[]});
const go=(w:Walk,p:{x:number;y:number;h:number;level:number},to:Pt)=>{
  for(let i=0;i<400;i++){
    const dx=to[0]-p.x,dy=to[1]-p.y,l=Math.hypot(dx,dy);
    if(l<.05)break;
    const next=w.move(p,dx/l*Math.min(l,.1),dy/l*Math.min(l,.1));
    if(next.x===p.x&&next.y===p.y)break;
    p=next;
  }
  return p;
};
test('walls stop a visitor and doors let him through',()=>{
  const w=new Walk(sample(),garden()),start={x:6,y:4,h:0,level:0};
  const wall=go(w,start,[2,6]);
  assert.ok(wall.x>4.1,'went through the wall');
  const room=go(w,go(w,start,[4.8,3.45]),[2,3.45]);
  assert.ok(Math.abs(room.x-2)<.1);
  const street=go(w,go(w,start,[6.55,1.2]),[6.55,-3]);
  assert.ok(Math.abs(street.y+3)<.1&&street.level===0);
});
test('stairs lead to the floor above, and the rails keep one on them',()=>{
  const w=new Walk(sample(),garden()),top=go(w,{x:4.6,y:7,h:0,level:0},[9.72,7]);
  assert.equal(top.level,1);
  assert.ok(Math.abs(top.h-3.1)<.001,`stands at ${top.h}`);
  // From half way up one cannot step off sideways.
  const mid=go(w,{x:4.6,y:7,h:0,level:0},[7.5,7]),off=go(w,mid,[7.5,5]);
  assert.ok(off.y>6.4);
});
test('the terrace has a rail',()=>{
  const w=new Walk(sample(),garden()),edge=go(w,{x:5,y:2,h:3.1,level:1},[5,-2]);
  assert.ok(edge.y>0&&edge.h===3.1);
  assert.ok(w.standing(1,5,1)&&!w.standing(1,9,7)&&!w.standing(0,4,6));
  assert.ok(w.near(0,4,6));
});
