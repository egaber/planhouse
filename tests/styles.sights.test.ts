import assert from 'node:assert/strict';
import test from 'node:test';
import { inside } from '../src/house/geometry';
import type { House,Pt } from '../src/house/model';
import { Walk } from '../src/house/nav';
import { layAreas } from '../src/house/regions';
import { roomAt } from '../src/house/rooms';
import { placesOf } from '../src/house/scopes';
import { outdoor } from '../src/house/shell';
import { allStops,type Stop } from '../src/house/views';
import { categories } from '../src/kit/designLibrary';
import { aimsFor,facadeAims,stairWallAims,tvStop,tvWalls,viewFor,viewOf } from '../src/studio/finishes/sights';
import { house,piece } from './styleHouse';

const garden=()=>({ground:layAreas([{poly:[[-9,-9],[21,-9],[21,17],[-9,17]] as Pt[],tag:1},{poly:[[-.15,-.15],[12.15,-.15],[12.15,8.15],[-.15,8.15]] as Pt[],tag:null}]),blocks:[]});
/** The test house with a TV wall in the living space and a television in the bedroom. */
function furnished():House{
  const h=house(),add=[[],[piece('tv','media',9,5.3,{w:3.2,d:.4,style:1})],[piece('screen','wallTv',2,.2)]];
  return {...h,floors:h.floors.map((f,i)=>({...f,pieces:[...f.pieces,...add[i]]}))};
}
const h=furnished(),walk=new Walk(h,garden()),stops=allStops(h,walk);
const at=(s:Stop)=>roomAt(h.floors[s.level],...s.pos);
const facing=(s:Stop,to:Pt)=>{const a=Math.atan2(s.look[1]-s.pos[1],s.look[0]-s.pos[0]),b=Math.atan2(to[1]-s.pos[1],to[0]-s.pos[0]);return Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));};

test('every place of every finish has a viewpoint where one can stand',()=>{
  const places=placesOf(h);
  for(const k of categories)for(const p of places[k]){
    const s=viewFor(h,walk,stops,k,p,null);
    assert.ok(s,`${k}: ${p.name}`);
    assert.equal(s.level,p.level,`${k}: ${p.name}`);
    assert.ok(walk.standing(s.level,...s.pos),`${k}: ${p.name} at ${s.pos}`);
    assert.ok(s.name.trim());
  }
});
test('a kitchen is seen from its own room, and from the front',()=>{
  for(const p of placesOf(h).kitchen){
    const s=viewOf(walk,aimsFor(h,walk,'kitchen',p),'x','x');
    if(!s)continue;
    assert.equal(at(s)?.id,p.room?.id,p.name);
  }
  const main=placesOf(h).kitchen[0],s=viewFor(h,walk,stops,'kitchen',main,null)!;
  assert.ok(facing(s,[2,7.4])<.6,'looks at the cabinets');
});
test('the front door and the facade are seen from outside, the stairs from inside',()=>{
  const p=placesOf(h),door=viewFor(h,walk,stops,'entry',p.entry[0],null)!;
  assert.equal(at(door),undefined);
  assert.ok(door.pos[1]<0,'from the side of the street');
  const wall=viewOf(walk,facadeAims(walk.plans[h.ground]),'x','x')!;
  assert.equal(at(wall),undefined);
  for(const f of p.stairs){
    const s=viewFor(h,walk,stops,'stairs',f,null)!;
    assert.ok(at(s)&&!outdoor(at(s)!),f.name);
  }
  assert.ok(stairWallAims(walk.plans[h.ground]).every(a=>a.room&&inside(a.room.poly,a.at[0]+a.front![0]*.4,a.at[1]+a.front![1]*.4)),'on the side of the stairs');
});
test('the TV wall that is meant is the one in the room, then the nearest',()=>{
  const [tv]=tvWalls(h,walk,h.ground);
  assert.equal(tv.piece.id,'tv');
  assert.equal(tv.room?.name,'Living space');
  const s=viewOf(walk,[tv.aim],'x','TV wall')!;
  assert.equal(at(s)?.id,tv.room?.id);
  assert.ok(facing(s,[9,5.3])<.3);
  assert.equal(tvStop(h,stops,h.ground,null)?.id.split('/')[0],tv.room?.id);
  assert.equal(tvStop(h,stops,2,null)?.level,2,'a television on the wall will do');
  const gone={...h,layouts:{active:'A' as const,A:{tv:{dx:0,dy:0,turn:0,scale:100,gone:true as const}},B:{}}};
  assert.deepEqual(tvWalls(gone,new Walk(gone,garden()),1),[]);
});
