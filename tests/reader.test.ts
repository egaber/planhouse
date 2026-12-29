import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleHouse } from '../src/app/sample';
import { areaOf,boundsOf,heartOf,inside,rect,corners,rotate } from '../src/house/geometry';
import type { Floor,Opening,Pt } from '../src/house/model';
import { roomAt } from '../src/house/rooms';
import { levelPlan } from '../src/house/shell';
import { houseOf,offsetOf,storeysOf } from '../src/reader/assemble';
import { plansOf,type FoundPlan } from '../src/reader/floor';
import { decode,letters,spoken,writing,type Line } from '../src/reader/lines';
import { evenLight,fromSource,leanOf,onPaper,toSource,warp,wholeOf } from '../src/reader/picture';
import { barsOf } from '../src/reader/read';
import { lengthsOf,scaleOf } from '../src/reader/scale';
import { cuts,look,type Engine,type Picture } from '../src/reader/sight';
import { clearOf,levelOf,placeOf,storeyOf } from '../src/reader/vocab';
import { sightOf } from './drawn';

const line=(x:number,y:number,text:string,more:Partial<Line>={}):Line=>({x,y,w:text.length*8,h:13,angle:0,number:/^[\d.,]+$/.test(text),text,sure:1,...more});
function readBack(f:Floor,ppm=56,lines:readonly Line[]=[],things:Parameters<typeof sightOf>[2]=[]){
  const {sight,ink,px}=sightOf(f,ppm,things),plans=plansOf(sight,ink,barsOf(sight,ppm),lines,{ppm,sure:1,agree:9});
  return {plans,px,sight};
}
/** Openings with their place on the plan, and for doors the way from the middle to the hinge and into the room: a wall may run either way. */
const openings=(f:Floor)=>f.walls.flatMap(w=>w.openings.map((o):Opening&{x:number;y:number;hung:number[]}=>{
  const l=Math.hypot(w.b[0]-w.a[0],w.b[1]-w.a[1]),s=(o.at+o.w/2)/l,u=[(w.b[0]-w.a[0])/l,(w.b[1]-w.a[1])/l],h=o.hinge==='b'?1:-1,q=o.side??1;
  return {...o,x:w.a[0]+(w.b[0]-w.a[0])*s,y:w.a[1]+(w.b[1]-w.a[1])*s,hung:[u[0]*h,u[1]*h,-u[1]*q,u[0]*q].map(v=>Math.round(v)+0)};
}));

test('a floor that is drawn to scale is read back with its rooms, openings and stairs',()=>{
  const ground=sampleHouse().floors[0],b=boundsOf(ground.walls.flatMap(w=>[w.a,w.b])),t=ground.walls[0].t/2;
  for(const ppm of [40,56,88]){
    const {plans}=readBack(ground,ppm),[p]=plans;
    assert.equal(plans.length,1);
    // The origin of what was read is the outer corner of the house.
    const at=([x,y]:Pt):Pt=>[x-b.x+t,y-b.y+t];
    assert.equal(p.floor.rooms.length,ground.rooms.length,`rooms at ${ppm}`);
    for(const r of ground.rooms){
      const mine=roomAt(p.floor,...at(heartOf(r.poly).at));
      assert.ok(mine,r.name);
      assert.ok(Math.abs(areaOf(mine.poly)/areaOf(r.poly)-1)<.05,`${r.name}: ${areaOf(mine.poly)} for ${areaOf(r.poly)}`);
    }
    const found=openings(p.floor);
    for(const o of openings(ground)){
      const [x,y]=at([o.x,o.y]),q=found.find(q=>Math.hypot(q.x-x,q.y-y)<.12);
      assert.ok(q,`${o.kind} at ${x.toFixed(1)}, ${y.toFixed(1)} at ${ppm}`);
      assert.ok(Math.abs(q.w-o.w)<.08,`width ${q.w} for ${o.w}`);
      if(o.kind==='door')assert.deepEqual([q.kind,q.hung],['door',o.hung],`door at ${x.toFixed(1)}, ${y.toFixed(1)}`);
    }
    assert.equal(found.length,openings(ground).length);
    assert.equal(found.filter(o=>o.kind==='entrance').length,1);
    assert.equal(p.floor.flights.length,1);
    const [flight]=p.floor.flights;
    assert.equal(flight.path.length,4);
    assert.ok(Math.abs(flight.w-ground.flights[0].w)<.16,`flight ${flight.w}`);
  }
});
test('a house that stands at an angle on the sheet is straightened',()=>{
  const {sight}=readBack(sampleHouse().floors[0]);
  for(const deg of [0,.4,-1.1,6,-17,38]){
    const w=1150,h=1150,p:Picture={w:sight.w,h:sight.h,rgba:new Uint8ClampedArray(sight.w*sight.h*4)};
    sight.wall.forEach((v,i)=>p.rgba.fill(255-v,i*4,i*4+3));
    const turned=warp(p,{w,h,scale:1.1,angle:deg*Math.PI/180,cx:p.w/2,cy:p.h/2}),walls=new Uint8Array(w*h);
    for(let i=0;i<walls.length;i++)walls[i]=255-turned.rgba[i*4];
    const lean=leanOf({w,h},walls)*180/Math.PI;
    assert.ok(Math.abs(lean+deg)<.12,`${lean.toFixed(2)} for ${-deg}`);
  }
});
test('labels name the rooms, in Hebrew too, and notes about other floors do not',()=>{
  const ground=sampleHouse().floors[0],{px}=sightOf(ground),mid=(name:string):Pt=>px(heartOf(ground.rooms.find(r=>r.name===name)!.poly).at);
  // As the network gives it: from left to right.
  const back=(t:string)=>[...t].reverse().join(''),[sx,sy]=mid('Study'),[lx,ly]=mid('Laundry'),[gx,gy]=mid('Living space');
  const {plans:[p]}=readBack(ground,56,[line(sx,sy,back('חדר ילדים')),line(lx,ly,back('שרותים')),line(gx,gy,'living room'),line(gx,gy+60,back('קו חלל כפול')),line(sx+40,sy+60,'+0.00=65.10',{number:true}),line(gx,gy+90,'h=305',{number:true}),line(gx,20,back('תכנית קומת קרקע'))]);
  const uses=p.floor.rooms.map(r=>r.use).sort();
  assert.ok(uses.includes('bedroom')&&uses.includes('wc')&&uses.includes('living')&&!uses.includes('void'),uses.join());
  assert.equal(p.storey,0);assert.equal(p.level,0);assert.equal(p.floor.clear,3.05);
});
test('fixtures on the drawing stand at their walls',()=>{
  const ground=sampleHouse().floors[0],wc=ground.rooms.find(r=>r.use==='wc')!,b=boundsOf(wc.poly),box=(x:number,y:number,w:number,d:number)=>corners(rect(x,y,x+w,y+d));
  const {plans:[p]}=readBack(ground,56,[],[{k:'toilet',poly:box(b.X-.95,b.y,.4,.65)},{k:'basin',poly:box(b.x+.9,b.Y-.45,.7,.45)}]),room=p.floor.rooms.find(r=>r.use==='wc'||r.use==='bath')!,mine=p.floor.pieces.filter(q=>inside(room.poly,q.x,q.y)),c=boundsOf(room.poly);
  const toilet=mine.find(q=>q.k==='toilet'),basin=mine.find(q=>q.k==='vanity');
  assert.ok(toilet&&basin,mine.map(q=>q.k).join());
  assert.ok(Math.abs(toilet.y-toilet.d/2-c.y)<.04&&Math.abs(Math.abs(toilet.a)-180)<1,'the back of the toilet is at the lower wall');
  assert.ok(Math.abs(basin.y+basin.d/2-c.Y)<.04&&Math.abs(basin.a)<1,'the basin is at the upper wall');
});
test('the figures on a drawing tell its scale, even when some are misread',()=>{
  const ground=sampleHouse().floors[0],{sight}=sightOf(ground,61),lines:Line[]=[],y=40;
  let x=60;
  for(const [i,cm] of [120,345,80,210,455,95,160].entries()){
    const wide=cm/100*61;
    for(const q of [x,x+wide])for(let j=-1;j<=1;j++)for(let k=-1;k<=1;k++)sight.tick[(Math.round(y/2)+j)*sight.hw+Math.round(q/2)+k]=j||k?120:250;
    lines.push(line(x+wide/2,y-11,i===2?'30':i===5?'995':String(cm)));
    x+=wide;
  }
  const s=scaleOf(sight,lines,75);
  assert.equal(s.unit,'cm');
  assert.ok(Math.abs(s.ppm-61)<.8,String(s.ppm));
  assert.ok(s.agree>=5&&s.sure>.6);
  assert.deepEqual(lengthsOf('1,250'),[{unit:'m',metres:1.25}]);
  assert.deepEqual(lengthsOf("12'-6\"").map(l=>l.metres.toFixed(3)),['3.810']);
  assert.deepEqual(lengthsOf('07'),[]);
  assert.deepEqual(scaleOf(sight,[line(100,30,'320')],58),{ppm:58,agree:scaleOf(sight,[line(100,30,'320')],58).agree,sure:0});
});
test('words are understood with a letter wrong and in several languages',()=>{
  const he=(t:string)=>[...t].reverse().join('');
  for(const [text,use] of [[he('ח. שינה הורים'),'bedroom'],[he('מטבח'),'kitchen'],[he('חדר רחצה'),'bath'],[he('חדר רתצה'),'bath'],[he('ממ"ד'),'safe'],[he('חצר אנגלית'),'well'],[he('חלל כפול'),'void'],['master bedroom','bedroom'],['W.C.','wc'],['kitchem','kitchen'],['Küche','kitchen'],['Salle de bains','bath'],['bedroom 2','bedroom'],['living / dining','living']] as const)assert.equal(placeOf(text)?.use,use,spoken(text));
  for(const text of [he('קו חלל כפול'),he('מעקה תקני'),'property line','a','245'])assert.equal(placeOf(text),undefined,text);
  assert.equal(storeyOf(he('קומת מרתף')),-1);assert.equal(storeyOf('GROUND FLOOR PLAN'),0);assert.equal(storeyOf(he('קומה א')),1);assert.equal(storeyOf(he('תכנית עליית גג')),9);assert.equal(storeyOf('floor drain'),undefined);
  assert.equal(levelOf('+3.40'),3.4);assert.equal(levelOf('-2.95=62.15'),-2.95);assert.equal(levelOf('±0.00'),0);assert.equal(levelOf('+66.15'),undefined);assert.equal(levelOf('3.40'),undefined);
  assert.equal(clearOf('H=280'),2.8);assert.equal(clearOf('h=110'),undefined);
  assert.equal(spoken('ר"מ 12.5 רדח'),'חדר 12.5 מ"ר');
});
test('letters are read off the output of the network',()=>{
  const n=letters.length+1,write=(text:string)=>{const steps=[...text].flatMap(c=>[0,letters.indexOf(c)+1,letters.indexOf(c)+1]),out=new Float32Array(steps.length*n);steps.forEach((k,t)=>{out[t*n+k]=9;});return {out,steps:steps.length};};
  for(const text of ['345','bedroom 2','תבטמ']){const {out,steps}=write(text),r=decode(out,0,steps);assert.equal(r.text,text);assert.ok(r.sure>.9);}
});
test('writing is found as turned boxes, one for each line',()=>{
  const hw=300,hh=200,word=new Uint8Array(hw*hh),number=new Uint8Array(hw*hh),box=(m:Uint8Array,x:number,y:number,w:number,h:number)=>{for(let j=y;j<y+h;j++)m.fill(255,j*hw+x,j*hw+x+w);};
  box(word,20,20,80,9);box(number,200,40,8,50);
  const found=writing({hw,hh,number,word}).sort((a,b)=>a.x-b.x);
  assert.equal(found.length,2);
  assert.ok(Math.abs(found[0].angle)<.02&&found[0].w>150&&found[0].h<24&&!found[0].number);
  assert.ok(Math.abs(Math.abs(found[1].angle)-Math.PI/2)<.02&&found[1].w>90&&found[1].h<22&&found[1].number);
});
test('pictures come out dark on white and evenly lit, and points find their way back',()=>{
  const w=200,h=160,make=(f:(x:number,y:number)=>number,a=255):Picture=>{const rgba=new Uint8ClampedArray(w*h*4);for(let y=0;y<h;y++)for(let x=0;x<w;x++){const v=f(x,y),i=(y*w+x)*4;rgba[i]=rgba[i+1]=rgba[i+2]=v;rgba[i+3]=a;}return {w,h,rgba};};
  const night=onPaper(make((x)=>x>90&&x<96?240:20));
  assert.ok(night.rgba[0]>200&&night.rgba[93*4]<60);
  const shade=evenLight(make((x,y)=>(x>90&&x<96?.2:1)*(120+x*.6)));
  assert.ok(shade.rgba[4*(80*w+8)]>200&&shade.rgba[4*(80*w+190)]>200&&shade.rgba[4*(80*w+93)]<90);
  const v={w:300,h:220,scale:.7,angle:.3,cx:80,cy:61};
  for(const p of [[0,0],[120,44]] as [number,number][]){const [x,y]=fromSource(v,...toSource(v,...p));assert.ok(Math.hypot(x-p[0],y-p[1])<1e-9);}
  assert.equal(wholeOf({w:100,h:50},2).w,200);
});
test('a large sheet is looked at in tiles that join without a seam',async()=>{
  for(const [l,t,o] of [[1000,1472,192],[2000,1472,192],[5003,1472,192],[1473,1472,192]]){
    const c=cuts(l,t,o);
    assert.equal(c[0].from,0);assert.equal(c.at(-1)!.to,l);
    c.forEach((q,i)=>{assert.ok(q.at%32===0&&q.size<=t&&q.from>=q.at&&q.to<=q.at+q.size);if(i)assert.equal(q.from,c[i-1].to);});
  }
  // An engine that finds a wall wherever the paper is dark.
  const engine:Engine={async run(x,w,h){const n=w*h,fine=new Float32Array(3*n).fill(-9),coarse=new Float32Array(28*n/4).fill(-9);for(let i=0;i<n;i++)fine[i]=x[i]<.5?9:-9;return {fine,coarse,scale:new Float32Array(n/1024)};}};
  const w=700,h=300,rgba=new Uint8ClampedArray(w*h*4).fill(255);
  for(let y=100;y<110;y++)for(let x=0;x<w;x++)rgba.fill(0,(y*w+x)*4,(y*w+x)*4+3);
  const s=await look(engine,{w,h,rgba},()=>{},256,64);
  for(let x=0;x<w;x++){assert.ok(s.wall[105*w+x]>250);assert.ok(s.wall[120*w+x]<5);}
});
test('floors are put on top of each other by their walls and stairs',()=>{
  const {floors}=sampleHouse(),[g,u]=floors,move=(f:Floor,dx:number,dy:number):Floor=>{const p=([x,y]:Pt):Pt=>[x+dx,y+dy];return {...f,walls:f.walls.map(w=>({...w,a:p(w.a),b:p(w.b)})),rooms:f.rooms.map(r=>({...r,poly:r.poly.map(p)})),flights:f.flights.map(s=>({...s,path:s.path.map(p)}))};};
  for(const [dx,dy] of [[0,0],[3.4,-1.27],[-2.05,.6]]){const [x,y]=offsetOf(g,move(u,dx,dy));assert.ok(Math.hypot(x+dx,y+dy)<.06,`${x}, ${y} for ${-dx}, ${-dy}`);}
  const plan=(floor:Floor,more:Partial<FoundPlan>={}):FoundPlan=>({floor,box:[0,0,1,1],origin:[0,0],ppm:56,area:90,doubts:[],areas:[],climbs:[],ways:[],marks:[],draft:{walls:floor.walls,leaves:[],guessed:[],edges:[],entries:[]},...more});
  const upper=move({...u,rooms:u.rooms.filter(r=>r.use!=='terrace')},1.3,.8),house=houseOf([{plan:plan(upper,{level:3.12}),storey:1},{plan:plan({...g,flights:g.flights.map(s=>({...s,path:[...s.path].reverse()}))},{level:0}),storey:0}]);
  assert.deepEqual(house.floors.map(f=>f.id),['G','1']);
  assert.equal(house.floors[0].rise,3.12);
  // The flight climbs from the hall to the landing, however it was drawn.
  const s=levelPlan(house,0).up[0];
  assert.ok(s&&house.floors[0].flights.length===1&&!house.floors[1].flights.length);
  const [end,before]=[s.path.at(-1)!,s.path.at(-2)!],l=Math.hypot(end[0]-before[0],end[1]-before[1]);
  assert.ok(roomAt(house.floors[1],end[0]+(end[0]-before[0])/l*.4,end[1]+(end[1]-before[1])/l*.4),'the stairs arrive in a room');
  // The part of the living space that has no room above it became a terrace, reached by the sliding door.
  assert.ok(house.floors[1].rooms.some(r=>r.use==='terrace'&&areaOf(r.poly)>6));
  assert.ok(house.floors.every(f=>f.pieces.length>3));
});
test('every drawing gets a floor of its own',()=>{
  const f=sampleHouse().floors[0],p=(more:Partial<FoundPlan>):FoundPlan=>({floor:f,box:[0,0,1,1],origin:[0,0],ppm:56,area:90,doubts:[],areas:[],climbs:[],ways:[],marks:[],draft:{walls:f.walls,leaves:[],guessed:[],edges:[],entries:[]},...more});
  assert.deepEqual(storeysOf([p({}),p({}),p({})]),[0,1,2]);
  assert.deepEqual(storeysOf([p({storey:1}),p({storey:0}),p({storey:-1,level:-2.9}),p({storey:9})]),[1,0,-1,2]);
  assert.deepEqual(storeysOf([p({level:6.6}),p({level:3.3}),p({level:0})]),[2,1,0]);
  assert.equal(new Set(storeysOf([p({storey:0}),p({storey:0}),p({storey:-1}),p({storey:-1})])).size,4);
  assert.ok(rotate([1,0],90)[1]>.99);
});
