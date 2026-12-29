import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultFactors } from '../src/costs/assumptions';
import { measure } from '../src/costs/amounts';
import { bill,projectOf } from '../src/costs/bill';
import { floorNames } from '../src/costs/choices';
import { compareGrades,csv,estimate,pricesFor } from '../src/costs/estimate';
import { gardenPlan } from '../src/garden/compose';
import { priceKeys,prices,sources } from '../src/costs/prices';
import { dayOf,isoOf,nextStart,working,type Task } from '../src/costs/schedule';
import { gradesOf,readCostSettings,sameGrade,tidy,type CostSettings } from '../src/costs/settings';
import { grades,specIds } from '../src/costs/specs';
import { rule } from '../src/costs/stages';
import { takeoff,type GapKind } from '../src/costs/takeoff';
import { areaOf,inside,mm } from '../src/house/geometry';
import { defaultSite,emptyHouse,levelNames,type Flight,type Floor,type House,type Opening,type Piece,type PieceKind,type Pt,type RoomUse,type Wall } from '../src/house/model';
import { refreshRooms,setUse } from '../src/house/rooms';
import { stairOf } from '../src/house/stairs';

// ---------- Houses ----------
let n=0;
const wall=(a:Pt,b:Pt,t=.2,openings:Opening[]=[],more:Partial<Wall>={}):Wall=>({id:`w${n++}`,a,b,t,kind:'wall',openings,...more});
const gap=(kind:Opening['kind'],at:number,w:number,h:number,sill=0):Opening=>({id:`o${n++}`,kind,at,w,h,sill});
const piece=(k:PieceKind,x:number,y:number,w:number,d:number,more:Partial<Piece>={}):Piece=>({id:`p${n++}`,k,x,y,w,d,a:0,style:0,...more});
const box=(x:number,y:number,X:number,Y:number,t:number,[south=[],east=[],north=[],west=[]]:Opening[][]=[])=>
  [wall([x,y],[X,y],t,south),wall([X,y],[X,Y],t,east),wall([X,Y],[x,Y],t,north),wall([x,Y],[x,y],t,west)];
function floor(name:Pick<Floor,'id'|'tag'|'name'>,walls:Wall[],uses:[number,number,RoomUse][],more:Partial<Floor>={}):Floor{
  const rooms=refreshRooms([],walls).map(r=>{const use=uses.find(([x,y])=>inside(r.poly,x,y));return use?setUse(r,use[2]):r;});
  return {...name,rise:3.1,clear:2.8,walls,pieces:[],flights:[],...more,rooms:[...rooms,...more.rooms??[]]};
}
const houseOf=(floors:Floor[],ground=0,more:Partial<House>={}):House=>({...emptyHouse(),floors,ground,...more});
const [G]=levelNames(0,0);

/** One storey of 12 × 8 m along the axes: two bedrooms and a bathroom behind a living room with the kitchen. */
function bungalow(more:Partial<House>={},rooms=true):House{
  const walls=[...box(0,0,12,8,.2,[[gap('window',1,1.4,1.2,1),gap('window',9,1.4,1.2,1)],[],[gap('sliding',1.5,3,2.4)],[gap('entrance',1,1,2.2)]]),
    wall([0,4],[12,4],.1,[gap('door',3,.8,2.1),gap('door',5.2,.8,2.1),gap('door',9,.8,2.1)]),wall([4.5,0],[4.5,4],.1),wall([7,0],[7,4],.1)];
  const g=floor(G,walls,[[2,2,'bedroom'],[6,2,'bath'],[9,2,'bedroom'],[6,6,'living']],{pieces:[
    piece('toilet',5,.5,.4,.65),piece('vanity',5.8,.4,.8,.45),piece('shower',6.5,.6,.9,.9),piece('kitchen',9,7.6,3.6,.6),piece('island',9,6,2,.9),piece('closet',2,3.6,2,.6)]});
  return houseOf([rooms?g:{...g,rooms:[]}],0,more);
}
const stair=(id:string,y=1):Flight=>({id,path:[[1.2,y],[1.2,y+4]],w:1,rail:1});
/** Basement and ground floor of 10 × 8 m, a first floor of 10 × 5 m behind a terrace, a lift through all of them and a light well. */
function villa(more:Partial<House>={},terrace=true):House{
  const [B,,F]=levelNames(1,1),shaft=()=>[wall([8.4,8],[8.4,6],.2,[gap('opening',.5,.9,2.1)]),wall([8.4,6],[10,6])],lift=()=>piece('lift',9.25,7,1.3,1.6);
  const b=floor(B,[...box(0,0,10,8,.3,[[],[],[gap('window',4,2,1.4,1)]]),...shaft(),wall([10,8],[10,9.5],.3),wall([10,9.5],[4,9.5],.3),wall([4,9.5],[4,8],.3),wall([4,0],[4,8],.2,[gap('door',6,.9,2.1)])],
    [[2,5,'hall'],[6,4,'cinema'],[9.2,7,'lift'],[7,9,'well']],{rise:3,clear:2.7,flights:[stair('s0')],pieces:[lift()]});
  const g=floor(G,[...box(0,0,10,8,.2,[[gap('entrance',3,1.1,2.3)],[gap('window',1,1.5,1.2,1)],[gap('sliding',3,4,2.6)]]),...shaft(),wall([6.5,0],[6.5,3.4]),wall([6.5,3.4],[10,3.4],.2,[gap('door',.5,.9,2)]),
    wall([4,0],[4,2],.1),wall([2.4,2],[4,2],.1,[gap('door',.4,.8,2.1)]),wall([2.4,0],[2.4,2],.1)],[[8,2,'safe'],[3.2,1,'wc'],[5,5,'living'],[9.2,7,'lift']],
    {flights:[stair('s1',3.4)],pieces:[lift(),piece('toilet',3,.5,.4,.65),piece('vanity',3.7,.5,.5,.4),piece('kitchen',5,.4,2,.6,{parts:[{k:'sink',at:.5}]}),piece('fridge',6.1,.4,.8,.6),piece('outdoorKitchen',5,10,2,.6)]});
  const f=floor(F,[...box(0,3,10,8,.2,[[gap('sliding',6,2.4,2.4),gap('door',4.4,.9,2.2)],[],[gap('window',4,1.6,1.2,1)]]),...shaft(),wall([4,3],[4,8],.1,[gap('double',.4,1.5,2.1)]),wall([4,6],[8.4,6],.1,[gap('door',2,.8,2.1)])],
    [[2,5,'hall'],[7,4.5,'bedroom'],[6,7,'bath'],[9.2,7,'lift']],{rooms:terrace?[{id:'t',name:'Terrace',use:'terrace',poly:[[-.1,-.1],[10.1,-.1],[10.1,2.9],[-.1,2.9]]}]:[],
      pieces:[lift(),piece('toilet',5,7.5,.4,.65),piece('vanity',6,7.6,1.2,.45),piece('bath',7.5,7.4,1.7,.75),piece('closet',9.6,4.5,2,.6,{a:90})]});
  return houseOf([b,g,f],1,more);
}
const start={start:'2027-01-03'},close=(a:number,b:number,within=.005,what='')=>assert.ok(Math.abs(a-b)<=within,`${what} ${a} should be ${b}`);
const lines=(h:House,c:CostSettings=start)=>new Map(estimate(h,c).rows.map(r=>[r.key,r]));
const total=(list:readonly number[])=>list.reduce((a,b)=>a+b,0);
const kinds=(h:House,...of:GapKind[])=>takeoff(h).levels.flatMap(l=>l.gaps.filter(g=>of.includes(g.kind)));

// ---------- Quantities ----------
test('a bungalow measures what one works out by hand',()=>{
  const h=bungalow(),t=takeoff(h),[l]=t.levels,a=measure(t,defaultFactors),[s]=a.storeys;
  // The axes are 12 × 8 m and the outer walls 20 cm thick.
  close(l.gross,12.2*8.2);close(l.rim,2*(12.2+8.2));close(l.net.bedroom!,(4.35+4.85)*3.85);close(l.net.bath!,2.4*3.85);close(l.net.living!,11.8*3.85);
  const openings=2*1.4*1.2+3*2.4+1*2.2,doors=3*.8*2.1;
  close(s.block,40*2.9-openings);close(s.blockRun,40);close(s.partition,(11.8+2*3.85)*2.9-doors);close(s.facade,40.8*3.1-openings);
  // Around the bathroom: tiles up to 2.40 m and plaster above them.
  const bath=2*(2.4+3.85);
  close(s.tiles,bath*2.4-.8*2.1);
  // Doors show on both sides, one of them in the bathroom.
  close(s.plaster,2.8*(2*(4.35+3.85)+2*(4.85+3.85)+2*(11.8+3.85))-openings-5*.8*2.1+bath*.4);
  close(s.skirting,2*(4.35+3.85)+2*(4.85+3.85)+2*(11.8+3.85)-5*.8-3-1,.005,'without doors and the bathroom');
  close(l.roof,l.gross);close(l.parapet,l.rim);close(l.slab,l.gross);close(l.ceiling,l.net.bedroom!+l.net.bath!+l.net.living!);
  close(a.plinth.volume,l.gross*.3);close(a.dig,l.gross*(.1+.05+.2+.3-.15));assert.equal(a.backfill+a.raft.area+a.shoring,0);
});
test('a plan without rooms is measured from its walls, and without anything there is nothing',()=>{
  const [l]=takeoff(bungalow({},false)).levels,marked=takeoff(bungalow()).levels[0];
  close(l.gross,marked.gross);close(l.net.room!,total(Object.values(marked.net)));close(l.rim,marked.rim);
  for(const h of [emptyHouse(),houseOf([floor(G,[],[])]),houseOf([floor(G,[wall([0,0],[5,0]),wall([5,0],[5,4])],[])])]){
    const e=estimate(h,start);
    assert.equal(e.rows.length,0);assert.equal(e.totals.gross,0);assert.ok(e.months.length>0&&e.tasks.size>0);
  }
  // Settings for a house that is still empty stay usable.
  assert.equal(estimate(emptyHouse(),{...start,custom:[{id:'c1',section:'soft',title:'x',unit:'',qty:2,price:50,stage:'slab7'}]}).totals.soft,100);
});
test('slanted walls are exact up to the tips of their corners',()=>{
  // Axes 8 × 6 m with one corner cut off by a wall of 5 m.
  const points:Pt[]=[[0,0],[8,0],[8,3],[4,6],[0,6]],h=houseOf([floor(G,points.map((p,i)=>wall(p,points[(i+1)%5])),[[2,2,'living']])]);
  const [l]=takeoff(h).levels,corners=3+.5+1/3;
  close(l.gross,42+26*.1+.01*corners);close(l.rim,26+.2*corners);close(l.net.living!,42-26*.1+.01*corners);
  close(total(l.faces.map(f=>f.run)),26-.2*corners);close(total(l.runs.map(r=>r.run)),26);
});
test('storeys, slabs and terraces fit on top of each other',()=>{
  const h=villa(),t=takeoff(h),[b,g,f]=t.levels,shaft=1.4*1.8,hole=(i:number)=>total(stairOf(h.floors[i].flights[0],h.floors[i].rise).holes.map(p=>areaOf(p)));
  close(b.gross,10.3*8.3);close(g.gross,10.2*8.2);close(f.gross,10.2*5.2);close(t.gross,b.gross+g.gross+f.gross);
  assert.ok(hole(0)>1.5&&hole(1)>1.5);
  close(b.slab,b.gross-shaft-hole(0));close(g.slab,g.gross-shaft-hole(1));close(f.slab,f.gross);
  close(f.net.terrace!,10.2*3);assert.equal(g.roof,0);close(f.roof,f.gross);close(t.balustrade,10.2+2*3,.05);
  // Without the terrace the front of the ground floor is a roof with its own parapet.
  const [,bare]=takeoff(villa({},false)).levels;
  close(bare.roof,10.2*3);close(bare.parapet,10.2+2*3);
  // The hall ends where the stairs come up.
  close(f.net.hall!,3.85*4.8-hole(1));
  assert.equal(t.fittings.lifts,1);assert.deepEqual([...t.fittings.kitchens],[0,1,0]);
  assert.equal(t.stairs.flights.length,2);assert.equal(t.stairs.flights[1].risers,Math.round(3.1/stairOf(h.floors[1].flights[0],3.1).step));
  assert.ok(t.stairs.rail>8);
});
test('a basement is dug out, walled and sealed',()=>{
  const h=villa(),t=takeoff(h),a=measure(t,defaultFactors),[b]=a.storeys,well=6.3*1.5;
  close(t.levels[0].base,10.3*8.3+well);close(t.levels[0].soil,2*(10.3+8.3+1.5));
  close(a.depth,3+.1+.05+.2+.4-.15);
  // The same outline, 80 cm wider all around.
  const pit=11.9*9.9+7.9*1.5;
  close(a.pit,pit);close(a.dig,pit*a.depth*1.08);close(a.backfill,a.dig-(10.3*8.3+well)*a.depth);
  close(b.shell.volume,(36*2.8-2*1.4)*.3);close(b.bearing.volume,((7.7+1.85+1.45)*2.8-2*.9*2.1)*.2,.005,'inner walls of 20 cm');
  close(a.soilFace,2*(10.3+8.3+1.5)*(3+.4));
  assert.equal(a.shoring+a.neighbour,0);
  // One metre from the boundary there is no room for a slope, and at the boundary stands the house next door.
  const tight=measure(takeoff(villa({site:{...defaultSite,left:1}})),defaultFactors),semi=villa({site:{...defaultSite,left:0}}),joined=measure(takeoff(semi),defaultFactors);
  close(tight.shoring,8.3+3);close(joined.neighbour,8.3);assert.equal(joined.shoring,0);
  close(takeoff(semi).levels[1].rim,2*10.2+8.2,.005,'no facade against the neighbour');
  const keys=lines(semi);
  assert.ok(keys.has('underpin')&&!keys.has('piles')&&lines(villa({site:{...defaultSite,left:1}})).has('piles'));
  // A second basement below half of the first: its storey is dug through both.
  const [B2,B1]=levelNames(2,0),deep=houseOf([floor(B2,box(0,0,5,8,.3),[],{rise:3}),floor(B1,box(0,0,10,8,.3),[],{rise:3}),floor(G,box(0,0,10,8,.2),[])],2),d=measure(takeoff(deep),defaultFactors);
  close(d.dig,(11.9*9.9*3+6.9*9.9*3+11.9*9.9*.6)*1.08);close(d.raft.area,10.3*8.3);
  assert.deepEqual(floorNames(deep),['מרתף 2','מרתף 1','קומת קרקע']);
});
test('a pitched roof counts its slopes, eaves and gables',()=>{
  const roof={kind:'gable',pitch:40,eaves:.5,ridge:'auto',vaulted:false} as const,plan=(more:object={}):House=>houseOf([floor(G,box(0,0,10,8,.2),[[5,4,'living']])],0,{roof:{...roof,...more}});
  const t=takeoff(plan()),grade=Math.hypot(1,.4),flat=takeoff(houseOf([floor(G,box(0,0,10,8,.2),[[5,4,'living']])]));
  // The model lets its roof begin 2 mm outside the walls, so that there is no crack.
  const roofed=(q:typeof t,pitched:number,eave:number,gables:number)=>{close(q.roof.pitched,pitched,.06);close(q.roof.eave,eave,.02);close(q.roof.gables,gables,.02);};
  roofed(t,11.2*9.2*grade,2*11.2,2*.4*8.2**2/4);assert.equal(t.levels[0].roof,0);
  close(measure(t,defaultFactors).storeys[0].facade-measure(flat,defaultFactors).storeys[0].facade,t.roof.gables);
  const hip=takeoff(plan({kind:'hip'}));
  roofed(hip,11.2*9.2*grade,2*(11.2+9.2),0);
  // Two wings of 5.20 and 4.20 m, each of them with a gable at its end.
  const corners:Pt[]=[[0,0],[10,0],[10,5],[4,5],[4,9],[0,9]],wings=(vaulted:boolean)=>takeoff(houseOf([floor(G,corners.map((p,i)=>wall(p,corners[(i+1)%6])),[[2,2,'living']])],0,{roof:{...roof,vaulted}}));
  roofed(wings(false),(11.2*6.2+5.2*4)*grade,2*(11.2+10.2)-6.2-5.2,.4*(5.2**2+4.2**2)/4);
  assert.equal(wings(true).levels[0].slab+wings(true).roof.gables,0);
  // Open rafters: no slab, and the end walls go up to the ridge.
  const open=takeoff(plan({vaulted:true})),ends=open.levels[0].runs.filter(r=>r.lift>1);
  assert.equal(open.levels[0].slab+open.levels[0].ceiling,0);assert.equal(ends.length,2);close(ends[0].lift,.4*2*(8+.4),.02);
  const a=lines(plan()),b=lines(plan({vaulted:true}));
  assert.ok(a.has('roofFrame')&&a.has('slab0')&&!a.has('flatRoof')&&b.has('roofFrame')&&!b.has('slab0'));
});
test('openings are told apart by kind and size',()=>{
  const h=villa();
  assert.deepEqual([kinds(h,'window').length,kinds(h,'sliding').length,kinds(h,'glazed').length,kinds(h,'door').length,kinds(h,'double').length,kinds(h,'entrance').length,kinds(h,'passage').length],[3,2,1,4,1,1,3]);
  const r=lines(h);
  close(r.get('vitrines')!.count,4*2.6+2.4*2.4);
  // The window of the safe room is a steel one, and its door is priced with it.
  close(r.get('windows')!.count,2*1.4+1.6*1.2+.9*2.2);assert.equal(r.get('safeFit')!.count,1);assert.equal(r.get('doors')!.count,3+2);assert.equal(r.get('entries')!.count,1);
});
test('fixtures follow the chosen layout of the furniture',()=>{
  const h=villa(),kitchen=h.floors[1].pieces.find(p=>p.k==='kitchen')!,toilet=h.floors[1].pieces.find(p=>p.k==='toilet')!;
  const moved={...h,layouts:{active:'A' as const,A:{[kitchen.id]:{dx:0,dy:0,turn:0,scale:150},[toilet.id]:{dx:0,dy:0,turn:0,scale:100,gone:true as const}},B:{}}},r=lines(h),m=lines(moved);
  close(r.get('kitchen')!.count,2.8);close(m.get('kitchen')!.count,3.8);assert.deepEqual([r.get('wc')!.count,m.get('wc')!.count],[2,1]);
  close(r.get('wardrobes')!.count,2*2.6);assert.deepEqual([r.get('tubs')!.count,r.has('screens'),r.get('lift')!.count,r.get('outKitchen')!.count],[1,false,1,1]);
  assert.deepEqual(takeoff(h).missing,[]);
  assert.deepEqual(takeoff(houseOf([{...h.floors[1],pieces:[],flights:[]},h.floors[2]])).missing,['stairs','fixtures','cabinets']);
});
test('the plot is shared out completely',()=>{
  for(const h of [bungalow(),villa(),bungalow({site:{...defaultSite,front:3,rear:25,yard:'lawn'}}),bungalow({site:{...defaultSite,left:0,right:1,rear:4}})]){
    const {grounds:y,footprint}=takeoff(h),pool=y.pool?y.pool.w*y.pool.d:0,round=y.streetWall+y.fence;
    close(footprint+y.driveway+y.paving+y.deck+y.green+y.wells+y.rim+pool,y.area,.01);
    // Nothing is left over but the ground under the walls.
    close(y.rim,round*.2,round*.06+1,'under the walls');
    close(y.area,(y.house.w+h.site.left+h.site.right)*(y.house.d+h.site.front+h.site.rear));
  }
  const {grounds:y}=takeoff(bungalow()),{pool}=gardenPlan(bungalow());
  close(y.pool!.w,pool!.water.X-pool!.water.x);close(y.pool!.d,pool!.water.Y-pool!.water.y);assert.equal(y.spaces,2);close(y.fence,2*y.depth+y.width,1.2);
  const at=(yard:House['site']['yard'],rear:number)=>takeoff(bungalow({site:{...defaultSite,yard,rear}})).grounds;
  assert.equal(at('lawn',20).pool,undefined);assert.equal(at('plan',3).pool,undefined);assert.ok(at('lane',12).pool);
});
test('walls that are off by some millimetres measure the same',()=>{
  const noise=(v:number)=>{const n=Math.sin(v)*43758.5453;return n-Math.floor(n)-.5;};
  const crooked=(h:House,k:number):House=>({...h,floors:h.floors.map((f,i)=>{
    // Corners that belong together move together.
    const at=([x,y]:Pt):Pt=>[mm(x+.01*noise(12.9898*x+78.233*y+i+k)),mm(y+.01*noise(39.346*x+11.135*y+i+7*k))],walls=f.walls.map(w=>({...w,a:at(w.a),b:at(w.b)}));
    return {...f,walls,rooms:[...refreshRooms(f.rooms,walls),...f.rooms.filter(r=>r.use==='terrace')]};
  })});
  const sizes=(h:House)=>{
    const t=takeoff(h),a=measure(t,defaultFactors),of=(value:(s:typeof a.storeys[number])=>number)=>total(a.storeys.map(value));
    return {gross:t.gross,slab:of(s=>s.level.slab),roof:of(s=>s.level.roof),parapet:of(s=>s.level.parapet),soil:of(s=>s.level.soil),facade:of(s=>s.facade),plaster:of(s=>s.plaster),tiles:of(s=>s.tiles),block:of(s=>s.block),
      partition:of(s=>s.partition),shell:of(s=>s.shell.volume),dig:a.dig,backfill:a.backfill,rail:t.stairs.rail,balustrade:t.balustrade,pitched:t.roof.pitched,eave:t.roof.eave,gables:t.roof.gables};
  };
  for(const [h,times] of [[bungalow({roof:{kind:'gable',pitch:40,eaves:.4,ridge:'auto',vaulted:false}}),24],[villa(),6]] as const){
    const right=Object.entries(sizes(h));
    for(let k=1;k<=times;k++){const now:Record<string,number>=sizes(crooked(h,k));for(const [name,v] of right)close(now[name],v,.01*v+.1,`${name} of drawing ${k}`);}
  }
});
test('measuring is not repeated for a change of prices',()=>{
  const h=villa();
  assert.equal(takeoff(h),takeoff({...h,costs:{week:6}}));assert.notEqual(takeoff(h),takeoff({...h,site:{...h.site,left:5}}));
});

// ---------- Bill ----------
test('a house without a part has no lines for it',()=>{
  const small=lines(bungalow({site:{...defaultSite,yard:'lawn'}})),large=lines(villa({design:{pergola:{on:true,width:500,depth:300}}}));
  const parts=['bwalls-1','wells-1','backfill','sealSide','drain','sump','grates','neighbours','slab-1','stairs','treads','stairRails','balconyRails','terraces','slab1','floor1','cellarFloor','cellarAir','safe','safeFit','safeAir',
    'lift','tubs','outKitchen','pool','poolSkin','poolKit','pergola'];
  for(const key of parts){assert.ok(!small.has(key),`${key} in a bungalow`);assert.ok(large.has(key),`${key} in a villa`);}
  for(const h of [small,large])for(const key of ['underpin','piles','roofFrame','gutter','tubs0','gardenWalls','partitions'])assert.ok(!h.has(key),key);
  assert.ok(small.has('safeRoom')&&!small.get('safeRoom')!.on&&!large.has('safeRoom'));
  close(large.get('pergola')!.count,15);
  // Neither is there work or a subject of the specification for it.
  const work=estimate(bungalow({site:{...defaultSite,yard:'lawn'}}),start);
  for(const id of ['piles','sealSide','backfill','poolShell','poolFinish','terraces','walls1','rails'] as const)assert.ok(!work.tasks.has(id),id);
  assert.ok(!work.rows.some(r=>r.spec==='pool'||r.spec==='cellar'||r.spec==='roof'));assert.ok(!pricesFor(work).has('lift')&&!pricesFor(work).has('poolSeal'));
  assert.ok(![...work.tasks.values()].some(t=>/מרתף|בריכה/.test(t.stage.name+t.stage.what)));
});
test('rows, sections, kinds of cost and months add up to the total',()=>{
  // Published prices per m² of a house with its yard. What every house needs once weighs more on a small one.
  for(const [h,most] of [[bungalow(),17000],[villa(),13500]] as const){
    const e=estimate(h,start),{totals:t}=e,rows=total(e.rows.map(r=>r.cost));
    close(t.shell+t.finish+t.soft,rows,.01);close(total(Object.values(t.kinds)),rows,.01);close(total(e.months.map(m=>m.cost)),rows,.01);
    for(const r of e.rows)if(r.on)close(total(r.pieces.map(p=>p.cost)),r.cost,.01,r.key);
    const works=t.shell*1.12+t.finish;
    close(t.net,(works*1.003+t.soft)*1.08,.01);
    assert.equal(new Set(e.rows.map(r=>r.key)).size,e.rows.length);assert.equal(new Set(e.rows.map(r=>r.no)).size,e.rows.length);
    // Municipal fees carry no VAT.
    assert.equal(e.rows.find(r=>r.key==='permit')!.taxed,0);assert.ok(t.vat<t.net*.18&&t.vat>t.net*.17);
    assert.ok(t.net/t.area>6400&&t.net/t.area<most,`${t.net/t.area} per m²`);
  }
});
test('every specification level costs at least as much as the one below, and every price has a use',()=>{
  const pitched=bungalow({roof:{kind:'gable',pitch:40,eaves:.4,ridge:'auto',vaulted:false}}),plain=bungalow(),used=new Set<string>();
  const glazed={...plain,floors:plain.floors.map(f=>({...f,walls:f.walls.map((w,i)=>i===4?{...w,openings:[...w.openings,gap('sliding',10.2,1.4,2.2)]}:w)}))};
  for(const h of [pitched,glazed,villa({design:{pergola:{on:true}}}),villa({site:{...defaultSite,left:1}}),villa({site:{...defaultSite,left:0}})]){
    const e=estimate(h,start),cost=compareGrades(e,start);
    for(const id of specIds)assert.ok(cost[id].low<=cost[id].regular&&cost[id].regular<=cost[id].high,id);
    for(const key of pricesFor(e))used.add(key);
  }
  assert.deepEqual(priceKeys.filter(k=>!used.has(k)),[]);
  for(const k of priceKeys){const {low,value,high,src}=prices[k];assert.ok(low<=value&&value<=high&&sources[src],k);}
});
test('nothing in the texts belongs to one particular house',()=>{
  const texts=[bungalow(),villa(),villa({site:{...defaultSite,left:0}}),villa({site:{...defaultSite,left:1}})].flatMap(h=>{
    const e=estimate(h,start);
    return [...e.rows.flatMap(r=>[r.title,r.how,r.note??'']),...[...e.tasks.values()].flatMap(t=>[t.stage.name,t.stage.what,t.stage.check??'']),...Object.values(prices).flatMap(p=>[p.label,p.note??''])];
  });
  for(const text of texts)assert.doesNotMatch(text,/צפוני|דרומי|מזרחי|מערבי|שני הבתים|שתי משפחות|Main|undefined|NaN|null/);
});
test('finishes picked in the studio show up in the bill',()=>{
  const plain=lines(bungalow()),h=bungalow({design:{stones:{F:{stone:'jerusalem-gold',finish:'rock',laying:'courses'}},worktop:'marble',styles:{floor:{G:'parquet',gone:'walnut'},glazing:{G:'belgian'}}}}),r=lines(h);
  // A chosen stone covers the whole ground floor instead of a share of the facade.
  assert.match(r.get('stone')!.title,/Jerusalem Gold/);close(r.get('stone')!.count,measure(takeoff(h),defaultFactors).storeys[0].facade);assert.ok(plain.get('stone')!.count<r.get('stone')!.count/5);
  assert.match(r.get('floor0')!.title,/Oak herringbone/);assert.doesNotMatch(r.get('floor0')!.title,/walnut/i);assert.match(r.get('vitrines')!.title,/Belgian/);assert.match(r.get('worktops')!.title,/שיש/);
  assert.equal(plain.get('worktops')!.title,'משטחי עבודה');
});
test('a changed price, quantity or line changes only what it should',()=>{
  const h=villa(),base=estimate(h,start),e=(c:CostSettings)=>estimate(h,{...start,...c}),row=(x:typeof base,key:string)=>x.rows.find(r=>r.key===key)!;
  const dearer=e({prices:{rebar:4300}});
  close(dearer.totals.shell-base.totals.shell,base.facts.steel*1.04*1000,1,'1,000 more per ton');close(dearer.totals.finish,base.totals.finish,.01);
  close(row(e({lines:{dig:{qty:100}}}),'dig').cost,100*row(base,'dig').unitPrice);close(row(e({lines:{dig:{price:50}}}),'dig').cost,row(base,'dig').count*50);
  assert.equal(row(e({lines:{dig:{on:false}}}),'dig').cost,0);assert.equal(row(e({lines:{dig:{qty:0}}}),'dig').cost,0);close(row(e({lines:{dig:{qty:0}}}),'dig').unitPrice,row(base,'dig').unitPrice);
  assert.equal(row(base,'solar').cost,0);assert.ok(row(e({lines:{solar:{on:true}}}),'solar').cost>0);
  const added={id:'c1',section:'finish' as const,title:'גנרטור',unit:'יח׳',qty:2,price:500,stage:'tests' as const};
  close(e({custom:[added]}).totals.finish-base.totals.finish,1000);
  assert.ok(e({factors:{slab:.3}}).facts.concrete>base.facts.concrete+10);
});

// ---------- Schedule ----------
const before=(t:Task)=>t.stage.after.map(r=>{const [,id,sign,lag]=rule.exec(r)!;return {id,sign,lag:Number(lag??0)};});
test('the work has an order without circles, on working days only',()=>{
  const [B2,B1,,F1,F2]=levelNames(2,2),tower=houseOf([B2,B1,G,F1,F2].map((l,i)=>floor(l,box(0,0,10,8,.2),[],i<4?{flights:[stair(`f${i}`)]}:{})),2);
  for(const h of [bungalow(),villa(),tower,emptyHouse(),villa({site:{...defaultSite,left:1}}),bungalow({roof:{kind:'gable',pitch:40,eaves:.4,ridge:'auto',vaulted:true}})]){
    const {tasks,rows}=estimate(h,start),seen=new Set<string>();
    for(const [id,t] of tasks){
      assert.equal(t.dates.length,t.days,id);
      for(const day of t.dates)assert.ok(working(day,5),`${id} works on ${isoOf(day)}`);
      if(id!=='design')assert.ok(t.stage.after.length>0,id);
      for(const {id:first,sign,lag} of before(t)){
        assert.ok(seen.has(first),`${id} before ${first}`);
        if(sign!=='~')assert.ok(t.start>tasks.get(first as typeof id)!.end+lag,`${id} after ${first}`);
      }
      seen.add(id);
    }
    assert.ok(tasks.get('movein')!.critical);
    for(const r of rows)assert.ok(tasks.has(r.stage as Task['id'])||['shellRun','finishRun','supervision','living'].includes(r.stage),`${r.key} in ${r.stage}`);
  }
  const order=[...estimate(tower,start).tasks.keys()].filter(id=>/^(walls|slab)/.test(id));
  assert.deepEqual(order,['walls-2','slab-2','walls-1','slab-1','walls0','slab0','walls1','slab1','walls2','slab2']);
});
test('the time grows with the house and shrinks with the crew',()=>{
  const small=estimate(bungalow(),start),large=estimate(villa(),start),days=(e:typeof small,id:'plaster'|'floor')=>e.tasks.get(id)!.days;
  assert.ok(small.time.all<large.time.all-1,`${small.time.all} and ${large.time.all} months`);assert.ok(small.time.all>6&&large.time.all<24);
  assert.ok(days(small,'plaster')<days(large,'plaster'));
  const wide=villa();
  const doubled=estimate({...wide,floors:[...wide.floors,...['2','3','4'].map(id=>({...wide.floors[2],id}))]},start);
  assert.ok(days(doubled,'plaster')>days(large,'plaster')&&doubled.time.all>large.time.all);
  const h=villa(),crew=estimate(h,{...start,tasks:{plaster:{crew:16}}}),fixed=estimate(h,{...start,tasks:{plaster:{days:40}},week:6});
  assert.ok(crew.tasks.get('plaster')!.days<days(large,'plaster'));assert.equal(fixed.tasks.get('plaster')!.days,40);
  assert.ok(large.tasks.get('backfill')!.start>large.tasks.get('slab-1')!.end,'the basement slab braces the walls before backfilling');
});
test('the calendar knows holidays and begins on a Sunday',()=>{
  // Friday, Saturday, Passover eve and Yom Kippur 2027.
  for(const day of ['2027-01-01','2027-01-02','2027-04-21','2027-10-11'])assert.equal(working(dayOf(day),5),false,day);
  assert.equal(working(dayOf('2027-01-03'),5),true);assert.equal(working(dayOf('2027-01-01'),6),true);
  for(const [today,next] of [['2026-12-28','2027-01-03'],['2027-01-02','2027-01-03'],['2027-01-03','2027-01-10']])assert.equal(nextStart(Date.parse(today)),next);
});

// ---------- Settings ----------
test('settings survive the way through a file',()=>{
  const saved:CostSettings={grades:{floor:'high',cellar:'low'},prices:{rebar:4000},factors:{raft:.5,ground:-.2},lines:{dig:{price:44,on:true},'walls-1':{qty:3}},week:6,start:'2027-06-01',tasks:{raft:{crew:10},'slab-1':{days:12}},
    custom:[{id:'c1',section:'shell',title:'בדיקה',unit:'יח׳',qty:1,price:2,stage:'raft'}]};
  assert.deepEqual(readCostSettings(JSON.parse(JSON.stringify(saved))),saved);
  const h=villa();
  assert.equal(estimate({...h,costs:saved},saved).totals.gross,estimate(h,readCostSettings(JSON.parse(JSON.stringify({format:'x',plan:'y',...saved})))).totals.gross);
  assert.equal(tidy({grades:{},lines:{},custom:[],start:undefined}),undefined);assert.deepEqual(tidy({week:6,prices:{}}),{week:6});
  assert.equal(sameGrade('regular'),undefined);assert.ok(Object.values(gradesOf({grades:sameGrade('high')})).every(g=>g==='high'));
});
test('malformed settings are refused, and strange values in good ones are left out',()=>{
  for(const bad of [null,undefined,3,'x',[],{},{grades:'high',prices:[1],lines:null},{scope:'N'}])assert.equal(readCostSettings(bad),undefined);
  const hostile=JSON.parse('{"__proto__":{"x":1},"start":"2027-99-99","week":7,"grades":{"floor":"gold","none":"low"},"prices":{"rebar":-5,"none":3,"c30":"7","toString":4},"factors":{"raft":99,"slab":null},"lines":{"__proto__":{"price":1},"dig":{"qty":{"N":1}},"a b":{"on":true}},"tasks":{"raft":{"crew":1.5},"slab99999":{"days":3},"none":{"days":3}},"custom":[{"id":"evil","qty":1,"price":1},{"id":"c1","qty":1e99,"price":1}]}');
  assert.equal(readCostSettings(hostile),undefined);
  const mixed=readCostSettings({...hostile,prices:{rebar:5000,c30:-1},custom:[{id:'c1',qty:1,price:2,title:'x'.repeat(500),stage:'nowhere'},{id:'c1',qty:1,price:1}]});
  assert.deepEqual(mixed,{prices:{rebar:5000},custom:[{id:'c1',section:'finish',title:'x'.repeat(120),unit:'',qty:1,price:2,stage:'tests'}]});
});
test('exports open safely in a spreadsheet',()=>{
  const e=estimate(villa(),{...start,custom:[{id:'c1',section:'shell',title:'=HYPERLINK("x")',unit:'יח׳',qty:1,price:7,stage:'raft'}]}),full=csv(e,false),tender=csv(e,true);
  assert.ok(full.startsWith('\ufeff')&&full.includes(`"'=HYPERLINK(""x"")"`));
  assert.ok(full.includes('סה״כ כולל מע״מ')&&!tender.includes('סה״כ כולל מע״מ')&&!tender.includes('אדריכל'));
  assert.equal(full.split('\r\n').length,1+e.rows.filter(r=>r.on).length+7);
});
test('the bill of a level is the same whichever way it is asked for',()=>{
  const h=villa(),e=estimate(h,{...start,grades:{floor:'high'}}),b=bill(projectOf(h,defaultFactors),{...gradesOf({}),floor:'high'},e.time);
  close(total(b.lines.filter(l=>l.spec==='floor').map(l=>total(l.parts.map(p=>p.n*prices[p.key].value)))),compareGrades(e,start).floor.high,.01);
  assert.equal(grades.length,3);
});
