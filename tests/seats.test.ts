import assert from 'node:assert/strict';
import test from 'node:test';
import { Mesh,Raycaster,Texture,Vector3,type Object3D } from 'three';
import { sampleHouse } from '../src/app/sample';
import type { GardenScans } from '../src/kit/assets';
import { Batch } from '../src/kit/batch';
import type { Seat as Look } from '../src/kit/designLibrary';
import { chairsAt } from '../src/kit/diningFit';
import { furnish } from '../src/kit/interiors';
import { buildIsland } from '../src/kit/islands';
import { islandSeats } from '../src/kit/kitchenFit';
import { armchair } from '../src/kit/seating';
import { fittingsMesh,yardMaterials } from '../src/kit/yard';
import { fit,type YardPiece } from '../src/kit/yardPlans';
import type { House,Piece,Pt } from '../src/house/model';
import { layoutOf,placed,Walk,type Pose } from '../src/house/nav';
import { layAreas } from '../src/house/regions';
import { roomAt } from '../src/house/rooms';
import { levelPlan } from '../src/house/shell';
import { perchFor,placeOfSeat,seatAt,seatNear,seatsOfFitting,seatsOfPiece,seatsOn,type Seat } from '../src/tour/seats';
import { builtFloor,testPalette } from './builtFloor';

const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const walkIn=(h:House)=>new Walk(h,{ground:[],blocks:[]},p=>p.k==='dining'?chairsAt(p):p.k==='island'?islandSeats(p):[]);
const floorOf=(h:House,i:number)=>({plan:levelPlan(h,i),pieces:h.floors[i].pieces.map(p=>placed(p,layoutOf(h)[p.id])),design:h.design});
const house=sampleHouse(),walk=walkIn(house),seats=house.floors.flatMap((_,i)=>seatsOn(floorOf(house,i)));
const forward=(yaw:number):Pt=>[-Math.sin(yaw),Math.cos(yaw)];
/** The surfaces of a piece below a point, from above. */
function under(root:Object3D,[x,y]:Pt,floor=0){
  const all:Object3D[]=[];
  root.updateWorldMatrix(true,true);root.traverse(o=>{if(o instanceof Mesh)all.push(o);});
  // A bench has gaps between its slats.
  return [0,.05].flatMap(by=>new Raycaster(new Vector3(x,floor+3,-y-by),new Vector3(0,-1,0)).intersectObjects(all,false).map(h=>h.point.y-floor)).sort((a,b)=>b-a);
}
/** His weight presses the cushion down, but he neither floats nor sinks through it. Pillows, arms and tables are higher. */
const fits=(s:Seat,surfaces:number[],what:string)=>{
  const surface=surfaces.find(h=>h<s.form.top+.05);
  assert.ok(surface!==undefined&&surface-s.form.top>-.012,`${what}: the seat is at ${s.form.top}, its surface at ${surface?.toFixed(3)}`);
};

test('every seat of the house lies on the cushion that is built there',()=>{
  const kinds=new Set<string>();
  for(const i of [0,1]){
    const m=builtFloor(i),here=seatsOn(m);
    for(const s of here){
      const node=m.furniture.children.find(o=>o.userData.piece===s.unit.id)!,{x,y,a}=placeOfSeat(s),r=a*Math.PI/180;
      // On a bed one sits a hand inside its edge.
      const at:Pt=s.bunk?[x-Math.sin(r)*.12,y+Math.cos(r)*.12]:[x,y];
      fits(s,under(node,at,m.plan.z),`${s.kind} of ${s.unit.k}`);kinds.add(s.kind);
    }
  }
  for(const kind of ['sofa','armchair','chair','desk','stool','bench','toilet','bed','garden'])assert.ok(kinds.has(kind),`No ${kind} in the sample house`);
});
test('so do the seats of every other design of that furniture',()=>{
  const p=testPalette(),piece=(k:Piece['k'],w:number,d:number,style=0,more:Partial<Piece>={}):Piece=>({id:'t',k,x:0,y:0,w,d,a:0,style,...more}),made=(i:Piece,sofa?:Look['sofa'])=>{const b=new Batch();furnish(b,i,p,2.6,sofa);return b.finish(i.k);};
  const check=(i:Piece,root:Object3D,what:string,change?:(s:Seat)=>Seat)=>{
    const list=seatsOfPiece(i,0,{});
    assert.ok(list.length,what);
    for(const s of change?list.map(change):list){const {x,y,a}=placeOfSeat(s),r=a*Math.PI/180;fits(s,under(root,s.bunk?[x-Math.sin(r)*.12,y+Math.cos(r)*.12]:[x,y]),what);}
  };
  for(const i of [piece('sofa',2.2,.95),piece('sofa',3,.95,3),piece('lounge',.7,.75),piece('armchair',.8,.8,2),piece('patioSeat',.8,.78),piece('shoeBench',1.3,.4),piece('dining',2,1,1),piece('dining',1.4,1.4),piece('bed',1.6,2),piece('bed',.9,2,1),piece('bed',1.8,2.1,2),piece('desk',1.4,.7)])check(i,made(i),` ${i.style}`);
  for(const profile of ['bench','modular'] as const){
    const i=piece('sofa',2.4,.95),style={bench:{edge:-.5*.95,top:.452},modular:{edge:-.49*.95,top:.425}}[profile];
    check(i,made(i,profile),`sofa, ${profile}`,s=>({...s,form:{...s.form,...style}}));
  }
  const i=piece('armchair',.8,.82),b=new Batch();
  armchair(b,i.w,i.d,p,'sling',1);
  const [sling]=seatsOfPiece(i,0,{chairs:'sling'}),cloth=under(b.finish('Sling'),[0,0]).find(h=>h<.5)!;
  // The slung cloth gives way: he hangs in it a little deeper.
  assert.ok(Math.abs(cloth-sling.form.top)<.04,`sling: ${cloth}`);
  for(const i of [piece('island',2.6,1,0,{fit:'oak'}),piece('island',2.4,.95,1,{fit:'pine'})])check(i,buildIsland(i,2.6,{...p,profile:'slab'},{}),`island ${i.fit}`);
});
test('the seats of the garden lie on the furniture of the garden',()=>{
  const p=testPalette(),scan=()=>new Texture(),m=yardMaterials(p,{ground:{grass:scan(),grassN:scan(),soil:scan(),soilN:scan()},stone:{face:scan(),reliefA:scan(),reliefB:scan(),teak:scan()}} as unknown as GardenScans);
  for(const [k,w,d] of [['stool',.38,.38],['chair',.5,.54],['sofa',2.39,.84],['armchair',.8,.78],['lounge',.72,.86],['bench',1.3,.42],['sunbed',.68,1.94]] as [YardPiece,number,number][]){
    const f=fit(k,3,-2,w,d,.7,35),list=seatsOfFitting(f,0,0);
    assert.ok(list.length,k);
    for(const s of list){
      const {x,y,a}=placeOfSeat(s),r=a*Math.PI/180;
      fits(s,under(fittingsMesh({fittings:[f]},p,m),s.bunk?[x-Math.sin(r)*.12,y+Math.cos(r)*.12]:[x,y]),k);
    }
  }
});
test('at a table and at a counter one faces it, with the edge in front',()=>{
  for(const s of seats.filter(s=>s.table)){
    const perch=perchFor(s,170,walk)!,[u,v]=forward(perch.yaw);
    assert.ok(perch,`No way to the ${s.kind}`);
    const {x,y}=s.unit,[hx,hy]=perch.hip;
    assert.ok((x-hx)*u+(y-hy)*v>-.02,`The ${s.kind} at ${hx.toFixed(2)}, ${hy.toFixed(2)} turns away from its table`);
    assert.ok(perch.table&&perch.table.ahead>.1&&perch.table.ahead<.6,`The edge is ${perch.table?.ahead} m before his hip`);
  }
});
test('one can get to every kind of seat, and stands on free floor of the same room before it',()=>{
  const used=new Set<string>();
  for(const s of seats)for(const cm of [120,160,200]){
    walk.stature=cm/100;
    const perch=perchFor(s,cm,walk);
    assert.ok(perch,`${s.kind} ${cm}`);
    const [at]=perch.path,rooms=house.floors[s.level];
    assert.ok(walk.standing(s.level,...at),`${s.kind} ${cm}: stands in something`);
    if(!s.bunk)assert.equal(roomAt(rooms,...at)?.id,roomAt(rooms,...perch.hip)?.id,`${s.kind} ${cm}: comes from another room`);
    near(perch.floor,walk.plans[s.level].z);
    // From there he finds the seat again by himself.
    const from:Pose={x:at[0],y:at[1],h:perch.floor,level:s.level},again=perchFor(s,cm,walk,from);
    if(again)used.add(s.kind);
  }
  walk.stature=1.6;
  assert.deepEqual([...new Set(seats.map(s=>s.kind))].filter(k=>!used.has(k)),[]);
});
test('taller people sit further forward, and nobody leans through the back rest',()=>{
  const sofa=seats.find(s=>s.kind==='sofa')!,i=placeOfSeat(sofa),r=i.a*Math.PI/180;
  const back=(cm:number)=>{const [x,y]=perchFor(sofa,cm,walk)!.hip;return -(x-i.x)*Math.sin(r)+(y-i.y)*Math.cos(r)+.17*cm/182;};
  for(const cm of [100,120,160,200])assert.ok(back(cm)<=sofa.form.back!+.001,`${cm} cm: his back is at ${back(cm).toFixed(3)}, the rest at ${sofa.form.back}`);
  assert.ok(back(100)<back(160)-.05);
});
test('a seat follows its piece when that is moved, turned and resized',()=>{
  const sofa=house.floors[0].pieces.find(p=>p.k==='sofa')!,edit={dx:-20,dy:35,turn:30,scale:90},moved=placed(sofa,edit);
  const before=seatsOfPiece(sofa,0,{}),after=seatsOfPiece(moved,0,{});
  assert.equal(after.length,before.length);
  after.forEach((s,k)=>{
    const a=placeOfSeat(s),b=placeOfSeat(before[k]),r=Math.PI/6,dx=(b.x-sofa.x)*.9,dy=(b.y-sofa.y)*.9;
    near(a.x,sofa.x-.2+dx*Math.cos(r)-dy*Math.sin(r));near(a.y,sofa.y+.35+dx*Math.sin(r)+dy*Math.cos(r));near(a.a-b.a,30);
  });
  const h:House={...house,layouts:{...house.layouts,active:'A',A:{[sofa.id]:edit}}},w=walkIn(h),perch=perchFor(seatsOn(floorOf(h,0)).find(s=>s.kind==='sofa')!,170,w)!;
  near(perch.yaw,moved.a*Math.PI/180+Math.PI);near(perch.top,before[0].form.top*.9);
  assert.deepEqual(seatsOfPiece(placed(sofa,{...edit,gone:true}),0,{}),[]);
});
test('a stool that is pulled out takes its seat with it',()=>{
  const island=house.floors[0].pieces.find(p=>p.k==='island')! as Piece,[tight]=seatsOfPiece(island,0,{}),[out]=seatsOfPiece(island,0,{stools:{[island.id]:[30]}});
  near(Math.hypot(out.at[0]-tight.at[0],out.at[1]-tight.at[1]),.3);near(tight.table!.edge-out.table!.edge,.3);
});
test('a chair is drawn out for him only as far as the wall behind it allows',()=>{
  const bare:House={...house,floors:[{...house.floors[0],walls:[],rooms:[],pieces:[],flights:[]}],ground:0},ground=layAreas([{poly:[[-4,-4],[4,-4],[4,4],[-4,4]] as Pt[],tag:1}]);
  const [seat]=seatsOfPiece({id:'d',k:'desk',x:0,y:0,w:1.3,d:.6,a:0,style:0},0,{}),behind=(y:number)=>perchFor(seat,200,new Walk(bare,{ground,blocks:[{x:0,y,c:1,s:0,u:.3,v:.05,low:0,high:3}]}))?.pull??0;
  const free=perchFor(seat,200,new Walk(bare,{ground,blocks:[]}))!.pull!;
  assert.ok(free>.15&&free<.3);near(behind(-1.6),free);assert.ok(behind(-.78)<free-.05);assert.equal(behind(-.62),0);
});
test('he means the seat that he looks at, and none on another floor',()=>{
  const sofa=seats.find(s=>s.kind==='sofa')!,perch=perchFor(sofa,170,walk)!,from:Pose={x:perch.path[0][0],y:perch.path[0][1],h:0,level:0};
  assert.equal(seatNear(seats,from,perch.yaw+Math.PI,170,walk)?.seat.unit.id,sofa.unit.id);
  assert.notEqual(seatNear(seats,from,perch.yaw,170,walk)?.seat.unit.id,sofa.unit.id);
  assert.equal(seatNear(seats,{...from,h:.7},perch.yaw+Math.PI,170,walk),undefined);
  assert.ok(!seatNear(seats.filter(s=>s.level===1),from,perch.yaw+Math.PI,170,walk));
});
test('somebody who is brought to a sofa sits on it, and nowhere if there is none',()=>{
  const sofa=house.floors[0].pieces.find(p=>p.k==='sofa')!,here=seats.filter(s=>s.level===0);
  assert.equal(seatAt(here,[sofa.x,sofa.y],160,walk)?.seat.unit.id,sofa.id);
  assert.equal(seatAt(here,[sofa.x+40,sofa.y],160,walk),undefined);
});
test('nobody sits down through a wall',()=>{
  const g=layAreas([{poly:[[-4,-4],[4,-4],[4,4],[-4,4]] as Pt[],tag:1}]),wall={x:0,y:-1,c:1,s:0,u:3,v:.05,low:0,high:3};
  const bare:House={...house,floors:[{...house.floors[0],walls:[],rooms:[],pieces:[],flights:[]}],ground:0},w=new Walk(bare,{ground:g,blocks:[wall]});
  const [seat]=seatsOfPiece({id:'c',k:'armchair',x:0,y:0,w:.8,d:.8,a:0,style:0},0,{});
  assert.equal(perchFor(seat,170,w,{x:0,y:-1.4,h:0,level:0}),undefined);
  w.shut=[];assert.ok(perchFor(seat,170,new Walk(bare,{ground:g,blocks:[]}),{x:0,y:-1.4,h:0,level:0}));
});
