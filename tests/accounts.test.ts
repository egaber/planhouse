import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import test from 'node:test';
import { weakness } from '../src/accounts/check';
import { deviceAccounts } from '../src/accounts/device';
import { copyPlan,filesOf } from '../src/accounts/plans';
import { AccountError,type StoredPlan,type Vault } from '../src/accounts/types';
import { emptyHouse,levelNames,type House } from '../src/house/model';

const quick=1000;
/** What sessionStorage is to one tab. */
function memory(){
  const kept=new Map<string,string>();
  return {getItem:(k:string)=>kept.get(k)??null,setItem:(k:string,v:string)=>{kept.set(k,v);},removeItem:(k:string)=>{kept.delete(k);}};
}
const tab=(own=memory(),iterations=quick)=>deviceAccounts(iterations,own);
let people=0;
/** Every test has people of its own, because they all share one browser. */
const person=(name='Miriam Rosenbaum-Feld')=>({name,email:`${name.split(' ')[0]}.${++people}@Example.com`,password:'four quiet brown herons',stay:false});
const fails=(code:AccountError['code'],message?:RegExp)=>(e:unknown)=>{
  assert.ok(e instanceof AccountError,`${e}`);
  assert.equal(e.code,code,e.message);
  if(message)assert.match(e.message,message);
  return true;
};

const picture=(seed:number,type='image/png')=>new Blob([Uint8Array.from({length:600},(_,i)=>(i*seed*31+seed*97+(i>>3))%256)],{type});
const bytesOf=async(b:Blob)=>[...new Uint8Array(await b.arrayBuffer())];
function plan(name:string,over:Partial<StoredPlan>={}):StoredPlan{
  return {id:crypto.randomUUID(),name,address:'17 Wadi Salib Lane',created:1000,updated:1000,floors:2,area:213.4,house:emptyHouse(),versions:[],...over};
}
/** A house that uses files the way the studio does. */
const houseWith=(sheets:string[],left?:string):House=>({
  ...emptyHouse(),
  floors:levelNames(0,sheets.length-1).map((l,i)=>({...l,rise:3,clear:2.7,walls:[],rooms:[],pieces:[],flights:[],sheet:{blob:sheets[i],width:900,height:700,scale:.01,x:0,y:0}})),
  design:left?{photos:{left}}:{},
});

const reply=<T>(r:IDBRequest<T>)=>new Promise<T>((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
type Row=Record<string,unknown>;
/** The database as somebody with the developer tools sees it. */
async function raw<T>(work:(at:(store:string)=>IDBObjectStore)=>Promise<T>|T):Promise<T>{
  const db=await reply(indexedDB.open('planhouse',1)),tx=db.transaction([...db.objectStoreNames],'readwrite');
  const done=new Promise<void>((ok,no)=>{tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);});
  const result=await work(s=>tx.objectStore(s));
  await done;
  db.close();
  return result;
}
const stores=['device','accounts','sessions','plans','houses','files'];
const rows=(store:string)=>raw(at=>reply<Row[]>(at(store).getAll()));
const everything=async()=>Object.fromEntries(await Promise.all(stores.map(async s=>[s,await rows(s)] as const)));
function written(v:unknown):string{
  if(v instanceof ArrayBuffer)return Buffer.from(v).toString('latin1');
  if(ArrayBuffer.isView(v))return Buffer.from(v.buffer,v.byteOffset,v.byteLength).toString('latin1');
  if(v instanceof CryptoKey)return `key extractable=${v.extractable}`;
  if(v&&typeof v==='object')return Object.entries(v).map(([k,x])=>`${k}:${written(x)}`).join('\n');
  return String(v);
}
const damage=(store:string,key:string[])=>raw(async at=>{
  const row=await reply<Row>(at(store).get(key)),data=new Uint8Array(row.data as ArrayBuffer).slice();
  data[data.length>>1]^=1;
  at(store).put({...row,data:data.buffer});
});

test('an account opens with its password, however the address is typed',async()=>{
  const who=person(),{vault,recovery}=await tab().signUp(who);
  assert.deepEqual({...vault.profile,id:''},{id:'',name:who.name,email:who.email.toLowerCase(),kind:'device'});
  assert.match(recovery!,/^([2-9A-HJ-NP-Z]{4}-){6}[2-9A-HJ-NP-Z]{4}$/);
  const again=await tab().signIn({...who,email:`  ${who.email.toUpperCase()} `});
  assert.deepEqual(again.profile,vault.profile);
  await assert.rejects(tab().signUp(who),fails('exists'));
});
test('signing in does not tell whether an address has an account',async()=>{
  const who=person();
  await tab().signUp(who);
  const answers:string[]=[];
  for(const attempt of [{...who,password:'four quiet brown heron'},{...who,email:'nobody@example.com'}])
    await assert.rejects(tab().signIn(attempt),e=>{answers.push((e as AccountError).message);return fails('password')(e);});
  for(const attempt of [{...who,recovery:'AAAA-BBBB-CCCC-DDDD-EEEE-FFFF-GGGG'},{...who,email:'nobody@example.com',recovery:'AAAA'}])
    await assert.rejects(tab().recover!(attempt),e=>{answers.push((e as AccountError).message);return fails('recovery')(e);});
  assert.equal(answers[0],answers[1]);
  assert.equal(answers[2],answers[3]);
});
test('passwords that everybody tries first are refused',async()=>{
  for(const p of ['short','aaaaaaaa','12345678','87654321','1234567890','abcdefgh','Password','password1!','PASSWORD2026','qwerty123','abababab','iloveyou','Dana.Levi@example.com','dana.levi'])
    assert.ok(weakness(p,'dana.levi@example.com'),p);
  for(const p of ['four quiet brown herons','h7#kTq!2','קפה שחור בבוקר','Passionfruit-9'])assert.equal(weakness(p,'dana.levi@example.com'),undefined,p);
  await assert.rejects(tab().signUp({...person(),password:'12345678'}),fails('weak'));
  await assert.rejects(tab().signUp({...person(),email:'dana at example'}),fails('email'));
});
test('a visit lasts as long as its tab, or until signing out when somebody stays',async()=>{
  const who=person(),own=memory(),first=tab(own);
  const {vault}=await first.signUp(who);
  await vault.save(plan('Villa'));
  assert.equal((await (await tab(own).restore())!.list()).length,1,'survives a reload');
  assert.equal(await tab().restore(),null,'ends with the tab');
  await first.signOut();
  assert.equal(await tab(own).restore(),null);

  const staying=tab();
  await staying.signIn({...who,stay:true});
  const later=await tab().restore();
  assert.equal(later!.profile.email,who.email.toLowerCase());
  const [session]=(await rows('sessions')).filter(s=>s.id==='stay');
  assert.ok(session.key instanceof CryptoKey&&!session.key.extractable);
  await staying.signOut();
  assert.equal(await tab().restore(),null);
  await assert.rejects(later!.list(),fails('unknown'),'signed out in the other tab as well');
});
test('the key of a visit is useless without its tab, and is cleared away afterwards',async()=>{
  const who=person(),own=memory();
  await tab(own).signUp(who);
  const mine=(await rows('sessions')).find(s=>own.getItem('planhouse.session')!.startsWith(String(s.id)))!;
  assert.ok(!(mine.key instanceof CryptoKey));
  // Its secret is nowhere in the database.
  const secret=own.getItem('planhouse.session')!.split('.')[1];
  assert.ok(!written(await everything()).includes(secret)&&!written(await everything()).includes(Buffer.from(secret,'base64').toString('latin1')));
  await raw(at=>{at('sessions').put({...mine,id:'closed long ago',seen:0});at('sessions').put({...mine,seen:0});});
  assert.equal(await tab().restore(),null);
  const left=(await rows('sessions')).map(s=>s.id);
  assert.ok(!left.includes('closed long ago'));
  assert.ok(left.includes(mine.id),'a tab that is still open keeps its key');
});
test('the recovery code sets a new password once',async()=>{
  const who=person(),{vault,recovery}=await tab().signUp({...who,stay:true}),id=plan('Kept');
  await vault.save(id);
  const loose=recovery!.toLowerCase().replaceAll('-',' ');
  await assert.rejects(tab().recover!({...who,recovery:loose,password:'aaaaaaaa'}),fails('weak'));
  const back=await tab().recover!({...who,recovery:loose,password:'a different long secret'});
  assert.equal((await back.vault.open(id.id)).name,'Kept');
  assert.notEqual(back.recovery,recovery);
  await assert.rejects(tab().signIn(who),fails('password'));
  await assert.rejects(tab().recover!({...who,recovery:recovery!}),fails('recovery'),'the old code is spent');
  await tab().signIn({...who,password:'a different long secret'});
  await tab().recover!({...who,recovery:back.recovery});
  await assert.rejects(vault.list(),fails('unknown'),'whoever was still signed in is signed out');
});
test('a new password or recovery code leaves the plans as they are',async()=>{
  const who=person(),mine=tab(),{vault,recovery}=await mine.signUp(who),p=plan('Same bytes');
  await vault.save(p);
  const stored=async()=>written((await rows('houses')).find(r=>r.id===p.id)),before=await stored();
  await assert.rejects(mine.changePassword('not the password',who.password),fails('password'));
  await assert.rejects(mine.changePassword(who.password,'12345678'),fails('weak'));
  await mine.changePassword(who.password,'an even better secret');
  assert.equal(await stored(),before);
  assert.equal((await vault.open(p.id)).name,'Same bytes','still signed in');
  await assert.rejects(tab().signIn(who),fails('password'));
  await assert.rejects(mine.renewRecovery!(who.password),fails('password'));
  const code=await mine.renewRecovery!('an even better secret');
  await assert.rejects(tab().recover!({...who,recovery:recovery!}),fails('recovery'));
  assert.equal((await (await tab().recover!({...who,recovery:code})).vault.list()).length,1);
});
test('more iterations reach old accounts when they sign in',async()=>{
  const who=person(),{vault}=await tab().signUp(who);
  await tab(memory(),quick*2).signIn(who);
  const record=(await rows('accounts')).find(r=>r.id===vault.profile.id)!;
  assert.equal((record.password as {iterations:number}).iterations,quick*2);
  assert.equal((await tab().signIn(who)).profile.id,vault.profile.id);
});

test('plans come back as they were saved, newest first',async()=>{
  const {vault}=await tab().signUp(person()),old=plan('Old',{updated:5}),fresh=plan('Fresh',{updated:9,cover:'x',versions:[{id:'v1',name:'Before the pool',at:3,house:emptyHouse()}]});
  await vault.save(fresh);
  await vault.save(old);
  const {house:_,versions:__,...info}=fresh;
  assert.deepEqual(await vault.list(),[info,{id:old.id,name:'Old',address:old.address,created:1000,updated:5,floors:2,area:213.4}]);
  assert.deepEqual(await vault.open(fresh.id),fresh);
  await assert.rejects(vault.open('elsewhere'),fails('missing'));
  // A long save must not overwrite the short one that came after it.
  const long=Array.from({length:400},(_,i)=>({id:`v${i}`,name:'x'.repeat(2000),at:i,house:emptyHouse()}));
  await Promise.all([vault.save({...old,versions:long}),vault.save({...old,name:'Last word'})]);
  assert.equal((await vault.open(old.id)).versions.length,0);
  assert.equal((await vault.list())[1].name,'Last word');
});
test('files keep their bytes and their type, and go with their plan',async()=>{
  const {vault}=await tab().signUp(person()),p=plan('Files'),other=plan('Other');
  await vault.save(other);
  const [png,none]=[await vault.putFile(p.id,picture(3)),await vault.putFile(p.id,picture(4,''))],kept=await vault.putFile(other.id,picture(5,'image/jpeg'));
  assert.deepEqual((await vault.list()).map(x=>x.name),['Other'],'files alone do not make a plan');
  await assert.rejects(vault.open(p.id),fails('missing'));
  await vault.save(p);
  const back=await vault.getFile(p.id,png);
  assert.equal(back.type,'image/png');
  assert.deepEqual(await bytesOf(back),await bytesOf(picture(3)));
  assert.equal((await vault.getFile(p.id,none)).type,'');
  await assert.rejects(vault.getFile(other.id,png),fails('missing'));
  await vault.removeFile(p.id,none);
  await assert.rejects(vault.getFile(p.id,none),fails('missing'));
  await vault.remove(p.id);
  await assert.rejects(vault.getFile(p.id,png),fails('missing'));
  assert.equal((await rows('files')).filter(f=>f.plan===p.id).length,0);
  assert.equal((await bytesOf(await vault.getFile(other.id,kept))).length,600);
});
test('files of a plan that was never saved are cleared away after a week',async()=>{
  const {vault}=await tab().signUp(person()),p=plan('Never'),now=Date.now;
  await vault.putFile(p.id,picture(6));
  await vault.list();
  assert.equal((await rows('files')).filter(f=>f.plan===p.id).length,1);
  Date.now=()=>now()+8*864e5;
  try{await vault.list();}finally{Date.now=now;}
  await vault.save(plan('After'));
  assert.equal((await rows('files')).filter(f=>f.plan===p.id).length,0);
});
test('a copy has the house, the versions and files of its own',async()=>{
  const {vault}=await tab().signUp(person()),id=crypto.randomUUID();
  const [cover,ground,first,photo,old]=await Promise.all([11,12,13,14,15].map(n=>vault.putFile(id,picture(n))));
  const p=plan('Villa',{id,cover,house:houseWith([ground,first],photo),versions:[{id:'v1',name:'Before',at:1,house:houseWith([ground,old,'lost'])}]});
  await vault.save(p);
  assert.deepEqual(filesOf(p).sort(),[cover,ground,first,photo,old,'lost'].sort());
  const copy=await copyPlan(vault,id,'Villa copy');
  await vault.remove(id);
  const c=await vault.open(copy);
  assert.equal(c.name,'Villa copy');
  assert.equal(c.house.floors[1].name,'First floor');
  assert.ok(![cover,ground,first,photo,old].some(f=>JSON.stringify(c).includes(f)));
  assert.equal(c.versions[0].house.floors[0].sheet!.blob,c.house.floors[0].sheet!.blob);
  for(const [file,seed] of [[c.cover!,11],[c.house.floors[1].sheet!.blob,13],[c.house.design.photos!.left!,14],[c.versions[0].house.floors[1].sheet!.blob,15]] as const)
    assert.deepEqual(await bytesOf(await vault.getFile(copy,file)),await bytesOf(picture(seed)));
  assert.equal((await rows('files')).filter(f=>f.account===vault.profile.id).length,5);
});
test('a copy that fails half-way leaves nothing behind',async()=>{
  const {vault}=await tab().signUp(person()),id=crypto.randomUUID(),cover=await vault.putFile(id,picture(1));
  await vault.save(plan('Villa',{id,cover}));
  const full:Vault=Object.assign(Object.create(vault) as Vault,{save:async()=>{throw new AccountError('storage','full');}});
  await assert.rejects(copyPlan(full,id,'Copy'),fails('storage'));
  assert.equal((await rows('files')).filter(f=>f.account===vault.profile.id).length,1);
  assert.equal((await rows('plans')).filter(f=>f.account===vault.profile.id).length,1);
});

test('two people never see each other\'s plans, not even with their records swapped',async()=>{
  const {vault:a}=await tab().signUp(person()),{vault:b}=await tab().signUp(person()),pa=plan('Of A'),pb=plan('Of B');
  await a.save(pa);await b.save(pb);
  const file=await a.putFile(pa.id,picture(7));
  assert.deepEqual((await b.list()).map(p=>p.name),['Of B']);
  await assert.rejects(b.open(pa.id),fails('missing'));
  await assert.rejects(b.getFile(pa.id,file),fails('missing'));
  await b.remove(pa.id);
  assert.equal((await a.open(pa.id)).name,'Of A','and cannot delete them');
  // Give B everything that A has.
  await raw(async at=>{
    for(const store of ['plans','houses','files'])for(const row of await reply<Row[]>(at(store).getAll()))if(row.account===a.profile.id)at(store).put({...row,account:b.profile.id});
  });
  assert.deepEqual((await b.list()).map(p=>p.name),['Of B']);
  await assert.rejects(b.open(pa.id),fails('missing'));
  await assert.rejects(b.getFile(pa.id,file),fails('missing'));
  // Even the locks of the account do not fit elsewhere.
  await raw(async at=>{
    const all=await reply<Row[]>(at('accounts').getAll()),[ra,rb]=[a,b].map(v=>all.find(r=>r.id===v.profile.id)!);
    at('accounts').put({...rb,recovery:rb.password,who:ra.who});
  });
  await assert.rejects(tab().recover!({...person(),email:b.profile.email,recovery:'four quiet brown herons'}),fails('recovery'));
});
test('a record fits only the plan it was written for',async()=>{
  const {vault}=await tab().signUp(person()),one=plan('One'),two=plan('Two'),{id}=vault.profile;
  await vault.save(one);await vault.save(two);
  const [f,g]=[await vault.putFile(one.id,picture(8)),await vault.putFile(one.id,picture(9))];
  await raw(async at=>{
    at('houses').put({...await reply<Row>(at('houses').get([id,one.id])),id:two.id});
    at('files').put({...await reply<Row>(at('files').get([id,one.id,f])),plan:two.id});
    at('files').put({...await reply<Row>(at('files').get([id,one.id,f])),id:g});
  });
  await assert.rejects(vault.open(two.id),fails('missing'));
  await assert.rejects(vault.getFile(two.id,f),fails('missing'));
  await assert.rejects(vault.getFile(one.id,g),fails('missing'));
});
test('nothing that says who somebody is or what they plan is stored in the clear',async()=>{
  const who=person('Shoshana Abuhatzeira'),{vault,recovery}=await tab().signUp({...who,stay:true});
  const p=plan('Lighthouse in Galilee',{address:'9 Almond Row, Rosh Pina',house:{...emptyHouse(),site:{...emptyHouse().site,address:'9 Almond Row, Rosh Pina'}}});
  const image=picture(23),file=await vault.putFile(p.id,image);
  await vault.save({...p,cover:file});
  const all=written(await everything());
  assert.ok(all.includes(p.id),'the search itself works');
  for(const secret of [who.name,'Shoshana',who.email.toLowerCase(),'example.com',who.password,recovery!,recovery!.replaceAll('-',''),p.name,'Lighthouse',p.address,'Almond','image/png','Ground floor','"floors"'])
    for(const form of ['utf8','utf16le','base64'] as const){
      const as=form==='base64'?Buffer.from(secret).toString('base64').replace(/=+$/,'').slice(0,-1):Buffer.from(secret,form).toString('latin1');
      assert.ok(!all.toLowerCase().includes(as.toLowerCase()),`${secret} as ${form}`);
    }
  const bytes=Buffer.from(await image.arrayBuffer());
  for(const at of [0,200,560])assert.ok(!all.includes(bytes.subarray(at,at+24).toString('latin1')));
  assert.ok(!all.includes('extractable=true'));
});

test('one damaged plan does not hold up the others',async()=>{
  const {vault}=await tab().signUp(person()),[a,b,c]=['A','B','C'].map((n,i)=>plan(n,{updated:i+1})),{id}=vault.profile;
  for(const p of [a,b,c])await vault.save(p);
  await damage('plans',[id,b.id]);
  assert.deepEqual((await vault.list()).map(p=>p.name),['C','B','A'],'an entry is read from the plan itself');
  await damage('houses',[id,b.id]);
  assert.deepEqual((await vault.list()).map(p=>p.name),['C','A']);
  await assert.rejects(vault.open(b.id),fails('missing',/damaged/));
  await vault.save(b);
  assert.equal((await vault.list()).length,3,'and can be saved again');
});
test('a full disk is said plainly and changes nothing',async()=>{
  const {vault}=await tab().signUp(person()),p=plan('Before'),put=IDBObjectStore.prototype.put;
  await vault.save(p);
  IDBObjectStore.prototype.put=function(this:IDBObjectStore,...args){
    if(this.name==='houses')throw new DOMException('full','QuotaExceededError');
    return put.apply(this,args);
  };
  try{await assert.rejects(vault.save({...p,name:'After'}),fails('storage',/room/));}finally{IDBObjectStore.prototype.put=put;}
  assert.equal((await vault.list())[0].name,'Before');
  await vault.save({...p,name:'After'});
  assert.equal((await vault.open(p.id)).name,'After');
});
test('closing an account takes its password and deletes all of it',async()=>{
  const who=person(),mine=tab(),{vault}=await mine.signUp({...who,stay:true}),{vault:other}=await tab().signUp(person()),p=plan('Gone'),q=plan('Stays');
  await vault.save(p);await vault.putFile(p.id,picture(2));
  await other.save(q);await other.putFile(q.id,picture(2));
  await assert.rejects(mine.close('something else'),fails('password'));
  assert.equal((await vault.list()).length,1);
  await mine.close(who.password);
  assert.ok(!written(await everything()).includes(vault.profile.id));
  assert.equal(await tab().restore(),null);
  await assert.rejects(tab().signIn(who),fails('password'));
  // A page that was still open cannot bring anything back.
  await assert.rejects(vault.save(p),fails('unknown'));
  await assert.rejects(mine.rename('Ghost'),fails('unknown'));
  assert.equal((await other.list()).length,1);
  assert.equal((await rows('files')).filter(f=>f.account===other.profile.id).length,1);
});
test('a new name is there on the next visit',async()=>{
  const who=person(),mine=tab(),{vault}=await mine.signUp(who);
  assert.equal((await mine.rename('  Miriam   Feld ')).name,'Miriam Feld');
  assert.equal(vault.profile.name,'Miriam Feld');
  assert.equal((await tab().signIn(who)).profile.name,'Miriam Feld');
});
test('changes are heard in the other tabs of the same person only',async()=>{
  const who=person(),{vault}=await tab().signUp(who),second=await tab().signIn(who),{vault:stranger}=await tab().signUp(person());
  const heard={own:0,second:0,stranger:0},stops=[vault.watch(()=>heard.own++),second.watch(()=>heard.second++),stranger.watch(()=>heard.stranger++)];
  await vault.save(plan('News'));
  await new Promise(r=>setTimeout(r,60));
  stops.forEach(stop=>stop());
  assert.deepEqual(heard,{own:0,second:1,stranger:0});
  await vault.save(plan('More'));
  await new Promise(r=>setTimeout(r,60));
  assert.equal(heard.second,1);
});
test('a browser that stores nothing says so',async()=>{
  const {indexedDB:real}=globalThis;
  // The connection of the other tests is closed first.
  await reply(real.deleteDatabase('planhouse'));
  Object.defineProperty(globalThis,'indexedDB',{value:undefined,configurable:true,writable:true});
  try{
    await assert.rejects(tab().restore(),fails('storage',/site data/));
    await assert.rejects(tab().signUp(person()),fails('storage'));
  }finally{globalThis.indexedDB=real;}
  assert.equal(await tab().restore(),null,'and works again as soon as it can');
});
