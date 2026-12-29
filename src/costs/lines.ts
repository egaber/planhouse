import type { Factors } from './assumptions';
import type { PriceKey } from './prices';
import type { SpecId,Use } from './specs';
import type { WorkId } from './stages';

export type Section='shell'|'finish'|'soft';
export interface Part {key:PriceKey;n:number}
export interface Line {
  key:string;no:string;section:Section;chapter:string;title:string;unit:string;qty:number;parts:Part[];stage:WorkId;how:string;
  optional?:true;spec?:SpecId;note?:string;/** Finish that was picked in the studio. */chosen?:string;
}
// Numbered like the inter-ministerial specification (the "blue book").
export const chapters:Record<string,string>={
  '00':'מוקדמות והתארגנות','01':'עבודות עפר','02':'בטון יצוק באתר וברזל','04':'עבודות בנייה','05':'איטום וניקוז','06':'נגרות ודלתות','07':'אינסטלציה וגז','08':'חשמל ותקשורת','09':'טיח וחזיתות',
  '10':'ריצוף וחיפוי','11':'צבע','12':'אלומיניום','15':'מיזוג וחימום','17':'מעלית','19':'מסגרות ומעקות','20':'גג עץ ורעפים','22':'גבס','23':'כלונסאות ודיפון','24':'ניקוי והריסה',
  '30':'מטבחים וארונות','34':'בטיחות אש','40':'פיתוח חצר','41':'גינון','44':'גדרות ושערים','57':'קווי מים וביוב','59':'ממ״ד','60':'בריכה','90':'אכלוס','95':'תכנון ויועצים','96':'אגרות וחיבורים','97':'ניהול, ביטוח ומסירה',
};
export interface Mix {key:string;title:string;volume:number;kg:number;steel:number;trips:number}
/** Months of building. */
export interface Time {shell:number;finish:number;all:number}
const formats=[0,1,2].map(d=>new Intl.NumberFormat('he-IL',{maximumFractionDigits:d}));
export const n=(v:number,digits:0|1|2=1)=>formats[digits].format(v);
export const whole=(v:number)=>Math.ceil(v-.02);

export type Options=Pick<Line,'optional'|'spec'|'note'|'chosen'>&{extra?:readonly Part[]};
/** Collects the lines of a bill and numbers them within their chapters. A line without a quantity is left out. */
export class Ledger {
  readonly lines:Line[]=[];
  readonly mixes:Mix[]=[];
  pours=0;
  section:Section='shell';
  chapter='00';
  private numbers=new Map<string,number>();
  private steel=new Map<WorkId,{title:string;tons:number}>();
  constructor(readonly f:Factors){}
  add(key:string,title:string,unit:string,qty:number,stage:WorkId,how:string,use:Use,{extra=[],...o}:Options={}){
    if(!(qty>.0001))return;
    const {section,chapter}=this,count=(this.numbers.get(chapter)??0)+10;
    this.numbers.set(chapter,count);
    this.lines.push({key,no:`${chapter}.${String(count).padStart(3,'0')}`,section,chapter,title:o.chosen?`${title} · ${o.chosen}`:title,unit,qty,stage,how,
      parts:[...use.filter(([,k])=>k).map(([p,k])=>({key:p,n:qty*k})),...extra.filter(p=>p.n)],...o});
  }
  /** Ready-mix arrives by the truck; every pour pays for bringing the pump. */
  cast(key:string,title:string,volume:number,stage:WorkId,how:string,pours:number,kg:number,group:string,forms:readonly Part[],{extra=[],...o}:Options={}){
    if(!(volume>.0001))return;
    const waste=1+this.f.concreteWaste/100,ready=volume*waste,trips=Math.max(1,Math.ceil(ready/this.f.mixer-.05));
    this.pours+=pours;
    this.add(key,title,'מ״ק',volume,stage,how,[['c30',waste],['pour',1]],{...o,extra:[...forms,{key:'mixer',n:trips},{key:'pump',n:pours},{key:'pumpMore',n:Math.max(0,ready-10*pours)},...extra]});
    this.mixes.push({key,title,volume,kg,steel:volume*kg/1000,trips});
    this.reinforce(stage,group,volume*kg/1000);
  }
  reinforce(stage:WorkId,title:string,tons:number){
    if(!tons)return;
    const old=this.steel.get(stage);
    this.steel.set(stage,{title:old?.title??title,tons:(old?.tons??0)+tons});
  }
  /** Reinforcement is bought, bent and tied by the stage. */
  bars(){
    const scrap=1+this.f.steelWaste/100;
    for(const [stage,{title,tons}] of this.steel)
      this.add(`steel-${stage}`,`ברזל זיון: ${title}`,'טון',tons,stage,'נפח הבטון × ק״ג למ״ק מההנחות',[['rebar',scrap],['bend',scrap],['wire',1],['tie',1]],
        {extra:[{key:'steelTrip',n:Math.max(1,Math.round(tons*scrap/this.f.steelTruck))}]});
  }
}
