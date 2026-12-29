import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleHouse } from '../src/app/sample';
import { emptyHouse,levelNames,type House,type Opening,type Piece,type Pt,type RoomUse,type Wall } from '../src/house/model';
import { inside,lengthOf } from '../src/house/geometry';
import type { Placed } from '../src/house/nav';
import { refreshRooms } from '../src/house/rooms';
import { addOpening,drawOpening,editOpening,findOpening,moveOpening,openingTypes,removeOpenings } from '../src/plan/openings';
import { aperturesOf,faceFor,fromLeft,fromRight,glassTypes,measure,pull,restoreOpening,sectionDepth,sitesFor,wallNear,windOf,type Part } from '../src/studio/furniture/apertures';

const near=(a:number,b:number,eps=2e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const wall=(id:string,a:Pt,b:Pt,t=.2,openings:Opening[]=[]):Wall=>({id,a,b,t,kind:'wall',openings});
const gap=(id:string,at:number,w:number,kind:Opening['kind']='window',more:Partial<Opening>={}):Opening=>({id,kind,at,w,h:kind==='window'?1.3:2.1,sill:kind==='window'?.9:0,...more});
/** Two rooms side by side, 6 and 3 m wide and 5 m deep. The north wall runs from right to left. */
function flat(bearing=0):House{
  const walls=[
    wall('s',[-.1,-.1],[9.2,-.1],.2,[gap('front',7,1,'entrance'),gap('s1',1,1.2),gap('s2',3.5,1.2)]),wall('e',[9.2,-.1],[9.2,5.1],.2,[gap('e1',2,1)]),
    wall('n',[9.2,5.1],[-.1,5.1],.2,[gap('n1',4,2,'sliding'),gap('n2',.6,1,'door')]),wall('w',[-.1,5.1],[-.1,-.1]),
    wall('p',[6.05,0],[6.05,5],.1,[gap('d',2,.9,'door'),gap('g',3.4,1,'door',{glass:'frosted'})]),
  ];
  const names:[number,number,RoomUse,string][]=[[3,2,'living','Living room'],[8,2,'office','Study']];
  const rooms=refreshRooms([],walls).map((r,i)=>{const [,,use,name]=names.find(([x,y])=>inside(r.poly,x,y))!;return {...r,id:`r${i}`,use,name};}).sort((a,b)=>a.name.localeCompare(b.name));
  return {...emptyHouse(),floors:[{...levelNames(0,0)[0],rise:3,clear:2.7,walls,rooms,pieces:[],flights:[]}],site:{...emptyHouse().site,bearing}};
}
const list=(h:House)=>aperturesOf(h.floors[0],h.site.bearing);
const get=(h:House,id:string)=>{const a=list(h).find(q=>q.id===id);assert.ok(a,`no opening ${id}`);return a;};
const put=(h:House,id:string,what:Parameters<typeof measure>[4],value:number)=>measure(h,'G',get(h,id),faceFor(h.floors[0],get(h,id)),what,value);

test('windows are called by their room and the way they look',()=>{
  const h=flat();
  assert.deepEqual(list(h).map(a=>[a.id,a.room?.name,a.name]),[
    ['s1','Living room','Window, south'],['s2','Living room','Window, south 2'],['n1','Living room','Sliding door, north'],['g','Living room','Glazed door to Study'],
    ['e1','Study','Window, east'],['n2','Study','Glazed door, north'],
  ]);
  // The top of the sheet looks to the east.
  assert.deepEqual(list(flat(90)).map(a=>a.name.split(', ')[1]).filter(Boolean),['west','west 2','east','south','east']);
  assert.deepEqual([windOf([0,1],0),windOf([1,1],0),windOf([-1,0],0),windOf([0,1],-45),windOf([0,1],350)],['north','north-east','west','north-west','north']);
});
test('every window of the sample house has a name of its own in its room',()=>{
  const h=sampleHouse();
  for(const f of h.floors){
    const names=aperturesOf(f,0).map(a=>`${a.room?.name}: ${a.name}`);
    assert.ok(names.length>5);
    assert.equal(new Set(names).size,names.length);
    assert.ok(aperturesOf(f,0).every(a=>a.room));
  }
});
test('left and right are those of somebody who looks at the wall from inside',()=>{
  const h=flat(),n=get(h,'n1'),face=faceFor(h.floors[0],n);
  // The room ends at x = 0 and x = 6; the door reaches from x = 3.2 to 5.2. Looking north, west is on the left.
  near(fromLeft(face,n.opening),3.2);near(fromRight(face,n.opening),.8);
  const s=get(h,'s1'),south=faceFor(h.floors[0],s);
  // The window reaches from x = 0.9 to 2.1. Looking south, east is on the left.
  near(fromLeft(south,s.opening),6-2.1);near(fromRight(south,s.opening),.9);
  near(face.top,2.7);
});
test('typed distances move a window, but never onto its neighbour or out of its wall',()=>{
  const h=flat(),moved=put(h,'s1','right',.5);
  near(fromRight(faceFor(moved.floors[0],get(moved,'s1')),get(moved,'s1').opening),.5);
  const left=put(h,'s2','left',.4);
  near(fromLeft(faceFor(left.floors[0],get(left,'s2')),get(left,'s2').opening),.4);
  // The other window stands there. The nearest free place has to do.
  near(get(put(h,'s1','left',1),'s1').opening.at,4.7);
  const wide=get(put(h,'e1','width',30),'e1');
  assert.ok(wide.opening.at>.05&&wide.opening.at+wide.opening.w<lengthOf(wide.wall)-.05);
});
test('the head stays when the sill moves, and the sill when the head does',()=>{
  const h=flat(),low=get(put(h,'s1','sill',.4),'s1').opening;
  near(low.sill,.4);near(low.sill+low.h,2.2);
  const high=get(put(h,'s1','top',.2),'s1').opening;
  near(high.sill,.9);near(high.sill+high.h,2.5);
  const flatOne=get(put(h,'s1','sill',9),'s1').opening;
  near(flatOne.h,.2);near(flatOne.sill+flatOne.h,2.2);
  const tall=get(put(h,'s1','height',9),'s1').opening;
  near(tall.sill+tall.h,2.7);
});
test('a window goes back to how it was, also after it has been filled in',()=>{
  const h=flat(),changed=editOpening(moveOpening(h,'G','s1','s',.4),'G','s1',{w:.8,sill:.2,glass:'reeded'});
  assert.deepEqual(findOpening(restoreOpening(changed,h,'G','s1').floors[0],'s1')!.opening,findOpening(h.floors[0],'s1')!.opening);
  const filled=removeOpenings(h,'G',['s1']);
  assert.equal(list(filled).some(a=>a.id==='s1'),false);
  assert.deepEqual(findOpening(restoreOpening(filled,h,'G','s1').floors[0],'s1')!.opening,findOpening(h.floors[0],'s1')!.opening);
  // Another one stands there by now: it takes the nearest place that is free.
  const taken=moveOpening(filled,'G','s2','s',1.2),back=findOpening(restoreOpening(taken,h,'G','s1').floors[0],'s1')!.opening,other=findOpening(taken.floors[0],'s2')!.opening;
  assert.ok(back.at>=other.at+other.w-1e-6||back.at+back.w<=other.at+1e-6);
  assert.equal(restoreOpening(filled,h,'G','unknown'),filled);
});
test('places for a new window are named, and all of them have room for it',()=>{
  const h=flat(),f=h.floors[0];
  assert.deepEqual(glassTypes.map(t=>t.id),['window','tall','glazed','sliding']);
  for(const type of glassTypes){
    const sites=sitesFor(f,type,0);
    assert.ok(sites.length>5);
    for(const s of sites){
      const o=drawOpening(f,s.wall,type,s.at)!,next=addOpening(h,'G',s.wall.id,o).house,a=get(next,o.id);
      assert.equal(a.room?.name,s.room?.name,`${type.id} in the ${s.name} of ${s.room?.name}`);
      const others=a.wall.openings.filter(q=>q.id!==o.id);
      assert.ok(others.every(q=>q.at>=a.opening.at+a.opening.w-1e-6||q.at+q.w<=a.opening.at+1e-6),'overlaps another opening');
    }
  }
  assert.ok(sitesFor(f,openingTypes[0],0).some(s=>s.room?.name==='Living room'&&s.name==='west wall'));
});
test('a point beside a wall finds the wall and the place along it',()=>{
  const f=flat().floors[0],hit=wallNear(f,[2,.1],.3)!;
  assert.equal(hit.wall.id,'s');near(hit.at,2.1);assert.equal(hit.side,1);
  assert.equal(wallNear(f,[3,2.5],.3),undefined);
});
test('dragging a window moves it, and dragging an edge leaves the other one where it is',()=>{
  const h=flat(),f=h.floors[0],drag=(id:string,part:Part,by:number,up=0,free=false)=>get(pull(f,get(h,id),part,by,up,free).make(h),id).opening;
  near(drag('s1','move',.32,0,true).at,1.32);
  // In even steps from the end of the wall, unless Alt is held.
  const even=drag('s1','move',.32).at-.1;near(even*20,Math.round(even*20));
  const wide=drag('s1','b',.41);near(wide.at,1);near(wide.w,1.6);
  const slim=drag('s1','a',.41);near(slim.at+slim.w,2.2);near(slim.w,.8);
  // Its neighbour begins at 3.5.
  assert.ok(drag('s1','b',3).at+drag('s1','b',3).w<=3.5);
  const lower=drag('s1','sill',0,-.3);near(lower.sill,.6);near(lower.sill+lower.h,2.2);
  // The top catches the head of the doors on this floor.
  const head=drag('s1','top',0,-.08);near(head.sill,.9);near(head.sill+head.h,2.1);
  assert.equal(pull(f,get(h,'s1'),'move',0,0).make(h).floors[0].walls[0].openings.length,3);
});
test('the view straight at a wall cuts through as little furniture as possible',()=>{
  const at=(...pieces:Placed[])=>{const h=flat(),n=get(h,'s1');return sectionDepth(n,faceFor(h.floors[0],n),pieces);},piece=(k:Piece['k'],x:number,y:number,w:number,d:number):Placed=>({id:k,k,x,y,w,d,a:0,style:0});
  near(at(),1.5);
  // A bed from 0.4 to 2.4 m away from the wall is shown as a whole.
  assert.ok(at(piece('bed',4,1.4,1.6,2))>=2.4);
  // A wardrobe in front of the window is not shown, but one beside it is no trouble.
  assert.ok(at(piece('closet',1.6,1.3,1.8,.6))<=1);
  near(at(piece('closet',4.5,.4,1.8,.6)),1.5);
  // What stands in the next room, behind the partition, does not count.
  near(at(piece('bed',8,1.4,1.6,2)),1.5);
});
