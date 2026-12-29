import { HardDrive,KeyRound,LogOut,Cloud,LifeBuoy,Monitor,Moon,PencilLine,Sun,Trash2 } from 'lucide-react';
import { useState,type FormEvent } from 'react';
import { weakness } from '../accounts/check';
import type { Accounts,Profile,Vault } from '../accounts/types';
import { RecoveryCode } from './RecoveryCode';
import { useTheme } from './theme';
import { Alert,Button,Dialog,Field,Menu,MenuItem,PasswordField,useToast,useWork } from './ui';

const initials=({name,email}:Profile)=>{
  const words=(name||email).split(/[\s.@-]+/).filter(Boolean);
  return [words[0],words.length>1?words[words.length-1]:''].map(w=>[...w??''][0]??'').join('').toUpperCase();
};
const themes=[['light','Light',Sun],['dark','Dark',Moon],['system','System',Monitor]] as const;
type Task='name'|'password'|'code'|'delete';
interface Panel {accounts:Accounts;profile:Profile;onClose:()=>void;onDone:(what:string)=>void}

function Rename({accounts,profile,onClose,onDone,onProfile}:Panel&{onProfile:(p:Profile)=>void}){
  const {busy,fault,run}=useWork(),[name,setName]=useState(profile.name);
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    if(name.trim())void run(async()=>{onProfile(await accounts.rename(name));onDone('Your name is changed.');});
  };
  return <Dialog title="Your name" busy={busy} onClose={onClose}><form className="ph-form" onSubmit={submit}>
    <Field label="Name" autoComplete="name" maxLength={80} value={name} onChange={e=>setName(e.target.value)} onFocus={e=>e.target.select()}/>
    {fault&&<Alert>{fault.text}</Alert>}
    <div className="ph-ends"><Button onClick={onClose}>Cancel</Button><Button look="primary" type="submit" busy={busy} disabled={!name.trim()}>Save</Button></div>
  </form></Dialog>;
}
function NewPassword({accounts,profile,onClose,onDone}:Panel){
  const {busy,fault,setFault,run}=useWork(),[current,setCurrent]=useState(''),[next,setNext]=useState('');
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    const weak=weakness(next,profile.email);
    if(weak)setFault({code:'weak',text:weak});
    else void run(async()=>{await accounts.changePassword(current,next);onDone('Your password is changed.');});
  };
  const at=(code:string)=>fault?.code===code?fault.text:undefined;
  return <Dialog title="Change password" busy={busy} onClose={onClose}><form className="ph-form" onSubmit={submit}>
    <input type="text" autoComplete="username" value={profile.email} readOnly hidden/>
    <PasswordField label="Current password" autoComplete="current-password" data-first required value={current} error={at('password')} onChange={e=>setCurrent(e.target.value)}/>
    <PasswordField label="New password" autoComplete="new-password" required value={next} error={at('weak')} hint="At least 8 characters. A few unrelated words work well." onChange={e=>setNext(e.target.value)}/>
    {fault&&!at('password')&&!at('weak')&&<Alert>{fault.text}</Alert>}
    <div className="ph-ends"><Button onClick={onClose}>Cancel</Button><Button look="primary" type="submit" busy={busy}>Change password</Button></div>
  </form></Dialog>;
}
function NewCode({accounts,profile,onClose,onDone}:Panel){
  const {busy,fault,run}=useWork(),[password,setPassword]=useState(''),[code,setCode]=useState('');
  if(code)return <Dialog title="Save your new recovery code"><RecoveryCode code={code} email={profile.email} next="Done" onDone={()=>onDone('The old recovery code no longer works.')}/></Dialog>;
  return <Dialog title="New recovery code" busy={busy} onClose={onClose}>
    <form className="ph-form" onSubmit={e=>{e.preventDefault();void run(async()=>setCode(await accounts.renewRecovery!(password)));}}>
      <p>Make a new code if you have lost the old one, or if somebody else may have seen it. The old code stops working.</p>
      <input type="text" autoComplete="username" value={profile.email} readOnly hidden/>
      <PasswordField label="Password" autoComplete="current-password" data-first required value={password} error={fault?.code==='password'?fault.text:undefined} onChange={e=>setPassword(e.target.value)}/>
      {fault&&fault.code!=='password'&&<Alert>{fault.text}</Alert>}
      <div className="ph-ends"><Button onClick={onClose}>Cancel</Button><Button look="primary" type="submit" busy={busy}>Make a new code</Button></div>
    </form>
  </Dialog>;
}
function DeleteAccount({accounts,profile,onClose,onSignedOut}:Omit<Panel,'onDone'>&{onSignedOut:()=>void}){
  const {busy,fault,run}=useWork(),[password,setPassword]=useState(''),[word,setWord]=useState(''),sure=word.trim()==='DELETE'&&(profile.google||!!password);
  return <Dialog title="Delete account" busy={busy} onClose={onClose}>
    <form className="ph-form" onSubmit={e=>{e.preventDefault();if(sure)void run(async()=>{await accounts.close(password);onSignedOut();});}}>
      <p>This deletes your account and all its plans, drawings and saved versions {profile.kind==='device'?'from this browser':'from the server'}. Nobody can bring them back. Export the plans you want to keep first.</p>
      <input type="text" autoComplete="username" value={profile.email} readOnly hidden/>
      {profile.google?<p>Google asks you to confirm that it is you.</p>
        :<PasswordField label="Password" autoComplete="current-password" data-first required value={password} error={fault?.code==='password'?fault.text:undefined} onChange={e=>setPassword(e.target.value)}/>}
      <Field label="Type DELETE to confirm" data-first={profile.google} autoComplete="off" autoCapitalize="characters" spellCheck={false} value={word} onChange={e=>setWord(e.target.value)}/>
      {fault&&(profile.google||fault.code!=='password')&&<Alert>{fault.text}</Alert>}
      <div className="ph-ends"><Button onClick={onClose}>Cancel</Button><Button look="danger" type="submit" busy={busy} disabled={!sure}>Delete my account</Button></div>
    </form>
  </Dialog>;
}

export function AccountMenu({accounts,vault,onSignedOut,onProfile}:{accounts:Accounts;vault:Vault;onSignedOut:()=>void;onProfile:(profile:Profile)=>void}){
  const [profile,setProfile]=useState(vault.profile),[task,setTask]=useState<Task|null>(null),[theme,setTheme]=useTheme(),{toast,say,complain}=useToast();
  const panel={accounts,profile,onClose:()=>setTask(null),onDone:(what:string)=>{setTask(null);say(what);}};
  return <>
    <Menu label="Your account" className="ph-avatar" face={initials(profile)}>
      <div className="ph-who"><span className="ph-avatar" aria-hidden="true">{initials(profile)}</span><div><strong>{profile.name}</strong><span>{profile.email}</span></div></div>
      <p className="ph-where">{profile.kind==='device'?<><HardDrive/>Kept in this browser only</>:<><Cloud/>Kept in the cloud</>}</p>
      <hr/>
      <MenuItem icon={<PencilLine/>} onPick={()=>setTask('name')}>Change name</MenuItem>
      {!profile.google&&<MenuItem icon={<KeyRound/>} onPick={()=>setTask('password')}>Change password</MenuItem>}
      {accounts.renewRecovery&&<MenuItem icon={<LifeBuoy/>} onPick={()=>setTask('code')}>New recovery code</MenuItem>}
      <hr/>
      <div className="ph-themes" role="group" aria-label="Appearance">{themes.map(([t,name,Icon])=>
        <button key={t} type="button" role="menuitemradio" tabIndex={-1} aria-checked={theme===t} onClick={()=>setTheme(t)}><Icon/>{name}</button>)}</div>
      <hr/>
      <MenuItem icon={<LogOut/>} onPick={()=>{accounts.signOut().then(onSignedOut,complain);}}>Sign out</MenuItem>
      <MenuItem icon={<Trash2/>} danger onPick={()=>setTask('delete')}>Delete account</MenuItem>
    </Menu>
    {task==='name'&&<Rename {...panel} onProfile={p=>{setProfile(p);onProfile(p);}}/>}
    {task==='password'&&<NewPassword {...panel}/>}
    {task==='code'&&<NewCode {...panel}/>}
    {task==='delete'&&<DeleteAccount {...panel} onSignedOut={onSignedOut}/>}
    {toast}
  </>;
}
