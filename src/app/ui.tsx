import './app.css';
import { CircleAlert,CircleCheck,Eye,EyeOff,LoaderCircle,X } from 'lucide-react';
import { useEffect,useId,useLayoutEffect,useRef,useState,type ComponentProps,type KeyboardEvent,type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AccountError } from '../accounts/types';

export interface Fault {text:string;code?:AccountError['code'];/** The input it is about, if the page noticed it itself. */field?:string}
/** What to tell somebody about an error. Slips of the program itself would tell them nothing. */
export function faultFrom(e:unknown):Fault{
  if(e instanceof AccountError)return {code:e.code,text:e.message};
  const slip=!(e instanceof Error)||e instanceof TypeError||e instanceof ReferenceError||e instanceof RangeError;
  if(slip)console.error(e);
  return {text:slip?'Something went wrong. Please try again.':e.message};
}
/** Does one thing at a time and keeps what went wrong with it. */
export function useWork(){
  const [busy,setBusy]=useState(false),[fault,setFault]=useState<Fault|null>(null),running=useRef(false);
  const run=async(job:()=>Promise<unknown>)=>{
    if(running.current)return;
    running.current=true;
    setBusy(true);
    setFault(null);
    try{await job();}catch(e){setFault(faultFrom(e));}
    running.current=false;
    setBusy(false);
  };
  return {busy,fault,setFault,run};
}

export const Mark=()=><svg className="ph-mark" viewBox="0 0 48 48" aria-hidden="true"><path d="M7 43V9h23a10.500 10.500 0 0 1 0 21H18v13"/><path d="M12.500 43V14.500H30a5 5 0 0 1 0 10H12.500"/></svg>;

export function Button({look='plain',busy=false,icon,children,onClick,...rest}:ComponentProps<'button'>&{look?:'primary'|'plain'|'quiet'|'danger';busy?:boolean;icon?:ReactNode}){
  // While it works the button keeps the focus, so it is not disabled but does nothing.
  return <button type="button" {...rest} className={`ph-button ph-${look}`} aria-disabled={busy||undefined} onClick={busy?e=>e.preventDefault():onClick}>
    {busy?<LoaderCircle className="ph-spin"/>:icon}{children}
  </button>;
}

export interface FieldProps extends ComponentProps<'input'> {label:string;hint?:ReactNode;error?:ReactNode;/** Beside the label. */aside?:ReactNode;/** Inside the box, at its end. */end?:ReactNode}
export function Field({label,hint,error,aside,end,...input}:FieldProps){
  const id=useId(),note=error??hint;
  return <div className="ph-field">
    <div className="ph-label"><label htmlFor={id}>{label}</label>{aside}</div>
    <div className="ph-box"><input {...input} id={id} aria-invalid={error?true:undefined} aria-describedby={note?`${id}-note`:undefined}/>{end}</div>
    {note&&<p className={error?'ph-note ph-wrong':'ph-note'} id={`${id}-note`} role={error?'alert':undefined}>{note}</p>}
  </div>;
}
export function PasswordField(props:FieldProps){
  const [shown,setShown]=useState(false);
  return <Field {...props} type={shown?'text':'password'} spellCheck={false} autoCapitalize="none" end={
    <button type="button" className="ph-eye" aria-label={shown?'Hide password':'Show password'} onClick={()=>setShown(!shown)}>{shown?<EyeOff/>:<Eye/>}</button>}/>;
}
export function Check({children,...input}:ComponentProps<'input'>){
  return <label className="ph-check"><input {...input} type="checkbox"/><span>{children}</span></label>;
}
export const Alert=({children}:{children:ReactNode})=><p className="ph-alert" role="alert"><CircleAlert/><span>{children}</span></p>;

/**
 * Opens as soon as it is there. The first field gets the focus, or whatever is marked with data-first.
 * Without onClose there is no way past what it asks.
 */
export function Dialog({title,busy=false,onClose,children}:{title:string;busy?:boolean;onClose?:()=>void;children:ReactNode}){
  const dialog=useRef<HTMLDialogElement>(null),id=useId();
  useLayoutEffect(()=>{
    const d=dialog.current!;
    d.showModal();
    (d.querySelector<HTMLElement>('[data-first]')??d.querySelector<HTMLElement>('input'))?.focus();
    // Closing it before it goes gives the focus back to where it was.
    return ()=>d.close();
  },[]);
  const leave=()=>{if(!busy)onClose?.();};
  return createPortal(<dialog className="ph-dialog" ref={dialog} aria-labelledby={id}
    onCancel={e=>{if(e.target===dialog.current){e.preventDefault();leave();}}}
    onClose={()=>{
      // Browsers let a second Escape through, whatever the page says.
      const d=dialog.current;
      if(!d||d.open)return;
      if(onClose&&!busy)onClose();else d.showModal();
    }}
    onMouseDown={e=>{if(e.target===dialog.current)leave();}}>
    <div className="ph-dialog-body">
      <header><h2 id={id}>{title}</h2>{onClose&&<button type="button" className="ph-round" aria-label="Close" onClick={leave}><X/></button>}</header>
      {children}
    </div>
  </dialog>,document.body);
}

/** A button that opens a list of things to do. */
export function Menu({label,face,className='ph-round',children}:{label:string;face:ReactNode;className?:string;children:ReactNode}){
  const id=useId(),button=useRef<HTMLButtonElement>(null),list=useRef<HTMLDivElement>(null),[open,setOpen]=useState(false);
  useEffect(()=>{
    if(!open)return;
    const hide=()=>list.current?.hidePopover();
    addEventListener('scroll',hide,{passive:true});
    addEventListener('resize',hide);
    return ()=>{removeEventListener('scroll',hide);removeEventListener('resize',hide);};
  },[open]);
  const place=()=>{
    const b=button.current!.getBoundingClientRect(),{style}=list.current!,above=innerHeight-b.bottom<280&&b.top>innerHeight/2,left=b.right<280;
    Object.assign(style,{top:above?'auto':`${b.bottom+8}px`,bottom:above?`${innerHeight-b.top+8}px`:'auto',left:left?`${Math.max(12,b.left)}px`:'auto',right:left?'auto':`${Math.max(12,document.documentElement.clientWidth-b.right)}px`});
  };
  const move=(e:KeyboardEvent)=>{
    const items=[...list.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')],i=items.indexOf(document.activeElement as HTMLElement);
    if(e.key==='Tab')list.current!.hidePopover();
    const to={ArrowDown:i+1,ArrowUp:i<0?-1:i-1,Home:0,End:-1}[e.key];
    if(to===undefined)return;
    e.preventDefault();
    items.at(to%items.length)?.focus();
  };
  return <>
    <button type="button" className={className} ref={button} aria-label={label} title={label} aria-haspopup="menu" aria-expanded={open} popoverTarget={id}>{face}</button>
    <div className="ph-menu" id={id} ref={list} popover="auto" role="menu" aria-label={label} onKeyDown={move}
      onBeforeToggle={e=>{if(e.newState==='open')place();}}
      onToggle={e=>{setOpen(e.newState==='open');if(e.newState==='open')list.current!.querySelector<HTMLElement>('[role^=menuitem]')?.focus();}}>{children}</div>
  </>;
}
export function MenuItem({icon,danger=false,onPick,children}:{icon:ReactNode;danger?:boolean;onPick:()=>void;children:ReactNode}){
  return <button type="button" role="menuitem" tabIndex={-1} className={danger?'ph-item ph-item-danger':'ph-item'}
    onClick={e=>{e.currentTarget.closest<HTMLElement>('[popover]')?.hidePopover();onPick();}}>{icon}{children}</button>;
}

/** A line at the foot of the window that says what just happened. In the body, for a blurred header would keep it to itself. */
export function useToast(){
  const [note,setNote]=useState<{text:string;wrong:boolean}|null>(null);
  useEffect(()=>{
    if(!note)return;
    const timer=setTimeout(()=>setNote(null),note.wrong?10000:4500);
    return ()=>clearTimeout(timer);
  },[note]);
  const toast=createPortal(<div className="ph-toasts" role="status">{note&&<div className={note.wrong?'ph-toast ph-toast-wrong':'ph-toast'}>
    {note.wrong?<CircleAlert/>:<CircleCheck/>}<p>{note.text}</p><button type="button" className="ph-round" aria-label="Dismiss" onClick={()=>setNote(null)}><X/></button>
  </div>}</div>,document.body);
  return {toast,say:(text:string)=>setNote({text,wrong:false}),complain:(e:unknown)=>setNote({text:faultFrom(e).text,wrong:true})};
}
