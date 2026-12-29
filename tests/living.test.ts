import assert from 'node:assert/strict';
import test from 'node:test';
import { asPlanned,keeping,movedFrom,putPieces } from '../src/arrange/moves';
import { builtParts,setParts } from '../src/arrange/run';
import { screenBack,screenIn,screenKey,screenKind,switchScreen } from '../src/arrange/screen';
import { applySeating,arrangeSeats,coffeeGap,distanceRange,faceOf,gapNow,gapRange,groupOf,membersOf,screenDistance,seatingSpace,shift,standsAs,turnChairs,withDistance,withGap,type ChairsFace,type Group,type SeatingKind } from '../src/arrange/seating';
import { shownPieces,spaceOf,waysOf } from '../src/arrange/space';
import { putTable } from '../src/arrange/tables';
import { readHouse } from '../src/house/check';
import { dist,inside,toOutline } from '../src/house/geometry';
import type { House,Pt } from '../src/house/model';
import { away,collide,corners,living,reached,solids } from './arrangeChecks';
import { anyLiving,apartment,slanted,twoKitchens } from './arrangeHouses';

const kinds:readonly SeatingKind[]=['tv','window','garden','corner','opposite'],faces:readonly ChairsFace[]=['none','tv','sofa','split'];

/** Nothing overlaps, leaves the room, blocks a door or a way that was open before: without the seats, or with them where they `stood`. */
function sound(name:string,h:House,after:House,g:Group,stood=false){
  const level=h.ground,room=living(h),moved=new Set(membersOf(g).map(p=>p.id)),was=new Set(shownPieces(h,level).map(p=>p.id));
  const now=solids(after,level,room),mine=now.filter(q=>moved.has(q.id)||!was.has(q.id)),rest=now.filter(q=>!mine.includes(q));
  for(const [i,p] of mine.entries()){
    for(const q of [...mine.slice(i+1),...rest])assert.ok(!collide(p.box,q.box),`${name}: ${p.k} runs into ${q.k}`);
    for(const c of corners(p.box))assert.ok(inside(room.poly,...c)||toOutline(room.poly,c)<.012,`${name}: ${p.k} stands in a wall`);
  }
  const rug=shownPieces(after,level).find(p=>p.id===g.rug?.id);
  if(rug)for(const c of corners(rug))assert.ok(inside(room.poly,...c)||toOutline(room.poly,c)<.03||g.rug!.x===rug.x,`${name}: the rug runs up a wall`);
  for(const d of spaceOf(h,level,room,()=>true).doors){
    const c:Pt=[d.zone.reduce((s,p)=>s+p[0],0)/4,d.zone.reduce((s,p)=>s+p[1],0)/4];
    for(const p of mine)for(const k of [.15,.5,.85])for(const m of [.1,.5,.95]){
      const [a,b,e,f]=d.zone,at:Pt=[(a[0]+(b[0]-a[0])*k)*(1-m)+(f[0]+(e[0]-f[0])*k)*m,(a[1]+(b[1]-a[1])*k)*(1-m)+(f[1]+(e[1]-f[1])*k)*m];
      assert.ok(away(p.box,at)>0,`${name}: ${p.k} stands before the door at ${c}`);
    }
  }
  const open=reached(h,level,room,(stood?solids(h,level,room):rest).map(q=>q.box)),still=reached(after,level,room,now.map(q=>q.box));
  open.forEach((ok,i)=>assert.ok(!ok||still[i],`${name}: the way to a door is closed`));
}

test('seats fit into rooms of any form, clear of doors and ways, and go back where they were',()=>{
  const made=new Map<string,number>();
  for(let seed=1;seed<=30;seed++){
    const h=anyLiving(seed,{all:seed%4===0}),level=h.ground,room=living(h),g=groupOf(h,level,room);
    if(!g)continue;
    const s=seatingSpace(h,level,room,g),ways=waysOf(s);
    for(const kind of kinds)for(const face of faces){
      const to=arrangeSeats(s,g,kind,face,{free:true},ways),name=`room ${seed}, ${kind}, armchairs ${face}`;
      if(!to)continue;
      made.set(kind,(made.get(kind)??0)+1);
      const after=applySeating(h,level,room,g,to),now=groupOf(after,level,room)!;
      sound(name,h,after,g);
      assert.ok(standsAs(now,to),`${name}: not recognised`);
      if(kind==='corner'||kind==='opposite')assert.equal(shownPieces(after,level).filter(p=>p.k==='sofa').length,2,name);
      // The way back restores the document as it was.
      assert.deepEqual(new Set(asPlanned(after,level,room.id,[]).floors[level].pieces),new Set(h.floors[level].pieces),name);
      // A second arrangement starts from the plan, not from the first one.
      const next=face==='tv'&&arrangeSeats(seatingSpace(after,level,room,now),now,'tv','none',{free:true});
      if(next){
        const last=applySeating(after,level,room,now,next);
        sound(`${name}, then the television`,after,last,now);
        assert.equal(shownPieces(last,level).filter(p=>p.k==='sofa').length,g.second?2:1,name);
        assert.deepEqual(new Set(asPlanned(last,level,room.id,[]).floors[level].pieces),new Set(h.floors[level].pieces),name);
      }
    }
  }
  for(const k of kinds)assert.ok((made.get(k)??0)>12,`${k} fitted only ${made.get(k)} times`);
});
test('a layout of its own keeps the plan and all of its furniture',()=>{
  let count=0;
  for(let seed=1;seed<=30;seed++){
    const plan=anyLiving(seed),h:House={...plan,layouts:{active:'A',A:{},B:{}}},level=h.ground,room=living(h),g=groupOf(h,level,room);
    if(!g)continue;
    for(const kind of kinds){
      const to=arrangeSeats(seatingSpace(h,level,room,g),g,kind,'tv',{free:false});
      if(!to)continue;
      count++;
      const after=applySeating(h,level,room,g,to);
      assert.equal(after.floors,h.floors);
      assert.equal(after.design,h.design);
      assert.deepEqual(after.layouts.B,{});
      assert.deepEqual(to.away,[]);
      sound(`layout A of room ${seed}, ${kind}`,h,after,g);
      assert.ok(standsAs(groupOf(after,level,room)!,to));
      const ids:string[]=membersOf(g).map(p=>p.id);
      assert.ok(movedFrom(after,level,room.id,ids)||to.seats.every(p=>p.id&&h.floors[level].pieces.some(q=>q.id===p.id&&dist([p.x,p.y],[q.x,q.y])<.002)));
      assert.deepEqual(asPlanned(after,level,room.id,ids).layouts.A,{});
    }
  }
  assert.ok(count>25);
});
test('armchairs look where they are told, also around a sofa that stays',()=>{
  let count=0;
  for(let seed=1;seed<=40;seed++){
    const h=anyLiving(seed),level=h.ground,room=living(h),g=groupOf(h,level,room);
    if(!g||!g.screen||g.chairs.length<2)continue;
    const s=seatingSpace(h,level,room,g);
    for(const face of ['tv','sofa','split'] as const){
      const to=turnChairs(s,g,face,{free:false});
      if(!to)continue;
      count++;
      const now:Group=groupOf(applySeating(h,level,room,g,to),level,room)!;
      assert.equal(faceOf(now),face,`room ${seed}`);
      assert.deepEqual([now.main.x,now.main.y,now.main.a],[g.main.x,g.main.y,g.main.a]);
    }
  }
  assert.ok(count>5,`only ${count}`);
});
test('the coffee table keeps the distance that was asked for, as far as there is room',()=>{
  for(const h of [apartment(),slanted(),...Array.from({length:14},(_,i)=>anyLiving(i+1))]){
    const level=h.ground,room=living(h),g=groupOf(h,level,room);
    if(!g?.table)continue;
    for(const kind of ['tv','opposite'] as const){
      const to=arrangeSeats(seatingSpace(h,level,room,g),g,kind,'none',{free:true});
      if(!to)continue;
      const after=applySeating(h,level,room,g,to),now=groupOf(after,level,room)!,range=gapRange(seatingSpace(after,level,room,now),now);
      assert.equal(gapNow(now),coffeeGap.usual);
      assert.ok(range&&range[0]<=coffeeGap.usual&&range[1]>=coffeeGap.usual);
      for(const cm of [range[0],range[1]]){
        const moved=putPieces(after,level,withGap(now,cm)),again=groupOf(moved,level,room)!;
        assert.equal(gapNow(again),cm);
        if(again.extra)assert.ok(Math.abs(dist([again.extra.x,again.extra.y],[again.table!.x,again.table!.y])-dist([again.main.x,again.main.y],[again.table!.x,again.table!.y]))<.06);
        sound(`${kind} at ${cm} cm`,after,moved,now);
      }
    }
  }
});
test('all seats move closer to the television or away from it together',()=>{
  let count=0;
  for(let seed=1;seed<=24;seed++){
    const h=anyLiving(seed,{all:seed%4===0}),level=h.ground,room=living(h),g=groupOf(h,level,room),now=g&&screenDistance(g);
    if(!g||now===undefined)continue;
    const range=distanceRange(seatingSpace(h,level,room,g),g)!;
    assert.ok(range[0]<=now&&range[1]>=now);
    for(const cm of new Set(range)){
      const after=shift(h,level,room,withDistance(g,cm)),to=groupOf(after,level,room)!;
      if(cm===now)continue;
      count++;
      assert.ok(Math.abs(screenDistance(to)!-cm)<=1,`room ${seed}: ${screenDistance(to)} instead of ${cm}`);
      assert.equal(gapNow(to),gapNow(g));
      for(const c of g.chairs)assert.ok(Math.abs(dist([c.x-g.main.x,c.y-g.main.y],[0,0])-dist([to.chairs.find(q=>q.id===c.id)!.x-to.main.x,to.chairs.find(q=>q.id===c.id)!.y-to.main.y],[0,0]))<.004);
      sound(`room ${seed}, ${cm} cm from the television`,h,after,{...g,loose:g.loose.filter(p=>p.k==='lamp')},true);
      assert.deepEqual(asPlanned(after,level,room.id,[]),h);
    }
  }
  assert.ok(count>15,`only ${count}`);
});
test('a television gives way to a projection screen on the same wall, and comes back as it was',()=>{
  const made=new Map<string,number>(),wallAt=(p:{x:number;y:number;a:number;d:number})=>[p.x-Math.sin(p.a*Math.PI/180)*p.d/2,p.y+Math.cos(p.a*Math.PI/180)*p.d/2] as Pt;
  for(let seed=1;seed<=40;seed++){
    const h=anyLiving(seed,{all:seed%4===0}),level=h.ground,room=living(h),was=screenIn(h,level,room);
    if(!was)continue;
    for(const to of ['tv','fire','film'] as const){
      const after=switchScreen(h,level,room,to),name=`room ${seed}, ${to}`;
      if(!after)continue;
      const now=screenIn(after,level,room)!;
      assert.equal(screenKind(now),to,name);
      assert.equal(now.id,was.id);
      if(to===screenKind(was)){assert.equal(after,h);continue;}
      made.set(to,(made.get(to)??0)+1);
      // On the wall where the old one was, and not in the way of anything.
      const [a,b]=[wallAt(was),wallAt(now)],across=(b[0]-a[0])*Math.sin(was.a*Math.PI/180)-(b[1]-a[1])*Math.cos(was.a*Math.PI/180);
      assert.ok(Math.abs(across)<.07&&dist(a,b)<1.1,`${name}: moved ${dist(a,b)}`);
      const all=solids(after,level,room),mine=all.find(q=>q.id===now.id)!;
      for(const q of all)if(q.id!==now.id)assert.ok(!collide(mine.box,q.box),`${name}: runs into ${q.k}`);
      for(const c of corners(now))assert.ok(inside(room.poly,...c)||toOutline(room.poly,c)<.02,`${name}: in a wall`);
      // Back to the first kind: the very same piece, and nothing left to remember.
      const back:House=switchScreen(after,level,room,screenKind(was))!;
      assert.deepEqual(back.floors[level].pieces,h.floors[level].pieces,name);
      assert.equal(back.design.planned?.[screenKey(room)],undefined);
      const last=switchScreen(after,level,room,to==='film'?'tv':'film');
      if(last)assert.deepEqual(screenBack(last,level,room).floors[level].pieces,h.floors[level].pieces,name);
    }
  }
  for(const k of ['tv','film'])assert.ok((made.get(k)??0)>4,`${k} ${made.get(k)}`);
});
test('a layout keeps the screen at its own wall',()=>{
  const plan=twoKitchens(),level=plan.ground,room=living(plan),tv=screenIn(plan,level,room)!;
  const h:House={...plan,layouts:{active:'A',A:{[tv.id]:{dx:12,dy:0,turn:0,scale:100}},B:{[tv.id]:{dx:0,dy:0,turn:180,scale:100}}}},after=switchScreen(h,level,room,'film')!;
  const now=screenIn(after,level,room)!,back=(p:{x:number;y:number;a:number;d:number})=>[p.x-Math.sin(p.a*Math.PI/180)*p.d/2,p.y+Math.cos(p.a*Math.PI/180)*p.d/2] as Pt;
  assert.equal(now.k,'cinema');
  assert.ok(dist(back(now),back(screenIn(h,level,room)!))<1.1);
  const other=screenIn({...after,layouts:{...after.layouts,active:'B'}},level,room)!,first=screenIn({...h,layouts:{...h.layouts,active:'B'}},level,room)!;
  assert.ok(dist(back(other),back(first))<.003,'the other layout has it at another wall');
  const again=screenBack(after,level,room);
  assert.deepEqual(again.floors[level].pieces,h.floors[level].pieces);
  assert.deepEqual(again.layouts,h.layouts);
});
test('a room without a television gets a screen before its sofa',()=>{
  let count=0;
  for(let seed=1;seed<=30;seed++){
    const plan=anyLiving(seed),level=plan.ground,room=living(plan),tv=screenIn(plan,level,room);
    if(!tv)continue;
    const h:House={...plan,floors:plan.floors.map((f,i)=>i===level?{...f,pieces:f.pieces.filter(p=>p.id!==tv.id)}:f)},after=switchScreen(h,level,room,'film');
    if(!after)continue;
    const now=screenIn(after,level,room)!,g=groupOf(after,level,room);
    count++;
    if(g)assert.equal(g.screen?.id,now.id);
    for(const q of solids(after,level,room))if(q.id!==now.id)assert.ok(!collide(now,q.box),`room ${seed}: runs into ${q.k}`);
    assert.deepEqual(screenBack(after,level,room).floors[level].pieces,h.floors[level].pieces);
  }
  assert.ok(count>15,`only ${count}`);
});
test('the way back to the plan survives saving and opening the plan',()=>{
  const plan=twoKitchens(),level=plan.ground,room=living(plan),g=groupOf(plan,level,room)!,run=shownPieces(plan,level).find(p=>p.k==='kitchen')!,table=shownPieces(plan,level).find(p=>p.k==='dining'&&inside(room.poly,p.x,p.y))!;
  const to=arrangeSeats(seatingSpace(plan,level,room,g),g,'opposite','none',{free:true})!,key=`${room.id}-kitchen`;
  let h=switchScreen(applySeating(plan,level,room,g,to),level,room,'film')!;
  h=keeping(h,level,key,q=>setParts(q,level,run.id,builtParts(run).filter(p=>p.k!=='oven')));
  h=putTable(h,level,table,{x:table.x+.1,y:table.y,a:table.a});
  const opened=readHouse(JSON.parse(JSON.stringify(h)));
  assert.deepEqual(opened.design.planned,h.design.planned);
  assert.deepEqual(Object.keys(opened.design.planned!).sort(),[room.id,key,screenKey(room),table.id].sort());
  const back=asPlanned(asPlanned(screenBack(asPlanned(opened,level,room.id,[]),level,room),level,key,[]),level,table.id,[]);
  assert.deepEqual(new Set(back.floors[level].pieces),new Set(readHouse(JSON.parse(JSON.stringify(plan))).floors[level].pieces));
  assert.equal(back.design.planned,undefined);
});