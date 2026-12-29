import assert from 'node:assert/strict';
import test from 'node:test';
import type { DocumentData } from 'firebase/firestore';
import { CloudVault,entryOf,type Sdk } from '../src/accounts/cloud';
import { faultOf } from '../src/accounts/faults';
import { openAccounts,readSettings } from '../src/accounts/index';
import { chunkSize,nameOf,pack,split,unpack } from '../src/accounts/pieces';
import { AccountError,type StoredPlan } from '../src/accounts/types';
import { emptyHouse } from '../src/house/model';

const fails=(code:AccountError['code'],message=/./)=>(e:unknown)=>{
  assert.ok(e instanceof AccountError,`${e}`);
  assert.equal(e.code,code);
  assert.match(e.message,message);
  return true;
};
/** Text that hardly shrinks, so that a plan needs several parts. */
const noise=(length:number)=>Array.from({length:Math.ceil(length/36)},()=>crypto.randomUUID()).join('');
const plan=(over:Partial<StoredPlan>={}):StoredPlan=>
  ({id:'p',name:'Villa',address:'9 Almond Row',created:1,updated:2,floors:2,area:180.5,house:emptyHouse(),versions:[],...over});
const versions=(n:number,size=0)=>Array.from({length:n},(_,i)=>({id:`v${i}`,name:size?noise(size):`Version ${i}`,at:i,house:emptyHouse()}));

test('pieces fit into a document and make the whole again',async()=>{
  const data=Uint8Array.from({length:23},(_,i)=>i);
  assert.deepEqual(split(data,10).map(p=>p.length),[10,10,3]);
  assert.deepEqual(split(data.subarray(0,20),10).map(p=>p.length),[10,10]);
  assert.deepEqual(split(new Uint8Array(0)),[]);
  const big={text:`${noise(1_600_000)}קומת קרקע 🏡`,nested:[1,null,{a:.1}]},parts=await pack(big);
  assert.ok(parts.length>1&&parts.every(p=>p.length<=chunkSize));
  assert.deepEqual(await unpack(parts),big);
  assert.ok((await pack(versions(200)))[0].length<8000,'what repeats is packed small');
  const names=await Promise.all([...parts,parts[0].slice()].map(nameOf));
  assert.equal(names.at(-1),names[0]);
  assert.equal(new Set(names).size,parts.length);
  assert.match(names[0],/^[0-9a-f]{32}$/);
});
test('an entry is read whatever is stored in it',()=>{
  assert.deepEqual(entryOf(undefined),{name:'',address:'',created:0,updated:0,floors:0,area:0,revision:0,house:0,parts:[]});
  assert.deepEqual(entryOf({name:7,address:null,area:NaN,cover:'c',floors:-2,parts:['a',3,''],revision:'x'}),
    {name:'',address:'',created:0,updated:0,floors:0,area:0,cover:'c',revision:0,house:0,parts:['a']});
});
test('errors of the server are said in plain words',()=>{
  const code=(c:string)=>faultOf({code:c}).code;
  assert.deepEqual(['auth/email-already-in-use','auth/invalid-email','auth/weak-password','auth/invalid-credential','auth/network-request-failed','unavailable','resource-exhausted','not-found'].map(code),
    ['exists','email','weak','password','network','network','storage','missing']);
  const same=['auth/invalid-credential','auth/wrong-password','auth/user-not-found'].map(c=>faultOf({code:c}).message);
  assert.equal(new Set(same).size,1,'which of the two was wrong stays unsaid');
  assert.equal(code('auth/api-key-not-valid.-please-pass-a-valid-api-key.'),'network');
  assert.match(faultOf({code:'auth/something-new'}).message,/auth\/something-new/);
  assert.equal(faultOf(new TypeError('x')).code,'network');
  const own=new AccountError('weak','as it is');
  assert.equal(faultOf(own),own);
});

/** Just enough of Firestore: documents by path, slow answers, and transactions that start again when somebody was faster. */
function server(){
  const docs=new Map<string,DocumentData>(),slowly=()=>new Promise(r=>setTimeout(r,Math.random()*3));
  const state={docs,sent:0,fail:(_paths:string[])=>false};
  const seen=(path:string)=>({id:path.split('/').at(-1)!,ref:{path},exists:()=>docs.has(path),data:()=>docs.get(path)});
  const at=(base:{path?:string},...path:string[])=>({path:[base.path,...path].filter(Boolean).join('/')});
  const bytes=(data:Uint8Array)=>({size:data.length,toUint8Array:()=>data});
  const sdk={
    doc:at,collection:at,Bytes:{fromUint8Array:bytes},
    getDocFromServer:async(ref:{path:string})=>{await slowly();return seen(ref.path);},
    getDocsFromServer:async({path}:{path:string})=>{
      await slowly();
      return {docs:[...docs.keys()].filter(k=>k.startsWith(`${path}/`)&&!k.slice(path.length+1).includes('/')).map(seen)};
    },
    runTransaction:async(_:unknown,work:(t:unknown)=>Promise<unknown>)=>{
      for(;;){
        const read=new Map<string,DocumentData|undefined>(),write=new Map<string,DocumentData|undefined>();
        const result=await work({
          get:async({path}:{path:string})=>{await slowly();read.set(path,docs.get(path));return seen(path);},
          set:({path}:{path:string},data:DocumentData)=>{write.set(path,data);},
          delete:({path}:{path:string})=>{write.set(path,undefined);},
        });
        await slowly();
        if([...read].some(([path,data])=>docs.get(path)!==data))continue;
        if(state.fail([...write.keys()]))throw {code:'unavailable'};
        for(const [path,data] of write){
          if(!data)docs.delete(path);
          else{docs.set(path,data);state.sent+=data.data?.size??0;}
        }
        return result;
      }
    },
  };
  const device=(id='u',reload=async()=>{})=>new CloudVault({id,name:'',email:'',kind:'cloud'},sdk as unknown as Sdk,{currentUser:{uid:id,reload}} as never,{} as never);
  return {...state,state,device};
}

test('plans, pictures and drafts in the cloud',async()=>{
  const {docs,device}=server(),vault=device(),picture=new Blob([new Uint8Array(chunkSize*2+7).fill(9)],{type:'image/jpeg'});
  const cover=await vault.putFile('p',picture),empty=await vault.putFile('p',new Blob([]));
  assert.deepEqual(await vault.list(),[],'pictures alone do not make a plan');
  await assert.rejects(vault.open('p'),fails('missing'));
  const p=plan({cover,versions:versions(2)});
  await vault.save(p);
  await vault.save(plan({id:'q',updated:9}));
  assert.deepEqual((await vault.list()).map(x=>x.id),['q','p']);
  assert.deepEqual(await vault.open('p'),p);
  const back=await vault.getFile('p',cover);
  assert.deepEqual([back.type,back.size,(await vault.getFile('p',empty)).size],['image/jpeg',chunkSize*2+7,0]);
  assert.deepEqual(await device('stranger').list(),[]);
  await vault.removeFile('p',cover);
  await assert.rejects(vault.getFile('p',cover),fails('missing'));
  await vault.putFile('never saved',picture);
  await vault.remove('p');
  assert.ok(![...docs.keys()].some(k=>k.startsWith('users/u/plans/p')));
  await vault.clear();
  assert.equal(docs.size,0,'closing an account finds the pictures of plans that were never saved');
});
test('whoever reads while another device saves gets one plan or the other',async()=>{
  const {docs,device}=server(),a=device(),b=device(),reader=device();
  // The name says what belongs into the house and the versions.
  const make=(tag:string,i:number)=>plan({name:`${tag}${i}`,area:i,house:{...emptyHouse(),ground:i},versions:versions(1+i%3,460_000).map(v=>({...v,id:`${tag}${i}`}))});
  await a.save(make('a',0));
  let saving=true;
  const reading=(async()=>{
    for(let n=0;saving||n<5;n++){
      const p=await reader.open('p');
      assert.equal(p.name.slice(1),String(p.house.ground));
      assert.ok(p.versions.length===1+p.house.ground%3&&p.versions.every(v=>v.id===p.name));
    }
  })();
  await Promise.all([1,2,3,4,5].flatMap(i=>[a.save(make('a',i)),b.save(make('b',i))])).finally(()=>{saving=false;});
  await reading;
  const last=entryOf(docs.get('users/u/plans/p'));
  assert.equal(last.revision,11);
  assert.deepEqual([...docs.keys()].filter(k=>k.includes('/parts/')).length,last.parts.length,'nothing is left of the plans before');
});
test('a slow reader waits out a busy writer, and only a plan that stays broken counts as damaged',async()=>{
  const {docs,device}=server(),writer=device(),reader=device();
  await writer.save(plan());
  // Somebody saves each time between the entry and its parts.
  let saves=0;
  const {sdk}=reader as unknown as {sdk:{getDocFromServer:(ref:{path:string})=>Promise<unknown>}},get=sdk.getDocFromServer;
  sdk.getDocFromServer=async ref=>{
    if(ref.path.includes('/parts/')&&saves<16)await writer.save(plan({name:`Save ${++saves}`,house:{...emptyHouse(),ground:saves}}));
    return get(ref);
  };
  const p=await reader.open('p');
  assert.equal(p.name,`Save ${p.house.ground}`);
  sdk.getDocFromServer=get;
  docs.delete([...docs.keys()].find(k=>k.includes('/parts/'))!);
  await assert.rejects(reader.open('p'),fails('missing',/damaged/));
});
test('only what changed is sent again',async()=>{
  const {state,device}=server(),a=device(),p=plan({versions:versions(3,460_000)});
  await a.save(p);
  const all=state.sent;
  await a.save({...p,house:{...emptyHouse(),ground:1}});
  assert.ok(all>chunkSize&&state.sent-all<1000,`${state.sent-all} bytes`);
  // Another device deletes the versions, and this one, which has not heard of it, saves them once more.
  await device().save(plan());
  await a.save({...p,name:'Whole'});
  const back=await device().open('p');
  assert.deepEqual([back.name,back.versions.length],['Whole',3]);
});
test('a save or a removal that is cut short leaves the plan as it was',async()=>{
  const {state,docs,device}=server(),a=device(),p=plan();
  await a.save(p);
  await a.putFile('p',new Blob(['x']));
  state.fail=paths=>paths.includes('users/u/plans/p');
  await assert.rejects(a.save({...p,name:'New',versions:versions(3,460_000)}),fails('network'));
  await assert.rejects(a.remove('p'),fails('network'));
  assert.deepEqual(await device().open('p'),p);
  state.fail=()=>false;
  assert.equal((await a.list()).length,1,'it is still listed');
  await a.remove('p');
  assert.equal(docs.size,0,'and removing it again takes along what the broken save had left');
});
test('an open page does not bring back an account that was closed on another device',async()=>{
  const {docs,device}=server(),a=device();
  let closed=false;
  const b=device('u',async()=>{if(closed)throw {code:'auth/user-token-expired'};});
  await a.save(plan());
  const p=await b.open('p');
  await a.clear();
  closed=true;
  // Whether little or much has changed, and whether it is an old plan or a new one.
  for(const next of [p,{...p,house:{...emptyHouse(),ground:1}},{...p,house:{...emptyHouse(),ground:2},versions:versions(3,460_000)},plan({id:'new'})])
    await assert.rejects(b.save(next),fails('unknown'));
  await assert.rejects(b.putFile('p',new Blob(['x'])),fails('unknown'));
  assert.equal(docs.size,0);
});
test('what is too large is refused before anything is sent',async()=>{
  const {state,device}=server(),a=device();
  await assert.rejects(a.putFile('p',new Blob([new Uint8Array(chunkSize*80+1)])),fails('storage',/40 MB/));
  assert.equal(state.sent,0);
});
test('somebody who signed out gets nothing',async()=>{
  const {device}=server(),vault=device();
  Object.assign(vault,{auth:{currentUser:null}});
  await assert.rejects(vault.list(),fails('unknown',/signed out/));
});

test('settings that are half filled in stop the page instead of storing plans elsewhere',async()=>{
  const good={apiKey:'AIzaSyD-example_0123456789',authDomain:'my-plans.firebaseapp.com',projectId:'my-plans'};
  assert.deepEqual(readSettings('{"firebase": null}'),{google:undefined});
  assert.deepEqual(readSettings(JSON.stringify({firebase:good,google:false})),{firebase:good,google:false});
  for(const bad of ['','<!doctype html>','null','[1',JSON.stringify(good),'{"firebase": {}}','{"firebase": "x"}',JSON.stringify({firebase:{...good,projectId:''}}),JSON.stringify({firebase:{...good,apiKey:'<your key>'}})])
    assert.throws(()=>readSettings(bad),fails('storage',/settings of this site/),bad);
  assert.throws(()=>readSettings(JSON.stringify({firebase:{...good,projectId:undefined}})),/projectId/);

  const kept=new Map<string,string>(),{fetch:real}=globalThis;
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>kept.set(k,v)}});
  const answer=(status:number,body='')=>{globalThis.fetch=async()=>new Response(body,{status});};
  try{
    answer(404);
    assert.equal((await openAccounts()).kind,'device');
    globalThis.fetch=async()=>{throw new TypeError('offline');};
    assert.equal((await openAccounts()).kind,'device');
    answer(200,'{"firebase": {"apiKey": "AIza"}}');
    await assert.rejects(openAccounts(),fails('storage',/authDomain, projectId/));
    // A site that is known to have a cloud does not fall back to the browser because the network is down.
    kept.set('planhouse.accounts','cloud');
    answer(503);
    await assert.rejects(openAccounts(),fails('network'));
    answer(200,'{"firebase": null}');
    assert.equal((await openAccounts()).kind,'device');
    assert.equal(kept.get('planhouse.accounts'),'device');
  }finally{globalThis.fetch=real;}
});
