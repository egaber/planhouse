import assert from 'node:assert/strict';
import test from 'node:test';
import type { Floor,Pt } from '../src/house/model';
import { floorInText,kitchenScope,listed,placesOf,scopesOf,surfaceOf,targetsOf } from '../src/house/scopes';
import { levelPlan } from '../src/house/shell';
import { stairWalls } from '../src/house/stairWalls';
import { gapOf } from '../src/tour/walls';
import { frameCategory } from '../src/kit/styleGeometry';
import { house,piece } from './styleHouse';

const names=(list:readonly {name:string}[])=>list.map(p=>p.name);

test('every finish knows where it can be seen, by the names of the owner',()=>{
  const h=house(),p=placesOf(h);
  assert.deepEqual(names(p.exterior),['Ground floor','First floor','Basement']);
  assert.deepEqual(names(p.wall),['Ground floor','First floor','Basement']);
  assert.deepEqual(names(p.window),['Ground floor']);
  assert.deepEqual(names(p.glazing),['Ground floor','Basement']);
  assert.deepEqual(names(p.doors),['Ground floor']);
  assert.deepEqual(names(p.seating),['Ground floor']);
  // The wider door at the back is not the front door.
  assert.deepEqual(names(p.entry),['Front door','Entrance · Kitchen']);
  assert.deepEqual(names(p.kitchen),['Kitchen','Kitchen · Living space','Kitchen · Salon']);
  assert.deepEqual(names(p.counter),['Kitchen','Kitchen · Living space']);
  assert.deepEqual(names(p.stairs),['Stairs from the ground floor · Living space','Stairs from the ground floor · Salon','Stairs from the basement']);
  assert.equal(placesOf({...h,design:{rail:'white'}}),p,'a new colour changes no names');
});
test('places with one name are told apart by their floor, then by a number',()=>{
  const h=house(),kitchen=(f:Floor,id:string):Floor=>({...f,rooms:f.rooms.map(r=>r.id===id?{...r,use:'kitchen',name:'Kitchen'}:r),pieces:[...f.pieces,piece(`x${id}`,'kitchen',...(f.rooms.find(r=>r.id===id)!.poly.reduce(([x,y],q,_,p):Pt=>[x+q[0]/p.length,y+q[1]/p.length],[0,0])))]});
  const twice={...h,floors:h.floors.map((f,i)=>i===2?kitchen(kitchen(f,'r20'),'r21'):f)};
  assert.deepEqual(names(placesOf(twice).kitchen),['Kitchen · Ground floor','Kitchen · Living space','Kitchen · Salon','Kitchen · First floor 1','Kitchen · First floor 2']);
  const one={...h,floors:[h.floors[1]],ground:0},open={...one,floors:[{...one.floors[0],pieces:[piece('k','kitchen',9,2)]}]};
  assert.deepEqual(names(placesOf(open).kitchen),['Kitchen']);
  assert.deepEqual(names(placesOf(open).wall),['Whole house']);
  const {kitchen:three,stairs}=placesOf(h);
  assert.equal(listed(three.slice(0,1)),'Kitchen');
  assert.equal(listed(three),'Kitchen, Kitchen (Living space) and Kitchen (Salon)');
  assert.equal(listed(stairs.slice(1)),'Stairs from the ground floor (Salon) and Stairs from the basement');
  assert.equal(listed([...three,...stairs]),'6 places');
  assert.equal(floorInText('Basement 2'),'basement 2');
  assert.equal(floorInText('קומת קרקע'),'קומת קרקע');
});
test('a finish for the whole house also covers floors that have no such thing yet, and nothing that is gone',()=>{
  const h=house(),t=targetsOf(h);
  assert.deepEqual(t.window,['B1','G','1']);
  assert.deepEqual([...t.entry].sort(),h.floors[1].walls.flatMap(w=>w.openings.filter(o=>o.kind==='entrance').map(o=>o.id)).sort());
  assert.deepEqual(new Set(t.stairs),new Set(['up0','up1','up2']));
  const less={...h,floors:[h.floors[0],{...h.floors[1],flights:[]},h.floors[2]]};
  assert.ok(scopesOf(h).has('up1')&&!scopesOf(less).has('up1'));
});
test('the names agree with what the 3D model binds a finish to',()=>{
  const h=house();
  for(const [i,f] of h.floors.entries())for(const w of levelPlan(h,i).walls)for(const o of w.wall.openings){
    const g=gapOf(w,o),surface=surfaceOf(w,o);
    assert.equal(surface,g.leaf==='entrance'?'entry':g.leaf==='interior'?'doors':g.id?frameCategory(g):undefined,`${o.kind} on ${f.name}`);
  }
  const g=h.floors[1];
  assert.equal(kitchenScope(g,g.pieces[0]),g.rooms.find(r=>r.name==='Kitchen')!.id);
  // A layout that moves the island elsewhere does not give it the fronts of another kitchen.
  assert.equal(kitchenScope(g,{...g.pieces[1],x:2,y:7}),g.rooms.find(r=>r.name==='Living space')!.id);
});
test('a kitchen or a sofa that a layout has taken away is no longer on offer',()=>{
  const h=house(),gone={dx:0,dy:0,turn:0,scale:100,gone:true as const},a={...h,layouts:{active:'A' as const,A:{k1:gone,s1:gone},B:{}}};
  assert.deepEqual(names(placesOf(a).counter),['Kitchen']);
  assert.equal(placesOf(a).counter[0].id,h.floors[1].rooms.find(r=>r.name==='Living space')!.id);
  assert.deepEqual(placesOf(a).seating,[]);
});

const near=(a:readonly number[],b:readonly number[])=>assert.ok(a.length===b.length&&a.every((v,i)=>Math.abs(v-b[i])<.02),`${a} is not ${b}`);
test('the walls beside a flight are found on both floors, on the side of the stairs only',()=>{
  const h=house(),ground=levelPlan(h,1),spans=stairWalls(ground),k=(a:Pt,b:Pt)=>ground.walls.findIndex(w=>w.wall.a[0]===a[0]&&w.wall.a[1]===a[1]&&w.wall.b[0]===b[0]&&w.wall.b[1]===b[1]);
  // The partition at x = 6 runs up the sheet: the first flight climbs on its right, from 1 to 5 m, and the finish ends at the corners.
  const middle=spans[k([6,0],[6,8])];
  assert.equal(middle.left.length,0);
  assert.equal(middle.right.length,1);
  near(middle.right[0],[.15,5.55]);
  // The second flight climbs along the partition at y = 4, below it: from the door to the corner.
  const cross=spans[k([0,4],[6,4])];
  assert.equal(cross.left.length,0);
  assert.equal(cross.right.length,1);
  assert.ok(cross.right[0][0]<1&&Math.abs(cross.right[0][1]-5.95)<.02,`${cross.right}`);
  // The stairs from the cellar arrive beside the outer wall.
  const outer=spans[k([12,0],[12,8])];
  assert.equal(outer.right.length,0);
  assert.equal(outer.left.length,1);
  assert.ok(stairWalls(levelPlan(h,2)).some(s=>s.left.length+s.right.length>0),'the well on the floor above has its walls too');
  assert.ok(stairWalls(levelPlan({...h,floors:h.floors.map(f=>({...f,flights:[]}))},1)).every(s=>!s.left.length&&!s.right.length));
});
