import { rule,spans,type SpanId,type Stage,type StageId,type Stages,type WorkId } from './stages';

// ---------- Calendar ----------
export const dayOf=(iso:string)=>Math.round(Date.parse(iso+'T00:00:00Z')/864e5);
const isoDays=new Map<number,string>();
export function isoOf(day:number){
  let iso=isoDays.get(day);
  if(!iso){iso=new Date(day*864e5).toISOString().slice(0,10);isoDays.set(day,iso);}
  return iso;
}
export const monthOf=(day:number)=>isoOf(day).slice(0,7);
const hebrew=new Intl.DateTimeFormat('en-u-ca-hebrew',{day:'numeric',month:'long',timeZone:'UTC'}),holidays=new Map<number,boolean>();
function holiday(day:number){
  let off=holidays.get(day);
  if(off===undefined){
    const parts=hebrew.formatToParts(new Date(day*864e5)),get=(type:string)=>parts.find(p=>p.type===type)?.value??'';
    const d=Number(get('day')),m=get('month');
    off=m==='Tishri'&&(d<3||d===9||d===10||d>14&&d<23)||m==='Nisan'&&d>13&&d<22||m==='Iyar'&&d===5||m==='Sivan'&&d===6;
    holidays.set(day,off);
  }
  return off;
}
export function working(day:number,week:5|6){
  const weekday=(day+4)%7;
  return weekday<week&&!holiday(day);
}
/** Work begins on a Sunday: the next one, as long as the owner has not chosen a date. */
export function nextStart(today=Date.now()){
  const day=Math.floor(today/864e5);
  return isoOf(day+7-(day+4)%7);
}
// One winter working day in seven is lost to rain in open-air stages.
const rainy=(day:number)=>['12','01','02'].includes(monthOf(day).slice(5))&&day%7===2;

// `share` is the part of the stage in which its crew is on site; the rest is coordination and waiting.
export interface Task {id:StageId;stage:Stage;days:number;crew:number;effort:number;share:number;start:number;end:number;dates:number[];driver?:StageId;critical:boolean}
export interface TaskEdit {crew?:number;days?:number}
export const crewOf=(s:Stage)=>s.crew.reduce((n,[,k])=>n+k,0);
/** In the order of the work. */
export type Tasks=ReadonlyMap<StageId,Task>;
export const taskOf=(tasks:Tasks,id:StageId)=>tasks.get(id)??tasks.get('tests')!;
export function schedule(stages:Stages,effort:Partial<Record<WorkId,number>>,start:string,week:5|6,edits:Readonly<Partial<Record<StageId,TaskEdit>>>={},slack=0):Tasks{
  const tasks=new Map<StageId,Task>();
  const open=(day:number,s:Stage)=>working(day,week)&&!(s.outdoor&&rainy(day));
  for(const [id,s] of stages){
    const edit=edits[id]??{},crew=edit.crew??crewOf(s),work=effort[id]??0;
    // A larger crew shortens the work, but not below a third of the usual minimum.
    const least=s.fixed?s.min:Math.max(1,Math.ceil(s.min*Math.max(1/3,Math.min(1,crewOf(s)/crew))));
    const busy=s.fixed?s.min:Math.max(least,Math.ceil(work/crew-.05));
    const days=edit.days??(s.fixed?s.min:Math.round(busy*(1+slack/100)));
    let from=dayOf(start),driver:StageId|undefined;
    for(const r of s.after){
      const [,key,sign,lag]=rule.exec(r)!,before=tasks.get(key as StageId)!;
      let at=before.end+1+(sign==='+'?Number(lag):0);
      if(sign==='~')at=(before.dates[Math.min(Number(lag),before.dates.length-1)]??before.end)+1;
      if(at>from||at===from&&!driver){from=at;driver=key as StageId;}
    }
    const dates:number[]=[];
    for(let day=from;dates.length<days;day++)if(open(day,s))dates.push(day);
    tasks.set(id,{id,stage:s,days,crew,effort:work,share:Math.min(1,busy/days),start:dates[0],end:dates[dates.length-1],dates,driver,critical:false});
  }
  for(let id:StageId|undefined='movein';id;id=tasks.get(id)!.driver)tasks.get(id)!.critical=true;
  return tasks;
}
export function spanDates(tasks:Tasks,id:SpanId,week:5|6){
  const [,a,b]=spans[id],dates:number[]=[];
  for(let day=taskOf(tasks,a).start;day<=taskOf(tasks,b).end;day++)if(working(day,week))dates.push(day);
  return dates;
}
export const monthsBetween=(from:number,to:number)=>Math.round((to-from+1)/30.44*10)/10;
