import type { Reading,Stage } from './read';
import type { Answer,Ask,Underlay } from './worker';

export type { Reading,Stage } from './read';
export type { Underlay } from './worker';
export interface Progress {stage:'load'|Stage;share:number}
interface Job<T> {done:(v:T)=>void;fail:(e:Error)=>void;progress?:(p:Progress)=>void}

/** The plan reader, at work in a thread of its own. */
export class PlanReader {
  private worker:Worker;
  private reads=new Map<string,Job<Reading[]>>();
  private cuts=new Map<string,Job<Underlay>>();
  private broken?:Error;
  constructor(){
    this.worker=new Worker(new URL('./worker.ts',import.meta.url),{type:'module'});
    this.worker.onmessage=({data}:MessageEvent<Answer>)=>this.hear(data);
    this.worker.onerror=e=>{e.preventDefault();this.stop(new Error(e.message||'The plan reader stopped. Reload the page and try again.'));};
    this.ask({kind:'open',base:new URL('./',document.baseURI).href});
  }
  private ask(a:Ask,give:Transferable[]=[]){this.worker.postMessage(a,give);}
  private hear(a:Answer){
    if(a.kind==='loading'){for(const j of this.reads.values())j.progress?.({stage:'load',share:a.share});return;}
    if(a.kind==='ready')return;
    if(a.kind==='progress'){this.reads.get(a.id)?.progress?.(a);return;}
    if(a.kind==='done'){this.reads.get(a.id)?.done(a.readings);this.reads.delete(a.id);return;}
    if(a.kind==='cut'){const k=`${a.id}/${a.reading}/${a.plan}`;this.cuts.get(k)?.done(a.underlay);this.cuts.delete(k);return;}
    const error=new Error(a.message);
    if(!a.id){this.stop(error);return;}
    this.reads.get(a.id)?.fail(error);this.reads.delete(a.id);
    for(const [k,j] of this.cuts)if(k.startsWith(a.id+'/')){j.fail(error);this.cuts.delete(k);}
  }
  private stop(e:Error){
    this.broken=e;
    for(const j of [...this.reads.values(),...this.cuts.values()])j.fail(e);
    this.reads.clear();this.cuts.clear();
  }
  /** Read a new picture, or the same one again at a scale that a person has given. `paper`: pixels per metre of the sheet, if known. */
  read(id:string,picture:ImageBitmap|undefined,progress:(p:Progress)=>void,ppm?:number,paper?:number):Promise<Reading[]>{
    if(this.broken)return Promise.reject(this.broken);
    return new Promise((done,fail)=>{
      this.reads.set(id,{done,fail,progress});
      this.ask({kind:'read',id,picture,ppm,paper},picture?[picture]:[]);
    });
  }
  /** The drawing that belongs under a plan. */
  underlay(id:string,reading:number,plan:number):Promise<Underlay>{
    if(this.broken)return Promise.reject(this.broken);
    return new Promise((done,fail)=>{
      this.cuts.set(`${id}/${reading}/${plan}`,{done,fail});
      this.ask({kind:'cut',id,reading,plan});
    });
  }
  forget(id:string){this.ask({kind:'forget',id});}
  close(){this.worker.terminate();this.stop(new Error('Closed.'));}
}
