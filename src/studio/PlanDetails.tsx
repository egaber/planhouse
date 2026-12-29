import { useState } from 'react';
import { Download,FolderOpen,RotateCcw,Save,Trash2 } from 'lucide-react';
import type { StoredPlan } from '../accounts/types';
import type { PlanKeeper,PlanView } from './keeper';

const when=(at:number)=>new Date(at).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'});
/** Name, address, versions and backup of the plan that is open. */
export function PlanDetails({keeper,view,onExport,onList,onOpened}:{keeper:PlanKeeper;view:PlanView;onExport:(plan:StoredPlan)=>Promise<void>;onList:()=>void;onOpened:()=>void}){
  const {plan,house}=view,[name,setName]=useState(plan.name),[address,setAddress]=useState(house.site.address),[version,setVersion]=useState(''),[busy,setBusy]=useState(false),[note,setNote]=useState('');
  const versions=[...plan.versions].sort((a,b)=>b.at-a.at),own=versions.filter(v=>!v.auto),kept=versions.filter(v=>v.auto);
  function row(v:typeof versions[number]){
    return <li key={v.id}>
      <span><strong dir="auto">{v.name}</strong><small>{when(v.at)} · {v.house.floors.length===1?'one floor':`${v.house.floors.length} floors`}</small></span>
      <button onClick={()=>{keeper.openVersion(v.id);onOpened();}} aria-label={`Open ${v.name}`}><RotateCcw/>Open</button>
      <button className="iconButton" onClick={()=>keeper.deleteVersion(v.id)} aria-label={`Delete ${v.name}`} title="Delete this version"><Trash2/></button>
    </li>;
  }
  async function save(){
    setBusy(true);setNote('');
    try{await keeper.flush();await onExport(keeper.view.plan);setNote('The file is in your downloads. Import it from My plans, here or on another device.');}
    catch(e){setNote(`The plan could not be exported: ${e instanceof Error?e.message:String(e)}`);}
    finally{setBusy(false);}
  }
  return <section className="library">
    <form onSubmit={e=>{e.preventDefault();(document.activeElement as HTMLElement|null)?.blur();}}>
      <label htmlFor="plan-name">Name</label>
      <input id="plan-name" dir="auto" autoComplete="off" maxLength={80} value={name} onChange={e=>setName(e.target.value)} onBlur={()=>{keeper.rename(name);setName(keeper.view.plan.name);}}/>
      <label htmlFor="plan-address">Address <small>optional</small></label>
      <input id="plan-address" dir="auto" autoComplete="off" maxLength={160} value={address} onChange={e=>setAddress(e.target.value)}
        onBlur={()=>{const a=address.trim();if(a!==house.site.address)keeper.change({...keeper.view.house,site:{...keeper.view.house.site,address:a}},'Address',{quiet:true});}}/>
    </form>
    <div className="localPlans">
      <h3>Versions</h3>
      <p>Save the design as it is now, try something else and come back to it whenever you like.</p>
      <form className="versionForm" onSubmit={e=>{e.preventDefault();keeper.saveVersion(version);setVersion('');}}>
        <input dir="auto" autoComplete="off" maxLength={80} aria-label="Name of the version" placeholder="For example: kitchen by the window" value={version} onChange={e=>setVersion(e.target.value)}/>
        <button className="primary"><Save/>Save version</button>
      </form>
      {own.length>0&&<ul className="versionList">{own.map(row)}</ul>}
      {kept.length>0&&<details><summary>Kept automatically · {kept.length}</summary><ul className="versionList">{kept.map(row)}</ul></details>}
    </div>
    <div className="portablePlans">
      <h3>Backup</h3>
      <p>One file with the whole house, its versions, drawings and photographs. Keep a copy before you clear the data of this browser.</p>
      <div className="planFileActions">
        <button onClick={()=>void save()} disabled={busy}><Download/>{busy?'Exporting…':'Export plan'}</button>
        <button onClick={onList}><FolderOpen/>My plans</button>
      </div>
      {note&&<p className="planSaved" role="status">{note}</p>}
    </div>
  </section>;
}
