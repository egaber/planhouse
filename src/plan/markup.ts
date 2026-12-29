import { isValidElement,type ReactNode } from 'react';

const camel=new Set(['viewBox','preserveAspectRatio','patternUnits','patternTransform','clipPathUnits','gradientUnits','textLength','lengthAdjust']);
const escape=(s:string)=>s.replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]!);
const nameOf=(k:string)=>k==='className'?'class':camel.has(k)||k.includes('-')?k:k.replace(/[A-Z]/g,c=>`-${c.toLowerCase()}`);

/** The markup of a drawing without the renderer of React: plain components, without hooks or handlers. */
export function markup(node:ReactNode):string{
  if(node===null||node===undefined||typeof node==='boolean')return '';
  if(typeof node==='string'||typeof node==='number')return escape(String(node));
  if(Array.isArray(node))return (node as ReactNode[]).map(markup).join('');
  if(!isValidElement<Record<string,unknown>>(node))return '';
  const {type,props}=node,inner=props.children as ReactNode;
  // A memoised component keeps the plain one inside.
  const draw=typeof type==='object'&&type!==null&&'type' in type?(type as {type:unknown}).type:type;
  if(typeof draw==='function')return markup((draw as (p:unknown)=>ReactNode)(props));
  if(typeof draw!=='string')return markup(inner);
  const attributes=Object.entries(props).map(([k,v])=>k==='children'||v===undefined||v===null||v===false||typeof v==='function'||typeof v==='object'?'':` ${nameOf(k)}="${escape(v===true?'':String(v))}"`).join('');
  const body=markup(inner);
  return body?`<${draw}${attributes}>${body}</${draw}>`:`<${draw}${attributes}/>`;
}
