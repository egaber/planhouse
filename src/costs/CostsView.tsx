import { useEffect,useMemo,useRef,useState } from 'react';
import { ArrowLeft,FileDown,FileUp,Printer,TriangleAlert,Undo2 } from 'lucide-react';
import type { House } from '../house/model';
import { sum } from './areas';
import { BillView } from './BillView';
import { count,money,short,type Change } from './controls';
import { buckets,csv,estimate,type Bucket,type Estimate } from './estimate';
import { factorsOf,gradeOf,readCostSettings,sameGrade,tidy,type CostSettings } from './settings';
import { gradeNames,grades,specIds,type Grade } from './specs';
import { PricesView,SpecView } from './SpecView';
import { taskOf } from './schedule';
import type { StageId } from './stages';
import { dry,netOf,wet,type Missing } from './takeoff';
import { GanttView,WorkView,dateOf,monthName } from './WorkView';
import './costs.css';

const tabs={overview:'סקירה',shell:'שלד',finish:'גמרים וחצר',soft:'תכנון ואגרות',spec:'מפרט',work:'תוכנית עבודה',gantt:'גאנט',prices:'מחירון והנחות'} as const;
type Tab=keyof typeof tabs;

const absent:Record<Missing,string>={entrance:'דלת כניסה',stairs:'מדרגות בין הקומות',fixtures:'כלים סניטריים',cabinets:'ארונות מטבח'};

function Bars({items}:{items:readonly (readonly [string,number])[]}){
  const all=sum(items,([,v])=>v)||1,top=Math.max(...items.map(([,v])=>v),1);
  return <ul className="bars">{items.map(([name,v])=><li key={name}><span>{name}</span><i style={{inlineSize:`${v/top*100}%`}}/><b>{money(v)}</b><small>{Math.round(v/all*100)}%</small></li>)}</ul>;
}
function Overview({e,c,change,totals,go}:{e:Estimate;c:CostSettings;change:Change;totals:Record<Grade,number>;go:(t:Tab)=>void}){
  const {totals:t,facts,project:{takeoff:q,amounts}}=e,f=factorsOf(c),same=grades.find(g=>specIds.every(id=>gradeOf(c,id)===g)),end=(id:StageId)=>dateOf(taskOf(e.tasks,id).end);
  const sums=[['שלד, כולל רווח קבלן',t.shell+t.shellProfit],['גמרים, חצר ואכלוס',t.finish+t.finishProfit],['תכנון, אגרות וניהול',t.soft],
    [`ביטוח ובלתי צפוי מראש (${count(f.contingency)}%)`,t.insurance+t.contingency],[`מע״מ (${count(f.vat)}%)`,t.vat]] as const;
  const glass=sum(q.levels,l=>sum(l.gaps.filter(g=>g.out&&g.kind!=='entrance'&&g.kind!=='passage'),g=>g.w*g.h)),floors=sum(q.levels.slice(q.ground),l=>netOf(l,u=>dry(u)||wet(u)));
  const shelter=e.rows.find(r=>r.key==='safeRoom'),dearest=e.months.reduce((a,b)=>b.cost>a.cost?b:a),{missing}=q;
  return <div className="page overview">
    <div className="headline"><p>עלות משוערת כולל מע״מ</p><strong>{money(t.gross)}</strong>
      <p>{money(t.net)} לפני מע״מ · {money(t.net/(t.area||1))} למ״ר על {count(t.area)} מ״ר בנוי</p></div>
    <div className="wholeHouse">{grades.map(g=><button key={g} aria-pressed={same===g} onClick={()=>change(old=>({...old,grades:sameGrade(g)}))}><b>מפרט {gradeNames[g]}</b><span>{short(totals[g])}</span></button>)}
      <button className="link" onClick={()=>go('spec')}>מה ההבדל בין המפרטים</button></div>
    <div className="columns">
      <section><h2>על מה הולך הכסף</h2><Bars items={sums}/></section>
      <section><h2>עבודה, חומרים וציוד</h2><Bars items={(Object.keys(buckets) as Bucket[]).map(b=>[buckets[b],t.kinds[b]] as const)}/></section>
    </div>
    <section><h2>לוח הזמנים</h2><ol className="dates">
      <li><b>{dateOf(taskOf(e.tasks,'design').start)}</b>תחילת התכנון</li><li><b>{dateOf(taskOf(e.tasks,'setup').start)}</b>תחילת הבנייה</li><li><b>{end('shellDone')}</b>שלד גמור</li>
      <li><b>{end('form4')}</b>טופס 4</li><li><b>{end('movein')}</b>כניסה לבית</li></ol>
      <p>{count(e.time.all)} חודשי בנייה. החודש היקר ביותר הוא {monthName(dearest.id)}, {short(dearest.cost)}. <button className="link" onClick={()=>go('gantt')}>לגאנט המלא</button></p></section>
    <section><h2>כמויות עיקריות</h2><dl className="facts">
      <div><dt>חפירה</dt><dd>{count(facts.dig)} מ״ק</dd></div><div><dt>משאיות עפר</dt><dd>{facts.soilTrips}</dd></div>
      <div><dt>בטון</dt><dd>{count(facts.concrete)} מ״ק</dd></div><div><dt>ברזל</dt><dd>{count(facts.steel)} טון</dd></div>
      <div><dt>מערבלים</dt><dd>{facts.trucks}</dd></div><div><dt>קירות בלוקים ומחיצות</dt><dd>{count(sum(amounts.storeys,s=>s.block+s.partition))} מ״ר</dd></div>
      <div><dt>חלונות וויטרינות</dt><dd>{count(glass)} מ״ר</dd></div><div><dt>רצפות מעל הקרקע</dt><dd>{count(floors)} מ״ר</dd></div></dl></section>
    <section className="warnings"><h2><TriangleAlert/>לפני שמסתמכים על המספר</h2><ul>
      {missing.length>0&&<li><b>עוד לא מצוירים בתוכנית: {missing.map(m=>absent[m]).join(', ')}.</b> מה שלא מצויר, במלואו או בחלקו, לא נכלל במחיר.</li>}
      {shelter&&<li><b>לא מסומן ממ״ד בתוכנית.</b> בבית חדש נדרש בדרך כלל מרחב מוגן. לברר עם האדריכל. {shelter.on?'התוספת כלולה בחישוב.':<button className="link" onClick={()=>change(old=>({...old,lines:{...old.lines,safeRoom:{...old.lines?.safeRoom,on:true}}}))}>להוסיף את העלות</button>}</li>}
      <li><b>אין עדיין תוכניות קונסטרוקציה ודוח קרקע.</b> עוביים, ברזל{amounts.shoring?', דיפון':''} וביסוס הם הנחות מקובלות. הם יכולים לשנות את מחיר השלד.</li>
      <li><b>היטלי הפיתוח והיטל ההשבחה הם הערכה.</b> הסכום המחייב מופיע בדף ההיטלים של העירייה.</li>
      <li><b>המחירים הם מחירי שוק, לא הצעת מחיר.</b> אפשר לייצא כתב כמויות ללא מחירים ולשלוח אותו לקבלנים.</li></ul></section>
  </div>;
}

function save(name:string,type:string,content:string){
  const link=document.createElement('a');
  link.download=name;link.href=URL.createObjectURL(new Blob([content],{type}));
  window.setTimeout(()=>URL.revokeObjectURL(link.href),10000);
  link.click();
}
const untouched:CostSettings={},backup='planhouse-costs';
/** Construction costs of a house over the whole window. The owner's changes go back into the document through `onChange`. */
export default function CostsView({house,name,onChange,onClose}:{house:House;name:string;onChange:(costs:CostSettings|undefined)=>void;onClose:()=>void}){
  const c=house.costs??untouched,[past,setPast]=useState<(CostSettings|undefined)[]>([]),[tab,setTab]=useState<Tab>('overview'),[note,setNote]=useState('');
  const root=useRef<HTMLElement>(null),body=useRef<HTMLDivElement>(null),file=useRef<HTMLInputElement>(null),menu=useRef<HTMLDetailsElement>(null);
  const change:Change=next=>{
    const costs=tidy(typeof next==='function'?next(c):next);
    // Choosing what is chosen already leaves nothing to undo.
    if(JSON.stringify(costs)===JSON.stringify(house.costs))return;
    setPast(p=>[...p.slice(-60),house.costs]);onChange(costs);
  };
  const undo=()=>{if(past.length){onChange(past[past.length-1]);setPast(past.slice(0,-1));}};
  const e=useMemo(()=>estimate(house,c),[house,c]);
  const totals=useMemo(()=>Object.fromEntries(grades.map(g=>[g,estimate(house,{...c,grades:sameGrade(g)},e.project).totals.gross])) as Record<Grade,number>,[house,c,e]);
  useEffect(()=>{root.current?.focus({preventScroll:true});},[]);
  useEffect(()=>{root.current?.querySelector('nav [aria-current]')?.scrollIntoView({block:'nearest',inline:'center'});},[tab]);
  function go(next:Tab){setTab(next);body.current?.scrollTo({top:0});}
  function download(run:()=>void){run();if(menu.current)menu.current.open=false;}
  async function load(picked:File){
    const text=await picked.text();
    let data:unknown;
    try{data=JSON.parse(text);}catch(x){if(!(x instanceof SyntaxError))throw x;}
    const next=readCostSettings(data);
    // The backup of an estimate without changes is valid too.
    if(next||(data as {format?:unknown}|undefined)?.format===backup){change(next??{});setNote(`נטען ${picked.name}`);}
    else setNote('הקובץ אינו אומדן שנשמר מכאן.');
  }
  return <section className="costs" ref={root} role="dialog" aria-modal="true" tabIndex={-1} dir="rtl" lang="he" aria-label="עלויות בנייה" onKeyDown={x=>{
    if(x.defaultPrevented)return;
    const typing=x.target instanceof HTMLInputElement;
    if(x.key==='Escape'){x.preventDefault();if(menu.current?.open)menu.current.open=false;else onClose();}
    else if((x.ctrlKey||x.metaKey)&&x.code==='KeyZ'&&!typing){x.preventDefault();undo();}
  }}>
    <header>
      <div className="costsTitle"><h1>עלויות בנייה</h1><span>{name}</span></div>
      <output aria-live="polite"><b>{money(e.totals.gross)}</b>כולל מע״מ</output>
      <div className="costsActions">
        <button className="iconButton" disabled={!past.length} aria-label="ביטול השינוי האחרון" title="ביטול השינוי האחרון (Ctrl+Z)" onClick={undo}><Undo2/></button>
        <details ref={menu} className="files"><summary className="iconButton" aria-label="קבצים והדפסה" title="קבצים והדפסה"><FileDown/></summary><div>
          <button onClick={()=>download(()=>save('עלויות-בנייה.csv','text/csv',csv(e,false)))}>כתב כמויות עם מחירים (Excel)</button>
          <button onClick={()=>download(()=>save('כתב-כמויות-למכרז.csv','text/csv',csv(e,true)))}>כתב כמויות לקבלנים, ללא מחירים</button>
          <button onClick={()=>download(()=>save(`אומדן-${name.replace(/[\\/:*?"<>|\s]+/g,'-')||'בית'}.json`,'application/json',JSON.stringify({format:backup,plan:name,...c})))}>גיבוי של כל השינויים</button>
          <button onClick={()=>download(()=>file.current?.click())}><FileUp/>טעינת גיבוי</button>
          <button onClick={()=>download(()=>window.print())}><Printer/>הדפסת המסך הזה</button>
          <button className="danger" disabled={!house.costs} onClick={()=>download(()=>{change({});setNote('כל השינויים אופסו. אפשר לבטל את האיפוס.');})}>איפוס כל השינויים</button>
        </div></details>
        <input ref={file} type="file" accept=".json,application/json" hidden aria-label="קובץ גיבוי" onChange={x=>{const picked=x.target.files?.[0];x.target.value='';if(picked)void load(picked);}}/>
        <button className="planButton" onClick={onClose}>חזרה לבית<ArrowLeft/></button>
      </div>
      <nav aria-label="חלקי האומדן">{(Object.keys(tabs) as Tab[]).map(id=><button key={id} aria-current={tab===id?'page':undefined} onClick={()=>go(id)}>{tabs[id]}</button>)}</nav>
      {note&&<p className="costsNote" role="status">{note}</p>}
    </header>
    <div className="costsBody" ref={body}>
      {tab==='prices'?<PricesView e={e} c={c} change={change}/>:
        !e.project.takeoff.gross?<div className="page"><p className="lead">אין עדיין חדרים סגורים בתוכנית, ולכן אין מה לתמחר. אחרי שמציירים אותם בעורך התוכנית, הכמויות מחושבות מעצמן.</p></div>:
        tab==='overview'?<Overview e={e} c={c} change={change} totals={totals} go={go}/>:
        tab==='spec'?<SpecView e={e} c={c} change={change} totals={totals}/>:
        tab==='work'?<WorkView e={e} c={c} change={change}/>:tab==='gantt'?<GanttView e={e} c={c} change={change}/>:
        <BillView key={tab} section={tab} e={e} c={c} change={change} openSpec={()=>go('spec')}/>}
    </div>
  </section>;
}
