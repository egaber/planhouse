import assert from 'node:assert/strict';
import { test } from 'node:test';
import { sampleHouse } from '../src/app/sample';
import type { StoredPlan,Vault } from '../src/accounts/types';
import { PlanKeeper,withDesign } from '../src/studio/keeper';

const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms)),copy=<T>(v:T):T=>JSON.parse(JSON.stringify(v));
function shelf(){
  const kept=new Map<string,StoredPlan>(),followers=new Set<()=>void>(),files=new Map<string,Blob>(),state={broken:false,saves:0};
  const vault:Vault={
    profile:{id:'u',name:'Dana',email:'dana@example.com',kind:'device'},
    list:async()=>[...kept.values()].sort((a,b)=>b.updated-a.updated),
    open:async id=>copy(kept.get(id)!),
    save:async plan=>{if(state.broken)throw new Error('The disk is full.');await pause(5);state.saves++;kept.set(plan.id,copy(plan));},
    remove:async id=>{kept.delete(id);},
    putFile:async(_,data)=>{const id=`f${files.size}`;files.set(id,data);return id;},
    getFile:async(_,id)=>files.get(id)!,
    removeFile:async(_,id)=>{files.delete(id);},
    watch:f=>{followers.add(f);return ()=>{followers.delete(f);};},
  };
  const house=sampleHouse(),plan:StoredPlan={id:'p',name:'My house',address:'',created:1,updated:1,floors:house.floors.length,area:100,house,versions:[]};
  kept.set('p',copy(plan));
  return {vault,plan,kept,files,state,ring:()=>{for(const f of followers)f();}};
}

test('changes are taken back and made again one by one, and a dragged slider is one step',()=>{
  const {vault,plan}=shelf(),k=new PlanKeeper(vault,plan),first=k.view.house;
  k.change(withDesign(first,{railing:'glass'}),'Glass railing');
  for(const v of [34,36,40])k.change(withDesign(k.view.house,{entryDepth:v as never}),'Wardrobe depth',{gesture:'depth'});
  assert.equal(k.view.undoNote,'Wardrobe depth');
  assert.equal(k.undo(),'Wardrobe depth');
  assert.equal(k.view.house.design.entryDepth,undefined);assert.equal(k.view.house.design.railing,'glass');
  assert.equal(k.undo(),'Glass railing');
  assert.equal(k.view.house.design.railing,undefined);assert.equal(k.undo(),undefined);
  assert.equal(k.redo(),'Glass railing');assert.equal(k.redo(),'Wardrobe depth');assert.equal(k.redo(),undefined);
  assert.equal(k.view.house.design.entryDepth,40);
  k.dispose();
});
test('the light and the height of the person are nobody\'s idea of a change to the house',()=>{
  const {vault,plan}=shelf(),k=new PlanKeeper(vault,plan);
  k.change(withDesign(k.view.house,{light:'late'}),'Evening light');
  assert.equal(k.view.undoNote,undefined);
  k.change(withDesign(k.view.house,{railing:'glass'}),'Glass railing');
  k.change(withDesign(k.view.house,{personHeight:180}),'Height');
  k.undo();
  assert.equal(k.view.house.design.railing,undefined);assert.equal(k.view.house.design.light,'late');assert.equal(k.view.house.design.personHeight,180);
  k.dispose();
});
test('everything is saved by itself, also after a failure',async()=>{
  const {vault,plan,kept,state}=shelf(),k=new PlanKeeper(vault,plan);
  k.change(withDesign(k.view.house,{railing:'glass'}),'Glass railing');
  assert.equal(k.view.saving,'waiting');
  state.broken=true;
  assert.equal(await k.flush(),false);
  assert.equal(k.view.saving,'failed');assert.match(k.view.problem,/disk is full/);assert.ok(k.unsaved);
  state.broken=false;
  assert.equal(await k.flush(),true);
  assert.equal(k.view.saving,'saved');assert.equal(kept.get('p')!.house.design.railing,'glass');
  // A change made while the last one is being written is written too.
  k.change(withDesign(k.view.house,{railing:'bars'}),'Bars');
  const done=k.flush();
  k.change(withDesign(k.view.house,{stairs:'steel'}),'Steel stairs');
  await done;
  assert.equal(kept.get('p')!.house.design.stairs,'steel');
  k.dispose();
});
test('versions are kept: those with a name for ever, those before a change up to a limit',()=>{
  const {vault,plan}=shelf(),k=new PlanKeeper(vault,plan),before=k.view.house;
  k.change(withDesign(k.view.house,{railing:'glass'}),'Glass railing');
  assert.equal(k.view.plan.versions.length,1);
  assert.deepEqual([k.view.plan.versions[0].auto,k.view.plan.versions[0].house],[true,before]);
  k.saveVersion('  With glass ');
  k.change(withDesign(k.view.house,{railing:'bars'}),'Bars');
  // Within a few minutes there is no second one.
  assert.deepEqual(k.view.plan.versions.map(v=>v.name),['Before: Glass railing','With glass']);
  k.openVersion(k.view.plan.versions[1].id);
  assert.equal(k.view.house.design.railing,'glass');assert.equal(k.undo(),'Opened “With glass”');assert.equal(k.view.house.design.railing,'bars');
  k.deleteVersion(k.view.plan.versions[1].id);
  assert.equal(k.view.plan.versions.length,1);
  k.dispose();
});
test('two windows with the same plan do not lose each other\'s work',async()=>{
  const {vault,plan,ring}=shelf(),told:string[]=[],a=new PlanKeeper(vault,plan,t=>told.push(t)),b=new PlanKeeper(vault,copy(plan));
  a.change(withDesign(a.view.house,{railing:'glass'}),'Glass railing');
  await a.flush();ring();await pause(20);
  assert.equal(b.view.house.design.railing,'glass','a window without changes of its own follows');
  assert.equal(b.undo(),'Change in another window');
  await b.flush();
  // Both change something before they hear of each other.
  a.change(withDesign(a.view.house,{stairs:'steel'}),'Steel stairs');
  b.change(withDesign(b.view.house,{stairs:'waterfall' as never}),'Other stairs');
  await pause(3);await b.flush();ring();await pause(20);
  assert.equal(a.view.house.design.stairs,'steel');
  assert.ok(a.view.plan.versions.some(v=>v.name==='Changed in another window'&&v.house.design.stairs===('waterfall' as never)));
  assert.equal(told.length,1);
  a.dispose();b.dispose();await pause(20);
});
test('an old cover goes when a new one is safe',async()=>{
  const {vault,plan,files}=shelf(),k=new PlanKeeper(vault,plan);
  k.setCover(await vault.putFile('p',new Blob(['a'])));
  await k.flush();
  k.setCover(await vault.putFile('p',new Blob(['bb'])));
  await k.flush();await pause(10);
  assert.deepEqual([...files.keys()],['f1']);assert.equal(k.view.plan.cover,'f1');
  k.rename('  Our   house ');assert.equal(k.view.plan.name,'Our house');
  k.rename('   ');assert.equal(k.view.plan.name,'Our house');
  k.dispose();
});
