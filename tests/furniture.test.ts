import assert from 'node:assert/strict';
import test from 'node:test';
import { sampleHouse } from '../src/app/sample';
import { emptyHouse,levelNames,type Flight,type Floor,type House,type Opening,type Piece,type PieceKind,type Pt,type RoomUse,type Wall } from '../src/house/model';
import { inside } from '../src/house/geometry';
import { placed,type Placed } from '../src/house/nav';
import { refreshRooms } from '../src/house/rooms';
import { catalog } from '../src/plan/catalog';
import { addPiece,removePieces } from '../src/plan/pieces';
import { arranged,byRoom,copyLayout,editOf,editTo,namesOf,resetLayout,showLayout,slotFor,withEdit } from '../src/studio/furniture/layouts';
import { furnished,placeFor,settle,snapTurn } from '../src/studio/furniture/place';
import { clashesOf,gapsAround,pieceUnder,sentence,spaceOf } from '../src/studio/furniture/space';

const near=(a:number,b:number,eps=2e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const wall=(id:string,a:Pt,b:Pt,t=.2,openings:Opening[]=[]):Wall=>({id,a,b,t,kind:'wall',openings});
const gap=(id:string,at:number,w:number,kind:Opening['kind'],more:Partial<Opening>={}):Opening=>({id,kind,at,w,h:kind==='window'?1.3:2.1,sill:kind==='window'?.9:0,...more});
const piece=(id:string,k:PieceKind,x:number,y:number,w:number,d:number,a=0,more:Partial<Piece>={}):Piece=>({id,k,x,y,w,d,a,style:0,...more});
/** A living room of 6 × 5 m clear, a study of 3 × 5 m to its right, and a door between them that opens into the study. */
function flat(pieces:Piece[],{flights=[],below}:{flights?:Flight[];below?:Flight[]}={}):House{
  const walls=[
    wall('s',[-.1,-.1],[9.2,-.1],.2,[gap('front',1,1,'entrance',{hinge:'a',side:1})]),wall('e',[9.2,-.1],[9.2,5.1]),
    wall('n',[9.2,5.1],[-.1,5.1],.2,[gap('garden',4,3,'sliding')]),wall('w',[-.1,5.1],[-.1,-.1],.2,[gap('win',2,1.4,'window')]),
    wall('p',[6.05,0],[6.05,5],.1,[gap('d',2,.9,'door',{hinge:'a',side:-1})]),
  ];
  const names:[number,number,RoomUse,string][]=[[3,2,'living','Living room'],[8,2,'office','Study']];
  const rooms=refreshRooms([],walls).map((r,i)=>{const [,,use,name]=names.find(([x,y])=>inside(r.poly,x,y))!;return {...r,id:`r${i}`,use,name};});
  const [low,main,top]=levelNames(1,1),floor=(level:typeof main,more:Partial<Floor>):Floor=>({...level,rise:3,clear:2.7,walls,rooms,pieces:[],flights:[],...more});
  return {...emptyHouse(),ground:1,floors:[floor(low,{flights:below??[]}),floor(main,{pieces,flights}),floor(top,{})]};
}
const sofa=(x:number,y:number,a=0,more:Partial<Piece>={})=>piece('sofa','sofa',x,y,2.2,.9,a,more);
const all=(h:House)=>arranged(h.floors[1].pieces,h.layouts);
const clash=(h:House,id:string)=>{const list=all(h);return clashesOf(spaceOf(h,1),list,list.find(p=>p.id===id)!);};
const at=(h:House,id:string)=>all(h).find(p=>p.id===id)!;

test('the first change of the original starts layout A, and after that the original is locked',()=>{
  const h=flat([sofa(3,1)]),home=h.floors[1].pieces[0],moved=withEdit(h,'sofa',editTo(home,{x:3.5,y:1,a:15}));
  assert.equal(moved.layouts.active,'A');
  assert.deepEqual(moved.layouts.A,{sofa:{dx:50,dy:0,turn:15,scale:100}});
  assert.deepEqual([moved.floors===h.floors,moved.layouts.B],[true,{}]);
  const original=showLayout(moved,'original');
  assert.equal(slotFor(original.layouts),undefined);
  assert.equal(withEdit(original,'sofa',editTo(home,{x:1,y:1,a:0})),original);
  near(at(original,'sofa').x,3);near(at(moved,'sofa').x,3.5);
});
test('nothing starts a layout if nothing changes, and a piece that is put back leaves no trace',()=>{
  const h=flat([sofa(3,1)]),[home]=h.floors[1].pieces;
  assert.equal(withEdit(h,'sofa',editTo(home,home)),h);
  const moved=withEdit(h,'sofa',editTo(home,{x:3.004,y:1,a:0}));
  assert.deepEqual(moved.layouts.A.sofa,{dx:.4,dy:0,turn:0,scale:100});
  assert.deepEqual(withEdit(moved,'sofa',editTo(home,home,editOf(moved.layouts,'sofa'))).layouts,{active:'A',A:{},B:{}});
});
test('moving keeps the size of a piece, deleting keeps its place, and restoring brings both back',()=>{
  const h=flat([sofa(3,1)]),[home]=h.floors[1].pieces,small=withEdit(h,'sofa',{dx:20,dy:0,turn:0,scale:80}),moved=withEdit(small,'sofa',editTo(home,{x:2,y:2,a:90},editOf(small.layouts,'sofa')));
  assert.deepEqual(moved.layouts.A.sofa,{dx:-100,dy:100,turn:90,scale:80});
  const gone=withEdit(moved,'sofa',{...editOf(moved.layouts,'sofa'),gone:true});
  assert.equal(at(gone,'sofa').gone,true);
  assert.deepEqual(withEdit(gone,'sofa',{...editOf(gone.layouts,'sofa'),gone:undefined}).layouts.A,moved.layouts.A);
});
test('a layout is copied into the other one, and each is reset on its own',()=>{
  const h=flat([sofa(3,1)]),a=withEdit(h,'sofa',{dx:10,dy:0,turn:0,scale:100}),b=copyLayout(a);
  assert.deepEqual([b.layouts.active,b.layouts.B],['B',a.layouts.A]);
  const own=withEdit(b,'sofa',{dx:-30,dy:0,turn:0,scale:100});
  assert.equal(own.layouts.A.sofa.dx,10);
  assert.deepEqual(resetLayout(own).layouts,{active:'B',A:a.layouts.A,B:{}});
  assert.equal(copyLayout(h),h);assert.equal(resetLayout(h),h);
});
test('a piece that is taken out of the house for good leaves both layouts',()=>{
  const h=flat([sofa(3,1)]),made=addPiece(h,'G',{...catalog.find(p=>p.id==='armchair')!.piece,x:1,y:3,a:0,added:true});
  assert.equal(made.house.floors[1].pieces.at(-1)!.added,true);
  const moved=copyLayout(withEdit(made.house,made.id,{dx:5,dy:0,turn:0,scale:100})),out=removePieces(moved,'G',[made.id]);
  assert.deepEqual([out.floors[1].pieces.map(p=>p.id),out.layouts.A,out.layouts.B],[['sofa'],{},{}]);
});

test('the list names every piece and follows it from room to room',()=>{
  const chair=(id:string,x:number,y:number)=>piece(id,'armchair',x,y,.8,.8),h=flat([chair('one',1,1),piece('rug','rug',3,2,3,2),sofa(3,1),chair('two',8,2),chair('out',3,-2),piece('spot','downlight',3,2,.1,.1)]);
  assert.deepEqual([...namesOf(h.floors[1].pieces)].filter(([id])=>['one','two','out'].includes(id)).map(([,name])=>name),['Armchair','Armchair 2','Armchair 3']);
  const lots=(g:House)=>Object.fromEntries(byRoom(g.floors[1].rooms,all(g)).map(l=>[l.room?.name??'Outside',l.list.map(p=>p.id)]));
  // The largest first, a rug after them, and nothing that hangs in the ceiling.
  assert.deepEqual(lots(h),{'Living room':['sofa','one','rug'],Study:['two'],Outside:['out']});
  assert.deepEqual(lots(withEdit(h,'two',{dx:-500,dy:0,turn:0,scale:100})),{'Living room':['sofa','one','two','rug'],Outside:['out']});
});
const grip={reach:.12,step:.01};
test('a sofa dragged near a wall stands flush against it, also at another size and after a turn',()=>{
  const h=flat([sofa(3,2.5)]),f=h.floors[1],s=settle(furnished(f,all(h)),at(h,'sofa'),[3.4,4.6],grip,true);
  near(s.y,5-.45);near(s.a,0);
  const down=settle(furnished(f,all(h)),at(h,'sofa'),[3.4,.5],grip,true);
  near(down.y,.45);near(Math.abs(down.a),180);
  const big:Placed={...at(h,'sofa'),scale:1.5},wide=settle(furnished(f,[big]),big,[3.4,4.4],grip,true);
  near(wide.y,5-.675);
  // Turned by hand it keeps its angle and only touches with its side.
  const side=settle(furnished(f,all(h)),{...at(h,'sofa'),a:90},[3.4,3.95],grip,false);
  near(side.a,90);near(side.y,5-1.1);
  const free=settle(furnished(f,all(h)),at(h,'sofa'),[3.401,4.612],{...grip,free:true},true);
  assert.deepEqual([free.x,free.y,free.a],[3.401,4.612,0]);
});
test('what a layout keeps puts the piece back to the millimetre',()=>{
  const home=sofa(3.123,2.5),to={x:1.2345,y:4.5505,a:-90},back=placed(home,editTo(home,to));
  near(back.x,to.x,.0011);near(back.y,to.y,.0011);near(back.a,-90);
});
test('a turn catches every 15 degrees and walls at other angles',()=>{
  const f=flat([]).floors[1],slanted={walls:[...f.walls,wall('c',[0,0],[Math.cos(.38397)*4,Math.sin(.38397)*4])]};
  assert.equal(snapTurn(f,[3,2],38),45);
  assert.equal(snapTurn(f,[3,2],-173),-180+360);
  near(snapTurn(slanted,[3,2],20.5),22,.01);
  assert.equal(snapTurn(slanted,[3,2],33),30);
  assert.equal(snapTurn(f,[3,2],38.4,true),38);
});

test('distances reach from the sides of a piece to walls and neighbours',()=>{
  const h=flat([sofa(3,4.55),piece('table','coffee',3.6,3.4,1,.6),piece('rug','rug',3,3.2,3,2)]),around=gapsAround(spaceOf(h,1),all(h),at(h,'sofa'));
  // The back touches the wall, and the rug does not count.
  assert.equal(around.length,3);
  const to=(x:number,y:number)=>around.find(g=>Math.sign(Math.round((g.b[0]-g.a[0])*1e3))===x&&Math.sign(Math.round((g.b[1]-g.a[1])*1e3))===y)!;
  near(to(1,0).gap,6-4.1);near(to(-1,0).gap,1.9);near(to(0,-1).gap,4.1-3.7);
  assert.deepEqual([to(1,0).to,to(0,-1).to],['wall','piece']);
  // Measured where the two face each other.
  assert.ok(to(0,-1).a[0]>=3.1&&to(0,-1).a[0]<=4.1);
});
test('distances follow the piece when it is turned, and half of a neighbour is enough',()=>{
  const h=flat([sofa(1.2,2.5,90),piece('table','coffee',2.6,3.7,1,1)]),around=gapsAround(spaceOf(h,1),all(h),at(h,'sofa'));
  // Its back looks to the left wall, its front to the table.
  near(around.find(g=>g.b[0]<g.a[0]-.1)!.gap,1.2-.45);
  near(around.find(g=>g.b[0]>g.a[0]+.1)!.gap,2.1-1.65);
});

test('collisions are named: walls, other furniture and their chairs',()=>{
  assert.deepEqual(clash(flat([sofa(3,2.5)]),'sofa'),[]);
  assert.deepEqual(clash(flat([sofa(4.8,4.8)]),'sofa').map(c=>c.text),['goes into the wall']);
  const two=flat([sofa(3,2.5),piece('t','coffee',3.5,1.9,1,.6)]);
  assert.deepEqual(clash(two,'sofa'),[{kind:'piece',text:'overlaps the coffee table',id:'t'}]);
  assert.deepEqual(clash(two,'t').map(c=>c.text),['overlaps the sofa']);
  // The table itself is 23 cm away, but a chair stands between.
  assert.deepEqual(clash(flat([sofa(4.8,4.55),piece('d','dining',4.8,3.42,1.8,.9)]),'sofa').map(c=>c.text),['overlaps the dining table']);
  // Rugs lie under it, and a picture hangs above it.
  assert.deepEqual(clash(flat([sofa(4.8,4.55),piece('r','rug',4.4,4,3,2),piece('a','art',4.8,4.98,1,.04)]),'sofa'),[]);
  assert.deepEqual(clash(flat([sofa(3,4.55),piece('r','rug',3,4.6,3,2)]),'r').map(c=>c.kind),['wall']);
});
test('a deleted piece is in nobody’s way',()=>{
  const h=withEdit(flat([sofa(3,2.5),piece('t','coffee',3.5,1.9,1,.6)]),'t',{dx:0,dy:0,turn:0,scale:100,gone:true});
  assert.deepEqual(clash(h,'sofa'),[]);assert.deepEqual(clash(h,'t'),[]);
});
test('a piece in front of a door blocks it, on both sides, and one in its sweep is in the way',()=>{
  // The door between the rooms: hinged at y = 2, open into the study.
  assert.deepEqual(clash(flat([piece('c','closet',5.7,2.45,1.2,.6,-90)]),'c').map(c=>c.text),['blocks the door to Study']);
  assert.deepEqual(clash(flat([piece('c','closet',6.42,2.45,1.2,.6,90)]),'c').map(c=>c.text),['blocks the door to Living room']);
  const beside=clash(flat([piece('p','plant',6.9,2.2,.4,.4)]),'p');
  assert.deepEqual(beside,[{kind:'swing',text:'is in the way of the door to Living room when it opens',id:'d'}]);
  // Next to the door, and well behind its sweep, everything is fine.
  assert.deepEqual(clash(flat([piece('p','plant',5.75,1.6,.4,.4)]),'p'),[]);
  assert.deepEqual(clash(flat([piece('p','plant',7.4,2.7,.4,.4)]),'p'),[]);
  assert.deepEqual(clash(flat([piece('b','shoeBench',1.4,.3,1.2,.4)]),'b').map(c=>c.text),['blocks the front door']);
});
test('only the leaf of a sliding door that moves has to stay free',()=>{
  // 3 m in two leaves. The wall runs from right to left, so that the door reaches from x = 5.2 to 2.2.
  const kinds=[2.95,4.45].map(x=>clash(flat([piece('c','shoeBench',x,4.75,1.2,.4)]),'c').map(c=>c.kind).join());
  assert.deepEqual([...kinds].sort(),['','door']);
  assert.ok(clash(flat([piece('c','shoeBench',2.95,4.75,1.2,.4),]),'c').concat(clash(flat([piece('c','shoeBench',4.45,4.75,1.2,.4)]),'c')).some(c=>c.text==='blocks the sliding door to the garden'));
});
test('stairs stay free, and so does the hole they come up through',()=>{
  const up:Flight={id:'f',path:[[.6,1],[.6,4.6]],w:.9,rail:0},h=(x:number,y:number,k:PieceKind='plant')=>clash(flat([piece('p',k,x,y,.4,.4)],{flights:[up]}),'p').map(c=>c.text);
  assert.deepEqual(h(.6,1.8),['stands on the stairs']);
  assert.deepEqual(h(.6,.75),['blocks the stairs']);
  assert.deepEqual(h(1.6,1.8),[]);
  // Something low fits under the last steps.
  assert.deepEqual(h(.6,4.3,'hamper'),[]);
  const down=clash(flat([piece('p','plant',.6,4,.4,.4)],{below:[up]}),'p').map(c=>c.text);
  assert.deepEqual(down,['reaches past the edge of the floor']);
  // A picture beside the steps is no trouble, but a projection screen in the stairwell is, and so is a rug on the steps.
  const beside=(p:Piece)=>clash(flat([p],{flights:[{id:'f',path:[[.45,1],[.45,4.6]],w:.9,rail:0}]}),p.id).map(c=>c.text);
  assert.deepEqual(beside(piece('a','art',.02,2,1,.04,90)),[]);
  assert.deepEqual(beside(piece('c','cinema',.6,2.5,2.6,.2,90)),['hangs over the stairs']);
  assert.deepEqual(beside(piece('r','rug',.9,1.3,1.4,1)),['lies on the stairs']);
});
test('several clashes make one sentence',()=>{
  const wall={kind:'wall' as const,text:'goes into the wall'},over=(what:string)=>({kind:'piece' as const,text:`overlaps the ${what}`}),door={kind:'door' as const,text:'blocks the front door'};
  assert.equal(sentence('TV unit',[]),'');
  assert.equal(sentence('TV unit',[wall]),'The TV unit goes into the wall.');
  assert.equal(sentence('Sofa',[wall,over('TV unit'),door]),'The sofa goes into the wall, overlaps the TV unit and blocks the front door.');
  assert.equal(sentence('Sofa',[over('coffee table'),over('armchair')]),'The sofa overlaps the coffee table and the armchair.');
  assert.equal(sentence('Sofa',[over('bed'),over('desk'),over('lamp'),door]),'The sofa overlaps the bed, the desk and the lamp, and blocks the front door.');
});

test('the smallest piece under a point is taken, and a rug only where nothing stands on it',()=>{
  const h=flat([sofa(3,4),piece('r','rug',3,3.4,3,2.4),piece('t','coffee',3,2.9,1,.6)]),pick=(x:number,y:number,least=0)=>pieceUnder(all(h),[x,y],least)?.id;
  assert.deepEqual([pick(3,2.9),pick(3,4),pick(4.4,2.4),pick(5,1)],['t','sofa','r',undefined]);
  assert.equal(pick(3.55,2.9,.6),'t');
});
test('new furniture finds a free place with its back to a wall',()=>{
  const h=flat([sofa(3,4.55),piece('tv','media',3,.2,2.4,.4,180)]),s=spaceOf(h,1),[living]=h.floors[1].rooms.filter(r=>r.use==='living'),study=h.floors[1].rooms.find(r=>r.use==='office')!;
  for(const [id,room] of [['shelf',living],['wardrobe',study],['desk',study],['armchair',living],['table6',living],['plant',study],['rug',living]] as const){
    const {piece:look}=catalog.find(p=>p.id===id)??catalog.find(p=>p.piece.k===id)!,q=placeFor(s,all(h),room,look);
    assert.ok(q.free,`${id} has no place`);
    assert.ok(inside(room.poly,q.x,q.y),`${id} stands in another room`);
    assert.deepEqual(clashesOf(s,all(h),{...look,id:'new',...q}),[],id);
  }
  const {x,y,a}=placeFor(s,all(h),living,catalog.find(p=>p.id==='shelf')!.piece),back:Pt=[x-Math.sin(a*Math.PI/180)*.25,y+Math.cos(a*Math.PI/180)*.25];
  assert.ok(!inside(living.poly,...back),'its back is not at the wall');
});
test('a room that is full still takes the piece, and says so',()=>{
  const h=flat([piece('x','closet',7.6,2.5,2.9,4.9)]),q=placeFor(spaceOf(h,1),all(h),h.floors[1].rooms.find(r=>r.use==='office')!,catalog.find(p=>p.id==='king')!.piece);
  assert.equal(q.free,false);
});
test('the sample house, as furnished, has nothing in its own way',()=>{
  const h=sampleHouse();
  h.floors.forEach((f,i)=>{
    const list=arranged(f.pieces,h.layouts),s=spaceOf(h,i);
    for(const p of list)assert.equal(sentence(p.k,clashesOf(s,list,p)),'',f.name);
  });
});
