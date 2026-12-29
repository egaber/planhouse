import { Component,lazy,Suspense,useCallback,useEffect,useRef,useState,type ReactNode } from 'react';
import { openAccounts,newPlanId } from '../accounts';
import { AccountError,type Accounts,type StoredPlan,type Vault } from '../accounts/types';
import { readHouse } from '../house/check';
import { floorArea } from '../house/rooms';
import type { Editor } from '../studio/Workspace';
import { AccountMenu } from './AccountMenu';
import { Dashboard } from './Dashboard';
import { guestVault } from './guest';
import { SignIn } from './SignIn';
import { Alert,Button,Mark } from './ui';

const Workspace=lazy(()=>import('../studio/Workspace')),Import=lazy(()=>import('./Import'));
const editors=['sheet','plan','costs','furniture','windows'] as const;
/** The address after the #, so that a reload or the Back button leads to the same place. */
type Place={page:'plans'|'new'|'sample'}|{page:'plan';id:string;editor:Editor};
function placeOf(hash:string):Place{
  const [,page,id,editor]=/^#\/(new|sample|plan)(?:\/([\w-]{1,80}))?(?:\/(\w+))?$/.exec(hash)??[];
  if(page==='plan'&&id)return {page,id,editor:editors.find(e=>e===editor)??null};
  return {page:page==='new'||page==='sample'?page:'plans'};
}
const addressOf=(p:Place)=>p.page==='plans'?'#/':p.page==='plan'?`#/plan/${p.id}${p.editor?`/${p.editor}`:''}`:`#/${p.page}`;
const reason=(e:unknown)=>e instanceof Error?e.message:String(e);

const Opening=({children='Opening…'}:{children?:ReactNode})=><div className="opening" role="status">{children}</div>;
function Trouble({title,children,act}:{title:string;children:ReactNode;act:{label:string;run:()=>void}[]}){
  return <div className="ph-page ph-stop"><div>
    <Mark/><h1 className="ph-title-small">{title}</h1><Alert>{children}</Alert>
    <div className="ph-row">{act.map((a,i)=><Button key={a.label} look={i?'plain':'primary'} onClick={a.run}>{a.label}</Button>)}</div>
  </div></div>;
}
/** The last resort: something broke that nobody thought of. The plans in the vault are not touched by it. */
class Guard extends Component<{children:ReactNode},{broken?:unknown}>{
  state:{broken?:unknown}={};
  static getDerivedStateFromError=(broken:unknown)=>({broken});
  componentDidCatch(e:unknown){console.error('The page stopped:',e);}
  render(){
    return this.state.broken===undefined?this.props.children:<Trouble title="This page stopped working" act={[{label:'Reload',run:()=>location.reload()},{label:'My plans',run:()=>{location.hash='#/';location.reload();}}]}>
      {reason(this.state.broken)} Your saved plans are safe.</Trouble>;
  }
}

function sampled(house:StoredPlan['house'],id:string):StoredPlan{
  const now=Date.now();
  return {id,name:'Sample house',address:'',created:now,updated:now,floors:house.floors.length,area:Math.round(house.floors.reduce((s,f)=>s+floorArea(f),0)),house,versions:[]};
}

export function App(){
  const [accounts,setAccounts]=useState<Accounts>(),[vault,setVault]=useState<Vault|null>(),[fault,setFault]=useState<unknown>();
  const [place,setPlace]=useState<Place>(()=>placeOf(location.hash)),[plan,setPlan]=useState<{plan:StoredPlan;vault:Vault}>(),[notes,setNotes]=useState<readonly string[]>([]),[problem,setProblem]=useState<unknown>();
  const go=useCallback((to:Place,replace=false)=>{
    history[replace?'replaceState':'pushState'](null,'',addressOf(to));setPlace(to);
  },[]);
  useEffect(()=>{
    const follow=()=>setPlace(placeOf(location.hash));
    window.addEventListener('hashchange',follow);window.addEventListener('popstate',follow);
    return ()=>{window.removeEventListener('hashchange',follow);window.removeEventListener('popstate',follow);};
  },[]);
  useEffect(()=>{
    let here=true;
    void (async()=>{
      try{const a=await openAccounts(),v=await a.restore();if(here){setAccounts(a);setVault(v);}}
      catch(e){console.error('The accounts did not open:',e);if(here)setFault(e);}
    })();
    return ()=>{here=false;};
  },[]);
  // The plan that the address names.
  const wanted=place.page==='plan'?place.id:place.page==='sample'?'sample':undefined,asked=useRef<string|undefined>(undefined);
  useEffect(()=>{
    asked.current=wanted;setProblem(undefined);
    if(!wanted||wanted!=='sample'&&!vault){setPlan(undefined);return;}
    if(plan?.plan.id===wanted)return;
    setPlan(undefined);
    void (async()=>{
      try{
        let next:{plan:StoredPlan;vault:Vault};
        if(wanted==='sample'){const {sampleHouse}=await import('./sample'),p=sampled(sampleHouse(),'sample');next={plan:p,vault:guestVault([p])};}
        else{const p=await vault!.open(wanted);next={plan:{...p,house:readHouse(p.house)},vault:vault!};}
        if(asked.current===wanted)setPlan(next);
      }catch(e){console.error('The plan did not open:',e);if(asked.current===wanted)setProblem(e);}
    })();
  },[wanted,vault]);
  const leave=useCallback(()=>{setPlan(undefined);setNotes([]);go({page:'plans'});},[go]);
  const signedOut=useCallback(()=>{setVault(null);setPlan(undefined);go({page:'plans'});},[go]);
  const save=useCallback(async(v:Vault,id:string)=>{
    const [{packed,fileName},p]=await Promise.all([import('./planFile'),v.open(id)]),link=document.createElement('a'),url=URL.createObjectURL(await packed(v,p));
    link.href=url;link.download=fileName(p.name);link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  },[]);

  if(fault)return <Trouble title="Planhouse could not start" act={[{label:'Try again',run:()=>location.reload()}]}>{reason(fault)}</Trouble>;
  if(!accounts||vault===undefined)return <Opening>Opening Planhouse…</Opening>;
  if(wanted&&problem)return <Trouble title="This plan could not be opened" act={[{label:'My plans',run:leave}]}>{problem instanceof AccountError&&problem.code==='missing'?'It is not in your account. It may have been deleted, or it belongs to somebody else.':reason(problem)}</Trouble>;
  if(wanted&&(vault||wanted==='sample')){
    if(!plan||plan.plan.id!==wanted)return <Opening>Opening the plan…</Opening>;
    const guest=wanted==='sample';
    return <Suspense fallback={<Opening>Opening the plan…</Opening>}>
      <Workspace key={wanted} vault={plan.vault} plan={plan.plan} notes={notes} onClose={leave} onExport={()=>save(plan.vault,wanted)} editor={place.page==='plan'?place.editor:null}
        onEditor={guest?undefined:editor=>go({page:'plan',id:wanted,editor},true)}
        account={guest?<Button look="primary" onClick={leave}>{vault?'My plans':'Use my own plans'}</Button>:<AccountMenu accounts={accounts} vault={vault!} onSignedOut={signedOut} onProfile={()=>{}}/>}/>
    </Suspense>;
  }
  if(!vault)return <SignIn accounts={accounts} onEnter={setVault} onSample={()=>go({page:'sample'})}/>;
  if(place.page==='new')return <Suspense fallback={<Opening/>}>
    <Import vault={vault} onCancel={leave} onDone={(id,seen)=>{setNotes(seen);go({page:'plan',id,editor:null},true);}} onEmpty={id=>go({page:'plan',id,editor:'plan'},true)}/>
  </Suspense>;
  return <Dashboard vault={vault} accounts={accounts} onOpen={id=>go({page:'plan',id,editor:null})} onNew={()=>go({page:'new'})} onSignedOut={signedOut} onExport={id=>save(vault,id)}
    onImport={async file=>{const {unpack}=await import('./planFile');await unpack(vault,file);}}
    onSample={async()=>{const {sampleHouse}=await import('./sample'),p=sampled(sampleHouse(),newPlanId());await vault.save(p);go({page:'plan',id:p.id,editor:null});}}/>;
}
export const start=()=><Guard><App/></Guard>;
