import { Copy,Download,EllipsisVertical,LockKeyhole,PencilLine,Plus,Search,Trash2,Upload,FileInput ,Footprints} from 'lucide-react';
import { useCallback,useEffect,useRef,useState,type DragEvent,type FormEvent } from 'react';
import { copyPlan } from '../accounts/plans';
import { AccountError,type Accounts,type PlanInfo,type Profile,type Vault } from '../accounts/types';
import { AccountMenu } from './AccountMenu';
import { HouseStill } from './HouseDrawing';
import { Alert,Button,Dialog,Field,Mark,Menu,MenuItem,faultFrom,useToast,useWork } from './ui';

const day=864e5,ago=new Intl.RelativeTimeFormat('en',{numeric:'auto'});
function since(then:number,now=Date.now()){
  const minutes=Math.round((then-now)/6e4);
  if(minutes>-1)return 'just now';
  if(minutes>-60)return ago.format(minutes,'minute');
  if(now-then<day&&new Date(then).getDate()===new Date(now).getDate())return ago.format(Math.round(minutes/60),'hour');
  const days=Math.round((new Date(then).setHours(0,0,0,0)-new Date(now).setHours(0,0,0,0))/day);
  return days>-7?ago.format(days,'day'):`on ${new Date(then).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`;
}
const facts=({floors,area}:PlanInfo)=>[floors>0&&`${floors} ${floors===1?'floor':'floors'}`,area>0&&`${Math.round(area)} m²`].filter(Boolean).join('  ·  ');
/** "Villa copy", or "Villa copy 2" if there is one already. */
function copyName(name:string,plans:readonly PlanInfo[]){
  const base=`${name.replace(/ copy( \d+)?$/,'')} copy`,taken=new Set(plans.map(p=>p.name));
  let n=1;
  while(taken.has(n>1?`${base} ${n}`:base))n++;
  return n>1?`${base} ${n}`:base;
}

function Cover({vault,plan}:{vault:Vault;plan:PlanInfo}){
  const {id,cover}=plan,[url,setUrl]=useState('');
  useEffect(()=>{
    if(!cover)return;
    let made='',gone=false;
    vault.getFile(id,cover).then(data=>{if(!gone)setUrl(made=URL.createObjectURL(data));},()=>{/* The drawing stands in for it. */});
    return ()=>{gone=true;setUrl('');URL.revokeObjectURL(made);};
  },[vault,id,cover]);
  return <div className="ph-cover">{url?<img src={url} alt="" draggable={false} onError={()=>setUrl('')}/>:<HouseStill what="plan"/>}</div>;
}
interface CardProps {vault:Vault;plan:PlanInfo;working:boolean;onOpen:()=>void;onRename:()=>void;onCopy:()=>void;onExport:()=>void;onDelete:()=>void}
function Card({vault,plan,working,onOpen,onRename,onCopy,onExport,onDelete}:CardProps){
  return <li className="ph-card" aria-busy={working||undefined}>
    <Cover vault={vault} plan={plan}/>
    <div className="ph-card-text">
      <h2><button type="button" onClick={onOpen}>{plan.name||'Untitled plan'}</button></h2>
      {plan.address&&<p>{plan.address}</p>}
    </div>
    <p className="ph-facts"><span>{facts(plan)}</span><time dateTime={new Date(plan.updated).toISOString()} title={new Date(plan.updated).toLocaleString()}>Changed {since(plan.updated)}</time></p>
    <Menu label={`More for ${plan.name||'this plan'}`} face={<EllipsisVertical/>}>
      <MenuItem icon={<PencilLine/>} onPick={onRename}>Rename</MenuItem>
      <MenuItem icon={<Copy/>} onPick={onCopy}>Duplicate</MenuItem>
      <MenuItem icon={<Download/>} onPick={onExport}>Export</MenuItem>
      <hr/>
      <MenuItem icon={<Trash2/>} danger onPick={onDelete}>Delete</MenuItem>
    </Menu>
  </li>;
}

function Rename({vault,plan,onClose,onDone}:{vault:Vault;plan:PlanInfo;onClose:()=>void;onDone:()=>void}){
  const {busy,fault,run}=useWork(),[name,setName]=useState(plan.name);
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    if(name.trim())void run(async()=>{await vault.save({...await vault.open(plan.id),name:name.trim(),updated:Date.now()});onDone();});
  };
  return <Dialog title="Rename plan" busy={busy} onClose={onClose}><form className="ph-form" onSubmit={submit}>
    <Field label="Name" maxLength={120} autoComplete="off" value={name} onChange={e=>setName(e.target.value)} onFocus={e=>e.target.select()}/>
    {fault&&<Alert>{fault.text}</Alert>}
    <div className="ph-ends"><Button onClick={onClose}>Cancel</Button><Button look="primary" type="submit" busy={busy} disabled={!name.trim()}>Save</Button></div>
  </form></Dialog>;
}
function Delete({vault,plan,onClose,onDone}:{vault:Vault;plan:PlanInfo;onClose:()=>void;onDone:()=>void}){
  const {busy,fault,run}=useWork();
  return <Dialog title={`Delete ${plan.name?`“${plan.name}”`:'this plan'}?`} busy={busy} onClose={onClose}>
    <p>Its drawings, pictures and saved versions go with it. This cannot be undone.</p>
    {fault&&<Alert>{fault.text}</Alert>}
    <div className="ph-ends"><Button data-first onClick={onClose}>Keep it</Button><Button look="danger" busy={busy} onClick={()=>void run(async()=>{await vault.remove(plan.id);onDone();})}>Delete plan</Button></div>
  </Dialog>;
}

const steps=[
  ['upload','Upload','Pictures, scans or a PDF of your floor plans, one floor or all of them.'],
  ['check','Check','See what was read as walls, windows, doors and stairs, and put right what is not.'],
  ['model','Walk through','Your house in 3D: furnish it, change it and see what it costs.'],
] as const;
function Welcome({onNew,onImport,onSample}:{onNew:()=>void;onImport:()=>void;onSample?:()=>void}){
  return <section className="ph-welcome" aria-labelledby="ph-welcome-title">
    <h1 id="ph-welcome-title">From drawing to house</h1>
    <p className="ph-lead">Three steps, and you stand in your living room.</p>
    <ol>{steps.map(([what,name,text],i)=><li key={what}><div className="ph-step"><HouseStill what={what}/></div><h2><span>{i+1}</span>{name}</h2><p>{text}</p></li>)}</ol>
    <div className="ph-starts"><Button look="primary" icon={<Plus/>} onClick={onNew}>New plan</Button>{onSample&&<Button look="quiet" icon={<Footprints/>} onClick={onSample}>Try a sample house</Button>}<Button look="quiet" icon={<FileInput/>} onClick={onImport}>Import a plan</Button></div>
  </section>;
}

interface Props {vault:Vault;accounts:Accounts;onOpen:(id:string)=>void;onNew:()=>void;onSignedOut:()=>void;onExport:(id:string)=>Promise<void>;onImport:(file:File)=>Promise<void>;onProfile?:(profile:Profile)=>void;/** Puts a furnished house into the vault and opens it. */onSample?:()=>Promise<void>}
export function Dashboard({vault,accounts,onOpen,onNew,onSignedOut,onExport,onImport,onProfile,onSample}:Props){
  const [plans,setPlans]=useState<PlanInfo[]|null>(null),[trouble,setTrouble]=useState(''),[task,setTask]=useState<{what:'rename'|'delete';plan:PlanInfo}|null>(null);
  const [working,setWorking]=useState(''),[find,setFind]=useState(''),[over,setOver]=useState(false),{toast,say,complain}=useToast();
  const picker=useRef<HTMLInputElement>(null),turn=useRef(0),left=useRef(onSignedOut);
  left.current=onSignedOut;
  const load=useCallback(async()=>{
    const mine=++turn.current;
    try{
      const list=await vault.list();
      if(mine===turn.current){setPlans(list);setTrouble('');}
    }catch(e){
      if(mine!==turn.current)return;
      // Signed out in another tab.
      if(e instanceof AccountError&&e.code==='unknown')left.current();
      else setTrouble(faultFrom(e).text);
    }
  },[vault]);
  useEffect(()=>{
    void load();
    const stop=vault.watch(load);
    return ()=>{turn.current++;stop();};
  },[vault,load]);

  const work=async(what:string,job:()=>Promise<unknown>,done?:string)=>{
    if(working)return;
    setWorking(what);
    try{await job();if(done)say(done);await load();}catch(e){complain(e);}
    setWorking('');
  };
  const take=(file?:File)=>{
    if(!file)return;
    if(/^image\/|\/pdf$/.test(file.type))complain(new Error('That is a drawing, not an exported plan. Choose “New plan” to upload drawings.'));
    else void work('import',()=>onImport(file),'The plan is imported.');
  };
  const drag=(e:DragEvent)=>{
    if(!e.dataTransfer.types.includes('Files'))return;
    e.preventDefault();
    if(e.type==='drop'){setOver(false);take(e.dataTransfer.files[0]);}
    else if(e.type==='dragleave'){if(!e.currentTarget.contains(e.relatedTarget as Node|null))setOver(false);}
    else setOver(true);
  };
  const words=find.toLowerCase().split(/\s+/).filter(Boolean),shown=plans?.filter(p=>words.every(w=>`${p.name} ${p.address}`.toLowerCase().includes(w)));
  const many=(plans?.length??0)>8,pick=()=>picker.current?.click();

  return <div className="ph-page ph-home" onDragEnter={drag} onDragOver={drag} onDragLeave={drag} onDrop={drag}>
    <header className="ph-top">
      <div className="ph-brand"><Mark/><span>Planhouse</span></div>
      <AccountMenu accounts={accounts} vault={vault} onSignedOut={onSignedOut} onProfile={p=>onProfile?.(p)}/>
    </header>
    <main>
      {plans?.length===0&&!trouble?<Welcome onNew={onNew} onImport={pick} onSample={onSample&&(()=>void work('sample',onSample))}/>:<>
        <div className="ph-heading">
          <h1>My plans{!!plans?.length&&<span>{plans.length}</span>}</h1>
          {many&&<label className="ph-search"><Search/><input type="search" placeholder="Name or address" aria-label="Search my plans" value={find} onChange={e=>setFind(e.target.value)}/></label>}
          <Button icon={<Upload/>} busy={working==='import'} onClick={pick}>Import</Button>
        </div>
        {trouble&&<div className="ph-trouble"><Alert>{trouble}</Alert><Button onClick={()=>void load()}>Try again</Button></div>}
        {(plans||!trouble)&&<ul className="ph-grid">
          <li className="ph-new"><button type="button" onClick={onNew}><span><Plus/></span><strong>New plan</strong>Upload pictures or a PDF of your floor plans</button></li>
          {!shown?[0,1,2].map(i=><li key={i} className="ph-card ph-waiting" aria-hidden="true"><div className="ph-cover"/><div className="ph-card-text"><h2/><p/></div></li>)
            :shown.map(plan=><Card key={plan.id} vault={vault} plan={plan} working={working===plan.id} onOpen={()=>onOpen(plan.id)}
              onRename={()=>setTask({what:'rename',plan})} onDelete={()=>setTask({what:'delete',plan})}
              onCopy={()=>void work(plan.id,()=>copyPlan(vault,plan.id,copyName(plan.name,plans??[])),'The plan is duplicated.')}
              onExport={()=>void work(plan.id,()=>onExport(plan.id))}/>)}
        </ul>}
        {!!words.length&&!shown?.length&&<p className="ph-none">No plan matches “{find.trim()}”.</p>}
      </>}
    </main>
    <footer className="ph-foot"><LockKeyhole/>{accounts.kind==='device'
      ?<p>Encrypted with your password and kept in this browser only. Clearing the data of this site deletes them, so export the plans you want to keep or open on another device.</p>
      :<p>Other people cannot open your plans.</p>}</footer>
    <input ref={picker} type="file" hidden onChange={e=>{take(e.target.files?.[0]);e.target.value='';}}/>
    {over&&<div className="ph-drop"><p><FileInput/>Drop the exported plan here</p></div>}
    {task?.what==='rename'&&<Rename vault={vault} plan={task.plan} onClose={()=>setTask(null)} onDone={()=>{setTask(null);void load();}}/>}
    {task?.what==='delete'&&<Delete vault={vault} plan={task.plan} onClose={()=>setTask(null)} onDone={()=>{setTask(null);say('The plan is deleted.');void load();}}/>}
    {toast}
  </div>;
}
