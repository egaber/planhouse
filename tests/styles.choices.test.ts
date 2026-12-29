import assert from 'node:assert/strict';
import test from 'node:test';
import type { Design,House } from '../src/house/model';
import { placesOf,targetsOf } from '../src/house/scopes';
import { catalogue,categories,choose,designCount,references,selected,sections,type Category,type Styles } from '../src/kit/designLibrary';
import { applyLook,studios } from '../src/kit/styleLooks';
import { gridStart,mainDeck } from '../src/kit/roofFloor';
import { withDesign } from '../src/studio/keeper';
import { askedStyles,askStyles,stylesAnswered } from '../src/studio/finishes/askStyles';
import { findDesigns } from '../src/studio/finishes/findDesigns';
import { restyle,settle,tidyStyles } from '../src/studio/finishes/settle';
import { house } from './styleHouse';

const stone={stone:'jerusalem-gold',finish:'honed',laying:'courses'};
const dressed=(design:Partial<Design>):House=>({...house(),design:design as Design});
const after=(h:House,change:Partial<Design>)=>withDesign(h,settle(h,change)).design;

test('every design has a name of its own, a source with a link and a place in the catalogue',()=>{
  // Windows and full-height glazing choose from the same frames.
  assert.equal(designCount,categories.reduce((n,k)=>n+(k==='glazing'?0:catalogue[k].length),0));
  for(const k of categories){
    assert.equal(new Set(catalogue[k].map(c=>c.id)).size,catalogue[k].length,`ids of ${k}`);
    assert.equal(new Set(catalogue[k].map(c=>c.name)).size,catalogue[k].length,`names of ${k}`);
    assert.ok(sections[k].covers&&sections[k].title);
    for(const c of catalogue[k])assert.match(references[c.source][1],/^https:\/\//,`${k} ${c.id}`);
  }
});
test('one place changes alone, and going back leaves nothing behind',()=>{
  const h=dressed({styles:{wall:{G:'sage'}}}),d=withDesign(h,restyle(h,'wall',['1'],'putty')).design;
  assert.deepEqual(d.styles,{wall:{G:'sage','1':'putty'}});
  const plain=withDesign({...h,design:d},restyle({...h,design:d},'wall',['G','1'])).design;
  assert.ok(!('styles' in plain));
});
test('a look covers every floor, kitchen, entrance and flight of any house',()=>{
  const h=house(),places=placesOf(h),upper=h.floors.slice(h.ground+1).map(f=>f.id);
  for(const s of studios)for(const look of s.looks){
    const book=applyLook(look,targetsOf(h),upper);
    for(const k of categories){
      const id=k==='ceiling'?look.picks.ceiling:look.picks[k as Exclude<Category,'ceiling'>];
      if(!id){assert.equal(book[k],undefined);continue;}
      for(const p of places[k]){
        const want:string=k==='exterior'&&look.upper&&upper.includes(p.id)?look.upper:id;
        assert.equal(selected(book,k,p.id)?.id,want,`${look.name}: ${k} of ${p.name}`);
      }
    }
    assert.deepEqual(tidyStyles(h,book),book,'nothing for places that are not there');
  }
});
test('what was chosen for a floor, a room or a door that is gone does no harm and is forgotten',()=>{
  const h=dressed({styles:{wall:{G:'sage',attic:'putty'},kitchen:{old:'oak'},entry:{nowhere:'carbon'},floor:{G:'made-up'}}});
  assert.deepEqual(tidyStyles(h,h.design.styles!),{wall:{G:'sage'},floor:{G:'made-up'}});
  assert.equal(selected(h.design.styles!,'floor','G'),undefined,'an unknown finish is that of the plan');
  assert.deepEqual(withDesign(h,restyle(h,'wall',['1'],'putty')).design.styles,{wall:{G:'sage','1':'putty'},floor:{G:'made-up'}});
  const known={wall:{G:'sage'}};
  assert.equal(tidyStyles(h,known),known,'nothing is copied where nothing is gone');
});
test('the last word counts between Styles and the other tools',()=>{
  const styles:Styles={stairs:{up1:'black',up0:'black'},counter:{r10:'oak'},seating:{G:'camel'},wall:{G:'sage'}},h=dressed({styles,stones:{F:stone,T:stone}});
  const marble=after(h,{worktop:'marble'}),plain=after(h,{worktop:undefined});
  assert.deepEqual([marble.worktop,marble.styles?.counter,marble.styles?.wall],['marble',undefined,{G:'sage'}]);
  assert.deepEqual([plain.worktop,plain.styles?.counter],[undefined,undefined]);
  // The first kind is not stored, but it is a choice like the others.
  const {chair}=selected(styles,'seating','G')!,kinds=[undefined,'sling'] as const;
  for(const chairs of kinds)assert.deepEqual(after(h,{chairs}).styles?.seating,(chairs??'upholstered')===chair?styles.seating:undefined);
  assert.deepEqual(after(h,{rail:'white'}).styles,styles);
});
test('stone gives way to a finish that is chosen after it, and only there',()=>{
  const h=dressed({stones:{F:stone,T:stone},styles:{exterior:{'1':'milk'}}});
  assert.deepEqual(after(h,{tvWall:'concrete'}).stones,{F:stone});
  const clad=(scopes:string[],id?:string)=>withDesign(h,restyle(h,'exterior',scopes,id)).design.stones;
  assert.deepEqual(clad(['G'],'cedar'),{T:stone});
  assert.deepEqual(clad(['1'],'cedar'),{F:stone,T:stone});
  assert.deepEqual(clad(['1']),{F:stone,T:stone});
  assert.deepEqual(withDesign(h,restyle(h,'wall',['G'],'sage')).design.stones,{F:stone,T:stone});
  assert.equal(after(dressed({stones:{T:stone}}),{tvWall:'stone'}).stones,undefined);
  assert.equal(after(dressed({stones:{T:stone},tvWall:'stone'}),{tvWall:undefined}).stones,undefined);
  const again=dressed({stones:{F:stone},styles:{exterior:{G:'cedar'}}});
  assert.equal(withDesign(again,restyle(again,'exterior',['G'],'cedar')).design.stones,undefined,'the finish below the stone can be chosen once more');
});
test('designs are found in English and in Hebrew, by material, style and designer',()=>{
  const find=(k:Category,search:string,more={})=>findDesigns(catalogue[k],k,{search,...more});
  assert.equal(find('wall','').length,catalogue.wall.length);
  for(const [k,en,he] of [['wall','cork','שעם'],['floor','oak','אלון'],['exterior','cedar','ארז'],['stairs','glass','זכוכית']] as const){
    assert.ok(find(k,en).length>0,en);
    assert.ok(find(k,he).length>0,he);
  }
  assert.ok(find('floor','OAK  herringbone').every(c=>/herringbone/i.test(c.name)));
  assert.equal(find('floor','no such thing').length,0);
  for(const s of studios){
    assert.ok(find('exterior',s.hebrew).length>0,s.hebrew);
    const theirs=find('kitchen','',{studio:s.account}).map(c=>c.id);
    assert.deepEqual(new Set(theirs),new Set(s.looks.map(l=>l.picks.kitchen)),s.name);
  }
  assert.ok(find('window','',{family:'loft'}).every(c=>c.family==='loft'));
});
test('another tool can open Styles at one finish, once',()=>{
  askStyles('floor','G');
  assert.deepEqual(askedStyles(),{key:'floor',scope:'G'});
  stylesAnswered();
  assert.equal(askedStyles(),undefined);
});
test('choosing for some places leaves the book itself alone',()=>{
  const book:Styles={wall:{G:'sage'}},next=choose(book,'wall',['1'],'putty');
  assert.deepEqual(book,{wall:{G:'sage'}});
  assert.deepEqual(next,{wall:{G:'sage','1':'putty'}});
});
test('the tiles of a terrace are cut alike on both sides, and never into slivers',()=>{
  for(const [lo,hi,module] of [[0,6.94,1.2],[.15,13.85,1.2],[2,5.1,.6],[-3,1.8,.6],[0,2.4,1.2]]){
    const start=gridStart(lo,hi,module),before=((start-lo)%module+module)%module,behind=((hi-start)%module+module)%module;
    const off=Math.abs(before-behind);
    assert.ok(Math.min(off,module-off)<1e-6,`${lo} to ${hi}: ${before} and ${behind}`);
    assert.ok(before<.006||before>module-.006||before>=module/2-.006,`${before} m of ${module}`);
  }
  assert.equal(mainDeck(house()),undefined);
  const h=house(),deck=(id:string,X:number)=>({id,name:id,use:'terrace' as const,poly:[[0,8],[X,8],[X,11],[0,11]] as [number,number][]});
  assert.deepEqual(mainDeck({...h,floors:h.floors.map((f,i)=>i===2?{...f,rooms:[...f.rooms,deck('t1',3),deck('t2',9)]}:f)}),{x:0,y:8,X:9,Y:11});
});
