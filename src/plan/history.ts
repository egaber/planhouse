/** Steps back and forward through states that never change themselves. */
export interface Step<T> {state:T;note:string}
export interface History<T> {past:readonly Step<T>[];future:readonly Step<T>[];last?:{key:string;at:number}}
export const noHistory:History<never>={past:[],future:[]};
const limit=200,pause=900;

/** Changes with the same key that follow each other quickly are one step, like holding down an arrow key. */
export function record<T>(h:History<T>,before:T,note:string,key?:string,at=Date.now()):History<T>{
  const joined=key!==undefined&&h.last?.key===key&&at-h.last.at<pause&&h.past.length>0;
  return {past:joined?h.past:[...h.past,{state:before,note}].slice(-limit),future:[],...(key===undefined?{}:{last:{key,at}})};
}
export interface Travel<T> extends Step<T> {history:History<T>}
export function undo<T>(h:History<T>,now:T):Travel<T>|undefined{
  const step=h.past.at(-1);
  return step&&{...step,history:{past:h.past.slice(0,-1),future:[...h.future,{state:now,note:step.note}]}};
}
export function redo<T>(h:History<T>,now:T):Travel<T>|undefined{
  const step=h.future.at(-1);
  return step&&{...step,history:{past:[...h.past,{state:now,note:step.note}],future:h.future.slice(0,-1)}};
}
