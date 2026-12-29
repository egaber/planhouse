type Bytes=Uint8Array<ArrayBuffer>;
/** Encrypted content with the start value it was encrypted with. */
export interface Sealed {iv:Bytes;data:ArrayBuffer}
/** The account's key, encrypted so that only one password or recovery code opens it. */
export interface Lock extends Sealed {salt:Bytes;iterations:number}
/** Account, kind of record and record. Sealed content opens only where it was sealed for. */
export type Place=readonly string[];

export const randomBytes=(n:number):Bytes=>crypto.getRandomValues(new Uint8Array(n));
export const encode=(text:string):Bytes=>new TextEncoder().encode(text);
export const decode=(data:ArrayBuffer)=>new TextDecoder().decode(data);
export const toBase64=(data:Uint8Array)=>btoa(String.fromCharCode(...data));
export const fromBase64=(text:string):Bytes=>Uint8Array.from(atob(text),c=>c.charCodeAt(0));

const gcm=(iv:Bytes,place:Place)=>({name:'AES-GCM',iv,additionalData:encode(JSON.stringify(['planhouse',1,...place]))});
export async function seal(key:CryptoKey,place:Place,data:BufferSource):Promise<Sealed>{
  const iv=randomBytes(12);
  return {iv,data:await crypto.subtle.encrypt(gcm(iv,place),key,data)};
}
export const unseal=(key:CryptoKey,place:Place,{iv,data}:Sealed)=>crypto.subtle.decrypt(gcm(iv,place),key,data);
export const sealJson=(key:CryptoKey,place:Place,value:unknown)=>seal(key,place,encode(JSON.stringify(value)));
export const unsealJson=async<T>(key:CryptoKey,place:Place,sealed:Sealed)=>JSON.parse(decode(await unseal(key,place,sealed))) as T;

const slowly=(salt:Bytes,iterations:number)=>({name:'PBKDF2',hash:'SHA-256',salt,iterations});
/** A key that opens and closes locks, made from something a person types. */
export async function keyFrom(secret:string,{salt,iterations}:Pick<Lock,'salt'|'iterations'>){
  const typed=await crypto.subtle.importKey('raw',encode(secret.normalize('NFKC')),'PBKDF2',false,['deriveKey']);
  return crypto.subtle.deriveKey(slowly(salt,iterations),typed,{name:'AES-GCM',length:256},false,['wrapKey','unwrapKey']);
}
export async function slowHash(text:string,salt:Bytes,iterations:number){
  const typed=await crypto.subtle.importKey('raw',encode(text),'PBKDF2',false,['deriveBits']);
  return toBase64(new Uint8Array(await crypto.subtle.deriveBits(slowly(salt,iterations),typed,256)));
}

async function wrap(key:CryptoKey,opener:CryptoKey,place:Place):Promise<Sealed>{
  const iv=randomBytes(12);
  return {iv,data:await crypto.subtle.wrapKey('raw',key,opener,gcm(iv,place))};
}
const unwrap=({iv,data}:Sealed,opener:CryptoKey,place:Place,extractable:boolean)=>
  crypto.subtle.unwrapKey('raw',data,opener,gcm(iv,place),'AES-GCM',extractable,['encrypt','decrypt']);

/** The key for use. It cannot be read out, and a wrong opener throws. */
export const unlock=(sealed:Sealed,opener:CryptoKey,place:Place)=>unwrap(sealed,opener,place,false);
/** Locks the same key for another opener. Only here and in `freshKey` does it exist in a form that can be read. */
export const relock=async(sealed:Sealed,opener:CryptoKey,place:Place,next:CryptoKey,to:Place)=>wrap(await unwrap(sealed,opener,place,true),next,to);
export const freshKey=async(opener:CryptoKey,place:Place)=>
  wrap(await crypto.subtle.generateKey({name:'AES-GCM',length:256},true,['encrypt','decrypt']),opener,place);

// Without 0 and O, 1 and I.
const symbols='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
/** 140 random bits in seven groups of four. */
export const newCode=()=>Array.from(randomBytes(28),b=>symbols[b%symbols.length]).join('').replace(/.{4}(?=.)/g,'$&-');
export const cleanCode=(code:string)=>code.normalize('NFKC').toUpperCase().replace(/[^0-9A-Z]/g,'');
