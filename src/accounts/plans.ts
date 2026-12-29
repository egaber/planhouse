import { AccountError,type PlanInfo,type StoredPlan,type Vault } from './types';

/** Plans get random ids, because an id is the one thing about them that is stored in the clear. */
export const newPlanId=()=>crypto.randomUUID();
/** The entry of a plan in the list. */
export const infoOf=({id,name,address,created,updated,floors,area,cover}:PlanInfo):PlanInfo=>
  ({id,name,address,created,updated,floors,area,...cover&&{cover}});
export const newestFirst=(a:PlanInfo,b:PlanInfo)=>b.updated-a.updated;
/** Files arrive before their plan is first saved. If it never is, they are cleared away after a week. */
export const forgotten=(since:number)=>Date.now()-since>7*864e5;

/** Runs changes one after the other, so that a slow one cannot undo a later one. */
export function oneByOne(){
  let last:Promise<unknown>=Promise.resolve();
  return <T>(job:()=>Promise<T>):Promise<T>=>{
    const mine=last.then(job);
    last=mine.catch(()=>{});
    return mine;
  };
}

/** Every file that the plan and its versions use. */
export function filesOf(plan:StoredPlan):string[]{
  const ids=[plan.cover];
  for(const {floors,design} of [plan.house,...plan.versions.map(v=>v.house)])ids.push(...floors.map(f=>f.sheet?.blob),...Object.values(design.photos??{}));
  return [...new Set(ids)].filter(id=>id!==undefined);
}
/** The same plan with other files in the place of its own. */
export const withFiles=(plan:StoredPlan,ids:ReadonlyMap<string,string>)=>
  JSON.parse(JSON.stringify(plan),(_,v)=>typeof v==='string'?ids.get(v)??v:v) as StoredPlan;

/** Makes a second plan that shares nothing with the first, and returns its id. */
export async function copyPlan(vault:Vault,id:string,name:string):Promise<string>{
  const plan=await vault.open(id),copy=newPlanId(),ids=new Map<string,string>(),now=Date.now();
  try{
    for(const file of filesOf(plan)){
      // A picture that the original has lost must not stand in the way of a copy.
      const data=await vault.getFile(id,file).catch(e=>{if(e instanceof AccountError&&e.code==='missing')return;throw e;});
      if(data)ids.set(file,await vault.putFile(copy,data));
    }
    const {versions,...rest}=withFiles(plan,ids);
    await vault.save({...rest,id:copy,name,created:now,updated:now,versions:versions.map(v=>({...v,id:crypto.randomUUID()}))});
    return copy;
  }catch(e){
    await vault.remove(copy).catch(()=>{});
    throw e;
  }
}
