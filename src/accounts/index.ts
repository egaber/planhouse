import type { FirebaseOptions } from 'firebase/app';
import { deviceAccounts } from './device';
import { AccountError,type Accounts } from './types';

export * from './types';
export { copyPlan,filesOf,newPlanId,withFiles } from './plans';

/** `accounts.json` beside the page: without a Firebase project, accounts are kept in the browser. */
interface Settings {firebase?:FirebaseOptions|null;/** Set to false for a project without Google sign-in. */google?:boolean}

const mark='planhouse.accounts';
const broken=(what:string)=>new AccountError('storage',`Nobody can sign in at the moment, because the settings of this site are not complete: ${what} Please tell the owner of this site.`);

export async function openAccounts():Promise<Accounts>{
  const file=await fetch('./accounts.json',{cache:'no-cache'}).then(r=>r.ok?r.text():null,()=>null);
  if(file===null){
    // Never keep plans in the browser on a site that is known to keep them in the cloud.
    if(remembered()==='cloud')throw new AccountError('network','The server cannot be reached. Check your internet connection and reload the page.');
    return deviceAccounts();
  }
  const {firebase,google}=readSettings(file);
  remember(firebase?'cloud':'device');
  return firebase?(await import('./cloud')).cloudAccounts(firebase,google):deviceAccounts();
}
/** Settings that somebody filled in wrongly are an error. Quietly going on without them would put plans where nobody expects them. */
export function readSettings(file:string):Settings{
  let all:unknown;
  try{all=JSON.parse(file);}catch{throw broken('accounts.json is not valid JSON.');}
  if(typeof all!=='object'||!all||'apiKey' in all)throw broken('accounts.json must look like {"firebase": {…}}.');
  const {firebase,google}=all as Settings;
  if(firebase===null||firebase===undefined)return {google};
  const missing=(['apiKey','authDomain','projectId'] as const).filter(k=>!/^[\w.:-]{4,}$/.test(String(firebase[k]??'')));
  if(missing.length)throw broken(`accounts.json has no usable ${missing.join(', ')}.`);
  return {firebase,google};
}
function remembered(){
  try{return localStorage.getItem(mark);}catch{return null;}
}
function remember(kind:Accounts['kind']){
  try{localStorage.setItem(mark,kind);}catch{/* Only a hint for a visit without a connection. */}
}
