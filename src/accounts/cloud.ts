import type { FirebaseOptions } from 'firebase/app';
import type { Auth,User,UserCredential } from 'firebase/auth';
import type { DocumentData,Firestore,Transaction } from 'firebase/firestore';
import type { House } from '../house/model';
import { checkedEmail,checkedName,cleanEmail,demandStrong } from './check';
import { faultOf } from './faults';
import { chunkSize,nameOf,pack,split,unpack } from './pieces';
import { forgotten,infoOf,newestFirst,oneByOne } from './plans';
import { AccountError,type Accounts,type Credentials,type PlanInfo,type PlanVersion,type Profile,type StoredPlan,type Vault } from './types';

/**
 * Accounts on the site owner's own Firebase project. Everything of a person lies under
 * `users/{uid}`, and `cloud/firestore.rules` lets nobody else in:
 *
 *   plans/{plan}                      the entry in the list, which also names the parts
 *   plans/{plan}/parts/{hash}         house and versions, packed and cut into parts
 *   plans/{plan}/files/{file}         type and size of a picture
 *   plans/{plan}/files/{file}/chunks/{n}
 *
 * New parts are written first. One transaction then lets the entry name them and drops the old
 * ones, so whoever reads a plan gets it as it was before or after, and never something in between.
 */
export type Sdk=typeof import('./firebase');
interface Entry extends Omit<PlanInfo,'id'> {
  /** Goes up with every save. 0 as long as there are only files. */
  revision:number;
  /** How many of the parts, counted from the first, make up the house. The others hold the versions. */
  house:number;
  parts:readonly string[];
}
const mostParts=40,mostChunks=80;

const text=(v:unknown)=>typeof v==='string'?v:'',amount=(v:unknown)=>typeof v==='number'&&v>0?v:0;
/** Reads an entry whatever is stored, so that one damaged plan does not hold up the others. */
export const entryOf=(d:DocumentData={}):Entry=>({
  name:text(d.name),address:text(d.address),created:amount(d.created),updated:amount(d.updated),floors:amount(d.floors),area:amount(d.area),
  ...text(d.cover)&&{cover:text(d.cover)},revision:amount(d.revision),house:amount(d.house),parts:Array.isArray(d.parts)?d.parts.map(text).filter(Boolean):[],
});

export class CloudVault implements Vault {
  private inTurn=oneByOne();
  /** The entries as this page last saw or wrote them. Anything else that the server reports was done elsewhere. */
  private known=new Map<string,Entry>();
  constructor(public profile:Profile,private sdk:Sdk,private auth:Auth,private db:Firestore){}

  private at=(...path:string[])=>this.sdk.doc(this.db,'users',this.profile.id,'plans',...path);
  private plans=()=>this.sdk.collection(this.db,'users',this.profile.id,'plans');
  private async ask<T>(job:()=>Promise<T>):Promise<T>{
    try{
      if(this.auth.currentUser?.uid!==this.profile.id)throw faultOf({code:'unauthenticated'});
      return await job();
    }catch(e){throw faultOf(e);}
  }
  private change=<T>(job:()=>Promise<T>)=>this.inTurn(()=>this.ask(job));
  /**
   * Fails if the account was closed on another device. A page that is still open there could go on
   * writing for up to an hour, and would bring back what its owner deleted.
   */
  private there=()=>this.auth.currentUser!.reload();
  /** Unlike other writes, a transaction fails without a connection instead of waiting for one. */
  private commit=<T>(work:(t:Transaction)=>T|Promise<T>)=>this.sdk.runTransaction(this.db,async t=>work(t));

  list(){
    return this.ask(async()=>{
      const {docs}=await this.sdk.getDocsFromServer(this.plans());
      this.known=new Map(docs.map(d=>[d.id,entryOf(d.data())]));
      const plans:PlanInfo[]=[];
      for(const [id,entry] of this.known){
        if(entry.revision)plans.push(infoOf({id,...entry}));
        else if(forgotten(entry.created))this.remove(id).catch(()=>{});
      }
      return plans.sort(newestFirst);
    });
  }
  open(id:string){
    return this.ask(async():Promise<StoredPlan>=>{
      const get=this.sdk.getDocFromServer;
      for(let tried=0;;){
        const entry=entryOf((await get(this.at(id))).data());
        if(!entry.revision)throw new AccountError('missing','This plan is no longer there. It may have been deleted on another device.');
        const parts=await Promise.all(entry.parts.map(async part=>(await get(this.at(id,'parts',part))).data()?.data.toUint8Array()));
        // Another device saved in between and dropped the parts just named. The entry names new ones by now.
        if(parts.includes(undefined)&&entry.revision!==tried){tried=entry.revision;continue;}
        const [house,versions]=await Promise.all([unpack<House>(parts.slice(0,entry.house)),unpack<PlanVersion[]>(parts.slice(entry.house))]).catch(()=>[]);
        if(!house||!versions)break;
        this.known.set(id,entry);
        return {...infoOf({id,...entry}),house,versions};
      }
      throw new AccountError('missing','This plan is damaged and can no longer be opened.');
    });
  }
  save(plan:StoredPlan){
    const {id,name,address,...info}=infoOf(plan),packed=Promise.all([pack(plan.house),pack(plan.versions)]);
    return this.change(async()=>{
      const [house,versions]=await packed,data=[...house,...versions],parts=await Promise.all(data.map(nameOf));
      if(parts.length>mostParts)throw new AccountError('storage','This plan has become too large to save. Delete some of its saved versions and try again.');
      const put=(t:Transaction,part:string)=>t.set(this.at(id,'parts',part),{data:this.sdk.Bytes.fromUint8Array(data[parts.indexOf(part)])});
      const sent=new Set<string>();
      let stored=(this.known.get(id)??entryOf((await this.sdk.getDocFromServer(this.at(id))).data())).parts;
      for(;;){
        // The last new part travels with the entry. Mostly it is the only one.
        const missing=parts.filter(part=>!sent.has(part)&&!stored.includes(part)),last=missing.pop();
        if(missing.length||!stored.length)await this.there();
        for(const part of missing){
          await this.commit(t=>{put(t,part);});
          sent.add(part);
        }
        const dropped=await this.commit(async t=>{
          const old=entryOf((await t.get(this.at(id))).data());
          // Another device dropped something that this plan still uses.
          if(parts.some(part=>part!==last&&!sent.has(part)&&!old.parts.includes(part)))return old.parts;
          const entry:Entry={...info,name:name.slice(0,200),address:address.slice(0,300),revision:old.revision+1,house:house.length,parts};
          t.set(this.at(id),entry);
          if(last)put(t,last);
          for(const part of old.parts)if(!parts.includes(part))t.delete(this.at(id,'parts',part));
          this.known.set(id,entry);
        });
        if(!dropped)return;
        stored=dropped;
      }
    });
  }
  remove(id:string){return this.change(()=>this.erase(id));}
  /** The entry goes last: if this is cut short, the plan is still listed and can be deleted again. */
  private async erase(id:string){
    const all=async(name:string)=>(await this.sdk.getDocsFromServer(this.sdk.collection(this.at(id),name))).docs;
    for(const file of await all('files'))await this.eraseFile(id,file.id);
    const parts=await all('parts');
    await this.commit(t=>{
      for(const part of parts)t.delete(part.ref);
      t.delete(this.at(id));
      this.known.delete(id);
    });
  }
  private eraseFile(plan:string,file:string){
    return this.commit(async t=>{
      const about=(await t.get(this.at(plan,'files',file))).data();
      for(let n=0;n<amount(about?.chunks);n++)t.delete(this.at(plan,'files',file,'chunks',String(n)));
      t.delete(this.at(plan,'files',file));
    });
  }
  async clear(){
    const {docs}=await this.sdk.getDocsFromServer(this.plans());
    for(const {id} of docs)await this.erase(id);
  }

  putFile(plan:string,data:Blob){
    return this.change(async()=>{
      const file=crypto.randomUUID(),chunks=split(new Uint8Array(await data.arrayBuffer()
        .catch(()=>{throw new AccountError('missing','This file can no longer be read. Please choose it again.');})));
      if(chunks.length>mostChunks)throw new AccountError('storage',`This file is too large to keep. The limit is ${mostChunks*chunkSize/1e6} MB.`);
      const last=Math.max(0,chunks.length-1);
      // The file counts as complete with its last chunk.
      for(let n=0;n<=last;n++)await this.commit(async t=>{
        if(!n&&!(await t.get(this.at(plan))).exists()){
          await this.there();
          const draft=entryOf({created:Date.now()});
          t.set(this.at(plan),draft);
          this.known.set(plan,draft);
        }
        t.set(this.at(plan,'files',file),{type:data.type.slice(0,100),size:data.size,chunks:chunks.length,ready:n===last});
        if(chunks[n])t.set(this.at(plan,'files',file,'chunks',String(n)),{data:this.sdk.Bytes.fromUint8Array(chunks[n])});
      });
      return file;
    });
  }
  getFile(plan:string,file:string){
    return this.ask(async()=>{
      const get=async(...path:string[])=>(await this.sdk.getDocFromServer(this.at(plan,'files',file,...path))).data(),about=await get();
      const chunks=about?.ready?await Promise.all(Array.from({length:about.chunks},async(_,n)=>(await get('chunks',String(n)))?.data.toUint8Array())):[undefined];
      if(chunks.includes(undefined))throw new AccountError('missing','This picture is no longer there.');
      return new Blob(chunks,{type:about?.type});
    });
  }
  removeFile(plan:string,file:string){return this.change(()=>this.eraseFile(plan,file));}

  watch(changed:()=>void){
    const plans=this.sdk.onSnapshot(this.plans(),({docs,metadata})=>{
      // Without a connection the list looks empty.
      if(metadata.fromCache&&!docs.length)return;
      const now=new Map(docs.map(d=>[d.id,entryOf(d.data())])),before=this.known;
      this.known=now;
      if(now.size!==before.size||[...now].some(([id,e])=>before.get(id)?.revision!==e.revision))changed();
    },changed);
    const user=this.sdk.onAuthStateChanged(this.auth,u=>{if(u?.uid!==this.profile.id)changed();});
    return ()=>{plans();user();};
  }
}

const profileOf=({uid,displayName,email,providerData}:User):Profile=>({
  id:uid,name:displayName||checkedName('',email??''),email:email??'',kind:'cloud',
  ...!providerData.some(p=>p.providerId==='password')&&{google:true},
});
class CloudAccounts implements Accounts {
  readonly kind='cloud';
  signInWithGoogle?:(stay:boolean)=>Promise<Vault>;
  private vault?:CloudVault;
  constructor(private sdk:Sdk,private auth:Auth,private db:Firestore,google:boolean){
    if(google)this.signInWithGoogle=stay=>this.enter(stay,()=>sdk.signInWithPopup(auth,new sdk.GoogleAuthProvider()));
  }
  private vaultOf=(user:User)=>this.vault=new CloudVault(profileOf(user),this.sdk,this.auth,this.db);
  private async enter(stay:boolean,come:()=>Promise<UserCredential>){
    const {setPersistence,browserLocalPersistence,browserSessionPersistence}=this.sdk;
    try{
      await setPersistence(this.auth,stay?browserLocalPersistence:browserSessionPersistence);
      return this.vaultOf((await come()).user);
    }catch(e){throw faultOf(e);}
  }
  private present(){
    const user=this.auth.currentUser;
    if(!user)throw faultOf({code:'unauthenticated'});
    return {user,vault:this.vault??this.vaultOf(user)};
  }
  /** Asks who it is once more before the account itself is changed. */
  private async proven(password:string){
    const {user,vault}=this.present(),{EmailAuthProvider,GoogleAuthProvider,reauthenticateWithCredential,reauthenticateWithPopup}=this.sdk;
    try{
      if(vault.profile.google)await reauthenticateWithPopup(user,new GoogleAuthProvider());
      else await reauthenticateWithCredential(user,EmailAuthProvider.credential(vault.profile.email,password));
    }catch(e){
      const fault=faultOf(e);
      throw fault.message===faultOf({code:'auth/wrong-password'}).message?new AccountError('password','That is not your current password.'):fault;
    }
    return {user,vault};
  }

  async restore(){
    await this.auth.authStateReady();
    return this.auth.currentUser&&this.vaultOf(this.auth.currentUser);
  }
  async signUp({name,email,password,stay}:Credentials&{name:string}){
    const address=checkedEmail(email);
    demandStrong(password,address);
    return {vault:await this.enter(stay,async()=>{
      const made=await this.sdk.createUserWithEmailAndPassword(this.auth,address,password);
      await this.sdk.updateProfile(made.user,{displayName:checkedName(name,address)}).catch(()=>{});
      // The account works without a confirmed address, so nobody waits for this.
      this.sdk.sendEmailVerification(made.user).catch(()=>{});
      return made;
    })};
  }
  signIn({email,password,stay}:Credentials){
    return this.enter(stay,()=>this.sdk.signInWithEmailAndPassword(this.auth,cleanEmail(email),password));
  }
  async sendReset(email:string){
    await this.sdk.sendPasswordResetEmail(this.auth,checkedEmail(email)).catch(e=>{
      // Whether somebody has an account here is nobody else's business.
      if(e.code!=='auth/user-not-found')throw faultOf(e);
    });
  }
  async signOut(){
    this.vault=undefined;
    await this.sdk.signOut(this.auth).catch(e=>{throw faultOf(e);});
  }
  async rename(name:string){
    const {user,vault}=this.present(),displayName=checkedName(name,vault.profile.email);
    await this.sdk.updateProfile(user,{displayName}).catch(e=>{throw faultOf(e);});
    return vault.profile={...vault.profile,name:displayName};
  }
  async changePassword(current:string,next:string){
    const {user,vault}=await this.proven(current);
    demandStrong(next,vault.profile.email);
    await this.sdk.updatePassword(user,next).catch(e=>{throw faultOf(e);});
  }
  async close(password:string){
    const {user,vault}=await this.proven(password);
    try{
      await vault.clear();
      await this.sdk.deleteUser(user);
    }catch(e){throw faultOf(e);}
    this.vault=undefined;
  }
}

export async function cloudAccounts(config:FirebaseOptions,google=true):Promise<Accounts>{
  const sdk=await import('./firebase').catch(()=>{throw new AccountError('network','The sign-in service could not be loaded. Check your internet connection and reload the page.');});
  // A name of its own keeps this sign-in apart from other pages at the same address.
  const app=sdk.initializeApp(config,'planhouse');
  return new CloudAccounts(sdk,sdk.getAuth(app),sdk.getFirestore(app),google);
}
