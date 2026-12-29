import { AccountError } from './types';

/** `plans` holds the entries of the list, `houses` the plans as a whole. */
const stores={
  device:'id',accounts:'id',sessions:'id',
  plans:['account','id'],houses:['account','id'],files:['account','plan','id'],
};
export type Store=keyof typeof stores;
export type Reach=(store:Store)=>IDBObjectStore;

export const answer=<T>(r:IDBRequest<T>)=>new Promise<T>((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
/** All records whose key starts with these ids. */
export const under=(...ids:string[])=>IDBKeyRange.bound(ids,[...ids,[]]);

let connection:Promise<IDBDatabase>|undefined;
const connect=()=>connection??=new Promise<IDBDatabase>((ok,no)=>{
  const r=indexedDB.open('planhouse',1);
  r.onupgradeneeded=()=>{
    for(const [name,keyPath] of Object.entries(stores))r.result.createObjectStore(name,{keyPath});
    r.transaction!.objectStore('accounts').createIndex('address','address',{unique:true});
    r.transaction!.objectStore('sessions').createIndex('account','account');
  };
  r.onerror=()=>no(r.error);
  r.onsuccess=()=>{
    const db=r.result,lost=()=>{connection=undefined;};
    db.onclose=lost;
    db.onversionchange=()=>{db.close();lost();};
    ok(db);
  };
}).catch(()=>{
  connection=undefined;
  throw new AccountError('storage','This browser does not let the page store anything, so there is no safe place for your plans. Allow site data for this page, or open it in a normal window.');
});
async function begin(names:Store[],mode:IDBTransactionMode){
  const start=async()=>(await connect()).transaction(names,mode,{durability:'strict'});
  // Phones close the connection of a page that slept.
  try{return await start();}catch(e){if(e instanceof AccountError)throw e;connection=undefined;return start();}
}

/** Everything that `work` asks for happens together or not at all. */
export async function run<T>(names:Store[],mode:IDBTransactionMode,work:(at:Reach)=>T|Promise<T>):Promise<T>{
  const tx=await begin(names,mode);
  const done=new Promise<void>((ok,no)=>{tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error);});
  try{
    const [result]=await Promise.all([(async()=>work(name=>tx.objectStore(name)))(),done]);
    return result;
  }catch(e){
    try{tx.abort();}catch{/* It is over already. */}
    throw plain(tx.error??e);
  }
}
function plain(e:unknown){
  const name=(e as Error|null)?.name;
  if(e instanceof AccountError||name==='ConstraintError')return e;
  if(name==='QuotaExceededError')
    return new AccountError('storage','There is no room left for this in your browser. Delete plans you no longer need or free some space on the disk, then try again. Nothing was changed.');
  return new AccountError('storage','Your browser could not reach the plans it keeps. Reload the page and try again.');
}
