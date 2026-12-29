import type { PlanVersion,StoredPlan,Vault } from '../accounts/types';
import { newId,type Design,type House } from '../house/model';
import { floorArea } from '../house/rooms';
import { noHistory,record,redo,undo,type History } from '../plan/history';

/** `gesture` joins the steps of one movement of a slider. `quiet` changes are kept, but there is nothing to undo about them. */
export interface ChangeOptions {gesture?:string;quiet?:boolean}
export type Saving='saved'|'waiting'|'saving'|'failed';
export interface PlanView {
  plan:StoredPlan;house:House;
  undoNote?:string;redoNote?:string;
  saving:Saving;problem:string;
}
const pause=900,again=15000,between=5*60e3,most=14;
/** What an undo leaves alone: where the sun stands and who is walking are not changes of the house. */
const personal=['light','sun','personHeight','thirdPerson'] as const satisfies readonly (keyof Design)[];
function keepPersonal(to:House,from:House):House{
  const design:Record<string,unknown>={...to.design};
  for(const k of personal)if(from.design[k]===undefined)delete design[k];else design[k]=from.design[k];
  return {...to,design:design as Design};
}

/** Is that all that has changed? */
const onlyPersonal=(a:House,b:House)=>(Object.keys({...a,...b}) as (keyof House)[]).every(k=>k==='design'||a[k]===b[k])&&(Object.keys({...a.design,...b.design}) as (keyof Design)[]).every(k=>(personal as readonly string[]).includes(k)||a.design[k]===b.design[k]);

/** The plan that is open: its changes, the way back, and its copy in the vault of its owner. */
export class PlanKeeper {
  view:PlanView;
  private history:History<House>=noHistory;
  private followers=new Set<()=>void>();
  private timer?:ReturnType<typeof setTimeout>;
  private changes=0;
  private stored=0;
  private running?:Promise<boolean>;
  private stop:()=>void;
  /** States of the plan that came from here, or that were taken over: by the time of their last change. */
  private known=new Set<number>();
  constructor(private vault:Vault,plan:StoredPlan,private tell:(text:string)=>void=()=>{}){
    this.view={plan,house:plan.house,saving:'saved',problem:''};
    this.known.add(plan.updated);
    this.stop=vault.watch(()=>void this.look());
  }
  subscribe=(f:()=>void)=>{this.followers.add(f);return ()=>{this.followers.delete(f);};};
  get unsaved(){return this.stored!==this.changes;}

  private show(change:Partial<PlanView>){
    this.view={...this.view,...change,undoNote:this.history.past.at(-1)?.note,redoNote:this.history.future.at(-1)?.note};
    for(const f of this.followers)f();
  }
  private touch(change:Partial<StoredPlan>){
    const plan={...this.view.plan,...change},{house}=plan;
    this.changes++;
    this.show({house,saving:'waiting',plan:{...plan,updated:Date.now(),address:house.site.address,floors:house.floors.length,area:Math.round(house.floors.reduce((s,f)=>s+floorArea(f),0)*10)/10}});
    this.later(pause);
  }
  private later(ms:number){
    clearTimeout(this.timer);
    this.timer=setTimeout(()=>void this.flush(),ms);
  }
  /** A way back that outlasts the session, a few minutes apart. */
  private restorePoint(house:House,note:string,at:number):readonly PlanVersion[]{
    const {versions}=this.view.plan,last=versions.filter(v=>v.auto).at(-1);
    if(last&&at-last.at<between)return versions;
    const kept=versions.filter(v=>v.auto).slice(1-most);
    return [...versions.filter(v=>!v.auto||kept.includes(v)),{id:newId('v'),name:`Before: ${note}`,at,house,auto:true}];
  }
  change(next:House,note:string,{gesture,quiet}:ChangeOptions={}){
    const {house}=this.view;
    if(next===house)return;
    if(quiet||onlyPersonal(house,next)){this.touch({house:next});return;}
    const at=Date.now(),versions=this.restorePoint(house,note,at);
    this.history=record(this.history,house,note,gesture,at);
    this.touch({house:next,versions});
  }
  /** Returns what was undone. */
  undo(){return this.travel(undo(this.history,this.view.house));}
  redo(){return this.travel(redo(this.history,this.view.house));}
  private travel(step:ReturnType<typeof undo<House>>){
    if(!step)return;
    this.history=step.history;
    this.touch({house:keepPersonal(step.state,this.view.house)});
    return step.note;
  }

  rename(name:string){
    const clean=name.replace(/\s+/g,' ').trim().slice(0,80);
    if(clean&&clean!==this.view.plan.name)this.touch({name:clean});
  }
  saveVersion(name:string){
    const {plan,house}=this.view,at=Date.now();
    this.touch({versions:[...plan.versions,{id:newId('v'),name:name.trim().slice(0,80)||`Version of ${new Date(at).toLocaleString()}`,at,house}]});
  }
  openVersion(id:string){
    const v=this.view.plan.versions.find(q=>q.id===id);
    if(v)this.change(v.house,`Opened “${v.name}”`);
  }
  deleteVersion(id:string){this.touch({versions:this.view.plan.versions.filter(v=>v.id!==id)});}
  setCover(cover:string){
    const old=this.view.plan.cover;
    this.touch({cover});
    if(old&&old!==cover)void this.flush().then(ok=>{if(ok)return this.vault.removeFile(this.view.plan.id,old);}).catch(()=>{});
  }

  /** Put everything in the vault. False if that failed; the changes are then tried again later. */
  flush():Promise<boolean>{
    clearTimeout(this.timer);
    return this.running??=this.store().finally(()=>{this.running=undefined;});
  }
  private async store(){
    while(this.unsaved){
      const {changes}=this;
      this.show({saving:'saving'});
      this.known.add(this.view.plan.updated);
      try{await this.vault.save(this.view.plan);}
      catch(e){
        this.show({saving:'failed',problem:e instanceof Error?e.message:String(e)});
        this.later(again);
        return false;
      }
      this.stored=changes;
    }
    this.show({saving:'saved',problem:''});
    return true;
  }
  /** The same plan may be open in another window. The last word counts, and the other one stays as a version. */
  private async look(){
    try{
      const {id}=this.view.plan,info=(await this.vault.list()).find(p=>p.id===id);
      if(!info||this.known.has(info.updated))return;
      const other=await this.vault.open(id),mine=this.view.plan;
      if(this.known.has(other.updated))return;
      this.known.add(other.updated);
      if(this.unsaved){
        const added=other.versions.filter(v=>!mine.versions.some(q=>q.id===v.id));
        this.touch({versions:[...mine.versions,...added,{id:newId('v'),name:'Changed in another window',at:other.updated,house:other.house}]});
        this.tell('This plan was also changed in another window. That state is kept under Versions.');
      }else{
        if(JSON.stringify(other.house)!==JSON.stringify(mine.house))this.history=record(this.history,mine.house,'Change in another window');
        this.show({plan:other,house:other.house});
      }
    }catch{/* Signed out elsewhere, or no connection: the next save tells. */}
  }
  dispose(){
    clearTimeout(this.timer);this.stop();
    if(this.unsaved)void this.flush();
  }
}
/** Settings without the ones that were taken back. */
export function withDesign(h:House,change:Partial<Design>):House{
  const design:Record<string,unknown>={...h.design,...change};
  for(const [k,v] of Object.entries(design))if(v===undefined)delete design[k];
  return {...h,design:design as Design};
}