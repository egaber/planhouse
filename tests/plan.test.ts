import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyHouse,levelNames,type Floor,type House,type Opening,type Piece,type PieceKind,type Pt,type Wall } from '../src/house/model';
import { areaOf,dist,lengthOf } from '../src/house/geometry';
import { refreshRooms,setUse } from '../src/house/rooms';
import { catalog,kinds } from '../src/plan/catalog';
import {
  addLevel,addOpening,addPiece,addWall,angleOf,calibrate,changeUse,copyAll,deleteLevel,drawOpening,editOpening,editPiece,editWall,findOpening,mergeWalls,moveAll,moveEnd,moveOpening,moveWalls,openingTypes,
  removeAll,removeWalls,renameLevel,renameRoom,resizeOpening,setAngle,setGround,setHeights,setLength,setType,sheetCorners,splitWall,toMetres,toPixels,turnSheet,type Underlay,
} from '../src/plan/edit';
import { noHistory,record,redo,undo } from '../src/plan/history';
import { bothEnds,holders } from '../src/plan/joints';
import { planBounds,planSvg } from '../src/plan/PlanDrawing';

const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const wall=(id:string,a:Pt,b:Pt,t=.2,openings:Opening[]=[]):Wall=>({id,a,b,t,kind:'wall',openings});
const gap=(id:string,at:number,w:number,kind:Opening['kind']='window'):Opening=>({id,kind,at,w,h:1.3,sill:kind==='window'?.9:0});
function houseOf(...floors:Wall[][]):House{
  const names=levelNames(0,floors.length-1);
  return {...emptyHouse(),floors:floors.map((walls,i):Floor=>({...names[i],rise:3.1,clear:2.8,walls,rooms:refreshRooms([],walls),pieces:[],flights:[]}))};
}
/** 10 × 8 m with a partition at x = 4 and another one to its right. */
const square=()=>[
  wall('s',[0,0],[10,0],.3,[gap('w1',1,1.5),gap('d1',6,1,'entrance')]),wall('e',[10,0],[10,8],.3,[gap('w2',2,2)]),
  wall('n',[10,8],[0,8],.3,[gap('w3',1,1.8)]),wall('w',[0,8],[0,0],.3),
  wall('p',[4,0],[4,8],.1,[gap('d2',5,.9,'door')]),wall('q',[4,3],[10,3],.1,[gap('d3',1,.9,'door')]),
];
/** The same with its upper right corner cut off by a slanted wall. */
const slanted=()=>[
  wall('s',[0,0],[10,0],.3),wall('e',[10,0],[10,5],.3,[gap('w2',1,2)]),wall('c',[10,5],[7,8],.3,[gap('w4',1,1.6)]),
  wall('n',[7,8],[0,8],.3,[gap('w3',1,1.8)]),wall('w',[0,8],[0,0],.3),wall('p',[4,0],[4,8],.1,[gap('d2',5,.9,'door')]),
];
const find=(h:House,id:string,level=0)=>{const w=h.floors[level].walls.find(q=>q.id===id);assert.ok(w,`no wall ${id}`);return w;};
/** Every end that was held before still is, and openings lie in their walls without touching each other. */
function sound(before:House,after:House,level=0){
  const old=before.floors[level].walls,now=after.floors[level].walls;
  for(const w of now)for(const e of bothEnds){
    const was=old.find(q=>q.id===w.id);
    if(!was||holders(old,was,e).length)assert.ok(holders(now,w,e).length,`${w.id}.${e} at ${w[e]} hangs loose`);
  }
  for(const w of now){
    const list=[...w.openings].sort((a,b)=>a.at-b.at);
    list.forEach((o,i)=>{
      assert.ok(o.at>-1e-6&&o.at+o.w<lengthOf(w)+1e-6,`${o.id} leaves ${w.id}`);
      if(i)assert.ok(o.at>list[i-1].at+list[i-1].w-1e-6,`${o.id} overlaps ${list[i-1].id}`);
    });
  }
}
const world=(w:Wall,id:string):Pt=>{const o=w.openings.find(q=>q.id===id)!,l=lengthOf(w);return [w.a[0]+(w.b[0]-w.a[0])*o.at/l,w.a[1]+(w.b[1]-w.a[1])*o.at/l];};

test('moving an outer wall stretches its neighbours and leaves their openings where they are',()=>{
  const h=houseOf(square()),out=moveWalls(h,'G',['s'],[0,-1.2]);
  sound(h,out);
  assert.deepEqual([find(out,'s').a,find(out,'s').b],[[0,-1.2],[10,-1.2]]);
  assert.deepEqual([find(out,'e').a,find(out,'w').b,find(out,'p').a],[[10,-1.2],[0,-1.2],[4,-1.2]]);
  for(const [w,o] of [['e','w2'],['p','d2']]){const [a,b]=[world(find(h,w),o),world(find(out,w),o)];near(a[0],b[0]);near(a[1],b[1]);}
  assert.equal(out.floors[0].rooms.length,3);
  assert.deepEqual(out.floors[0].rooms.map(r=>r.id),h.floors[0].rooms.map(r=>r.id));
});
test('a partition moves between its neighbours and takes along the wall that ends on it',()=>{
  const h=houseOf(square()),out=moveWalls(h,'G',['p'],[.6,.4]);
  sound(h,out);
  assert.deepEqual([find(out,'p').a,find(out,'p').b],[[4.6,0],[4.6,8]]);
  assert.deepEqual(find(out,'q').a,[4.6,3]);
  near(world(find(out,'q'),'d3')[0],5);
  // Pushed further, the door slides along; at the end of its wall the partition stops.
  const pushed=moveWalls(h,'G',['p'],[1.4,0]);
  sound(h,pushed);
  assert.ok(world(find(pushed,'q'),'d3')[0]>5.4);
  const last=moveWalls(h,'G',['p'],[9,0]);
  sound(h,last);
  assert.ok(find(last,'p').a[0]>8.5&&find(last,'p').a[0]<9.1);
});
test('joints beside a slanted wall stay closed',()=>{
  const h=houseOf(slanted());
  for(const d of [[-.3,0],[.7,0]] as Pt[]){
    const out=moveWalls(h,'G',['e'],d);
    sound(h,out);
    near(find(out,'e').b[1],5-d[0]);
    assert.deepEqual(find(out,'c').b,[7,8]);
    near(world(find(out,'c'),'w4')[0],world(find(h,'c'),'w4')[0],2e-3);
  }
  const out=moveWalls(h,'G',['c'],[.5,.5]);
  sound(h,out);
  near(find(out,'e').b[1],6);near(find(out,'n').a[0],8);
  assert.equal(out.floors[0].rooms.length,2);
  // The slanted wall keeps its direction.
  near(angleOf(find(out,'c')),135,.05);
});
test('part of a facade that moves alone is joined to the rest by a short wall',()=>{
  const h=houseOf(square()),cut=splitWall(h,'G','s',4.6)!;
  assert.equal(find(cut.house,'s').openings.length,1);
  assert.equal(find(cut.house,cut.id).openings[0].id,'d1');
  near(world(find(cut.house,cut.id),'d1')[0],6);
  const out=moveWalls(cut.house,'G',[cut.id],[0,-1]);
  sound(cut.house,out);
  assert.equal(out.floors[0].walls.length,cut.house.floors[0].walls.length+1);
  assert.equal(out.floors[0].rooms.length,3);
  near(out.floors[0].rooms.reduce((s,r)=>s+areaOf(r.poly),0)-cut.house.floors[0].rooms.reduce((s,r)=>s+areaOf(r.poly),0),5.1,.4);
  const again=mergeWalls(cut.house,'G',['s',cut.id])!;
  assert.deepEqual([find(again.house,'s').a,find(again.house,'s').b,find(again.house,'s').openings.map(o=>[o.id,o.at])],[[0,0],[10,0],[['w1',1],['d1',6]]]);
});
test('a wall that runs the other way is joined with its openings turned round',()=>{
  const h=houseOf([wall('a',[0,0],[4,0],.2,[gap('x',1,1)]),wall('b',[9,0],[4,0],.2,[{...gap('y',1,.9,'door'),hinge:'a',side:1}])]);
  const one=find(mergeWalls(h,'G',['a','b'])!.house,'a');
  near(lengthOf(one),9);
  const door=one.openings.find(o=>o.id==='y')!;
  near(door.at,9-1-.9);
  assert.deepEqual([door.hinge,door.side],['b',-1]);
});
test('two walls that point at each other are joined in a corner',()=>{
  const h=houseOf([wall('a',[0,0],[3,0]),wall('b',[4,1],[4,5])]),out=mergeWalls(h,'G',['a','b'])!.house;
  assert.deepEqual([find(out,'a').b,find(out,'b').a],[[4,0],[4,0]]);
  assert.equal(mergeWalls(houseOf([wall('a',[0,0],[3,0]),wall('b',[0,2],[3,2])]),'G',['a','b']),undefined);
});
test('corners keep their angles, bend, or let go of a wall',()=>{
  const h=houseOf(square()),kept=moveEnd(h,'G','s','b',[11,-.5]);
  sound(h,kept);
  assert.deepEqual([find(kept,'s').a,find(kept,'s').b,find(kept,'e').b,find(kept,'n').a],[[0,-.5],[11,-.5],[11,8],[11,8]]);
  const bent=moveEnd(h,'G','s','b',[11,-.5],'bend');
  sound(h,bent);
  assert.deepEqual([find(bent,'s').a,find(bent,'s').b,find(bent,'e').a,find(bent,'e').b],[[0,0],[11,-.5],[11,-.5],[10,8]]);
  assert.equal(bent.floors[0].rooms.length,3);
  const alone=moveEnd(h,'G','q','b',[8,3],'alone');
  assert.deepEqual([find(alone,'q').b,find(alone,'e').a],[[8,3],[10,0]]);
});
test('typed lengths and angles are exact and move what stands on the wall',()=>{
  const h=houseOf(square()),long=setLength(h,'G','q',5.25);
  sound(h,long);
  near(lengthOf(find(long,'q')),5.25);
  near(find(long,'e').a[0],9.25);near(find(long,'n').a[0],9.25);
  const other=setLength(h,'G','q',5.25,'b');
  sound(h,other);
  near(lengthOf(find(other,'q')),5.25);near(find(other,'p').a[0],4.75);
  const turned=setAngle(h,'G','p',80);
  sound(h,turned);
  near(angleOf(find(turned,'p')),80,.05);near(find(turned,'p').b[1],8);
});
test('thickness grows from the middle or away from a face, and walls come and go',()=>{
  const h=houseOf(square()),thick=editWall(h,'G','p',{t:.3},'left');
  sound(h,thick);
  // The left face of a wall that runs up the sheet looks to the left.
  near(find(thick,'p').a[0]-find(thick,'p').t/2,3.95);
  assert.equal(find(editWall(h,'G','p',{h:1.1}),'p').h,1.1);
  assert.equal(find(editWall(editWall(h,'G','p',{h:1.1}),'G','p',{h:null}),'p').h,undefined);
  const more=addWall(h,'G',{a:[0,5],b:[4,5],t:.1,kind:'wall'})!;
  assert.equal(more.house.floors[0].rooms.length,4);
  assert.equal(removeWalls(more.house,'G',[more.id]).floors[0].rooms.length,3);
  assert.equal(addWall(h,'G',{a:[1,1],b:[1,1.05],t:.1,kind:'wall'}),undefined);
});
test('rooms keep their names and uses, also an open terrace that no walls enclose',()=>{
  const h=houseOf(square()),f=h.floors[0],named=f.rooms.map((r,i)=>({...setUse(r,'kitchen'),name:`Mine ${i}`}));
  const terrace={id:'t',name:'Deck',use:'terrace' as const,poly:[[-.15,-3.15],[10.15,-3.15],[10.15,-.15],[-.15,-.15]] as Pt[]};
  const own={...h,floors:[{...f,rooms:[...named,terrace]}]},out=moveWalls(own,'G',['s'],[0,-1]).floors[0].rooms;
  assert.deepEqual(out.map(r=>[r.id,r.name]),[...named,terrace].map(r=>[r.id,r.name]));
  near(areaOf(out[3].poly),10.3*2);
});

const opening=(h:House,id:string)=>{const o=findOpening(h.floors[0],id);assert.ok(o,`no opening ${id}`);return o;};
const typed=(id:string)=>openingTypes.find(q=>q.id===id)!;
test('openings never overlap and never leave their wall, whatever is done to them',()=>{
  let seed=7;
  const any=()=>{seed=seed*16807%2147483647;return seed/2147483647;},pick=<T,>(list:readonly T[])=>list[Math.floor(any()*list.length)];
  for(const walls of [square(),slanted()]){
    let h=houseOf(walls);
    for(let i=0;i<260;i++){
      const f=h.floors[0],w=pick(f.walls),{opening:o}=findOpening(f,pick(f.walls.flatMap(q=>q.openings)).id)!,before=h;
      const made=i%9===0&&f.walls.flatMap(q=>q.openings).length<12&&drawOpening(f,w,pick(openingTypes),any()*lengthOf(w));
      h=made?addOpening(h,'G',w.id,made).house:pick([
        ()=>moveOpening(h,'G',o.id,w.id,any()*12-1),()=>resizeOpening(h,'G',o.id,pick(bothEnds),any()*12-1),()=>editOpening(h,'G',o.id,{w:any()*6}),
        ()=>editOpening(h,'G',o.id,{at:any()*12-1,w:any()*3}),()=>copyAll(h,'G',[{kind:'opening',id:o.id}],[0,0]).house,()=>setType(h,'G',o.id,pick(openingTypes)),
        ()=>moveWalls(h,'G',[w.id],[any()-.5,any()-.5]),()=>moveEnd(h,'G',w.id,pick(bothEnds),[w.a[0]+any()*2-1,w.a[1]+any()*2-1]),
      ])();
      sound(before,h);
      if(h.floors[0].walls.flatMap(q=>q.openings).length>16)h=before;
    }
  }
});
test('a new opening lands where the pointer is, gets narrower in a gap, and opens to the inside',()=>{
  const h=houseOf(square()),f=h.floors[0],w=find(h,'w'),window=drawOpening(f,w,typed('window'),4)!;
  assert.deepEqual([window.at,window.w,window.sill,window.hinge],[3.4,1.2,.9,undefined]);
  const s=find(h,'s'),front=drawOpening(f,s,typed('entrance'),9)!;
  // The floor is left of the southern wall.
  assert.deepEqual([front.at,front.side,front.hinge],[8.45,1,'b']);
  assert.equal(drawOpening(f,find(h,'p'),typed('door'),2,-1)!.side,-1);
  const narrow=drawOpening(houseOf([wall('a',[0,0],[3,0],.2,[gap('x',0,1.2),gap('y',2,1)])]).floors[0],wall('a',[0,0],[3,0],.2,[gap('x',0,1.2),gap('y',2,1)]),typed('window'),1.6)!;
  assert.deepEqual([narrow.at,narrow.w],[1.2,.8]);
  assert.equal(drawOpening(f,{...w,kind:'glass'},typed('door'),4),undefined);
  // Nothing is higher than its wall.
  const low=drawOpening(f,{...w,h:1.6},typed('door'),4)!;
  assert.deepEqual([low.sill,low.h],[0,1.6]);
});
test('jambs stop at the next opening, and an opening moves to another wall as it is',()=>{
  const h=houseOf([...square().map(w=>w.id==='s'?{...w,openings:[gap('w1',1,1.5),gap('w9',3,.8),gap('d1',6,1,'entrance')]}:w)]);
  const wide=opening(resizeOpening(h,'G','w1','b',5),'w1').opening;
  assert.deepEqual([wide.at,wide.w],[1,2]);
  const least=opening(resizeOpening(h,'G','w1','a',9),'w1').opening;
  assert.deepEqual([least.at,least.w],[2.2,.3]);
  const moved=moveOpening(h,'G','w1','w',5),{wall:to,opening:o}=opening(moved,'w1');
  assert.deepEqual([to.id,o.at,o.w,o.sill],['w',5,1.5,.9]);
  assert.equal(find(moved,'s').openings.length,2);
  assert.equal(moved.floors[0].rooms,h.floors[0].rooms);
  assert.equal(moveOpening(h,'G','w1','nowhere',1),h);
});
test('an opening turns into another kind with the height and the leaf that go with it',()=>{
  const h=houseOf(square()),door=opening(setType(h,'G','w1',typed('door')),'w1').opening;
  assert.deepEqual([door.kind,door.sill,door.h,door.hinge,door.side],['door',0,2.1,'a',1]);
  const back=opening(setType(setType(h,'G','w1',typed('door')),'G','w1',typed('window')),'w1').opening;
  assert.deepEqual([back.kind,back.sill,'side' in back,'hinge' in back],['window',.9,false,false]);
  assert.equal(opening(setType(h,'G','w1',typed('glazed')),'w1').opening.glass,'clear');
});

test('levels are added on top and below, with ids, tags and names in step',()=>{
  const h={...houseOf(square(),square()),design:{styles:{floor:{G:'oak','1':'pine'},paint:{G:'white'}}}},names=(q:House)=>q.floors.map(f=>`${f.id}|${f.tag}|${f.name}`);
  const top=addLevel(h,{copy:true});
  assert.deepEqual(names(top.house),['G|G|Ground floor','1|01|First floor','2|02|Second floor']);
  assert.equal(top.id,'2');
  assert.equal(top.house.floors[2].rooms.length,3);
  assert.ok(top.house.floors[2].walls.every(w=>w.openings.every(o=>o.kind!=='entrance')));
  const ids=top.house.floors.flatMap(f=>f.walls.flatMap(w=>[w.id,...w.openings.map(o=>o.id)])).slice(-12);
  assert.equal(new Set(ids).size,ids.length);
  assert.ok(ids.every(id=>!h.floors[1].walls.some(w=>w.id===id)));
  // The floors that were there are the same objects.
  assert.equal(top.house.floors[0],h.floors[0]);assert.equal(top.house.floors[1],h.floors[1]);
  const under=addLevel(h,{below:true});
  assert.deepEqual([names(under.house),under.house.ground,under.id],[['B1|B1|Basement','G|G|Ground floor','1|01|First floor'],1,'B1']);
  assert.equal(under.house.floors[1],h.floors[0]);
  assert.deepEqual(names(addLevel(under.house,{below:true}).house),['B2|B2|Basement 2','B1|B1|Basement 1','G|G|Ground floor','1|01|First floor']);
  const first=addLevel(emptyHouse());
  assert.deepEqual([names(first.house),first.house.ground],[['G|G|Ground floor'],0]);
});
test('another ground floor renames the levels and takes their finishes along',()=>{
  const h={...houseOf(square(),square(),square()),design:{styles:{floor:{G:'oak','1':'pine','2':'tile',kitchen:'slate'},paint:{G:'white'}}}},named=renameLevel(h,'1','Garden level');
  const out=setGround(named,'1');
  assert.deepEqual([out.ground,out.floors.map(f=>[f.id,f.tag,f.name])],[1,[['B1','B1','Basement'],['G','G','Garden level'],['1','01','First floor']]]);
  assert.deepEqual(out.design.styles,{floor:{B1:'oak',G:'pine','1':'tile',kitchen:'slate'},paint:{B1:'white'}});
  const back=setGround(out,'B1');
  assert.deepEqual([back.design.styles,back.floors.map(f=>f.id)],[h.design.styles,['G','1','2']]);
  assert.equal(setGround(h,'G'),h);
  // An empty name goes back to the usual one.
  assert.equal(renameLevel(named,'1',' ').floors[1].name,'First floor');
});
test('a deleted level leaves nothing behind',()=>{
  const chair:Piece={id:'c1',k:'armchair',x:2,y:2,w:.8,d:.8,a:0,style:0},base=houseOf(square(),square(),square());
  const h:House={...base,floors:base.floors.map((f,i)=>i===1?{...f,pieces:[chair]}:f),layouts:{active:'A',A:{c1:{dx:5,dy:0,turn:0,scale:100}},B:{}},design:{styles:{floor:{G:'oak','1':'pine','2':'tile'}}}};
  const out=deleteLevel(h,'1');
  assert.deepEqual([out.floors.map(f=>[f.id,f.name]),out.design.styles,out.layouts.A],[[['G','Ground floor'],['1','First floor']],{floor:{G:'oak','1':'tile'}},{}]);
  assert.equal(out.floors[0],h.floors[0]);
  const noGround=deleteLevel(h,'G');
  assert.deepEqual([noGround.ground,noGround.floors.map(f=>f.id)],[0,['G','1']]);
  assert.equal(deleteLevel(houseOf(square()),'G').floors.length,1);
});
test('heights stay possible: there is always a slab between two levels',()=>{
  const h=houseOf(square()),f=(q:House)=>[q.floors[0].rise,q.floors[0].clear];
  assert.deepEqual(f(setHeights(h,'G',{rise:3.4})),[3.4,3.1]);
  assert.deepEqual(f(setHeights(h,'G',{clear:3})),[3.2,3]);
  assert.deepEqual(f(setHeights(h,'G',{rise:9})),[6,5.7]);
  assert.equal(setHeights(h,'G',{rise:3.1}),h);
});

const sheet:Underlay={blob:'s',width:1000,height:800,scale:.012,x:-1,y:9};
test('pixels of the drawing and metres of the floor are two views of one place',()=>{
  assert.deepEqual(toMetres(sheet,[0,0]),[-1,9]);
  const [x,y]=toMetres(sheet,[500,250]);
  near(x,5);near(y,6);
  for(const s of [sheet,{...sheet,a:33}])for(const p of [[0,0],[990,10],[417,633]] as Pt[]){const [a,b]=toPixels(s,toMetres(s,p));near(a,p[0]);near(b,p[1]);}
  const h=houseOf(square()),under={...h,floors:[{...h.floors[0],sheet}]},turned=turnSheet(under,'G',12,[5,4]),s=turned.floors[0].sheet as Underlay;
  assert.equal(s.a,12);
  // The point it was turned about still shows the same pixel.
  const [p,q]=[toPixels(sheet,[5,4]),toPixels(s,[5,4])];
  near(p[0],q[0],.2);near(p[1],q[1],.2);
  assert.equal((turnSheet(turned,'G',-12,[5,4]).floors[0].sheet as Underlay).a,undefined);
  near(sheetCorners(s)[0][0]-sheetCorners(sheet)[0][0],0,3);
});
test('calibration makes a known distance true and keeps the first point in place',()=>{
  const base=houseOf(square(),square()),h={...base,floors:base.floors.map(f=>({...f,sheet}))},p:Pt=[0,0],q:Pt=[10,0],pixel=[toPixels(sheet,p),toPixels(sheet,q)];
  const apart=(x:House,i=0)=>dist(toMetres(x.floors[i].sheet!,pixel[0]),toMetres(x.floors[i].sheet!,pixel[1]));
  const both=calibrate(h,'G',p,q,12.5,{geometry:true,all:false});
  near(apart(both),12.5);
  const at=toMetres(both.floors[0].sheet!,pixel[0]);near(at[0],0,2e-3);near(at[1],0,2e-3);
  sound(h,both);
  assert.deepEqual([find(both,'s').b,find(both,'s').t,find(both,'s').openings.map(o=>[o.at,o.w])],[[12.5,0],.375,[[1.25,1.875],[7.5,1.25]]]);
  near(both.floors[0].rooms[0].poly.length,4);
  near(both.floors[0].rooms.reduce((s,r)=>s+areaOf(r.poly),0)/h.floors[0].rooms.reduce((s,r)=>s+areaOf(r.poly),0),1.25**2,2e-3);
  assert.equal(both.floors[1],h.floors[1]);
  const only=calibrate(h,'G',p,q,12.5,{geometry:false,all:true});
  near(apart(only),12.5);near(apart(only,1),12.5);
  assert.equal(only.floors[0].walls,h.floors[0].walls);
  assert.equal(calibrate(h,'G',p,q,10,{geometry:true,all:true}),h);
  assert.equal(calibrate(h,'G',p,p,3,{geometry:true,all:true}),h);
});

test('undo and redo walk through the same states, and quick repeats are one step',()=>{
  let h=record(record(noHistory as ReturnType<typeof record<string>>,'one','a',undefined,0),'two','b',undefined,10);
  const back=undo(h,'three')!;
  assert.deepEqual([back.state,back.note],['two','b']);
  const first=undo(back.history,back.state)!;
  assert.deepEqual([first.state,undo(first.history,first.state)],['one',undefined]);
  const again=redo(first.history,first.state)!,last=redo(again.history,again.state)!;
  assert.deepEqual([again.state,again.note,last.state,redo(last.history,last.state)],['two','a','three',undefined]);
  // A new change forgets what was taken back.
  assert.equal(record(back.history,'two','c').future.length,0);
  h=record(record(record(h,'three','nudge','n',100),'four','nudge','n',700),'five','nudge','n',1300);
  assert.equal(h.past.length,3);
  assert.equal(undo(h,'six')!.state,'three');
  assert.equal(record(h,'six','nudge','n',9000).past.length,4);
  assert.equal(record(h,'six','other','m',1310).past.length,4);
});
test('only the floor that is edited becomes a new object, and an edit without effect changes nothing',()=>{
  const h=houseOf(square(),slanted()),room=h.floors[1].rooms[0].id,piece=addPiece(h,'1',{k:'sofa',x:2,y:2,w:2,d:.9,a:0,style:0});
  const edits:House[]=[piece.house,moveWalls(h,'1',['e'],[.3,0]),moveOpening(h,'1','w4','c',.6),renameRoom(h,'1',room,'Den'),changeUse(h,'1',room,'office'),removeAll(h,'1',[{kind:'wall',id:'p'}]),
    moveAll(h,'1',[{kind:'wall',id:'c'},{kind:'opening',id:'w2'}],[.2,.2]),setHeights(h,'1',{rise:3.3}),renameLevel(h,'1','Attic')];
  for(const [i,out] of edits.entries()){assert.notEqual(out.floors[1],h.floors[1],`edit ${i}`);assert.equal(out.floors[0],h.floors[0],`edit ${i}`);}
  const same:House[]=[moveWalls(h,'1',['e'],[0,.4]),moveOpening(h,'1','w4','c',1),renameRoom(h,'1',room,h.floors[1].rooms[0].name),changeUse(h,'1',room,h.floors[1].rooms[0].use),removeAll(h,'1',[{kind:'room',id:room}]),
    editPiece(h,'1','nothing',{x:3}),editWall(h,'1','e',{t:.3}),setLength(h,'1','e',5),editOpening(h,'1','w4',{w:1.6})];
  for(const [i,out] of same.entries())assert.equal(out,h,`no effect ${i}`);
});

test('the picture of a house has a shape for everything and no broken numbers',()=>{
  const base=houseOf(slanted()),f=base.floors[0],pieces=(Object.keys(kinds) as PieceKind[]).map((k,i):Piece=>({style:0,w:1,d:.6,...catalog.find(p=>p.piece.k===k)?.piece,k,id:k,x:1+i%8,y:1+(i>>3),a:i*17}));
  const full:Floor={...f,pieces,rooms:f.rooms.map((r,i)=>setUse(r,i?'bath':'living')),flights:[{id:'s1',path:[[5,1],[5,4],[7,4]],w:.9,rail:1}],
    walls:[...f.walls.map(w=>w.id==='p'?{...w,openings:[...w.openings,gap('d5',1,1.6,'double')]}:w),{...wall('g',[0,-2],[10,-2],.05),kind:'glass'},{...wall('v',[0,-2],[0,0],.15),kind:'parapet',h:1}]};
  for(const floor of [full,{...full,rooms:[],walls:[]}])for(const size of [120,900])for(const print of [false,true])for(const tone of ['paper','blueprint','overlay'] as const){
    const svg=planSvg(floor,size,{print,tone});
    assert.doesNotMatch(svg,/NaN|undefined|Infinity|\[object/);
    assert.match(svg,/^<svg [^>]*viewBox="[-\d. ]+"/);
    if(print)assert.doesNotMatch(svg,/var\(|color-mix/);
  }
  const svg=planSvg(full,900);
  for(const name of f.rooms.map((_,i)=>i?'Bathroom':'Living room'))assert.ok(svg.includes(name),name);
  // Text is escaped.
  assert.ok(planSvg({...full,rooms:full.rooms.map(r=>({...r,name:'A<b>&"c"'}))},900).includes('A&lt;b&gt;&amp;'));
});
test('bounds take in walls, rooms and turned furniture, and an empty floor has a size too',()=>{
  const f=houseOf(square()).floors[0],b=planBounds(f);
  assert.deepEqual([b.x,b.y,b.X,b.Y].map(v=>Math.round(v*100)/100),[-.15,-.15,10.15,8.15]);
  const wide=planBounds({...f,pieces:[{id:'x',k:'rug',x:12,y:4,w:4,d:2,a:90,style:0}]});
  near(wide.X,13);near(wide.y,-.15);
  const none=planBounds({walls:[],rooms:[],pieces:[]});
  assert.ok(none.X>none.x&&none.Y>none.y);
  assert.doesNotMatch(planSvg({...f,walls:[],rooms:[],pieces:[]},300),/NaN/);
});
