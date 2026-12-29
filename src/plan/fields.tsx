import { useEffect,useId,useRef,useState,type ReactNode } from 'react';
import type { Pt } from '../house/model';
import { inCm,readLength,readNumber } from './units';

interface FieldProps {label:string;value:number;disabled?:boolean;autoFocus?:boolean;min?:number;max?:number;onChange:(v:number)=>void}
/** A number that is only taken over when it is finished. Arrow keys step it. */
function Field({label,value,unit,step,show,read,disabled,autoFocus,min=-Infinity,max=Infinity,onChange}:FieldProps&{unit:string;step:number;show:(v:number)=>string;read:(t:string)=>number|undefined}){
  const [text,setText]=useState<string|null>(null),[wrong,setWrong]=useState(false),dropped=useRef(false);
  const take=(raw:string|null)=>{
    const v=raw===null?undefined:read(raw);
    if(v===undefined){setWrong(raw!==null&&raw.trim()!=='');return false;}
    const next=Math.min(max,Math.max(min,v));
    if(show(next)!==show(value))onChange(next);
    return true;
  };
  return <label className={`pe-field${wrong?' wrong':''}`}><span>{label}</span>
    <span><input type="text" inputMode="decimal" aria-label={unit?`${label}, ${unit}`:label} aria-invalid={wrong||undefined} disabled={disabled} autoFocus={autoFocus} value={text??show(value)}
      onFocus={e=>{dropped.current=false;e.currentTarget.select();}} onChange={e=>{setText(e.currentTarget.value);setWrong(false);}}
      onKeyDown={e=>{
        if(e.key==='Enter'){e.preventDefault();if(take(text)){setText(null);const el=e.currentTarget;requestAnimationFrame(()=>el.select());}}
        else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dropped.current=true;setText(null);setWrong(false);e.currentTarget.blur();}
        else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault();
          const base=text===null?value:read(text)??value,next=Math.min(max,Math.max(min,base+(e.key==='ArrowUp'?1:-1)*step*(e.shiftKey?10:1)));
          setText(null);setWrong(false);
          if(show(next)!==show(value))onChange(next);
        }
      }}
      onBlur={()=>{if(!dropped.current)take(text);setText(null);setWrong(false);}}/>{unit&&<small>{unit}</small>}</span>
  </label>;
}
/** A length: metres outside, centimetres for the reader. */
export const Length=(p:FieldProps)=><Field {...p} unit="cm" step={.01} show={inCm} read={readLength}/>;
export const NumberField=({unit='°',step=1,...p}:FieldProps&{unit?:string;step?:number})=><Field {...p} unit={unit} step={step} show={v=>String(Math.round(v*100)/100)} read={readNumber}/>;

export function TextField({label,value,placeholder,onChange,autoFocus}:{label:string;value:string;placeholder?:string;onChange:(v:string)=>void;autoFocus?:boolean}){
  const [text,setText]=useState<string|null>(null),dropped=useRef(false);
  return <label className="pe-field text"><span>{label}</span><span><input type="text" maxLength={60} autoFocus={autoFocus} placeholder={placeholder} value={text??value}
    onFocus={()=>{dropped.current=false;}} onChange={e=>setText(e.currentTarget.value)}
    onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();e.currentTarget.blur();}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();dropped.current=true;e.currentTarget.blur();}}}
    onBlur={()=>{if(!dropped.current&&text!==null&&text.trim()!==value)onChange(text);setText(null);}}/></span></label>;
}
/** The number of a dimension on the plan while it is typed over. `done` is called once, without a text if nothing changes. */
export function Retype({at,text,done}:{at:Pt;text:string;done:(text?:string)=>void}){
  const over=useRef(false),finish=(v:string)=>{if(over.current)return;over.current=true;done(v===text?undefined:v);};
  return <input className="pe-inline" style={{left:at[0],top:at[1]}} autoFocus inputMode="decimal" aria-label="New length in centimetres" defaultValue={text} onFocus={e=>e.currentTarget.select()}
    onKeyDown={e=>{if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();e.stopPropagation();finish(e.key==='Enter'?e.currentTarget.value:text);}}} onBlur={e=>finish(e.currentTarget.value)}/>;
}
export interface Option<T> {id:T;name:string;icon?:ReactNode;title?:string}
/** One of a few. */
export function Seg<T extends string|number>({label,value,options,onChange,disabled,small}:{label:string;value:T;options:readonly Option<T>[];onChange:(v:T)=>void;disabled?:boolean;small?:boolean}){
  return <div className={`pe-seg${small?' small':''}`} role="group" aria-label={label}>{options.map(o=>
    <button key={o.id} type="button" aria-pressed={o.id===value} disabled={disabled} title={o.title} onClick={()=>onChange(o.id)}>{o.icon}{o.name}</button>)}</div>;
}
export function Choice<T extends string>({label,value,options,onChange}:{label:string;value:T;options:readonly {id:T;name:string}[];onChange:(v:T)=>void}){
  return <label className="pe-field"><span>{label}</span><span><select value={value} onChange={e=>onChange(e.currentTarget.value as T)}>{options.map(o=><option key={o.id} value={o.id}>{o.name}</option>)}</select></span></label>;
}
export function Switch({label,on,onChange,disabled}:{label:string;on:boolean;onChange:(on:boolean)=>void;disabled?:boolean}){
  return <button type="button" className="pe-switch" role="switch" aria-checked={on} disabled={disabled} onClick={()=>onChange(!on)}><span>{label}</span><i aria-hidden="true"/></button>;
}
/** A button with a small panel under it. */
export function Menu({label,title,icon,children,pressed}:{label:string;title?:string;icon:ReactNode;children:(close:()=>void)=>ReactNode;pressed?:boolean}){
  const [open,setOpen]=useState(false),root=useRef<HTMLDivElement>(null),id=useId();
  useEffect(()=>{
    if(!open)return;
    const away=(e:PointerEvent)=>{if(!root.current?.contains(e.target as Node))setOpen(false);};
    const key=(e:KeyboardEvent)=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();setOpen(false);root.current?.querySelector('button')?.focus();}};
    document.addEventListener('pointerdown',away,true);document.addEventListener('keydown',key,true);
    return ()=>{document.removeEventListener('pointerdown',away,true);document.removeEventListener('keydown',key,true);};
  },[open]);
  return <div className="pe-menu" ref={root}>
    <button type="button" title={title??label} aria-label={label} aria-expanded={open} aria-controls={id} aria-pressed={pressed} onClick={()=>setOpen(!open)}>{icon}<span className="wide">{label}</span></button>
    {open&&<div className="pe-pop" id={id}>{children(()=>setOpen(false))}</div>}
  </div>;
}
