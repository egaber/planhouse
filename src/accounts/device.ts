import { checkedEmail,checkedName,cleanEmail,demandStrong } from './check';
import { cleanCode,decode,encode,freshKey,fromBase64,keyFrom,newCode,randomBytes,relock,seal,sealJson,slowHash,toBase64,unlock,unseal,unsealJson,type Lock,type Sealed } from './crypt';
import { answer,run,under,type Reach,type Store } from './database';
import { forgotten,infoOf,newestFirst,oneByOne } from './plans';
import { hear,tell } from './signals';
import { AccountError,type Accounts,type Credentials,type PlanInfo,type Profile,type StoredPlan,type Vault } from './types';

/**
 * Accounts that live in this browser alone. Each has a random key of its own that encrypts all its
 * plans and files. The key is kept in two locked copies: the password opens one, the recovery code
 * the other. So a new password does not touch the plans, and without either nobody can read them.
 */
interface AccountRecord {
  id:string;
  /** Slow hash of the e-mail address. */
  address:string;
  password:Lock;
  recovery:Lock;
  /** Name and e-mail address. */
  who:Sealed;
}
type Who=Pick<Profile,'name'|'email'>;
/** `key` is the account's key for somebody who stays signed in, and a locked copy for a visit that ends with its tab. */
interface SessionRecord {id:string;account:string;key:CryptoKey|Sealed;seen:number}
interface PlanRecord extends Sealed {account:string;id:string}
interface FileRecord extends PlanRecord {plan:string}
/** Stands in the list for a plan that has files but was not saved yet. */
interface Draft {draft:number}

const signedOut=()=>new AccountError('unknown','You are signed out. Sign in again to go on.');

let asked=false;
/** Without this the browser may drop the plans when the disk runs full. */
function keepStorage(){
  if(asked)return;
  asked=true;
  navigator.storage?.persist?.().catch(()=>{});
}

class DeviceVault implements Vault {
  over=false;
  private inTurn=oneByOne();
  constructor(public profile:Profile,private key:CryptoKey,private tab:string,readonly session?:string){}

  /** Makes sure in the same step that this person is still signed in: they may have signed out in another tab. */
  private run<T>(names:Store[],mode:IDBTransactionMode,work:(at:Reach)=>T|Promise<T>){
    const {id}=this.profile,{session}=this;
    return run([...names,'accounts','sessions'],mode,async at=>{
      const known=await answer(at('accounts').getKey(id)),kept=session&&await answer<SessionRecord|undefined>(at('sessions').get(session));
      if(this.over||!known||session&&(!kept||kept.account!==id))throw signedOut();
      return work(at);
    });
  }
  private changed(){tell({account:this.profile.id,from:this.tab});}

  async list(){
    const {id}=this.profile,rows=await this.run(['plans'],'readonly',at=>answer<PlanRecord[]>(at('plans').getAll(under(id))));
    const found=await Promise.all(rows.map(row=>unsealJson<PlanInfo|Draft>(this.key,[id,'plan',row.id],row)
      // The plan itself knows what a damaged entry said. One that is lost altogether must not hold up the others.
      .catch(()=>this.open(row.id).then(infoOf,()=>undefined))
      .then(entry=>{
        if(!entry||!('draft' in entry))return entry;
        if(forgotten(entry.draft))this.remove(row.id).catch(()=>{});
      })));
    return found.filter(entry=>entry!==undefined).sort(newestFirst);
  }
  async open(plan:string){
    const {id}=this.profile,row=await this.run(['houses'],'readonly',at=>answer<PlanRecord|undefined>(at('houses').get([id,plan])));
    if(!row)throw new AccountError('missing','This plan is no longer there. It may have been deleted in another tab.');
    return unsealJson<StoredPlan>(this.key,[id,'house',plan],row)
      .catch(()=>{throw new AccountError('missing','This plan is damaged and can no longer be opened.');});
  }
  save(plan:StoredPlan){
    const {id}=this.profile,info=infoOf(plan),whole=encode(JSON.stringify({...info,house:plan.house,versions:plan.versions}));
    return this.inTurn(async()=>{
      const [entry,house]=await Promise.all([sealJson(this.key,[id,'plan',plan.id],info),seal(this.key,[id,'house',plan.id],whole)]);
      await this.run(['plans','houses'],'readwrite',at=>{
        at('plans').put({account:id,id:plan.id,...entry} satisfies PlanRecord);
        at('houses').put({account:id,id:plan.id,...house} satisfies PlanRecord);
      });
      this.changed();
      keepStorage();
    });
  }
  remove(plan:string){
    const {id}=this.profile;
    return this.inTurn(async()=>{
      await this.run(['plans','houses','files'],'readwrite',at=>{
        at('plans').delete([id,plan]);
        at('houses').delete([id,plan]);
        at('files').delete(under(id,plan));
      });
      this.changed();
    });
  }

  putFile(plan:string,data:Blob){
    const {id}=this.profile,file=crypto.randomUUID();
    return this.inTurn(async()=>{
      const bytes=await new Blob([data.type,'\n',data]).arrayBuffer()
        .catch(()=>{throw new AccountError('missing','This file can no longer be read. Please choose it again.');});
      const [content,draft]=await Promise.all([seal(this.key,[id,'file',plan,file],bytes),sealJson(this.key,[id,'plan',plan],{draft:Date.now()} satisfies Draft)]);
      await this.run(['plans','files'],'readwrite',async at=>{
        at('files').put({account:id,plan,id:file,...content} satisfies FileRecord);
        if(!await answer(at('plans').getKey([id,plan])))at('plans').put({account:id,id:plan,...draft} satisfies PlanRecord);
      });
      return file;
    });
  }
  async rename(name:string){
    const {id,email}=this.profile,who:Who={name:checkedName(name,email),email},sealed=await sealJson(this.key,[id,'who'],who);
    await this.run([],'readwrite',async at=>{at('accounts').put({...await answer<AccountRecord>(at('accounts').get(id)),who:sealed});});
    return this.profile={...this.profile,...who};
  }
  async getFile(plan:string,file:string){
    const {id}=this.profile,row=await this.run(['files'],'readonly',at=>answer<FileRecord|undefined>(at('files').get([id,plan,file])));
    const bytes=row&&await unseal(this.key,[id,'file',plan,file],row).catch(()=>undefined);
    if(!bytes)throw new AccountError('missing','This picture is no longer there.');
    const type=bytes.slice(0,new Uint8Array(bytes).indexOf(10));
    return new Blob([bytes.slice(type.byteLength+1)],{type:decode(type)});
  }
  removeFile(plan:string,file:string){
    return this.inTurn(()=>this.run(['files'],'readwrite',at=>{at('files').delete([this.profile.id,plan,file]);}));
  }
  watch(changed:()=>void){
    return hear(s=>{if(s.account===this.profile.id&&s.from!==this.tab)changed();});
  }
}

type Slot='password'|'recovery';
/** An account whose key is at hand, because somebody knew what opens one of its locks. */
interface Opened {id:string;slot:Slot;lock:Lock;opener:CryptoKey;key:CryptoKey;who:Sealed}
const openerOf=(slot:Slot,secret:string,by:Pick<Lock,'salt'|'iterations'>)=>keyFrom(slot==='recovery'?cleanCode(secret):secret,by);

/** The session of somebody who stays signed in, in whatever tab they come back. */
const stayed='stay';
const tokenItem='planhouse.session',tabLock='planhouse.tab.';
const tabKey=(secret:string)=>crypto.subtle.importKey('raw',fromBase64(secret),'AES-GCM',false,['wrapKey','unwrapKey']);

class DeviceAccounts implements Accounts {
  readonly kind='device';
  private tab=crypto.randomUUID();
  private vault?:DeviceVault;
  private letGo?:()=>void;
  constructor(private iterations:number,private memory?:Pick<Storage,'getItem'|'setItem'|'removeItem'>){}

  async restore(){
    const [token,secret]=(this.memory?.getItem(tokenItem)??'').split('.');
    await this.sweep(token).catch(()=>{});
    const found=await run(['accounts','sessions'],'readonly',async at=>{
      const get=(id:string)=>answer<SessionRecord|undefined>(at('sessions').get(id)),session=token&&await get(token)||await get(stayed);
      const record=session&&await answer<AccountRecord|undefined>(at('accounts').get(session.account));
      return record&&{session,record};
    });
    if(!found)return null;
    const {session,record}=found;
    try{
      const key='iv' in session.key?await unlock(session.key,await tabKey(secret),[record.id,'session',session.id]):session.key;
      if(session.id!==stayed)this.hold(session.id);
      return this.vault=new DeviceVault(await profileOf(record,key),key,this.tab,session.id);
    }catch{return null;}
  }
  async signUp({name,email,password,stay}:Credentials&{name:string}){
    const address=checkedEmail(email);
    demandStrong(password,address);
    const hash=await this.hash(address),taken=()=>new AccountError('exists','There is already an account for this e-mail address in this browser. Sign in instead.');
    if(await this.find(hash))throw taken();
    const id=crypto.randomUUID(),place=[id,'password'],by=this.fresh(),opener=await openerOf('password',password,by);
    const lock={...await freshKey(opener,place),...by},key=await unlock(lock,opener,place);
    const who=await sealJson(key,[id,'who'],{name:checkedName(name,address),email:address} satisfies Who);
    const opened:Opened={id,slot:'password',lock,opener,key,who},recovery=newCode();
    const record:AccountRecord={id,address:hash,password:lock,recovery:await this.lockFor(opened,'recovery',recovery),who};
    await run(['accounts'],'readwrite',at=>{at('accounts').add(record);}).catch(e=>{throw e.name==='ConstraintError'?taken():e;});
    return {vault:await this.enter(opened,stay),recovery};
  }
  async signIn({email,password,stay}:Credentials){
    const record=await this.find(await this.hash(cleanEmail(email)));
    const opened=await this.opened(record,'password',password,new AccountError('password','The e-mail address or the password is not right.'));
    if(opened.lock.iterations<this.iterations)await this.update(opened.id,{password:await this.lockFor(opened,'password',password)});
    return this.enter(opened,stay);
  }
  async recover({email,password,recovery,stay}:Credentials&{recovery:string}){
    const address=cleanEmail(email);
    demandStrong(password,address);
    const record=await this.find(await this.hash(address));
    const opened=await this.opened(record,'recovery',recovery,new AccountError('recovery','The e-mail address and the recovery code do not belong together. Please check both.'));
    const code=newCode(),[first,second]=await Promise.all([this.lockFor(opened,'password',password),this.lockFor(opened,'recovery',code)]);
    await this.update(opened.id,{password:first,recovery:second},true);
    return {vault:await this.enter(opened,stay),recovery:code};
  }
  async signOut(){
    const id=this.vault?.profile.id;
    await this.leave();
    if(id)tell({account:id,from:this.tab});
  }
  async rename(name:string){return this.present().rename(name);}
  async changePassword(current:string,next:string){
    const {email}=this.present().profile,opened=await this.proven(current);
    demandStrong(next,email);
    await this.update(opened.id,{password:await this.lockFor(opened,'password',next)},true);
  }
  async renewRecovery(password:string){
    const opened=await this.proven(password),code=newCode();
    await this.update(opened.id,{recovery:await this.lockFor(opened,'recovery',code)});
    return code;
  }
  async close(password:string){
    const {id}=await this.proven(password);
    await run(['accounts','sessions','plans','houses','files'],'readwrite',async at=>{
      at('accounts').delete(id);
      for(const store of ['plans','houses','files'] as const)at(store).delete(under(id));
      await endSessions(at,id);
    });
    await this.signOut();
  }

  private present(){
    if(!this.vault)throw signedOut();
    return this.vault;
  }
  private fresh=()=>({salt:randomBytes(16),iterations:this.iterations});
  /** What an account is found by. The address itself is written down only in encrypted form. */
  private async hash(address:string){
    const mine={id:'address',...this.fresh()};
    const {salt,iterations}=await run(['device'],'readwrite',async at=>{
      const kept=await answer<typeof mine|undefined>(at('device').get(mine.id));
      if(!kept)at('device').put(mine);
      return kept??mine;
    });
    return slowHash(address,salt,iterations);
  }
  private find(hash:string){
    return run(['accounts'],'readonly',at=>answer<AccountRecord|undefined>(at('accounts').index('address').get(hash)));
  }
  /** An unknown account takes as long as a wrong password and fails in the same way. */
  private async opened(record:AccountRecord|undefined,slot:Slot,secret:string,wrong:AccountError):Promise<Opened>{
    const opener=await openerOf(slot,secret,record?.[slot]??this.fresh());
    if(!record)throw wrong;
    const {id,who,[slot]:lock}=record,key=await unlock(lock,opener,[id,slot]).catch(()=>{throw wrong;});
    return {id,slot,lock,opener,key,who};
  }
  /** Asks for the password again before the account itself is changed. */
  private async proven(password:string){
    const {id}=this.present().profile,record=await run(['accounts'],'readonly',at=>answer<AccountRecord|undefined>(at('accounts').get(id)));
    if(!record)throw signedOut();
    return this.opened(record,'password',password,new AccountError('password','That is not your current password.'));
  }
  private async lockFor({id,slot,lock,opener}:Opened,to:Slot,secret:string):Promise<Lock>{
    const by=this.fresh();
    return {...await relock(lock,opener,[id,slot],await openerOf(to,secret,by),[id,to]),...by};
  }
  /** `alone` signs the account out everywhere else. */
  private async update(id:string,part:Partial<AccountRecord>,alone=false){
    await run(['accounts','sessions'],'readwrite',async at=>{
      const record=await answer<AccountRecord|undefined>(at('accounts').get(id));
      if(!record)throw signedOut();
      at('accounts').put({...record,...part});
      if(alone)await endSessions(at,id,this.vault?.session);
    });
    if(alone)tell({account:id,from:this.tab});
  }

  private async enter(opened:Opened,stay:boolean){
    await this.leave();
    const session=await this.remember(opened,stay);
    return this.vault=new DeviceVault(await profileOf(opened,opened.key),opened.key,this.tab,session);
  }
  /** Keeps the key until the person signs out, or for as long as this tab is open. Without storage it lasts until the page is left. */
  private async remember({id:account,slot,lock,opener,key}:Opened,stay:boolean):Promise<string|undefined>{
    const put=(id:string,key:CryptoKey|Sealed)=>run(['sessions'],'readwrite',at=>{at('sessions').put({id,account,key,seen:Date.now()} satisfies SessionRecord);});
    if(stay&&await put(stayed,key).then(()=>true,()=>false))return stayed;
    const id=crypto.randomUUID(),secret=toBase64(randomBytes(32));
    try{
      this.memory!.setItem(tokenItem,`${id}.${secret}`);
      await put(id,await relock(lock,opener,[account,slot],await tabKey(secret),[account,'session',id]));
      this.hold(id);
      return id;
    }catch{return;}
  }
  private async leave(){
    const {vault}=this;
    if(!vault)return;
    vault.over=true;
    this.vault=undefined;
    this.letGo?.();
    this.memory?.removeItem(tokenItem);
    const {session,profile:{id}}=vault;
    if(session)await run(['sessions'],'readwrite',async at=>{
      // By now it may be the session of somebody who signed in in another tab.
      if((await answer<SessionRecord|undefined>(at('sessions').get(session)))?.account===id)at('sessions').delete(session);
    });
  }
  /** Shows the other tabs that this one is still open. */
  private hold(session:string){
    navigator.locks?.request(tabLock+session,()=>new Promise<void>(done=>{this.letGo=done;})).catch(()=>{});
  }
  /** Nobody can open the key of a closed tab, for its secret went with the tab. This clears away what is left of it. */
  private async sweep(mine:string){
    if(!navigator.locks)return;
    const held=new Set((await navigator.locks.query()).held?.map(l=>l.name)),recent=Date.now()-6e4;
    await run(['sessions'],'readwrite',async at=>{
      for(const {id,seen} of await answer<SessionRecord[]>(at('sessions').getAll()))
        if(id!==stayed&&id!==mine&&seen<recent&&!held.has(tabLock+id))at('sessions').delete(id);
    });
  }
}
async function profileOf({id,who}:Pick<AccountRecord,'id'|'who'>,key:CryptoKey):Promise<Profile>{
  const {name,email}=await unsealJson<Who>(key,[id,'who'],who);
  return {id,name,email,kind:'device'};
}
async function endSessions(at:Reach,account:string,but?:string){
  for(const id of await answer(at('sessions').index('account').getAllKeys(account)))if(id!==but)at('sessions').delete(id);
}

function tabMemory(){
  // Throws where the visitor has blocked site data.
  try{return sessionStorage;}catch{return undefined;}
}
/** Tests pass fewer iterations, and a memory of its own for every tab. */
export function deviceAccounts(iterations=600_000,memory:Pick<Storage,'getItem'|'setItem'|'removeItem'>|undefined=tabMemory()):Accounts{
  return new DeviceAccounts(iterations,memory);
}
