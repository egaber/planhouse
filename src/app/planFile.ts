import { filesOf,newPlanId,withFiles } from '../accounts/plans';
import type { PlanVersion,StoredPlan,Vault } from '../accounts/types';
import { BrokenPlan,readHouse } from '../house/check';
import { newId } from '../house/model';
import { floorArea } from '../house/rooms';

/** One file with a whole plan: the house, its versions, drawings and photographs. */
interface Packed {format:'planhouse';version:1;name:string;created:number;house:unknown;versions:unknown[];cover?:string;files:Record<string,string>}

const asText=(b:Blob)=>new Promise<string>((done,fail)=>{const r=new FileReader();r.onload=()=>done(r.result as string);r.onerror=()=>fail(new Error('A picture of this plan could not be read.'));r.readAsDataURL(b);});
export async function packed(vault:Vault,plan:StoredPlan):Promise<Blob>{
  const files:Record<string,string>={};
  for(const id of filesOf(plan)){
    // A lost picture is no reason to keep the rest from its owner.
    try{files[id]=await asText(await vault.getFile(plan.id,id));}catch(e){console.warn('Left out of the backup:',id,e);}
  }
  const out:Packed={format:'planhouse',version:1,name:plan.name,created:plan.created,house:plan.house,versions:[...plan.versions],...(plan.cover?{cover:plan.cover}:{}),files};
  return new Blob([JSON.stringify(out)],{type:'application/json'});
}
export const fileName=(name:string)=>`${name.replace(/[\\/:*?"<>|]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'Plan'}.planhouse.json`;

const picture=/^data:image\/(png|jpeg|webp|gif|bmp|avif);base64,[A-Za-z0-9+/=]+$/;
/** Put a plan from a file into the vault, as a new one. */
export async function unpack(vault:Vault,file:File):Promise<string>{
  if(file.size>300e6)throw new BrokenPlan('This file is too large to be a plan.');
  let all:unknown;
  try{all=JSON.parse(await file.text());}catch{throw new BrokenPlan(`“${file.name}” is not a plan that was exported from Planhouse.`);}
  const p=all as Partial<Packed>|null;
  if(typeof p!=='object'||!p||p.format!=='planhouse')throw new BrokenPlan(`“${file.name}” is not a plan that was exported from Planhouse.`);
  const house=readHouse(p.house),now=Date.now(),id=newPlanId(),name=typeof p.name==='string'&&p.name.trim()?p.name.trim().slice(0,80):file.name.replace(/(\.planhouse)?\.json$/i,'').slice(0,80);
  const versions=(Array.isArray(p.versions)?p.versions:[]).slice(0,60).flatMap((v):PlanVersion[]=>{
    const q=v as Partial<PlanVersion>|null;
    try{return q&&typeof q==='object'?[{id:newId('v'),name:typeof q.name==='string'?q.name.slice(0,80):'Version',at:typeof q.at==='number'&&Number.isFinite(q.at)?q.at:now,house:readHouse(q.house),...(q.auto===true?{auto:true as const}:{})}]:[];}catch{return [];}
  });
  let plan:StoredPlan={id,name,address:house.site.address,created:typeof p.created==='number'&&Number.isFinite(p.created)?p.created:now,updated:now,floors:house.floors.length,area:Math.round(house.floors.reduce((s,f)=>s+floorArea(f),0)*10)/10,house,versions,...(typeof p.cover==='string'?{cover:p.cover}:{})};
  const ids=new Map<string,string>(),given=typeof p.files==='object'&&p.files?p.files:{};
  try{
    for(const old of filesOf(plan)){
      const data=Object.hasOwn(given,old)?given[old]:undefined;
      if(typeof data==='string'&&picture.test(data))ids.set(old,await vault.putFile(id,await (await fetch(data)).blob()));
    }
    // Pictures that are not in the file leave no gaps that point nowhere.
    plan=withFiles(plan,ids);
    if(plan.cover&&![...ids.values()].includes(plan.cover)){const {cover:_,...rest}=plan;plan=rest;}
    await vault.save(plan);
    return id;
  }catch(e){
    await vault.remove(id).catch(()=>{});
    throw e;
  }
}
