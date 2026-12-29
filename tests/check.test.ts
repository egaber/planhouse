import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleHouse } from '../src/app/sample';
import { BrokenPlan,readHouse } from '../src/house/check';
import type { House } from '../src/house/model';

const stored=<T>(h:T):T=>JSON.parse(JSON.stringify(h)),again=(h:unknown)=>readHouse(stored(h));
/** The sample with something in every corner of the document. */
function full():House{
  const h=sampleHouse(),[g,f]=h.floors,piece=g.pieces[0],planned={pieces:[{...piece,parts:[{k:'coffee' as const,at:1.2}]}],added:['a1'],away:['a2']};
  return {...h,
    floors:[{...g,sheet:{blob:'b-1',width:900,height:700,scale:.0125,x:-1,y:9,a:1.5},walls:g.walls.map((w,i)=>i?w:{...w,h:2.4,openings:w.openings.map(o=>({...o,glass:'reeded' as const,hinge:'b' as const,side:-1 as const}))}),
      pieces:[...g.pieces,{id:'k1',k:'kitchen',x:3,y:3,w:3.2,d:.6,a:90,style:0,fit:'run',parts:[{k:'coffee',at:.6},{k:'sink',at:1.8}]},{id:'i1',k:'island',x:4,y:4,w:2.4,d:.9,a:0,style:1,fit:'oak',stools:2,added:true},{id:'d1',k:'dining',x:5,y:5,w:2,d:1,a:0,style:0,seats:8},{id:'g1',k:'gypsum',x:5,y:5,w:2,d:1,a:0,style:0,mount:20}]},f],
    roof:{kind:'hip',pitch:35,eaves:.5,ridge:'x',vaulted:true},
    site:{...h.site,rear:9,yard:'lane',street:false,cars:[{id:'c1',model:'suv',x:1,y:-4,a:90}],address:'רחוב הדקל 5',latitude:31.5,longitude:35.1,bearing:-20},
    layouts:{active:'A',A:{[piece.id]:{dx:12,dy:-40,turn:90,scale:110}},B:{[piece.id]:{dx:0,dy:0,turn:0,scale:100,gone:true}}},
    design:{styles:{wall:{G:'lime-wash'}},stones:{F:{stone:'jerusalem-gold',finish:'tubza',laying:'courses'}},rail:'#aa8844',stairs:'steel',railing:'glass',flights:{s1:{stairs:'original',railing:'bars'}},stairWall:'concrete',chairs:'sling',tvWall:'stone',tvHeight:240,roofFloor:'teak',
      islandEnd:'waterfall',islandFront:'glass',worktop:'marble',stools:{i1:[0,20]},planned:{r1:planned},entryDepth:45,entryStorage:'bench',entryBench:'after',personHeight:172,thirdPerson:true,glazingDrop:20,ceiling:'ground',gypsumDrop:15,gypsumGap:12,perimeterLed:true,curtains:false,
      pergola:{on:true,type:'louvers',frameColor:'#222222',width:420},light:'late',sun:{date:'2026-06-21',minute:990},photos:{left:'photo-1'}},
    costs:{grades:{plaster:'high'},rate:3.6} as never};
}
test('a plan comes back from storage exactly as it was',()=>{
  const h=full(),{costs:_,...rest}=h,{costs:__,...back}=again(h);
  assert.deepEqual(back,stored(rest));
  const plain=sampleHouse();
  assert.deepEqual(again(plain),stored(plain));
});
test('what makes no sense is left out and the rest stays',()=>{
  const h=JSON.parse(JSON.stringify(sampleHouse())),walls=h.floors[0].walls.length;
  h.floors[0].walls.push({id:'bad',a:[0,0],b:[0,0],t:.1,kind:'wall',openings:[]},{a:'x'},null);
  h.floors[0].pieces.push({k:'spaceship',x:0,y:0},{k:'sofa',x:NaN,y:0});
  h.floors[0].walls[1].id=h.floors[0].walls[0].id;
  h.design={rail:'javascript:alert(1)<b>',sun:{date:'soon'},evil:1,styles:{wall:{__proto__:{a:1},G:'lime-wash'}}};
  h.ground=17;
  const r=again(h),ids=r.floors.flatMap(f=>[...f.walls,...f.rooms,...f.pieces,...f.flights].map(q=>q.id));
  assert.equal(r.floors[0].walls.length,walls);
  assert.equal(new Set(ids).size,ids.length);
  assert.deepEqual(r.design,{styles:{wall:{G:'lime-wash'}}});
  assert.equal(r.ground,r.floors.length-1);
});
test('a file that is no plan, or one from a later version, is refused in plain words',()=>{
  for(const v of [null,3,'x',[],{},{floors:[]},{floors:'many'}])assert.throws(()=>readHouse(v),BrokenPlan);
  assert.throws(()=>readHouse({...sampleHouse(),version:2}),/newer version/);
});
