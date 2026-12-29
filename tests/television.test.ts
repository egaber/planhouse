import assert from 'node:assert/strict';
import test from 'node:test';
import { Texture } from 'three';
import { sampleHouse } from '../src/app/sample';
import type { House,Piece } from '../src/house/model';
import { roomAt } from '../src/house/rooms';
import { StylePaints } from '../src/kit/styleMaps';
import { screensIn } from '../src/kit/screens';
import { Televisions } from '../src/kit/television';
import { buildLevel } from '../src/tour/level';
import { testPalette } from './builtFloor';

const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`),p=testPalette(),shop={p,paints:new StylePaints({},{}),frame:()=>new Texture()};
/** The sample house with one other piece in place of its television. */
function withTv(change:Partial<Piece>,design:House['design']={}){
  const h=sampleHouse(),[g,...rest]=h.floors,house:House={...h,design,floors:[{...g,pieces:g.pieces.map(q=>q.k==='media'?{...q,...change,id:'tv'}:q)},...rest]},m=buildLevel(shop,house,0);
  return {m,tv:house.floors[0].pieces.find(q=>q.id==='tv')!,rooms:house.floors[0],find:()=>screensIn({furniture:m.furniture,level:0},p.television)};
}

test('each kind of television has a picture on its glass, and shows it to the room',()=>{
  for(const [change,design] of [[{style:1},{}],[{style:1},{tvHeight:180,tvWall:'concrete'}],[{style:0},{}],[{k:'wallTv',w:1.3,d:.1,style:0,y:4.45},{}]] as [Partial<Piece>,House['design']][]){
    const {m,tv,rooms,find}=withTv(change,design),[s,...more]=find();
    assert.ok(s&&!more.length,JSON.stringify(change));
    assert.equal(s.key,'tv');near(s.w/s.h,16/9,.06);
    // In front of all of the piece that lies behind the picture, by less than a centimetre.
    const n=[Math.sin(s.yaw),Math.cos(s.yaw)],glass=s.glass.geometry.boundingBox!;
    near(s.at.x,tv.x,.01);near((s.at.y-m.plan.z),(glass.min.y+glass.max.y)/2);
    assert.equal(roomAt(rooms,s.at.x+n[0]*.8,-(s.at.z+n[1]*.8))?.use,'living',`${JSON.stringify(change)} faces a wall`);
  }
});
test('the picture stays on the glass when the piece is moved, turned and resized',()=>{
  const {m,find,tv}=withTv({style:0}),[before]=find(),d=[before.at.x-tv.x,-before.at.z-tv.y];
  m.arrange({tv:{dx:40,dy:110,turn:25,scale:80}});
  const [s]=find(),r=25*Math.PI/180;
  near(s.at.x,tv.x+.4+.8*(d[0]*Math.cos(r)-d[1]*Math.sin(r)),.002);near(-s.at.z,tv.y+1.1+.8*(d[0]*Math.sin(r)+d[1]*Math.cos(r)),.002);
  near(s.at.y,before.at.y*.8);near(s.w,before.w*.8);near(Math.cos(s.yaw-before.yaw),Math.cos(r));
  m.arrange({tv:{dx:0,dy:0,turn:0,scale:100,gone:true}});
  assert.equal(find().length,0);
});
test('one that is on keeps playing where it goes, is dark where it is not drawn, and is forgotten with its piece',()=>{
  const {m,find}=withTv({style:0}),tvs=new Televisions(),lit=()=>tvs.group.children.filter(o=>o.visible).length;
  tvs.fit(find());assert.equal(lit(),0);assert.ok(!tvs.playing);
  tvs.toggle('tv');assert.ok(tvs.isOn('tv')&&tvs.playing);assert.equal(lit(),1);
  m.arrange({tv:{dx:50,dy:0,turn:0,scale:100}});tvs.fit(find());
  assert.ok(tvs.isOn('tv'));assert.equal(lit(),1);
  m.furniture.visible=false;tvs.show();assert.equal(lit(),0);m.furniture.visible=true;
  tvs.fit([]);assert.ok(!tvs.playing&&!tvs.isOn('tv'));
  tvs.dispose();
});
