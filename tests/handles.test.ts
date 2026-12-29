import assert from 'node:assert/strict';
import test from 'node:test';
import { toWorld } from '../src/house/geometry';
import type { Pt } from '../src/house/model';
import { Walk,type Pose } from '../src/house/nav';
import { sampleHouse } from '../src/app/sample';
import { positionDoors } from '../src/kit/doors';
import { doorsAhead,Handles } from '../src/tour/handles';
import { builtFloor } from './builtFloor';

const m=builtFloor(0),study=m.doors.find(d=>Math.abs(d.frame.line-4.35)<.01||Math.abs(d.frame.line+4.35)<.01)!,walk=new Walk(sampleHouse(),{ground:[],blocks:[]});
const [dx,dy]=toWorld(study.frame,study.center,0),at=(y:number,x=dx):Pose=>({x,y:dy+y,h:0,level:0}),down=Math.PI;
const open=()=>Math.abs((study.pivots[0].mesh.rotation.y-study.pivots[0].closed)/study.pivots[0].swing);
/** Let the time pass, as the tour does. */
function wait(h:Handles,p:Pose,seconds=2){
  let swung=false;
  for(let t=0;t<seconds;t+=1/60){swung=h.advance(1/60,p,walk)||swung;positionDoors(m.doors,true,p.x,p.y,undefined,h.grips);}
  return swung;
}
const go=(p:Pose,to:Pt)=>{for(let i=0;i<200;i++){const x=to[0]-p.x,y=to[1]-p.y,l=Math.hypot(x,y);if(l<.03)break;p=walk.move(p,x/l*Math.min(l,.05),y/l*Math.min(l,.05));}return p;};

test('one takes the door in front, not the one behind or out of reach',()=>{
  assert.equal(doorsAhead(m.doors,at(1),down)[0]?.door,study);
  assert.equal(doorsAhead(m.doors,at(1),0).length,0);
  assert.equal(doorsAhead(m.doors,at(1.5),down).length,0);
});
test('a door that is held closed stays closed and stands in the way, and opens again on request',()=>{
  const h=new Handles(),here=at(.32);
  wait(h,here);assert.ok(open()>.5,'It should open by itself for somebody this close');
  assert.ok(h.turn(study,here,walk));assert.ok(!h.isOpen(study));
  assert.ok(wait(h,here));assert.equal(open(),0);
  assert.ok(go(here,[dx,dy-1]).y>dy,'He walked through a closed door');
  assert.ok(h.turn(study,here,walk));wait(h,here);assert.equal(open(),1);
  assert.ok(Math.abs(go(here,[dx,dy-1]).y-(dy-1))<.05,'An open door should let him through');
  h.release(walk);
});
test('a door that is held open stays open where it would close by itself',()=>{
  const h=new Handles(),far=at(1.15);
  wait(h,far);assert.ok(open()<.5);
  assert.ok(h.turn(study,far,walk));wait(h,far);assert.equal(open(),1);
  // Once it stands as he wants it, nothing moves and nothing needs to be drawn.
  assert.equal(wait(h,far),false);
  h.release(walk);wait(h,far);assert.ok(open()<.5);
});
test('nobody closes a door on himself',()=>{
  const h=new Handles(),there=at(0);
  wait(h,there);
  assert.equal(h.turn(study,there,walk),false);
  assert.equal(h.grips.length,0);assert.equal(walk.shut.length,0);assert.ok(walk.clearAt(there.x,there.y,0));
});
test('it works by itself again when he has walked away or left the floor',()=>{
  for(const gone of [at(2.6),{...at(.7),h:3.12,level:1}]){
    const h=new Handles(),here=at(.32);
    wait(h,here);assert.ok(h.turn(study,here,walk));wait(h,here);assert.equal(walk.shut.length,1);
    wait(h,gone);assert.equal(h.grips.length,0);assert.equal(walk.shut.length,0);
    wait(h,here);assert.ok(open()>.5,'It should open for him again');
  }
});
