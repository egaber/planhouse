import { AccountError,type PlanInfo,type Profile,type StoredPlan,type Vault } from '../accounts/types';

/** A vault that forgets everything when the page closes: for a look around without an account. */
export function guestVault(plans:readonly StoredPlan[]=[]):Vault{
  const kept=new Map(plans.map(p=>[p.id,p])),files=new Map<string,Blob>(),profile:Profile={id:'guest',name:'Guest',email:'',kind:'device'};
  const missing=()=>new AccountError('missing','This is no longer here. The sample house is not kept after you close it.');
  return {
    profile,
    async list(){return [...kept.values()].map(({house:_,versions:__,...info}):PlanInfo=>info).sort((a,b)=>b.updated-a.updated);},
    async open(id){const p=kept.get(id);if(!p)throw missing();return p;},
    async save(plan){kept.set(plan.id,plan);},
    async remove(id){kept.delete(id);for(const k of files.keys())if(k.startsWith(id+'/'))files.delete(k);},
    async putFile(plan,data){const id=crypto.randomUUID();files.set(`${plan}/${id}`,data);return id;},
    async getFile(plan,file){const b=files.get(`${plan}/${file}`);if(!b)throw missing();return b;},
    async removeFile(plan,file){files.delete(`${plan}/${file}`);},
    watch:()=>()=>{},
  };
}
