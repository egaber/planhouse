import assert from 'node:assert/strict';
import test from 'node:test';
import type { House,Pt } from '../src/house/model';
import { gapOf } from '../src/tour/walls';
import { levelPlan } from '../src/house/shell';
import { apart,asBefore,ceilingOf,gardenAims,heightsOf,matchGlass,setClear,setRise,untouched } from '../src/studio/heights/heights';
import { floorOf,gap,houseOf,randomHouse,shell } from './entryHouses';

const near=(a:number,b:number,eps=1e-6,what='')=>assert.ok(Math.abs(a-b)<eps,`${what} ${a} is not ${b}`);
const ring:Pt[]=[[0,0],[9,0],[9,7],[0,7]];
/** Glass doors of 2.4 m towards the garden, a front door, a window with a sill and a door between two rooms. */
function home(design:House['design']={},roof:Partial<House['roof']>={}):House{
  const w=shell(ring,.3),[s,e,n,west]=w;
  const f=floorOf([{...s,openings:[gap('entrance',2,1.1,{h:2.6}),gap('window',5,1.4,{sill:.9,h:1.8})]},e,{...n,openings:[gap('sliding',1,3,{h:2.4,sill:0})]},west],{},{rise:3.2,clear:2.9});
  const h=houseOf([f],{design});
  return {...h,floors:[{...f,rooms:f.rooms.map(r=>({...r,use:'living' as const}))}],roof:{...h.roof,...roof}};
}
/** The height of an opening as it is drawn. */
const drawn=(h:House,kind:string)=>{
  const plan=levelPlan(h,h.ground),{clear}=h.floors[h.ground],drop=(h.design.glazingDrop??0)/100;
  for(const w of plan.walls)for(const o of w.wall.openings)if(o.kind===kind)return gapOf(w,o,drop?clear-drop:0,clear).h;
  assert.fail(kind);
};

test('the drop lowers full-height glass, and neither doors nor windows with a sill',()=>{
  const h=home({glazingDrop:80});
  near(drawn(h,'sliding'),2.1);near(drawn(h,'entrance'),2.6);near(drawn(h,'window'),1.8);
  near(ceilingOf(h).glass!.top,2.1);
  // The glass ends at 2.40 m: a small drop does not reach it.
  near(drawn(home({glazingDrop:30}),'sliding'),2.4);near(ceilingOf(home({glazingDrop:30})).glass!.top,2.4);
});
test('no opening reaches through a ceiling that comes down',()=>{
  const low=setClear(home(),0,230);
  near(drawn(low,'entrance'),2.3);near(drawn(low,'window'),1.4);near(drawn(low,'sliding'),2.3);
  assert.equal(heightsOf(low,0).cut,3);
  // Back up, and everything is as before.
  const up=setClear(low,0,290);
  near(drawn(up,'entrance'),2.6);assert.deepEqual(up.floors[0].walls,home().floors[0].walls.map((w,i)=>({...w,id:up.floors[0].walls[i].id,openings:w.openings.map((o,k)=>({...o,id:up.floors[0].walls[i].openings[k].id}))})));
});
test('LEDs and curtains need a gypsum ceiling with room beside it',()=>{
  const at=(gypsumGap:number,ceiling:'ground'|'none'='ground')=>{const c=ceilingOf(home({ceiling,gypsumGap,curtains:true}));return [c.led.on,c.curtains.on];};
  assert.deepEqual(at(1),[false,false]);assert.deepEqual(at(2),[true,false]);assert.deepEqual(at(11),[true,false]);assert.deepEqual(at(12),[true,true]);assert.deepEqual(at(20,'none'),[false,false]);
  assert.equal(ceilingOf(home({ceiling:'ground',perimeterLed:false})).led.on,false);
  near(ceilingOf(home({ceiling:'ground',gypsumDrop:25})).finished,2.65);
  const vault=ceilingOf(home({ceiling:'ground'},{kind:'gable',vaulted:true}));
  assert.equal(vault.open,true);assert.equal(vault.on,false);near(vault.finished,2.9);
});
test('glass is matched to the finished ceiling from below and from above',()=>{
  for(const design of [{},{ceiling:'ground',gypsumDrop:30},{ceiling:'ground',gypsumDrop:60},{glazingDrop:90}] as House['design'][]){
    const h=home(design),m=matchGlass(h),c=ceilingOf(m);
    assert.equal(apart(c),0,JSON.stringify(design));near(drawn(m,'sliding'),c.finished,.001);near(drawn(m,'entrance'),2.6);
    assert.equal(apart(ceilingOf(matchGlass(m))),0);
  }
});
test('a floor keeps its slab when it gets higher, and the stairs follow',()=>{
  const h=randomHouse(5),f=h.floors[0],slab=heightsOf(h,0).slab,up=setRise(h,0,360);
  near(up.floors[0].rise,3.6);assert.equal(heightsOf(up,0).slab,slab);
  near(setClear(h,0,340).floors[0].rise,Math.max(f.rise,3.6));
});
test('settings go back to where they were, and a garden is found to look at',()=>{
  const h=home({ceiling:'ground',personHeight:180,rail:'white'});
  assert.ok(!untouched(h.design));
  const back={...h.design,...asBefore};
  assert.ok(untouched(back));assert.equal(back.rail,'white');assert.ok(untouched({personHeight:160,gypsumGap:15,ceiling:'none',perimeterLed:true}));
  const [aim]=gardenAims(h);
  assert.deepEqual(aim.front!.map(v=>Math.round(v)+0),[0,-1]);assert.equal(aim.room?.use,'living');
});
