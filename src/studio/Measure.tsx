import { useId,useState } from 'react';

/** A size with a slider to try it and a field to type it. A number counts as soon as it lies within the limits. */
export function Measure({label,name=label,value,min,max,step=1,unit='cm',disabled,update}:{
  label:string;name?:string;value:number;min:number;max:number;step?:number;unit?:string;disabled?:boolean;update:(n:number)=>void;
}){
  const id=useId(),[draft,setDraft]=useState<string|null>(null),n=Number(draft||NaN);
  const valid=(v:number)=>Number.isFinite(v)&&v>=min-1e-9&&v<=max+1e-9,exact=(v:number)=>Math.round(Math.round(v/step)*step*1000)/1000;
  // Half a number is no mistake yet.
  const wrong=draft!==null&&draft!==''&&!valid(n)&&(n>max||draft.length>=String(min).length);
  return <div className="pergolaMeasure measure">
    <label htmlFor={id}>{label}</label>
    <input type="range" aria-label={`Adjust ${name.toLowerCase()}`} min={min} max={max} step={step} value={value} disabled={disabled||max<=min}
      aria-valuetext={`${value} ${unit}`} onChange={e=>{setDraft(null);update(exact(e.currentTarget.valueAsNumber));}}/>
    <input id={id} type="number" inputMode="decimal" min={min} max={max} step={step} value={draft??value} disabled={disabled} aria-label={`${name} (${unit})`} aria-invalid={wrong}
      onFocus={e=>e.currentTarget.select()} onChange={e=>{
        const v=e.currentTarget.valueAsNumber;
        setDraft(e.currentTarget.value);
        if(valid(v))update(exact(v));
      }} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}} onBlur={()=>{
        if(draft&&Number.isFinite(n)&&!valid(n))update(exact(Math.min(max,Math.max(min,n))));
        setDraft(null);
      }}/>
    <span aria-hidden="true">{unit}</span>
    {wrong&&<small role="alert">From {min} to {max} {unit}</small>}
  </div>;
}
