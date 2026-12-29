import { useEffect,useId,useRef,useState,type ReactNode } from 'react';
import { ArrowUpRight,RotateCcw,X } from 'lucide-react';

interface Visibility {label:string;on:boolean;toggle:()=>void}
export function SwitchHeading({label,on,toggle,disabled,children}:Visibility&{disabled?:boolean;children:ReactNode}){
  return <div className="wallHeading">
    {children}
    <button role="switch" aria-checked={on} aria-label={label} onClick={toggle} disabled={disabled} title={`${on?'Hide':'Show'} ${label}`}>
      <span aria-hidden="true"/>{on?'On':'Off'}
    </button>
  </div>;
}

/** One choice out of a few. `view` turns the title into a button that shows the place in the house. */
export function FinishSwitch<T extends string|number>({label,options,value,select,view,samples,detail,children,visibility,below}:{
  label:string;options:readonly (readonly [T,string,string?])[];value:T|undefined;select:(choice:T)=>void;view?:()=>void;children?:ReactNode;
  samples?:ReadonlyMap<T,string>;detail?:string;visibility?:Visibility;below?:ReactNode;
}){
  const choices=<div className={samples?'seg samples':'seg'} role="group" aria-label={label}>
    {!view&&<span className="eyebrow">{label}</span>}
    {options.map(([key,text,short])=><button key={key} data-finish={key} aria-label={text} aria-pressed={visibility?.on!==false&&value===key} onClick={()=>select(key)}
      onPointerUp={e=>{
        // Chromium can suppress the first click after a two-finger walk.
        if(e.pointerType==='touch'&&e.isPrimary&&document.elementFromPoint(e.clientX,e.clientY)===e.currentTarget)select(key);
      }}>{samples&&<img alt="" src={samples.get(key)}/>}{short?<><span className="longName">{text}</span><span className="shortName">{short}</span></>:text}</button>)}
    {children}
  </div>;
  if(!view)return choices;
  const jump=<button className="wallJump eyebrow" aria-label={`View ${label}`} title={`View ${label}`} onClick={view}>{visibility?.label??label}<ArrowUpRight/>
    {detail&&<span className="finishDetail">{detail}</span>}
  </button>;
  return <div className="wallChoice">
    {visibility?<SwitchHeading {...visibility}>{jump}</SwitchHeading>:jump}
    {choices}{below}
  </div>;
}

/** A number that counts once it is complete: on Enter or when the field is left. */
export function NumberField({label,value,disabled,unit='cm',step=1,min,max,update}:{label:string;value:number;disabled?:boolean;unit?:string;step?:number;min?:number;max?:number;update:(n:number)=>void}){
  const [text,setText]=useState<string|null>(null),cancel=useRef(false);
  return <label className="editNumber"><span>{label}</span>
    <span><input aria-label={`${label} (${unit})`} type="number" step={step} min={min} max={max} value={text??value} disabled={disabled}
      onFocus={e=>{cancel.current=false;e.currentTarget.select();}} onChange={e=>setText(e.currentTarget.value)}
      onKeyDown={e=>{
        if(e.key==='Enter'||e.key==='Escape'){
          cancel.current=e.key==='Escape';e.preventDefault();e.stopPropagation();e.currentTarget.blur();
        }
      }} onBlur={e=>{
        const n=e.currentTarget.valueAsNumber;
        if(!cancel.current&&text!==null&&Number.isFinite(n)&&n!==value)update(Math.min(max??Infinity,Math.max(min??-Infinity,n)));
        setText(null);
      }}/><small>{unit}</small></span>
  </label>;
}

/** A slider with its value beside the name, and a way back to where it was at first. */
export function Slider({label,value,min,max,step=1,unit='cm',first,text,disabled,update,done}:{
  label:string;value:number;min:number;max:number;step?:number;unit?:string;first?:number;text?:string;disabled?:boolean;update:(n:number)=>void;
  /** The slider is let go. */
  done?:(n:number)=>void;
}){
  const input=useRef<HTMLInputElement>(null),end=useRef(done),byHand=useRef(false);
  end.current=done;
  useEffect(()=>{
    // React hears of every step only; the browser tells when the movement is over.
    const el=input.current!,stop=()=>{
      end.current?.(el.valueAsNumber);
      // After a drag the keys belong to the house again: undo, and walking.
      if(byHand.current)el.blur();
    };
    el.addEventListener('change',stop);
    return ()=>el.removeEventListener('change',stop);
  },[]);
  const id=useId(),said=text??`${value} ${unit}`;
  return <div className="setback">
    <label htmlFor={id}>{label} <span>{said}</span></label>
    <input ref={input} id={id} type="range" min={min} max={max} step={step} value={value} disabled={disabled} aria-valuetext={said} onChange={e=>update(e.currentTarget.valueAsNumber)}
      onPointerDown={()=>{byHand.current=true;}} onKeyDown={()=>{byHand.current=false;}}/>
    {first!==undefined&&<button title={`Reset to ${first} ${unit}`} aria-label={`Reset ${label.toLowerCase()}`} disabled={disabled||value===first} onClick={()=>{update(first);done?.(first);}}><RotateCcw/></button>}
  </div>;
}

/** The sheet beside the view that every design tool opens in. `tools` are more buttons beside the title. */
export function PanelFrame({id,title,detail,className='',close,reset,tools,children}:{
  id:string;title:string;detail?:ReactNode;className?:string;close:()=>void;reset?:{label:string;disabled:boolean;run:()=>void};tools?:ReactNode;children:ReactNode;
}){
  return <aside className={`kitchenPanel ${className}`} id={`${id}-options`} aria-label={title}>
    <div className="kitchenTitle">
      <div><h2>{title}</h2>{detail&&<span>{detail}</span>}</div>
      {tools}
      {reset&&<button className="iconButton" onClick={reset.run} disabled={reset.disabled} aria-label={reset.label} title={reset.label}><RotateCcw/></button>}
      <button className="iconButton" onClick={close} aria-label={`Close ${title}`}><X/></button>
    </div>
    {children}
  </aside>;
}

/** Buttons that show the places a tool is about. */
export function Views({label,views}:{label?:string;views:readonly {name:string;title?:string;show:()=>void}[]}){
  return <div className="stairViews" role="group" aria-label={label??'Viewpoints'}>
    {label&&<span className="eyebrow">{label}</span>}
    {views.map(v=><button key={v.name} title={v.title??v.name} onClick={v.show}>{v.name}<ArrowUpRight/></button>)}
  </div>;
}