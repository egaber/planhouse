import type { House } from '../house/model';

/** Somebody with an account. Whatever is kept for them is readable by them alone. */
export interface Profile {
  id:string;
  name:string;
  email:string;
  /** `device`: kept in this browser, encrypted with the password. `cloud`: kept on the owner's own server. */
  kind:'device'|'cloud';
  /** Comes in through Google, so there is no password to change or to ask for. */
  google?:boolean;
}
export interface PlanInfo {
  id:string;
  name:string;
  address:string;
  created:number;
  updated:number;
  floors:number;
  /** Clear floor area in square metres. */
  area:number;
  /** File with a picture for the list of plans. */
  cover?:string;
}
export interface PlanVersion {
  id:string;
  name:string;
  at:number;
  house:House;
  /** Kept by itself before a change, and dropped again when there are too many. */
  auto?:true;
}
export interface StoredPlan extends PlanInfo {house:House;versions:readonly PlanVersion[]}

/** The plans of the person who is signed in, and nobody else's. */
export interface Vault {
  readonly profile:Profile;
  /** Newest change first. */
  list():Promise<PlanInfo[]>;
  open(id:string):Promise<StoredPlan>;
  /** Creates the plan or replaces it as a whole. */
  save(plan:StoredPlan):Promise<void>;
  /** Deletes the plan with its versions and files. */
  remove(id:string):Promise<void>;
  /** Drawings, photographs and covers of a plan. */
  putFile(plan:string,data:Blob):Promise<string>;
  getFile(plan:string,file:string):Promise<Blob>;
  removeFile(plan:string,file:string):Promise<void>;
  /** Tells when the plans change in another tab or on another device. Returns a function that stops it. */
  watch(changed:()=>void):()=>void;
}

export interface Credentials {email:string;password:string;/** Stay signed in after the browser closes. */stay:boolean}
export interface Accounts {
  readonly kind:Profile['kind'];
  /** The vault of the last visit, if its owner is still signed in. */
  restore():Promise<Vault|null>;
  /** `recovery` is the only way back in after a forgotten password on this device. It is shown once. */
  signUp(who:Credentials&{name:string}):Promise<{vault:Vault;recovery?:string}>;
  signIn(who:Credentials):Promise<Vault>;
  signInWithGoogle?(stay:boolean):Promise<Vault>;
  /** Device accounts: set a new password with the recovery code. Returns the vault and a new code. */
  recover?(who:Credentials&{recovery:string}):Promise<{vault:Vault;recovery:string}>;
  /** Cloud accounts: send a message with a link to set a new password. */
  sendReset?(email:string):Promise<void>;
  signOut():Promise<void>;
  rename(name:string):Promise<Profile>;
  changePassword(current:string,next:string):Promise<void>;
  /** Device accounts: a new recovery code for somebody who knows the password. The old one stops working. */
  renewRecovery?(password:string):Promise<string>;
  /** Deletes the account and everything kept for it. */
  close(password:string):Promise<void>;
}
/** Something the person can put right. The message is shown as it is. */
export class AccountError extends Error {
  constructor(readonly code:'exists'|'unknown'|'password'|'weak'|'email'|'recovery'|'storage'|'network'|'missing',message:string){super(message);this.name='AccountError';}
}
