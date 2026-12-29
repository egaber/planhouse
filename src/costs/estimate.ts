import type { House } from '../house/model';
import { sum } from './areas';
import { featureOf,type Factors,type FactorKey,type Feature } from './assumptions';
import { bill,projectOf,type Project } from './bill';
import { chapters,type Line,type Mix,type Section,type Time } from './lines';
import { prices,type PriceKey } from './prices';
import { monthOf,monthsBetween,schedule,spanDates,taskOf,type Tasks } from './schedule';
import { factorsOf,gradesOf,priceOf,startOf,type CostSettings } from './settings';
import { grades as gradeList,specIds,type Grade,type SpecId } from './specs';
import { spans,stagesOf,type SpanId,type StageId,type WorkId } from './stages';

export const buckets={material:'חומרים',labour:'עבודה',plant:'ציוד וכלים',haul:'הובלות',service:'תכנון, פיקוח ואגרות'} as const;
export type Bucket=keyof typeof buckets;
export type Kinds=Record<Bucket,number>;
const none=():Kinds=>({material:0,labour:0,plant:0,haul:0,service:0});
export interface Piece {key:PriceKey;n:number;price:number;cost:number}
export interface Row extends Omit<Line,'parts'> {on:boolean;count:number;measured:number;unitPrice:number;cost:number;pieces:Piece[];kinds:Kinds;effort:number;taxed:number;custom?:true}

function priced(line:Line,c:CostSettings,dayCost:number):Row{
  const {parts,...rest}=line,edit=c.lines?.[line.key]??{},on=edit.on??!line.optional,count=edit.qty??line.qty,scale=count/line.qty;
  const pieces=parts.map(({key,n})=>{const k=n*scale,price=priceOf(c,key);return {key,n:k,price,cost:k*price};}).filter(p=>p.n);
  // A quantity of zero still shows what one unit costs.
  const plainCost=sum(pieces,p=>p.cost),normal=count?plainCost/count:sum(parts,p=>p.n*priceOf(c,p.key))/line.qty;
  const unitPrice=edit.price??normal,cost=on?count*unitPrice:0,ratio=plainCost?cost/plainCost:0,kinds=none();
  let effort=0,untaxed=0;
  for(const p of pieces){
    const {kind,labour}=prices[p.key],value=p.cost*ratio;
    kinds.labour+=value*labour;
    kinds[kind==='sub'||kind==='labour'?'material':kind==='fee'?'service':kind]+=value*(1-labour);
    if(kind==='fee')untaxed+=value;
    // Crew days follow the norms in the price book, not a negotiated rate.
    if(on)effort+=p.n*prices[p.key].value*labour/dayCost;
  }
  if(!plainCost)kinds.material+=cost;
  return {...rest,on,count,measured:line.qty,unitPrice,cost,pieces,kinds,effort,taxed:cost-untaxed};
}

export interface Month {id:string;cost:number;kinds:Kinds;workdays:number;crewDays:number;peak:number;tasks:{id:StageId;days:number}[];trades:Record<string,number>;total:number}
function monthly(rows:readonly Row[],tasks:Tasks,week:5|6){
  const months=new Map<string,Month>(),daily=new Map<number,number>(),end=taskOf(tasks,'movein').end;
  const month=(day:number)=>{
    const id=monthOf(day);
    if(!months.has(id))months.set(id,{id,cost:0,kinds:none(),workdays:0,crewDays:0,peak:0,tasks:[],trades:{},total:0});
    return months.get(id)!;
  };
  // Keep empty months between the first and last stage.
  for(let day=taskOf(tasks,'design').start;day<=end;day+=20)month(day);
  month(end);
  for(const [id,task] of tasks){
    const {crew}=task,full=sum(task.stage.crew,([,k])=>k);
    for(const day of task.dates){
      const m=month(day),seen=m.tasks.find(x=>x.id===id);
      if(seen)seen.days++;else m.tasks.push({id,days:1});
      if(task.stage.office)continue;
      m.crewDays+=crew*task.share;daily.set(day,(daily.get(day)??0)+crew);
      for(const [trade,k] of task.stage.crew)m.trades[trade]=(m.trades[trade]??0)+k*crew/full*task.share;
    }
  }
  for(const [day,crew] of daily){const m=month(day);m.workdays++;m.peak=Math.max(m.peak,crew);}
  const dates=new Map<WorkId,number[]>();
  for(const r of rows)if(r.cost){
    let days=dates.get(r.stage);
    if(!days){days=r.stage in spans?spanDates(tasks,r.stage as SpanId,week):taskOf(tasks,r.stage as StageId).dates;dates.set(r.stage,days);}
    for(const day of days){
      const m=month(day);m.cost+=r.cost/days.length;
      for(const k of Object.keys(m.kinds) as Bucket[])m.kinds[k]+=r.kinds[k]/days.length;
    }
  }
  const list=[...months.values()].sort((a,b)=>a.id<b.id?-1:1);
  let running=0;
  for(const m of list){running+=m.cost;m.total=running;}
  return list;
}

export interface Totals {shell:number;shellProfit:number;finish:number;finishProfit:number;soft:number;insurance:number;contingency:number;net:number;vat:number;gross:number;kinds:Kinds;area:number}
function totals(rows:readonly Row[],f:Factors,area:number):Totals{
  const of=(s:Section)=>sum(rows.filter(r=>r.section===s),r=>r.cost),shell=of('shell'),finish=of('finish'),soft=of('soft');
  const shellProfit=shell*f.shellProfit/100,finishProfit=finish*f.finishProfit/100,works=shell+shellProfit+finish+finishProfit;
  const insurance=works*f.insurance/100,contingency=(works+soft+insurance)*f.contingency/100,net=works+soft+insurance+contingency;
  const kinds=none();
  for(const r of rows)for(const k of Object.keys(kinds) as Bucket[])kinds[k]+=r.kinds[k];
  const vat=(net-sum(rows,r=>r.cost-r.taxed))*f.vat/100;
  return {shell,shellProfit,finish,finishProfit,soft,insurance,contingency,net,vat,gross:net+vat,kinds,area};
}

const firstGuess:Time={shell:9,finish:12,all:21};
function custom(c:CostSettings):Row[]{
  return (c.custom??[]).map(r=>{
    const on=c.lines?.[r.id]?.on??true,cost=on?r.qty*r.price:0;
    return {key:r.id,no:'נוסף',section:r.section,chapter:'99',title:r.title,unit:r.unit,qty:r.qty,stage:r.stage,how:'שורה שהוספת',
      on,count:r.qty,measured:r.qty,unitPrice:r.price,cost,pieces:[],kinds:{...none(),material:cost},effort:0,taxed:cost,custom:true as const};
  });
}
function stagesFor({takeoff:{levels,gross},names}:Project,lines:readonly Line[]){
  return stagesOf({gross,lines,attached:levels.some(l=>l.runs.some(r=>r.party)),storeys:levels.map((l,i)=>({k:l.k,name:names[i],area:l.gross,slab:l.slab>0,safe:!!l.net.safe,
    overhang:l.overhang>0,terrace:!!l.net.terrace,wells:!!l.net.well})).filter(s=>s.area>0)});
}
export interface Estimate {project:Project;rows:Row[];totals:Totals;tasks:Tasks;months:Month[];mixes:Mix[];time:Time;effort:Partial<Record<WorkId,number>>;
  facts:{concrete:number;steel:number;trucks:number;soilTrips:number;dig:number;haul:number;pours:number}}
/** The whole estimate of a house with its owner's changes. A project that is at hand already saves measuring again. */
export function estimate(house:House,c:CostSettings={},project=projectOf(house,factorsOf(c))):Estimate{
  const {factors:f,takeoff,amounts}=project,levels=gradesOf(c),week=c.week??5,effort:Partial<Record<WorkId,number>>={};
  // The bill decides about the calendar. Rows that are paid by the month are filled in from it on the second pass.
  const draft=bill(project,levels,firstGuess).lines;
  for(const line of draft)effort[line.stage]=(effort[line.stage]??0)+priced(line,c,f.dayCost).effort;
  const tasks=schedule(stagesFor(project,draft),effort,startOf(c),week,c.tasks,f.slack),at=(id:StageId)=>taskOf(tasks,id);
  const time:Time={shell:monthsBetween(at('setup').start,at('shellDone').end),finish:monthsBetween(at('shellDone').end,at('clean').end),all:monthsBetween(at('setup').start,at('movein').end)};
  const b=bill(project,levels,time),rows=[...b.lines.map(line=>priced(line,c,f.dayCost)),...custom(c)];
  return {project,rows,totals:totals(rows,f,takeoff.gross),tasks,months:monthly(rows,tasks,week),mixes:b.mixes,time,effort,
    facts:{concrete:sum(b.mixes,m=>m.volume),steel:sum(b.mixes,m=>m.steel),trucks:b.trucks,soilTrips:b.soilTrips,dig:takeoff.gross?amounts.dig:0,haul:b.haul,pours:b.pours}};
}

/** Cost of each specification group at every level, with everything else unchanged. */
export function compareGrades({project,time}:Estimate,c:CostSettings){
  const now=gradesOf(c),cost=Object.fromEntries(specIds.map(id=>[id,{low:0,regular:0,high:0}])) as Record<SpecId,Record<Grade,number>>;
  for(const grade of gradeList)for(const id of specIds){
    const {lines}=bill(project,{...now,[id]:grade},time);
    // Compare measured quantities; a hand-typed price would hide the difference.
    cost[id][grade]=sum(lines.filter(l=>l.spec===id),l=>sum(l.parts,p=>p.n*priceOf(c,p.key)));
  }
  return cost;
}
/** Prices that this house can need, at any level of the specification. */
export function pricesFor({project,time}:Estimate):ReadonlySet<PriceKey>{
  return new Set(gradeList.flatMap(g=>bill(project,Object.fromEntries(specIds.map(id=>[id,g])) as Record<SpecId,Grade>,time).lines.flatMap(l=>l.parts.map(p=>p.key))));
}
/** Whether an assumption makes a difference for this house. */
export function matters({takeoff:t,amounts:a}:Project,key:FactorKey){
  const has:Record<Feature,boolean>={basement:a.raft.area>0,shoring:a.shoring>0,plinth:a.plinth.area>0,pool:!!t.grounds.pool,safe:a.storeys.some(s=>s.safe.volume>0),
    stairs:t.stairs.flights.length>0,blocks:a.storeys.some(s=>s.blockRun>0),wet:a.storeys.some(s=>s.tiles>0),closets:t.fittings.count('closet','entryCloset')>0},feature=featureOf[key];
  return !feature||has[feature];
}

const cell=(v:string|number)=>{
  const s=typeof v==='number'?String(Math.round(v*100)/100):v;
  // Spreadsheets run text that starts with these characters as a formula.
  return `"${(typeof v==='string'&&/^[=+\-@\t\r]/.test(s)?`'${s}`:s).replaceAll('"','""')}"`;
};
export function csv(e:Estimate,forTender:boolean){
  const head=['סעיף','פרק','תיאור','יחידה','כמות','מחיר יחידה','סה״כ','איך חושב'];
  const rows=e.rows.filter(r=>r.on&&(!forTender||r.section!=='soft')).map(r=>[r.no,chapters[r.chapter]??'שורות שהוספת',r.title,r.unit,r.count,...(forTender?['','']:[r.unitPrice,r.cost]),r.how]);
  const {totals:t}=e,foot=forTender?[]:([['תקורה ורווח קבלן שלד',t.shellProfit],['תקורה ורווח בגמרים',t.finishProfit],['ביטוח',t.insurance],['בלתי צפוי מראש',t.contingency],['סה״כ לפני מע״מ',t.net],['מע״מ',t.vat],['סה״כ כולל מע״מ',t.gross]] as const)
    .map(([name,v])=>['','',name,'','','',v,'']);
  return '\ufeff'+[head,...rows,...foot].map(r=>r.map(cell).join(',')).join('\r\n');
}
