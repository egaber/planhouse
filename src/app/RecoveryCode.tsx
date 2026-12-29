import { Check as Tick,Copy,Download } from 'lucide-react';
import { useState } from 'react';
import { Button,Check } from './ui';

const letter=(code:string,email:string)=>`Planhouse recovery code

Account: ${email}
Code:    ${code}
Made:    ${new Date().toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})}
Page:    ${location.origin}${location.pathname}

If you forget your password, open the page above in the same browser, choose
"Forgot your password?" and enter this code. It sets a new password once, and
you get a new code. Whoever has this code can open your plans, so keep it
where only you can find it.
`;
/** The code is shown this once. Nothing goes on until its owner says that it is saved. */
export function RecoveryCode({code,email,next,onDone}:{code:string;email:string;next:string;onDone:()=>void}){
  const [copied,setCopied]=useState(false),[saved,setSaved]=useState(false);
  const copy=async()=>{
    try{await navigator.clipboard.writeText(code);}
    catch{
      // Without the permission the code is marked instead, ready for Ctrl+C.
      getSelection()?.selectAllChildren(document.querySelector('.ph-code')!);
      return;
    }
    setCopied(true);
    setTimeout(()=>setCopied(false),2500);
  };
  const download=()=>{
    const url=URL.createObjectURL(new Blob([letter(code,email)],{type:'text/plain'}));
    Object.assign(document.createElement('a'),{href:url,download:'planhouse-recovery-code.txt'}).click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <div className="ph-recovery">
    <p>If you ever forget your password, this code is the only way back to your plans. They are encrypted, so nobody else can open them for you.</p>
    <p className="ph-code" aria-label={`Recovery code ${code}`}>{code.split('-').map((group,i)=><span key={i}>{group}</span>)}</p>
    <div className="ph-pair">
      <Button icon={copied?<Tick/>:<Copy/>} onClick={copy}>{copied?'Copied':'Copy'}</Button>
      <Button icon={<Download/>} onClick={download}>Download</Button>
    </div>
    <Check checked={saved} onChange={e=>setSaved(e.target.checked)}>I have saved it</Check>
    <Button look="primary" disabled={!saved} onClick={onDone}>{next}</Button>
  </div>;
}
