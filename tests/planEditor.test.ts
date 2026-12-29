import assert from 'node:assert/strict';
import test from 'node:test';
import { emptyHouse,levelNames,type Floor,type Flight,type House,type Opening,type Piece,type Pt,type Wall } from '../src/house/model';
import { dist,lengthOf } from '../src/house/geometry';
import { refreshRooms } from '../src/house/rooms';
import { problemsOf,thingsOn } from '../src/plan/check';
import {
  addArea,addCar,addFlight,arcOf,bringBack,calibrate,climbOf,copyAll,cornersOf,editArea,editPiece,flightPath,gripsOf,isOpen,lostPieces,mirrorFlight,movePoint,moveWalls,placeUnits,present,removeAll,removePoint,reverseFlight,sizeRoom,spanOf,turnAll,turnAngle,
  type FlightForm,type Picked,
} from '../src/plan/edit';
import { dimsFor,grab,grabHandle,handlesFor,pickAt,pickIn,type Keys } from '../src/plan/gestures';
import { labelFor } from '../src/plan/labels';
import { snapDraw,snapFace,snapPiece,snapSideways } from '../src/plan/snap';
import { inCm,readLength,readNumber } from '../src/plan/units';

const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const at=(p:Pt,q:Pt,eps=1e-3)=>{near(p[0],q[0],eps);near(p[1],q[1],eps);};
const wall=(id:string,a:Pt,b:Pt,t=.2,openings:Opening[]=[]):Wall=>({id,a,b,t,kind:'wall',openings});
const gap=(id:string,u:number,w:number,kind:Opening['kind']='window'):Opening=>({id,kind,at:u,w,h:2.1,sill:0});
/** Clear floor of 9.7 × 7.7 m, divided at x = 4. */
const walls=()=>[
  wall('s',[0,0],[10,0],.3,[gap('d1',6,1,'entrance')]),wall('e',[10,0],[10,8],.3,[gap('w2',2,2)]),wall('n',[10,8],[0,8],.3),wall('w',[0,8],[0,0],.3,[gap('w3',3,1.5)]),wall('p',[4,0],[4,8],.1,[gap('d2',5,.9,'door')]),
];
const piece=(id:string,k:Piece['k'],x:number,y:number,w:number,d:number,a=0):Piece=>({id,k,x,y,w,d,a,style:0});
const house=(more:Partial<Floor>={},levels=1):House=>({...emptyHouse(),floors:levelNames(0,levels-1).map((n):Floor=>({...n,rise:3.1,clear:2.8,walls:walls(),rooms:refreshRooms([],walls()),pieces:[],flights:[],...more}))});
const plain:Keys={alt:false,shift:false},grip={reach:.2,step:.05};

test('lengths are read the way people type them',()=>{
  for(const [text,metres] of [['420',4.2],['4.2 m',4.2],['4,2m',4.2],['35 mm',.035],['120+45',1.65],['3m - 10',2.9],['12.5cm',.125],['.5m',.5]] as const)assert.equal(readLength(text),metres,text);
  for(const text of ['','abc','4 2','4.2 km','1.2.3'])assert.equal(readLength(text),undefined,text);
  assert.deepEqual([inCm(1.2345),readNumber(' 12,5° '),readNumber('x'),readNumber('')],['123.5',12.5,undefined,undefined]);
});
test('a new wall catches ends, middles, walls, right angles and what lies in line',()=>{
  const list=walls();
  assert.deepEqual(snapDraw([10.1,.12],{...grip,walls:list}),{at:[10,0],on:'end',guides:[]});
  assert.deepEqual([snapDraw([10.05,4.1],{...grip,walls:list}).at,snapDraw([10.05,4.1],{...grip,walls:list}).on],[[10,4],'middle']);
  // On a wall, clear distances from the corner come out even.
  const on=snapDraw([4.03,2.361],{...grip,walls:list,from:[7,2.361],t:.1});
  assert.equal(on.on,'wall');near(on.at[0],4);near(on.at[1],2.361);
  const square=snapDraw([6.98,5.07],{...grip,walls:[],from:[2,5]});
  assert.deepEqual([square.at,square.guides.length],[[7,5],1]);
  const slant=snapDraw([4.02,3],{...grip,walls:[],from:[2,1]});
  near(slant.at[0]-2,slant.at[1]-1);
  const line=snapDraw([6.04,3.08],{...grip,walls:[wall('a',[6,-4],[6,-1])],from:[2,3]});
  assert.deepEqual(line.at,[6,3]);
  assert.deepEqual(snapDraw([10.1,.12],{...grip,walls:list,free:true}),{at:[10.1,.12],guides:[]});
  assert.deepEqual(snapDraw([3.217,4.488],{...grip,walls:[]}).at,[3.2,4.5]);
});
test('a wall pushed sideways stops at even clear distances and in line with others',()=>{
  const f=house().floors[0],p=f.walls.find(w=>w.id==='p')!;
  // 3.8 m are clear on its left side, 5.8 m on its right.
  near(snapSideways(f,p,-.263,grip).by,-.25);
  near(snapSideways(f,p,-.263,{...grip,free:true}).by,-.263);
  const beside={...f,walls:[...f.walls,wall('z',[4.6,9],[4.6,12],.1)]};
  const s=snapSideways(beside,p,-.57,grip);
  near(s.by,-.6);assert.equal(s.guides.length,1);
});
test('the tape measure goes to corners and faces, and square across',()=>{
  const f=house().floors[0];
  assert.deepEqual(snapFace([.2,.1],f,{reach:.2,step:0}),{at:[.15,.15],on:'corner',guides:[]});
  const face=snapFace([1.7,.2],f,{reach:.2,step:0});
  assert.equal(face.on,'face');at(face.at,[1.7,.15]);
  at(snapFace([2.08,.2],f,{reach:.2,step:0},[2,7.85]).at,[2,.15]);
});
test('furniture turns its back to a wall, stands beside its neighbour, and keeps its angle when asked',()=>{
  const f=house().floors[0],sofa={k:'sofa' as const,x:0,y:0,w:2,d:.9,a:0,style:0};
  const left=snapPiece(f,sofa,[.7,2.5],grip);
  assert.deepEqual([left.a,left.x],[90,.6]);
  const top=snapPiece(f,sofa,[2,7.3],grip);
  assert.deepEqual([top.a,top.y],[0,7.4]);
  const kept=snapPiece(f,{...sofa,a:180},[2,7.3],grip,false);
  assert.equal(kept.a,180);
  const beside={...f,pieces:[piece('b','bed',5.3,6.8,1.7,2.1)]},stand=snapPiece(beside,{k:'nightstand',x:0,y:0,w:.5,d:.4,a:0,style:0},[6.45,7.6],grip);
  near(stand.x-.25,6.15);near(stand.y+.2,7.85);
  assert.deepEqual(snapPiece(f,sofa,[.7012,2.5],{...grip,free:true}),{x:.701,y:2.5,a:0,guides:[]});
});

test('furniture with its back to a wall goes along when the wall moves',()=>{
  const h=house({pieces:[piece('a','closet',2,7.55,2,.6),piece('b','armchair',2,4,.8,.8)]}),out=moveWalls(h,'G',['n'],[0,.6]).floors[0].pieces;
  near(out[0].y,8.15);
  assert.equal(out[1],h.floors[0].pieces[1]);
});
test('sizes keep to what is sensible, units of a kitchen make room for each other, and angles stay small',()=>{
  const run:Piece={...piece('k','kitchen',6,7.5,4,.6),fit:'run',parts:[{k:'sink',at:.8},{k:'hob',at:2.2}]},h=house({pieces:[run,piece('d','downlight',5,5,.12,.12)]}),get=(q:House)=>q.floors[0].pieces[0];
  assert.equal(get(editPiece(h,'G','k',{w:99})).w,8);
  const short=get(editPiece(h,'G','k',{w:1.6}));
  assert.ok(short.parts!.every(q=>q.at>.29&&q.at<1.31),JSON.stringify(short.parts));
  const moved=placeUnits(h,'G','k',[{k:'sink',at:2},{k:'hob',at:2.2}],0)!,[sink,hob]=get(moved).parts!;
  near(sink.at,2);near(hob.at,2.9);
  assert.equal(placeUnits(h,'G','k',Array.from({length:6},()=>({k:'fridge' as const,at:1}))),undefined);
  assert.deepEqual([turnAngle(270),turnAngle(-180),turnAngle(725),turnAngle(-90.005)],[-90,180,5,-90]);
});
test('copies are new things, and what is deleted takes its settings along',()=>{
  const h:House={...house({pieces:[piece('a','sofa',2,4,2,.9)],flights:[{id:'s1',path:[[6,1],[6,4]],w:.9,rail:1}]}),layouts:{active:'A',A:{a:{dx:5,dy:0,turn:0,scale:100}},B:{}}};
  const picks:Picked[]=[{kind:'piece',id:'a'},{kind:'flight',id:'s1'},{kind:'opening',id:'d2'}],{house:out,picks:made}=copyAll(h,'G',picks,[.4,-.4]);
  assert.deepEqual(made.map(p=>p.kind).sort(),['flight','opening','piece']);
  assert.equal(new Set([...made,...picks].map(p=>p.id)).size,6);
  assert.deepEqual([out.floors[0].pieces.length,out.floors[0].flights.length,out.floors[0].walls[4].openings.length],[2,2,2]);
  assert.equal(present(out,'G',made).length,3);
  const less=removeAll(h,'G',picks);
  assert.deepEqual([less.floors[0].pieces,less.floors[0].flights,less.layouts.A,present(less,'G',picks)],[[],[],{},[]]);
});
test('deleted furniture comes back as it last stood, with its settings',()=>{
  const sofa=piece('a','sofa',2,4,2,.9),h:House={...house({pieces:[sofa,piece('b','armchair',3,6,.8,.8)]},2),layouts:{active:'A',A:{a:{dx:5,dy:0,turn:0,scale:100}},B:{}}};
  const first:House={...h,floors:h.floors.map((f,i)=>i?{...f,pieces:[]}:f)},moved=editPiece(first,'G','a',{x:2.5}),gone=removeAll(moved,'G',[{kind:'piece',id:'a'}]),lost=lostPieces([first,moved],gone,'G');
  assert.deepEqual(lost.map(q=>[q.piece.id,q.piece.x]),[['a',2.5]]);
  const back=bringBack(gone,'G',lost[0]);
  assert.deepEqual([back.floors[0].pieces.map(p=>p.id),back.layouts.A,lostPieces([first,moved,gone],back,'G')],[['b','a'],first.layouts.A,[]]);
  assert.equal(back.floors[1],gone.floors[1]);assert.equal(bringBack(back,'G',lost[0]),back);
  // Nothing is offered on another level, or from before the levels were numbered anew.
  assert.deepEqual([lostPieces([first,moved],gone,'1'),lostPieces([first,moved],{...gone,ground:1},'G')],[[],[]]);
});
test('everything on a level can be found by name and room',()=>{
  const h=house({pieces:[piece('a','sofa',2,4,2,.9)],flights:[{id:'s1',path:[[7,1],[7,4]],w:.9,rail:1}]}),all=thingsOn(h.floors[0]);
  assert.deepEqual(all.map(g=>[g.group,g.list.length]),[['Rooms',2],['Doors and windows',4],['Stairs',1],['Furniture',1]]);
  assert.match(all[3].list[0].name,/^Sofa · /);
  assert.equal(present(h,'G',all.flatMap(g=>g.list.map(q=>q.pick))).length,8);
  assert.deepEqual(thingsOn({...h.floors[0],walls:[],rooms:[],pieces:[],flights:[]}),[]);
});
test('things turn about their common middle',()=>{
  const h=house({pieces:[piece('a','armchair',1,2,.8,.8),piece('b','armchair',3,2,.8,.8)]}),out=turnAll(h,'G',[{kind:'piece',id:'a'},{kind:'piece',id:'b'}],90).floors[0].pieces;
  at([out[0].x,out[0].y],[2,1]);at([out[1].x,out[1].y],[2,3]);assert.equal(out[0].a,90);
  assert.equal(turnAll(h,'G',[{kind:'piece',id:'a'}],0),h);
});

test('stairs of every shape are comfortable and can be turned round, mirrored and bent',()=>{
  for(const shape of ['straight','l','u','curved'] as const)for(const winders of [false,true])for(const turn of [1,-1] as const){
    const form:FlightForm={shape,w:.95,turn,winders},path=flightPath(form,[2,2],30,3.1),made=addFlight(house(),'G',path,form)!,s=(h:House)=>h.floors[0].flights[0];
    assert.equal(climbOf(s(made.house),3.1).feel,'comfortable',`${shape} ${winders}`);
    at(s(made.house).path[0],[2,2]);
    const back=reverseFlight(reverseFlight(made.house,'G',made.id),'G',made.id),mirrored=mirrorFlight(mirrorFlight(made.house,'G',made.id),'G',made.id);
    s(back).path.forEach((p,i)=>at(p,path[i],3e-3));s(mirrored).path.forEach((p,i)=>at(p,path[i],3e-3));
    assert.equal(s(reverseFlight(made.house,'G',made.id)).rail,-1);
  }
  const form:FlightForm={shape:'curved',w:.95,turn:1,winders:false},made=addFlight(house(),'G',flightPath(form,[2,2],0,3.1),form)!,bent=movePoint(made.house,'G',made.id,0,[1.6,2.3]).floors[0].flights[0];
  assert.ok(arcOf(bent.path));at(bent.path[0],[1.6,2.3]);
  assert.equal(addFlight(house(),'G',[[0,0],[0,.1]],form),undefined);
  // A corner can be taken out again, but the stairs keep two ends, and a curve has no corners.
  const turning=house({flights:[{id:'s1',path:[[7,1],[7,3],[9,3]],w:.9,rail:1}]}),straight=removePoint(turning,'G','s1',1);
  assert.deepEqual(straight.floors[0].flights[0].path,[[7,1],[9,3]]);
  assert.equal(removePoint(straight,'G','s1',1),straight);
  assert.equal(removePoint(made.house,'G',made.id,3),made.house);
  assert.deepEqual([gripsOf(turning.floors[0].flights[0]),gripsOf(bent).length],[[0,1,2],3]);
});

test('an open area keeps its own outline, a room follows its walls',()=>{
  const h=house(),made=addArea(h,'G',[[0,-3],[5,-3],[5,-.15],[0,-.15]],'terrace')!,r=()=>made.house.floors[0].rooms.at(-1)!;
  assert.ok(isOpen(made.house.floors[0],r())&&!isOpen(h.floors[0],h.floors[0].rooms[0]));
  const wide=sizeRoom(made.house,'G',made.id,0,6).floors[0].rooms.at(-1)!;
  near(spanOf(wide.poly).w,6);
  assert.equal(editArea(made.house,'G',made.id,[[0,0],[.1,0],[.1,.1]]),made.house);
  const left=h.floors[0].rooms.find(q=>q.poly.some(p=>p[0]<1))!,sized=sizeRoom(h,'G',left.id,0,3.2).floors[0];
  near(spanOf(sized.rooms.find(q=>q.id===left.id)!.poly).w,3.2);
  assert.equal(sized.rooms.length,2);
  // Its walls hold it: deleting the room alone does nothing.
  assert.equal(removeAll(h,'G',[{kind:'room',id:left.id}]),h);
});

test('the pointer finds small things before large ones',()=>{
  const h=addCar(house({pieces:[piece('r','rug',2,4,3,2),piece('t','coffee',2,4,1,.8),piece('l','downlight',2,4.2,.12,.12)],flights:[{id:'s1',path:[[7,1],[7,4]],w:.9,rail:1}]}),{model:'suv',x:14,y:4,a:0}).house;
  const what=(p:Pt)=>{const q=pickAt(h,'G',p,.1);return q&&`${q.kind} ${q.kind==='room'||q.kind==='car'?'':q.id}`.trim();};
  assert.deepEqual([[2,4.2],[2.3,4],[.8,4.8],[4,1],[4,5.4],[7,2.5],[6,6],[14,4],[30,30]].map(p=>what(p as Pt)),['piece l','piece t','piece r','wall p','opening d2','flight s1','room','car',undefined]);
  assert.equal(pickAt(h,'G',[2.3,4],.1,{furniture:false})?.kind,'room');
  assert.deepEqual(pickIn(h,'G',[.3,2],[3.9,6]).map(q=>q.id).sort(),['l','r','t']);
});
test('dragging starts from the house as it was, and lets go of the grid with Alt',()=>{
  const h=house({pieces:[piece('t','coffee',1.5,4,1,.8)]}),pick:Picked={kind:'piece',id:'t'},drag=grab(h,'G',[pick],[1.6,4],grip),x=(q?:House)=>q!.floors[0].pieces[0].x;
  near(x(drag([2.4,4],plain)?.house),2.3);near(x(drag([2.417,4],{alt:true,shift:false})?.house),2.317);
  // Back where it was taken, it stands where it stood. Close to the middle of the room it goes there.
  assert.equal(drag([1.6,4],plain)?.house,h);near(x(drag([2.12,4],plain)?.house),2.05);
  // A wall only moves sideways.
  const push=grab(h,'G',[{kind:'wall',id:'p'}],[4,3],grip)([4.52,6],plain)!;
  near(push.house.floors[0].walls[4].a[0],4.5);near(push.house.floors[0].walls[4].a[1],0);
  // A window moves on to the wall under the pointer.
  const over=grab(h,'G',[{kind:'opening',id:'w2'}],[10,3],grip)([4.02,2],plain)!.house.floors[0].walls;
  assert.deepEqual([over[1].openings.length,over[4].openings.map(o=>o.id)],[0,['d2','w2']]);
});
test('handles resize one side and leave the other one where it is',()=>{
  const h=house({pieces:[piece('t','desk',2,4,1.4,.6,90)]}),pick:Picked={kind:'piece',id:'t'},before=cornersOf(h.floors[0].pieces[0]);
  assert.deepEqual(handlesFor(h,'G',pick,.01).map(q=>q.key),['w+','w-','d-','d+','turn']);
  const wide=grabHandle(h,'G',pick,'w+',grip)([2,5],plain)!.house.floors[0].pieces[0];
  near(wide.w,1.7);at(cornersOf(wide)[0],before[0]);at(cornersOf(wide)[3],before[3]);
  const turned=grabHandle(h,'G',pick,'turn',grip)([3,4.05],plain)!.house.floors[0].pieces[0];
  assert.equal(turned.a,-90);
  const window=grabHandle(h,'G',{kind:'opening',id:'w2'},'b',grip)([10.1,5.02],plain)!.house.floors[0].walls[1].openings[0];
  assert.deepEqual([window.at,window.w],[2,3]);
});
test('a dimension that is typed over comes out as typed',()=>{
  const h=house({pieces:[piece('t','coffee',2,4,1,.8)],flights:[{id:'s1',path:[[7,1],[7,3],[9,3]],w:.9,rail:1}]}),apply=(pick:Picked,i:number,m:number)=>dimsFor(h,'G',pick,.01)[i].set!(m).floors[0];
  assert.deepEqual(dimsFor(h,'G',{kind:'opening',id:'d2'},.01).map(q=>q.text),['485','90','195']);
  near(apply({kind:'opening',id:'d2'},0,1).walls[4].openings[0].at,1.15);near(apply({kind:'opening',id:'d2'},2,1).walls[4].openings[0].at,5.95);
  near(apply({kind:'opening',id:'d2'},1,.8).walls[4].openings[0].w,.8);
  // The clear distance on both sides of a partition.
  assert.deepEqual(dimsFor(h,'G',{kind:'wall',id:'p'},.01).map(q=>q.text),['800','380','580']);
  near(apply({kind:'wall',id:'p'},1,3).walls[4].a[0],3.2);near(apply({kind:'wall',id:'p'},2,3).walls[4].a[0],6.8);
  near(apply({kind:'piece',id:'t'},1,.5).pieces[0].x,1.15);
  // The rest of the stairs goes along.
  const {path}=apply({kind:'flight',id:'s1'},0,2.5).flights[0];
  assert.deepEqual(path,[[7,1],[7,3.5],[9,3.5]]);
});

test('messages say in plain words what does not fit, and are quiet about a sound plan',()=>{
  const flight:Flight={id:'s1',path:[[6.5,1],[6.5,5.8]],w:.95,rail:1},rooms=refreshRooms([],walls()),text=(h:House,i=0)=>problemsOf(h,i).map(p=>p.text);
  const sound=house({rooms,flights:[flight]},2),good={...sound,floors:sound.floors.map((f,i)=>i?{...f,flights:[]}:f)};
  assert.deepEqual(text(good),[]);assert.deepEqual(text(good,1),[]);
  const change=(w:string,edit:(w:Wall)=>Wall)=>({...good,floors:good.floors.map((f,i)=>i?f:{...f,walls:f.walls.map(q=>q.id===w?edit(q):q)})});
  assert.match(text(change('w',w=>({...w,openings:[gap('w3',3,1.5),gap('x',4,1)]})))[0],/overlap/);
  assert.match(text(change('w',w=>({...w,openings:[gap('w3',7.5,1.5)]})))[0],/runs past the end/);
  assert.match(text(change('p',w=>({...w,b:[4,7.7]})))[0],/stops \d+ cm short/);
  assert.ok(text(change('p',w=>({...w,openings:[]}))).some(q=>/has no door/.test(q)));
  assert.ok(text(change('s',w=>({...w,openings:[]}))).includes('The house has no entrance door yet.'));
  assert.deepEqual(text({...good,floors:good.floors.map(f=>({...f,flights:[]}))}),['Nothing leads up to First floor yet. Add stairs.']);
  const crossing:Flight={...flight,path:[[2,2],[6.8,2]]},steep:Flight={...flight,path:[[6.5,1],[6.5,3]]},put=(s:Flight)=>text({...good,floors:good.floors.map((f,i)=>i?f:{...f,flights:[s]})});
  assert.ok(put(crossing).includes('The stairs run through a wall.'));
  assert.match(put(steep)[0],/steep/);
  // A wall may run right through the middle of a piece. In a doorway and with its back to a wall it stands well.
  const bed=(...p:Piece[])=>text({...good,floors:good.floors.map(f=>({...f,pieces:p}))}).filter(q=>/stands in/.test(q));
  assert.deepEqual(bed(piece('b','bed',4,3,1.7,2.1)),['The bed stands in a wall.']);
  assert.deepEqual(bed(piece('b','bed',9.2,3,2.1,1.7)),['The bed stands in a wall.']);
  assert.deepEqual(bed(piece('b','bed',2,6.8,1.7,2.1),piece('c','desk',1.5,1,1.4,.7,33),piece('d','lamp',4,5.4,.4,.4)),[]);
  // The same floor is only looked at once.
  assert.equal(problemsOf(good,0),problemsOf(good,0));
});
test('names of rooms lie inside of them and clear of the furniture, and grow with the distance',()=>{
  const f=house({pieces:[piece('b','bed',2,4.3,1.7,2.1)]}).floors[0],r=f.rooms.find(q=>q.poly.some(p=>p[0]<1))!,around={pieces:f.pieces,flights:[],wells:[],walls:f.walls};
  const l=labelFor(r,around,true);
  assert.ok(l.at[0]>.5&&l.at[0]<3.6&&(l.at[1]<3.1||l.at[1]>5.4),`${l.at}`);
  assert.deepEqual([l.area,l.sides],['29 m²','3.80 × 7.70']);
  assert.equal(labelFor(r,around,true),l);
  assert.ok(labelFor(r,around,true,.45).size>=.45);
});
test('scaling a plan leaves lengths and joints in step',()=>{
  const h=house(),big=calibrate(h,'G',[0,0],[10,0],11,{geometry:true,all:false}).floors[0];
  big.walls.forEach((w,i)=>near(lengthOf(w),lengthOf(h.floors[0].walls[i])*1.1,2e-3));
  near(dist(big.walls[4].a,[4.4,0]),0);
});
