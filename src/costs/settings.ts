import { assumptions,defaultFactors,factorKeys,type FactorKey,type Factors } from './assumptions';
import type { Section } from './lines';
import { priceKeys,prices,type PriceKey } from './prices';
import { nextStart,type TaskEdit } from './schedule';
import { grades,specIds,type Grade,type Grades,type SpecId } from './specs';
import { isStage,type StageId } from './stages';

/** A line of the bill as the owner wants it: another quantity or unit price, or left out. */
export interface LineEdit {qty?:number;price?:number;on?:boolean}
/** A line the owner added. */
export interface Custom {id:string;section:Section;title:string;unit:string;qty:number;price:number;stage:StageId}
/** What the owner changed in Costs. Everything left out follows the calculation. */
export interface CostSettings {
  /** Specification level of each subject. */
  grades?:Readonly<Partial<Record<SpecId,Grade>>>;
  prices?:Readonly<Partial<Record<PriceKey,number>>>;
  factors?:Readonly<Partial<Factors>>;
  /** By the key of the line. */
  lines?:Readonly<Record<string,LineEdit>>;
  custom?:readonly Custom[];
  /** First day of the design, such as 2027-01-03. */
  start?:string;
  /** Working days in a week. */
  week?:5|6;
  tasks?:Readonly<Partial<Record<StageId,TaskEdit>>>;
}

export const gradeOf=(c:CostSettings,id:SpecId):Grade=>c.grades?.[id]??'regular';
export const gradesOf=(c:CostSettings)=>Object.fromEntries(specIds.map(id=>[id,gradeOf(c,id)])) as Grades;
export const sameGrade=(grade:Grade):CostSettings['grades']=>grade==='regular'?undefined:Object.fromEntries(specIds.map(id=>[id,grade])) as Grades;
export const factorsOf=(c:CostSettings):Factors=>({...defaultFactors,...c.factors});
export const priceOf=(c:CostSettings,key:PriceKey)=>c.prices?.[key]??prices[key].value;
export const startOf=(c:CostSettings)=>c.start??nextStart();
/** Without empty parts, so that an estimate nobody touched adds nothing to the document. */
export function tidy(c:CostSettings):CostSettings|undefined{
  const kept=Object.entries(c).filter(([,v])=>v!==undefined&&(typeof v!=='object'||Object.keys(v).length));
  return kept.length?Object.fromEntries(kept):undefined;
}

// ---------- Settings from a file ----------
const plain=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
const amount=(v:unknown,max=1e8):v is number=>typeof v==='number'&&Number.isFinite(v)&&v>=0&&v<=max;
const text=(v:unknown,max:number)=>typeof v==='string'?v.slice(0,max):'';
export const factorRange=(key:FactorKey)=>{const {low,high}=assumptions[key];return {min:Math.min(0,low),max:Math.max(high*3,1)};};
/** Keep every valid value and ignore the rest, so that a file from another version still opens. Nothing at all if there is none. */
export function readCostSettings(value:unknown):CostSettings|undefined{
  if(!plain(value))return;
  const from=(v:unknown):Record<string,unknown>=>plain(v)?v:{},own=(v:unknown,key:string)=>{const o=from(v);return Object.hasOwn(o,key)?o[key]:undefined;};
  const levels:Partial<Record<SpecId,Grade>>={},money:Partial<Record<PriceKey,number>>={},factors:Partial<Factors>={};
  const lines:Record<string,LineEdit>={},custom:Custom[]=[],tasks:Partial<Record<StageId,TaskEdit>>={};
  for(const id of specIds){const v=own(value.grades,id);if((grades as readonly unknown[]).includes(v))levels[id]=v as Grade;}
  for(const key of priceKeys){const v=own(value.prices,key);if(amount(v))money[key]=v;}
  for(const key of factorKeys){
    const v=own(value.factors,key),{min,max}=factorRange(key);
    if(typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max)factors[key]=v;
  }
  for(const [key,edit] of Object.entries(from(value.lines)).slice(0,1000)){
    if(!/^[\w-]{1,40}$/.test(key)||key==='__proto__'||!plain(edit))continue;
    const e:LineEdit={...(amount(edit.qty)?{qty:edit.qty}:{}),...(amount(edit.price)?{price:edit.price}:{}),...(typeof edit.on==='boolean'?{on:edit.on}:{})};
    if(Object.keys(e).length)lines[key]=e;
  }
  const whole=(v:unknown,max:number):v is number=>amount(v,max)&&Number.isInteger(v)&&v>=1;
  for(const [id,edit] of Object.entries(from(value.tasks)).slice(0,200)){
    if(!isStage(id)||!plain(edit))continue;
    const e:TaskEdit={...(whole(edit.crew,60)?{crew:edit.crew}:{}),...(whole(edit.days,600)?{days:edit.days}:{})};
    if(Object.keys(e).length)tasks[id]=e;
  }
  if(Array.isArray(value.custom))for(const row of value.custom.slice(0,200)){
    if(!plain(row)||typeof row.id!=='string'||!/^c\d{1,6}$/.test(row.id)||custom.some(r=>r.id===row.id)||!amount(row.qty)||!amount(row.price))continue;
    custom.push({id:row.id,section:row.section==='shell'||row.section==='soft'?row.section:'finish',title:text(row.title,120),unit:text(row.unit,20),
      qty:row.qty,price:row.price,stage:typeof row.stage==='string'&&isStage(row.stage)?row.stage:'tests'});
  }
  const {start,week}=value;
  return tidy({grades:levels,prices:money,factors,lines,custom,tasks,week:week===5||week===6?week:undefined,
    start:typeof start==='string'&&/^20\d\d-\d\d-\d\d$/.test(start)&&!Number.isNaN(Date.parse(start))?start:undefined});
}
