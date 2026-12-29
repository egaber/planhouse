import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleHouse } from '../src/app/sample';
import { furnishFloor } from '../src/house/furnish';
import type { Flight,Floor,Pt,Wall } from '../src/house/model';
import { inside } from '../src/house/geometry';
import { refreshRooms } from '../src/house/rooms';
import { levelPlans } from '../src/house/shell';
import { loops,outline } from '../src/house/regions';
import { signedArea } from '../src/house/geometry';
import { inLine,stacked } from '../src/reader/assemble';
import { growing } from '../src/reader/floor';
import type { Bar } from '../src/reader/bars';
import { mended,single } from '../src/reader/frame';
import { closeGaps,type Wip } from '../src/reader/gaps';
import { sidesOf } from '../src/reader/scale';
import { armAt,between,crossing } from '../src/reader/treads';
import { scaleNote,stepsOf,wayOf } from '../src/reader/vocab';

const near=(a:number,b:number,by:number,what='')=>assert.ok(Math.abs(a-b)<=by,`${what} ${a} is not ${b}`);

test('sides of rooms are understood in metres, centimetres and feet',()=>{
  const said=(t:string)=>sidesOf(t)?.map(v=>Math.round(v*100)/100);
  assert.deepEqual(said('3.20 x 4.10'),[3.2,4.1]);assert.deepEqual(said('320x410'),[3.2,4.1]);
  assert.deepEqual(said('14\'0" x 12\'8"'),[4.27,3.86]);assert.deepEqual(said('12x14'),[3.66,4.27]);
  // Marks get lost when they are read.
  assert.deepEqual(said('100"x120"'),[3.05,3.66]);
  for(const t of ['12.4','box','2x','300x9999','0.2 x 0.3'])assert.equal(sidesOf(t),undefined,t);
});
test('the scale in a title and the words at a stair',()=>{
  assert.deepEqual(['1:100','Ground floor 1 : 50','M 1/200','11:100','1:37','21.100'].map(scaleNote),[100,50,200,undefined,undefined,undefined]);
  assert.deepEqual(['UP','DN','down','auf','הילע','upper','bath'].map(wayOf),['up','down','down','up','up',undefined,undefined]);
});

test('rows of step numbers are understood, also with strokes read as digits',()=>{
  const said=(t:string)=>{const q=stepsOf(t);return q&&[q.from,q.to,q.n];};
  assert.deepEqual(said('23/24 25126'),[23,26,4]);assert.deepEqual(said('2324/25126'),[23,26,4]);assert.deepEqual(said('18x 19'),[18,19,2]);
  assert.deepEqual(said('17 16 15 14'),[17,14,4]);assert.deepEqual(said('7'),[7,7,1]);
  for(const t of ['350','4.20','68.90','99','12.13 14.99','bed'])assert.equal(said(t),undefined,t);
});
test('stairs go up the way their steps are numbered, and flights in one place begin above each other',()=>{
  const u:Pt[]=[[0,2],[3,2],[3,0],[0,0]],mark=(n:number,at:Pt,sure=.5)=>({n,at,sure});
  assert.ok(growing(u,1,[[mark(3,[1,2.2],3),mark(6,[1.9,2.2],3)]])>2);
  const single=[[mark(12,[.9,.1])],[mark(9,[1.8,-.1])],[mark(6,[3,1.2])]];
  assert.ok(growing(u,1,single)>1);assert.ok(growing([...u].reverse(),1,single)<-1);
  // Lengths written beside the stairs are no steps.
  assert.equal(growing(u,1,[[mark(30,[1,2.2])],[mark(4,[1.2,2.1])],[mark(15,[8,2])]]),0);
  const flight=(id:string,path:Pt[]):Flight=>({id,path,w:.95,rail:1}),back=[...u].reverse(),cut:Pt[]=[[3,.4],[3,2],[0,2]];
  // The lower plan shows the stairs only up to the cut, and drew them from the wrong end.
  const [[low],[high]]=inLine([[{flight:flight('a',cut),told:false}],[{flight:flight('b',u),told:true}],[]],[3,3,3]);
  assert.deepEqual([low.id,low.path],['a',u]);assert.deepEqual(high.path,u);
  // What the numbers on the lower flight say turns the upper one too.
  const [[l],[t]]=inLine([[{flight:flight('a',back),told:true}],[{flight:flight('b',u),told:false}],[]],[3,3,3]);
  assert.deepEqual([l.path,t.path],[back,back]);
  // Stairs in another part of the house have nothing to do with it.
  const far=u.map(([x,y]):Pt=>[x+6,y]);
  assert.deepEqual(inLine([[{flight:flight('a',back),told:false}],[{flight:flight('b',far),told:true}],[]],[3,3,3])[0][0].path,back);
});

const w=300,h=260,ppm=56;
/** White paper with lines on it. */
function paper(draw:(line:(x0:number,y0:number,x1:number,y1:number,ink?:number)=>void)=>void){
  const ink=new Uint8Array(w*h).fill(250);
  draw((x0,y0,x1,y1,v=90)=>{for(let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)for(let x=Math.min(x0,x1);x<=Math.max(x0,x1);x++)ink[y*w+x]=v;});
  return ink;
}
test('a flight is as wide as its steps and as long as they go on',()=>{
  const ink=paper(line=>{for(let i=0;i<=9;i++)line(80,60+i*15,134,60+i*15);line(80,60,80,195);line(134,60,134,195);line(107,50,107,210,140);}),arm=armAt(ink,w,h,{x0:74,y0:70,x1:140,y1:180,along:'y'},ppm)!;
  near(arm.lo,80,2,'left');near(arm.hi,135,2,'right');near(arm.from,60.5,1.5,'first');near(arm.to,195.5,1.5,'last');assert.equal(arm.lines,10);
  // Shelves and a few lines are no stairs.
  assert.equal(armAt(paper(line=>{line(80,60,134,60);line(80,120,134,120);}),w,h,{x0:74,y0:50,x1:140,y1:180,along:'y'},ppm),undefined);
});
test('two flights side by side are told apart, and the line of travel shows where they turn',()=>{
  const ink=paper(line=>{for(let i=0;i<=8;i++){line(60,80+i*15,113,80+i*15);line(120,80+i*15,173,80+i*15);}line(86,50,146,50);line(86,50,86,200);line(146,50,146,200);});
  const [a,b]=between(ink,w,h,{along:'y',from:80,to:200},60,174);
  near(a,114,2,'end of the first');near(b,120,2,'start of the second');
  assert.ok(crossing(ink,w,h,'y',70,25,86,146,53)>.8,'it turns above');assert.ok(crossing(ink,w,h,'y',206,250,86,146,53)<.2,'not below');
});

const bar=(ax:number,ay:number,bx:number,by:number,t:number):Bar=>({a:[ax,ay],b:[bx,by],t,gaps:[]});
test('leaves of a sliding door do not make a second wall, and slivers beside glass return to their line',()=>{
  const glass=new Uint8Array(w*h),wall=new Uint8Array(w*h);
  for(let x=0;x<w;x++)for(let y=0;y<h;y++){if(y>=44&&y<56&&(x<60||x>240))wall[y*w+x]=255;if(y>=44&&y<62&&x>=60&&x<=240)glass[y*w+x]=255;}
  const sight={wall,window:glass,door:new Uint8Array(w*h),w,h},whole=bar(0,50,300,50,12);
  assert.deepEqual(single([whole,bar(70,58,200,58,6)],sight,ppm),[whole]);
  // A real wall close to another one stays.
  assert.equal(single([bar(0,50,300,50,12),bar(0,80,60,80,12)],sight,ppm).length,2);
  const [,sliver]=mended([bar(100,0,100,120,10),bar(103,128,103,150,3)],ppm);
  near(sliver.a[0],100,.01);near(sliver.b[0],100,.01);
});

const made=(id:string,a:[number,number],b:[number,number],t=.2):Wip=>({bar:bar(0,0,0,0,0),leaves:new Map(),wall:{id,a,b,t,kind:'wall',openings:[]}});
test('a room with one gap in its outline is not lost',()=>{
  // The upper right corner is open: neither wall reaches the other.
  const walls=[made('w1',[0,0],[6,0]),made('w2',[0,0],[0,4]),made('w3',[0,4],[4.2,4]),made('w4',[6,0],[6,2.6])],house:[number,number][]=[[0,0],[6,0],[6,4],[0,4]],doubts:string[]=[];
  const indoors=(poly:readonly (readonly [number,number])[])=>{const n=poly.length,c=poly.reduce((s,p)=>[s[0]+p[0]/n,s[1]+p[1]/n],[0,0]);return inside(house,c[0],c[1])?1:0;};
  const closed=closeGaps(walls,indoors,()=>0,doubts),rooms=refreshRooms([],closed.map(q=>q.wall));
  assert.equal(rooms.length,1);near(rooms[0].poly.reduce((s,[x,y],i,p)=>{const [X,Y]=p[(i+1)%p.length];return s+x*Y-X*y;},0)/2,5.8*3.8,.6,'area');
  assert.equal(doubts.length,1);
});
test('walls on top of each other get one line and one thickness, with everything that is fixed to them',()=>{
  const lower=sampleHouse().floors[0],shifted:Floor={...lower,id:'1',walls:lower.walls.map((q):Wall=>({...q,a:[q.a[0]+.03,q.a[1]-.02],b:[q.b[0]+.03,q.b[1]-.02],t:q.t>.2?q.t+.03:q.t}))};
  const up=stacked({...shifted,rooms:refreshRooms(lower.rooms,shifted.walls)},lower);
  let same=0;
  up.walls.forEach((q,i)=>{const v=lower.walls[i];if(Math.hypot(q.a[0]-v.a[0],q.a[1]-v.a[1])<.001&&Math.abs(q.t-v.t)<.001)same++;});
  assert.ok(same>=up.walls.length*.7,`${same} of ${up.walls.length}`);
  assert.equal(up.rooms.length,lower.rooms.length);
});
test('no hairline is left open in a floor or a roof where walls of different thickness meet',()=>{
  for(const p of levelPlans(sampleHouse()))for(const traps of [p.lid,p.ground])for(const loop of loops(outline(traps as never))){const a=signedArea(loop);assert.ok(a>0||a<-.03,`a hole of ${a} m²`);}
});
test('in one large space things stand where the drawing names them',()=>{
  const wall=(id:string,a:[number,number],b:[number,number]):Wall=>({id,a,b,t:.2,kind:'wall',openings:[]}),walls=[wall('a',[0,0],[11,0]),wall('b',[11,0],[11,6]),wall('c',[11,6],[0,6]),wall('d',[0,6],[0,0])];
  const rooms=refreshRooms([],walls).map(r=>({...r,use:'living' as const})),floor:Floor={id:'G',name:'',tag:'G',rise:3.1,clear:2.8,walls,rooms,pieces:[],flights:[]};
  for(const x of [1.6,9.4]){
    const pieces=furnishFloor(floor,undefined,undefined,[{at:[x,3],use:'kitchen'},{at:[11-x,3],use:'living'}]),kitchen=pieces.find(p=>p.k==='kitchen')!,sofa=pieces.find(p=>p.k==='sofa')!;
    assert.ok(Math.abs(kitchen.x-x)<Math.abs(sofa.x-x),`the kitchen at ${kitchen.x}, the sofa at ${sofa.x}, the name at ${x}`);
  }
});
