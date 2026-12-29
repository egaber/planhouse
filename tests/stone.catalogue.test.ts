import assert from 'node:assert/strict';
import test from 'node:test';
import { builtFacades,changeStone,describePick,dressingPhotos,findStones,finishesFor,layingsFor,pageUrl,photoUrl,pickOf,readStones,recipeOf,
  samePick,setStone,stoneById,stones,stoneTypes,suppliers,type StoneType,type SupplierId } from '../src/kit/stones';

test('every stone has a name of its own and starts with a finish and a laying that it can have',()=>{
  assert.equal(new Set(stones.map(s=>s.id)).size,stones.length);
  for(const s of stones){
    assert.ok(s.name.trim(),s.id);
    assert.ok(s.type in stoneTypes,s.id);
    assert.ok(finishesFor(s).includes(s.finish),`${s.id}: ${s.finish}`);
    assert.ok(layingsFor(s).includes(s.laying),`${s.id}: ${s.laying}`);
    assert.ok(s.tones.length>0&&s.tones.every(t=>t>=0&&t<=0xffffff),s.id);
    assert.ok(recipeOf(pickOf(s)).mortar!>0,s.id);
  }
});
test('every stone names its suppliers, and every link leads to the website of the supplier',()=>{
  const at=(url:string,by:SupplierId)=>assert.equal(new URL(url).origin,new URL(suppliers[by].base).origin,url);
  for(const s of stones){
    assert.ok(s.sources.length>0,s.id);
    for(const v of s.sources){at(pageUrl(v),v.by);for(const p of v.photos)at(photoUrl(v.by,p),v.by);}
  }
  for(const f of builtFacades)at(photoUrl('brave',f.photo),'brave');
  for(const s of Object.values(dressingPhotos))at(photoUrl(s!.by,s!.photos[0]),s!.by);
  assert.ok(Object.values(suppliers).every(s=>s.base.startsWith('https://')&&s.home.startsWith('https://')));
});
test('stones are found by name, type and supplier, in both languages',()=>{
  assert.equal(findStones('','all','all').length,stones.length);
  const gold=stoneById('jerusalem-gold')!;
  assert.ok(findStones('jerusalem gold','all','all').includes(gold));
  assert.ok(findStones(gold.he!,'all','all').includes(gold));
  assert.ok(findStones('טרוורטין','all','all').some(s=>s.type==='travertine'));
  assert.ok(findStones('גרבלסקי','all','all').every(s=>s.sources.some(v=>v.by==='grebelsky')));
  for(const t of Object.keys(stoneTypes) as StoneType[])assert.ok(findStones('',t,'all').length>0&&findStones('',t,'all').every(s=>s.type===t),t);
  for(const by of Object.keys(suppliers) as SupplierId[])assert.ok(findStones('','all',by).length>0,by);
  assert.equal(findStones('no such stone','all','all').length,0);
});
test('another stone keeps the finish that was chosen, where it can have it',()=>{
  const gold=stoneById('jerusalem-gold')!,first=pickOf(gold),other=stones.find(s=>s.type==='jerusalem'&&s!==gold)!,field=stones.find(s=>s.type==='field')!;
  const finish=finishesFor(gold).find(f=>f!==gold.finish&&!finishesFor(field).includes(f))!;
  assert.deepEqual(changeStone(other,first),pickOf(other),'nothing was chosen yet');
  assert.equal(changeStone(other,{...first,finish}).finish,finish);
  assert.deepEqual(changeStone(field,{...first,finish}),pickOf(field));
});
test('stone goes on one wall or both, and comes off again',()=>{
  const pick=pickOf(stones[0]),both=setStone({},['F','T'],pick);
  assert.deepEqual(both,{F:pick,T:pick});
  assert.deepEqual(setStone(both,['F']),{T:pick});
  assert.ok(samePick(pick,{...pick})&&!samePick(pick,undefined)&&samePick(undefined,undefined));
  assert.ok(describePick(pick).startsWith(stones[0].name));
});
test('a saved stone that the catalogue does not know is left out',()=>{
  const good=pickOf(stones[0]);
  assert.deepEqual(readStones({F:{...good},T:{stone:'gone',finish:'honed',laying:'courses'}}),{F:good});
  assert.deepEqual(readStones({F:{...good,finish:'glued'}}),{});
  assert.deepEqual(readStones(undefined),{});
});
