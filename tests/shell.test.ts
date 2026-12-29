import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyHouse,levelNames,type Floor,type House,type Opening,type Pt,type Wall } from '../src/house/model';
import { refreshRooms,setUse } from '../src/house/rooms';
import { levelPlan,openEdges,outsideAt,walled } from '../src/house/shell';
import { totalArea,trapAt } from '../src/house/regions';

let n=0;
const wall=(a:Pt,b:Pt,t=.2,openings:Opening[]=[],kind:Wall['kind']='wall'):Wall=>({id:`w${n++}`,a,b,t,kind,openings});
const box=(x:number,y:number,X:number,Y:number,t=.3)=>[wall([x,y],[X,y],t),wall([X,y],[X,Y],t),wall([X,Y],[x,Y],t),wall([x,Y],[x,y],t)];
export function sample():House{
  const [,g,f]=levelNames(1,1),near=(a:number,b:number,eps=.01)=>Math.abs(a-b)<eps;
  const ground:Wall[]=[...box(0,0,10,8),wall([4,0],[4,8],.1,[{id:'d',kind:'door',at:3,w:.9,h:2.1,sill:0}])];
  ground[0]={...ground[0],openings:[{id:'e',kind:'entrance',at:6,w:1.1,h:2.3,sill:0}]};
  const upper:Wall[]=[...box(0,3,10,8)];
  const level=(id:typeof g,walls:Wall[],extra:Partial<Floor>={}):Floor=>({...id,rise:3.1,clear:2.8,walls,rooms:refreshRooms([],walls),pieces:[],flights:[],...extra});
  const a=level(g,ground,{flights:[{id:'s',path:[[5,7],[9.6,7]],w:1,rail:1}]}),b=level(f,upper);
  b.rooms=b.rooms.concat({id:'t',name:'Terrace',use:'terrace',poly:[[0,0],[10,0],[10,2.85],[0,2.85]]});
  assert.ok(near(a.rooms.length,2));
  return {...emptyHouse(),floors:[a,b],ground:0};
}
const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);

test('a floor covers its rooms and walls, with the well of the stairs left open',()=>{
  const h=sample(),g=levelPlan(h,0),f=levelPlan(h,1);
  near(totalArea(g.ground),10.3*8.3,.2);
  const well=f.down[0].holes.length;
  assert.ok(well>5);
  near(totalArea(f.ground),10.3*5.3+10*2.85-f.down[0].holes.reduce((s,p)=>s+Math.abs((p[1][0]-p[0][0])||(p[2][0]-p[1][0]))*1,0),.3);
  assert.equal(trapAt(f.ground,9,7),undefined);
  assert.equal(trapAt(f.ground,5,1)?.tag,'roofPaving');
});
test('the ceiling knows what lies above it',()=>{
  const h=sample(),g=levelPlan(h,0),f=levelPlan(h,1);
  assert.equal(trapAt(g.lid,2,6)?.tag,'floor');
  assert.equal(trapAt(g.lid,2,1)?.tag,'floor');
  assert.equal(trapAt(g.lid,9,7),undefined);
  assert.equal(trapAt(f.lid,2,6)?.tag,'sky');
  assert.equal(trapAt(f.lid,2,1),undefined);
  const bare={...h,floors:[h.floors[0],{...h.floors[1],rooms:h.floors[1].rooms.filter(r=>r.use!=='terrace')}]};
  assert.equal(trapAt(levelPlan(bare,0).lid,2,1)?.tag,'sky');
});
test('open edges get a rail: the terrace outside, the well inside, never the head of the stairs',()=>{
  const f=levelPlan(sample(),1),edges=openEdges(f),out=edges.filter(e=>!e.well),well=edges.filter(e=>e.well);
  const long=(e:{a:Pt;b:Pt})=>Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1]);
  near(out.reduce((s,e)=>s+long(e),0),10+2*2.85,.35);
  assert.ok(well.length>=2);
  assert.ok(well.every(e=>!(Math.abs(e.a[0]-9.6)<.05&&Math.abs(e.b[0]-9.6)<.05)));
});
test('an exterior wall knows its outer side',()=>{
  const h=sample(),g=levelPlan(h,0),front=g.walls[0],door=g.walls[4];
  assert.equal(outsideAt(front,front.wall.openings[0]),-1);
  assert.equal(outsideAt(door,door.wall.openings[0]),undefined);
  assert.ok(walled(g,2,0)&&!walled(g,6.5,0)&&!walled(g,2,3));
});
test('an unchanged floor is not worked out again',()=>{
  const h=sample();
  assert.equal(levelPlan(h,0),levelPlan({...h,design:{rail:'white'}},0));
});
