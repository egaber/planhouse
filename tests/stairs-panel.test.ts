import assert from 'node:assert/strict';
import test from 'node:test';
import type { Flight,House,Pt,Wall } from '../src/house/model';
import { boundsOf,dist,inside,rotate } from '../src/house/geometry';
import { Walk } from '../src/house/nav';
import { stairOf } from '../src/house/stairs';
import { flightLook } from '../src/kit/flights';
import { climbOf,flightPath,type FlightShape } from '../src/plan/flights';
import { build,doubts,factsOf,flightsOf,goings,plain,setPath,setWidth,widthRange } from '../src/studio/stairs/flights';
import { ahead,stairViews } from '../src/studio/stairs/views';
import { flight,floorOf,houseOf,shell,wall } from './entryHouses';

const near=(a:number,b:number,eps=1e-6,what='')=>assert.ok(Math.abs(a-b)<eps,`${what} ${a} is not ${b}`);
const outside={ground:[],blocks:[]};
/** Two floors of the same size with one flight, and walls beside it if asked. */
function home(f:Flight,{rise=3.1,clear=2.8,walls=[] as Wall[],ring=[[0,0],[11,0],[11,9],[0,9]] as Pt[]}={}):House{
  return houseOf([floorOf([...shell(ring),...walls],{above:1},{rise,clear,flights:[f]}),floorOf(shell(ring),{index:1,above:1},{rise,clear})]);
}
const shapes:readonly FlightShape[]=['straight','l','u','curved'];
function pathOf(shape:FlightShape,k:number,mirrored:boolean,winders=false,w=.95){
  const p=flightPath({shape,w,turn:mirrored?-1:1,winders},[0,0],0,3.1).map(q=>rotate(q,k*90)),b=boundsOf(p);
  // In the middle of the house.
  return p.map(([x,y]):Pt=>[x+5.5-(b.x+b.X)/2,y+4.5-(b.y+b.Y)/2]);
}

test('a type or railing is chosen for all flights or for one',()=>{
  const one=flight(pathOf('straight',0,false)),two=(d:House['design']={}):House=>{const h=home(one);return {...h,floors:[h.floors[0],{...h.floors[1],flights:[{...h.floors[0].flights[0],id:'upper'}]},{...h.floors[1],id:'2',tag:'02'}],design:d};};
  const h=two(),[a,b]=flightsOf(h).map(f=>f.flight.id),look=(q:House,id:string)=>{const {stairs,railing}=flightLook(q.design,id);return `${stairs} ${railing}`;};
  const glass=build(h,[a],{railing:'glass'});
  assert.deepEqual([look(glass,a),look(glass,b)],['original glass','original mesh']);
  const steel=build(glass,[a,b],{stairs:'steel'});
  assert.deepEqual([look(steel,a),look(steel,b)],['steel glass','steel mesh']);
  const all=build(steel,[a,b],{railing:'iron'});
  assert.deepEqual([look(all,a),look(all,b)],['steel iron','steel iron']);assert.equal(all.design.flights,undefined);assert.equal(all.design.railing,'iron');
  // A look from Styles gives way, and its other half stays.
  const styled=two({styles:{stairs:{[a]:'glass'},wall:{G:'x'}}});
  assert.equal(look(styled,a),'steel glass');
  const own=build(styled,[a],{railing:'bars'});
  assert.deepEqual([look(own,a),look(own,b)],['steel bars','original mesh']);assert.deepEqual(own.design.styles,{wall:{G:'x'}});
  // The other flight keeps its look when only one changes.
  const kept=build(styled,[b],{stairs:'steel'});
  assert.equal(look(kept,a),'steel glass');assert.equal(look(kept,b),'steel mesh');assert.equal(kept.design.styles?.stairs?.[a],'glass');
  assert.equal(look(plain(styled,[a]),a),'original mesh');
});
test('the facts of a flight match what is built, and doubts name what is uncomfortable',()=>{
  const h=home(flight([[2,4.5],[6.76,4.5]],.95)),[f]=flightsOf(h),q=factsOf(h,f);
  near(q.risers*q.riser,3.1);near(q.going,4.76/(q.risers-1),1e-3);assert.ok(q.headroom>2&&q.headroom<2.8,`headroom ${q.headroom}`);
  assert.deepEqual(doubts(q),[]);
  // A thick slab with a low ceiling takes headroom away.
  const low=home(flight([[2,4.5],[6.76,4.5]],.95),{rise:3.3,clear:2.35}),bad=factsOf(low,flightsOf(low)[0]);
  assert.ok(bad.headroom<2&&bad.at>1&&doubts(bad).some(d=>/headroom/.test(d)),`headroom ${bad.headroom}`);
  const high=home(flight([[2,4.5],[6.6,4.5]]),{rise:3.2,clear:2.9});
  assert.ok(/are high/.test(doubts(factsOf(high,flightsOf(high)[0])).join()));
  const steep=home(flight([[2,4.5],[4.6,4.5]],.7)),text=doubts(factsOf(steep,flightsOf(steep)[0])).join(' ');
  assert.ok(/short/.test(text)&&/narrow/.test(text),`${JSON.stringify(factsOf(steep,flightsOf(steep)[0]))} ${text}`);
});
test('width and treads change as far as the walls allow, and the head of the flight stays',()=>{
  const f=flight([[3,4.5],[7.76,4.5]],.95),free=home(f),tight=home(f,{walls:[wall([.15,5.15],[10.85,5.15],.1)]});
  const [a]=flightsOf(free),[b]=flightsOf(tight);
  assert.ok(widthRange(free,a)[1]>=200);
  const most=widthRange(tight,b)[1];
  assert.ok(most>=100&&most<=125,`up to ${most}`);
  near(flightsOf(setWidth(tight,b,most))[0].flight.w,most/100);
  const choices=goings(free,a);
  assert.ok(choices.has(26)&&choices.has(30));
  for(const [cm,path] of choices){
    const next=flightsOf(setPath(free,a,path))[0];
    near(climbOf(next.flight,3.1).going*100,cm,.61);
    assert.ok(dist(next.stair.head[0],a.stair.head[0])<.002,'the head has moved');
  }
  // The foot cannot go through the wall behind it.
  const wallBehind=home(f,{walls:[wall([2.4,.15],[2.4,8.85],.1)]}),deepest=Math.max(...goings(wallBehind,flightsOf(wallBehind)[0]).keys());
  assert.ok(deepest<Math.max(...choices.keys())&&deepest>=28,`up to ${deepest}`);
  assert.equal(goings(home(flight(pathOf('curved',0,false))),flightsOf(home(flight(pathOf('curved',0,false))))[0]).size,0);
});

function check(h:House,what:string){
  const walk=new Walk(h,outside),[f]=flightsOf(h),views=stairViews(h,walk,f.stair,f.level,f.name),keys=views.map(v=>v.key);
  for(const {key,stop:v} of views){
    const tread=v.h!==undefined&&f.stair.treads.find(t=>Math.abs(t.h-v.h!)<1e-6&&inside(t.poly,...v.pos));
    assert.ok(tread||walk.standing(v.level,...v.pos),`${what}: nobody can stand at “${key}”`);
    assert.ok(walk.clearAt(...v.pos,walk.plans[v.level].z+(v.h??0)),`${what}: “${key}” is in a wall`);
    const room=ahead(walk.plans[v.level],v.pos,v.look);
    assert.ok(room>.95,`${what}: “${key}” looks into a wall ${room.toFixed(2)} m ahead`);
    assert.ok(Math.abs(v.pitch)<.8&&v.fov>=60&&v.fov<=100);
  }
  assert.equal(new Set(views.map(v=>v.stop.id)).size,views.length);
  return keys;
}
test('every shape of stairs in an open hall has its four viewpoints',()=>{
  for(const shape of shapes)for(let k=0;k<4;k++)for(const mirrored of [false,true])for(const winders of shape==='l'||shape==='u'?[false,true]:[false]){
    const keys=check(home(flight(pathOf(shape,k,mirrored,winders),.95,winders)),`${shape} ${k*90}° ${mirrored?'mirrored ':''}${winders?'winding':''}`);
    assert.deepEqual([...keys].sort(),['above','front','landing','side'],`${shape} ${k*90}°`);
  }
});
test('between walls and in corners nobody looks into a wall either',()=>{
  for(const shape of shapes)for(let k=0;k<4;k++)for(const mirrored of [false,true]){
    const path=pathOf(shape,k,mirrored),f=flight(path),b=boundsOf(stairOf(f,3.1).treads.flatMap(t=>t.poly)),what=`${shape} ${k*90}° ${mirrored?'mirrored':''}`;
    // Closed on both sides across the first steps; open where they begin.
    const x=Math.abs(path[1][0]-path[0][0])>Math.abs(path[1][1]-path[0][1]),sides=x?[wall([b.x-.1,b.y-.08],[b.X+.1,b.y-.08],.1),wall([b.x-.1,b.Y+.08],[b.X+.1,b.Y+.08],.1)]:[wall([b.x-.08,b.y-.1],[b.x-.08,b.Y+.1],.1),wall([b.X+.08,b.y-.1],[b.X+.08,b.Y+.1],.1)];
    const keys=check(home(f,{walls:sides}),`${what} between walls`);
    assert.ok(keys.includes('front')&&keys.includes('landing'),`${what} between walls has only ${keys}`);
    // In a corner of the house, with the walls right behind.
    const ring:Pt[]=[[b.x-.34,b.y-.34],[b.X+2.6,b.y-.34],[b.X+2.6,b.Y+2.6],[b.x-.34,b.Y+2.6]];
    check(home(f,{ring}),`${what} in a corner`);
  }
});
test('stairs above each other leave the way up free, with a rail beside the well',()=>{
  const f=(id:string):Flight=>({id,path:[[3,4.5],[7.76,4.5]],w:.95,rail:1}),ring:Pt[]=[[0,0],[11,0],[11,9],[0,9]],level=(index:number,flights:Flight[])=>floorOf(shell(ring),{index,below:1,above:1},{flights});
  const h=houseOf([level(0,[f('a')]),level(1,[f('b')]),level(2,[])],{ground:1}),walk=new Walk(h,outside);
  let p={x:2.4,y:4.5,h:0,level:1};
  for(let i=0;i<140&&p.x<8.2;i++)p=walk.move(p,.05,0);
  near(p.h,3.1,.001,'the visitor stands at');assert.equal(p.level,2);
  // From the side the well is closed off.
  let q={x:6.5,y:3,h:0,level:1};
  for(let i=0;i<60;i++)q=walk.move(q,0,.05);
  assert.ok(q.y<4.05&&q.h===0,`walked to ${q.y}`);
});
