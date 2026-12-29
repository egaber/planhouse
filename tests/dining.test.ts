import assert from 'node:assert/strict';
import test from 'node:test';
import { lampsOver,laid,lieOf,putTable,resizeTable,seatsOf,slideTable,tableBack,tableFits,tableGaps,tableHint,tableMoved,tableSpace,topFor,turned,turnOf,turnTable,type Places } from '../src/arrange/tables';
import { outlineOf,seatsAround,shownPieces,type Sized } from '../src/arrange/space';
import { dist,inside } from '../src/house/geometry';
import type { House,Pt } from '../src/house/model';
import { collide,living,reached,solids } from './arrangeChecks';
import { anyLiving,dice,floorOf,houseOf,open,piece,wall } from './arrangeHouses';

const tableIn=(h:House)=>shownPieces(h,h.ground).find(p=>p.k==='dining');
/** The table and its chairs stand free, in the room and off the doors. */
function sound(name:string,h:House,id:string,{doors=true}:{doors?:boolean}={}){
  const room=living(h),now=solids(h,h.ground,room),mine=now.filter(q=>q.id===id),rest=now.filter(q=>q.id!==id),p=shownPieces(h,h.ground).find(q=>q.id===id)!;
  assert.equal(mine.length,1+seatsOf(p),`${name}: a chair is missing`);
  for(const a of mine){
    // A round top does not fill the corners of its square.
    if(a.k==='dining'&&Math.abs(a.box.w-a.box.d)<.06)a.box={...a.box,w:a.box.w*.7,d:a.box.d*.7};
    for(const b of rest)assert.ok(!collide(a.box,b.box),`${name}: ${a.k} runs into ${b.k}`);
    for(const c of outlineOf(a.box,-.02))assert.ok(inside(room.poly,...c),`${name}: ${a.k} stands in a wall`);
    if(doors)for(const d of tableSpace(h,h.ground,room,id).doors)assert.ok(!inside(d.zone,a.box.x,a.box.y),`${name}: ${a.k} stands before a door`);
  }
}

test('tables for four, six and eight find room with their chairs, and go back',()=>{
  let made=0,denied=0;
  for(let seed=1;seed<=50;seed++){
    const h=anyLiving(seed,{all:seed%3===0}),level=h.ground,room=living(h),p=tableIn(h);
    if(!p)continue;
    const s=tableSpace(h,level,room,p.id);
    for(const seats of [4,6,8] as Places[])for(const ring of [true,false]){
      const top=topFor(seats,ring),next=resizeTable(h,level,s,p,top),name=`room ${seed}, ${seats} places, ${ring?'round':'long'}`;
      if(!next){denied++;continue;}
      made++;
      const q=tableIn(next)!;
      assert.deepEqual([q.w,q.d,seatsOf(q)],[top.w,top.d,seats],name);
      // Where it stood before it may stay, even if that is close to a door.
      sound(name,next,p.id,{doors:q.x!==p.x||q.y!==p.y});
      const was=reached(h,level,room,solids(h,level,room).filter(b=>b.id!==p.id).map(b=>b.box)),still=reached(next,level,room,solids(next,level,room).map(b=>b.box));
      if(q.x!==p.x||q.y!==p.y)was.forEach((ok,i)=>assert.ok(!ok||still[i],`${name}: a door is cut off`));
      if(JSON.stringify([q.w,q.d,q.x,q.y])!==JSON.stringify([p.w,p.d,p.x,p.y]))assert.ok(tableMoved(next,level,q),name);
      assert.deepEqual(tableBack(next,level,q),h,name);
    }
  }
  assert.ok(made>150,`${made} made, ${denied} denied`);
});
test('a table slides along what is in its way and never through it',()=>{
  for(let seed=1;seed<=24;seed++){
    let h=anyLiving(seed,{all:seed%2===0});
    const r=dice(seed+500),level=h.ground,room=living(h),first=tableIn(h);
    if(!first)continue;
    const s=tableSpace(h,level,room,first.id);
    if(!tableFits(s,first))continue;
    for(let k=0;k<12;k++){
      const p=tableIn(h)!,to:Pt=[p.x+r.of(-4,4),p.y+r.of(-4,4)];
      h=putTable(h,level,p,slideTable(s,p,to));
      sound(`room ${seed}, move ${k}`,h,p.id,{doors:false});
      // A step along the axes that is free is taken exactly.
      const q=tableIn(h)!,step:Pt=[q.x+.01,q.y];
      if(tableFits(s,{...q,x:step[0]}))assert.ok(dist([slideTable(s,q,step).x,q.y],step)<.0015);
    }
    assert.deepEqual(tableBack(h,level,tableIn(h)!).floors[level].pieces,h.floors[level].pieces.map(q=>q.id===first.id?{...q,x:first.x,y:first.y,a:first.a}:q));
  }
});
test('the distances around a table are those that a tape would show',()=>{
  for(let seed=1;seed<=30;seed++){
    const h=anyLiving(seed),level=h.ground,room=living(h),p=tableIn(h);
    if(!p)continue;
    const s=tableSpace(h,level,room,p.id),others=solids(h,level,room).filter(q=>q.id!==p.id).map(q=>q.box),hit=(q:Pt)=>!inside(room.poly,...q)||others.some(b=>within(b,q));
    for(const g of tableGaps(s,p)){
      const wide=(g.side==='left'||g.side==='right'?p.d:p.w)/2*.985,o:Pt=[p.x+g.dir[0]*(g.side==='left'||g.side==='right'?p.w:p.d)/2,p.y+g.dir[1]*(g.side==='left'||g.side==='right'?p.w:p.d)/2],n:Pt=[-g.dir[1],g.dir[0]];
      let least=Infinity;
      for(let i=-24;i<=24;i++)for(let d=0;d<least&&d<6;d+=.01)if(hit([o[0]+n[0]*wide*i/24+g.dir[0]*d,o[1]+n[1]*wide*i/24+g.dir[1]*d])){least=d;break;}
      assert.ok(Math.abs(least-g.distance)<.035,`room ${seed}, ${g.side}: ${g.distance.toFixed(3)} to the ${g.name}, the tape says ${least.toFixed(3)}`);
      assert.ok(dist(g.from,g.to)-g.distance<1e-6);
    }
  }
});
const within=(b:Sized,[x,y]:Pt)=>{const a=b.a*Math.PI/180,c=Math.cos(a),s=Math.sin(a);return Math.abs((x-b.x)*c+(y-b.y)*s)<b.w/2&&Math.abs((y-b.y)*c-(x-b.x)*s)<b.d/2;};

const square=():House=>houseOf([floorOf(0,0,[
  wall([0,0],[7,0],.2,[open('door',5.6,.9,{side:1})]),wall([7,0],[7,5],.2),wall([7,5],[0,5],.2,[open('window',2,2)]),wall([0,5],[0,0],.2),
],[[3,3,'living']],{pieces:[piece('dining',3,2.5,1.2,1.2,0,{seats:4}),piece('pendant',3.2,2.5,.36,.36,0,{mount:80}),piece('pendant',6,4,.36,.36)]})]);
test('chairs turn square to the room and back, long tables lie along or across it',()=>{
  const h=square(),room=living(h),p=tableIn(h)!,s=tableSpace(h,0,room,p.id);
  assert.equal(turnOf(s,p),'square');
  const half=turnTable(s,p,turned(s,p,'turned'))!;
  assert.equal(((half.a%90)+90)%90,45);
  assert.equal(turnOf(s,{...p,...half}),'turned');
  assert.equal(turnOf(s,{...p,a:20}),undefined);
  const six={...p,w:1.45,d:1.45,seats:6 as const};
  assert.equal(turnOf(s,{...six,a:30}),'turned');
  assert.equal(turnOf(s,{...six,a:60}),'square');
  const long={...p,w:2.2,d:1,seats:8 as const};
  assert.equal(lieOf(s,{...long,a:0}),'along');
  assert.equal(lieOf(s,{...long,a:-90}),'across');
  assert.equal(laid(s,'across')%180,90);
});
test('a lamp over the table goes with it, another one stays',()=>{
  const h=square(),p=tableIn(h)!;
  assert.equal(lampsOver(h,0,p).length,1);
  const next=putTable(h,0,p,{x:2,y:2,a:90}),lamps=next.floors[0].pieces.filter(q=>q.k==='pendant');
  assert.deepEqual(lamps.map(q=>[q.x,q.y]),[[2,2.2],[6,4]]);
  assert.ok(tableMoved(next,0,tableIn(next)!));
  assert.deepEqual(tableBack(next,0,tableIn(next)!),h);
});
test('a layout of its own moves the table and leaves the plan alone',()=>{
  const h:House={...square(),layouts:{active:'A',A:{},B:{}}},p=tableIn(h)!,next=putTable(h,0,p,{x:2.5,y:2.25,a:45});
  assert.equal(next.floors,h.floors);
  assert.equal(next.design,h.design);
  assert.deepEqual(next.layouts.A[p.id],{dx:-50,dy:-25,turn:45,scale:100});
  assert.equal(Object.keys(next.layouts.A).length,2);
  const q=tableIn(next)!;
  assert.deepEqual([q.x,q.y,q.a],[2.5,2.25,45]);
  assert.ok(tableMoved(next,0,q));
  assert.deepEqual(tableBack(next,0,q),h);
});
test('it says when a chair cannot be pulled out or a door is in the way',()=>{
  const h=square(),room=living(h),p=tableIn(h)!,s=tableSpace(h,0,room,p.id),at=(x:number,y:number)=>{const q={...p,x,y};return tableHint(s,q,tableGaps(s,q));};
  assert.equal(at(3,2.5),'');
  assert.match(at(1.15,2.5),/^Only 45 cm to the wall\. A chair needs about 75 cm/);
  assert.match(at(6,1.2),/way of a door/);
  assert.equal(seatsAround(p).length,4);
});
