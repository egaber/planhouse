import { ArrowLeft,Footprints,LockKeyhole,MailCheck } from 'lucide-react';
import { useEffect,useRef,useState,type FormEvent,type KeyboardEvent } from 'react';
import { weakness } from '../accounts/check';
import type { Accounts,Vault } from '../accounts/types';
import { HouseDrawing } from './HouseDrawing';
import { RecoveryCode } from './RecoveryCode';
import { useTheme } from './theme';
import { Alert,Button,Check,Field,Mark,PasswordField,useWork } from './ui';

type View='in'|'up'|'forgot'|'sent';
type Input='name'|'email'|'password'|'recovery';
/** The input that an error of the accounts is about. */
const places:Readonly<Record<string,Input>>={email:'email',exists:'email',weak:'password',recovery:'recovery'};
const visited='planhouse.visited';
/** Somebody who has been here before most likely wants to sign in. */
function firstView():View{
  try{return localStorage.getItem(visited)?'in':'up';}catch{return 'up';}
}
const Google=()=><svg viewBox="0 0 18 18" aria-hidden="true">
  <path fill="#4285F4" d="M17.640 9.205c0-.638-.057-1.252-.164-1.841H9v3.481h4.844a4.140 4.140 0 0 1-1.796 2.716v2.258h2.908c1.702-1.567 2.684-3.874 2.684-6.614Z"/>
  <path fill="#34A853" d="M9 18c2.430 0 4.467-.806 5.956-2.181l-2.908-2.258c-.806.540-1.837.859-3.048.859-2.344 0-4.328-1.583-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"/>
  <path fill="#FBBC05" d="M3.964 10.709A5.410 5.410 0 0 1 3.682 9c0-.593.102-1.169.282-1.709V4.959H.957A8.997 8.997 0 0 0 0 9c0 1.452.348 2.827.957 4.041l3.007-2.332Z"/>
  <path fill="#EA4335" d="M9 3.579c1.321 0 2.508.454 3.440 1.346l2.581-2.581C13.463.892 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.959l3.007 2.332C4.672 5.163 6.656 3.579 9 3.579Z"/>
</svg>;

export function SignIn({accounts,onEnter,onSample}:{accounts:Accounts;onEnter:(vault:Vault)=>void;/** A look around without an account. */onSample?:()=>void}){
  const device=accounts.kind==='device',[view,setView]=useState(firstView),{busy,fault,setFault,run}=useWork(),form=useRef<HTMLFormElement>(null);
  const [who,setWho]=useState({name:'',email:'',password:'',recovery:'',stay:false});
  const [fresh,setFresh]=useState<{vault:Vault;code:string}|null>(null);
  useTheme();
  const show=(next:View)=>{setView(next);setFault(null);setWho(w=>({...w,password:'',recovery:''}));};
  const enter=(vault:Vault,code?:string)=>{
    try{localStorage.setItem(visited,'1');}catch{/* The page then opens with Create account. */}
    if(code)setFresh({vault,code});else onEnter(vault);
  };
  // Send whoever made a mistake to the place of the mistake.
  useEffect(()=>{if(fault)(form.current?.querySelector<HTMLInputElement>('[aria-invalid]')??form.current?.querySelector<HTMLInputElement>('[name=password]'))?.focus();},[fault]);

  const making=view==='up'||view==='forgot'&&device;
  const submit=(e:FormEvent)=>{
    e.preventDefault();
    const complain=(field:Input,text:string)=>setFault({field,text});
    if(view==='up'&&!who.name.trim())return complain('name','Please enter your name.');
    if(!who.email.trim())return complain('email','Please enter your e-mail address.');
    if(view==='in'&&!who.password)return complain('password','Please enter your password.');
    if(view==='forgot'&&device&&!who.recovery.trim())return complain('recovery','Please enter your recovery code.');
    const weak=making&&weakness(who.password,who.email);
    if(weak)return complain('password',weak);
    void run(async()=>{
      if(view==='in')return enter(await accounts.signIn(who));
      if(view==='up'){const {vault,recovery}=await accounts.signUp(who);return enter(vault,recovery);}
      if(accounts.recover){const {vault,recovery}=await accounts.recover(who);return enter(vault,recovery);}
      await accounts.sendReset?.(who.email);
      setView('sent');
    });
  };
  const place=fault&&(fault.field??places[fault.code??'']);
  const input=(name:Input)=>({name,value:who[name],error:place===name&&fault?fault.text:undefined,onChange:(e:{target:{value:string}})=>{setWho({...who,[name]:e.target.value});if(fault)setFault(null);}});
  const tabs=(e:KeyboardEvent)=>{
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    const next=view==='in'?'up':'in';
    show(next);
    document.getElementById(`ph-tab-${next}`)?.focus();
  };

  const chosen=<PasswordField label={view==='up'?'Password':'New password'} autoComplete="new-password" hint="At least 8 characters. A few unrelated words work well." {...input('password')}/>;

  return <div className="ph-page ph-enter">
    <header className="ph-brand"><Mark/><span>Planhouse</span></header>
    <main className="ph-enter-body">
      {fresh?<section aria-labelledby="ph-title">
        <h1 id="ph-title" className="ph-title-small">Save your recovery code</h1>
        <RecoveryCode code={fresh.code} email={fresh.vault.profile.email} next="Continue to my plans" onDone={()=>onEnter(fresh.vault)}/>
      </section>
      :view==='sent'?<section aria-labelledby="ph-title" className="ph-sent">
        <MailCheck/>
        <h1 id="ph-title" className="ph-title-small">Look into your mail</h1>
        <p className="ph-lead">If there is an account for {who.email.trim()}, a message with a link to set a new password is on its way.</p>
        <Button icon={<ArrowLeft/>} onClick={()=>show('in')}>Back to Sign in</Button>
      </section>
      :<>
        {view==='forgot'?<>
          <h1 className="ph-title-small">Set a new password</h1>
          <p className="ph-lead">{device?'The recovery code you saved when you created your account opens your plans once more.':'We send you a message with a link.'}</p>
        </>:<>
          <h1>Your floor plans, built in 3D</h1>
          <p className="ph-lead">Upload pictures of your floor plans and walk through your house.</p>
          <div className="ph-tabs" role="tablist" aria-label="Account" onKeyDown={tabs}>
            {([['in','Sign in'],['up','Create account']] as const).map(([v,name])=>
              <button key={v} id={`ph-tab-${v}`} type="button" role="tab" aria-selected={view===v} aria-controls="ph-form" tabIndex={view===v?0:-1} onClick={()=>view!==v&&show(v)}>{name}</button>)}
          </div>
        </>}
        <form id="ph-form" ref={form} key={view} className="ph-form" noValidate onSubmit={submit} {...view!=='forgot'&&{role:'tabpanel','aria-labelledby':`ph-tab-${view}`}}>
          {view==='up'&&<Field label="Name" autoComplete="name" {...input('name')}/>}
          <Field label="E-mail" type="email" autoComplete="username" inputMode="email" placeholder="name@example.com" {...input('email')}/>
          {fault?.code==='exists'&&<button type="button" className="ph-link" onClick={()=>show('in')}>Go to Sign in</button>}
          {view==='in'&&<PasswordField label="Password" autoComplete="current-password" aside={<button type="button" className="ph-link" onClick={()=>show('forgot')}>Forgot your password?</button>} {...input('password')}/>}
          {view==='up'&&chosen}
          {view==='forgot'&&device&&<>
            <Field label="Recovery code" autoComplete="off" autoCapitalize="characters" spellCheck={false} placeholder="K7QF-…" className="ph-mono" {...input('recovery')}/>
            {chosen}
          </>}
          {(view!=='forgot'||device)&&<Check checked={who.stay} onChange={e=>setWho({...who,stay:e.target.checked})}>Keep me signed in on this device</Check>}
          {fault&&!place&&<Alert>{fault.text}</Alert>}
          <Button look="primary" type="submit" busy={busy}>{view==='in'?'Sign in':view==='up'?'Create account':device?'Set password and sign in':'Send the link'}</Button>
          {view==='forgot'&&<Button look="quiet" icon={<ArrowLeft/>} onClick={()=>show('in')}>Back to Sign in</Button>}
        </form>
        {accounts.signInWithGoogle&&view!=='forgot'&&<div className="ph-other">
          <span>or</span><Button icon={<Google/>} disabled={busy} onClick={()=>void run(async()=>enter(await accounts.signInWithGoogle!(who.stay)))}>Continue with Google</Button>
        </div>}
        {onSample&&view!=='forgot'&&<Button look="quiet" icon={<Footprints/>} onClick={onSample}>Walk through a sample house first</Button>}
      </>}
    </main>
    <footer className="ph-kept"><LockKeyhole/>
      {device?<p><strong>Your plans are encrypted with your password and stay in this browser. They are not sent anywhere.</strong> To use a plan on another device, export it here and import it there.</p>
        :<p><strong>Other people cannot open your plans.</strong> They are kept in the Google Firebase project of this site’s owner, so you can reach them from every device.</p>}
    </footer>
    <aside className="ph-enter-art" aria-hidden="true"><HouseDrawing/></aside>
  </div>;
}
