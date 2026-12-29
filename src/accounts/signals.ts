/** Something of an account changed. */
export interface Signal {account:string;/** The tab that changed it. */from:string}

const channel='planhouse',item='planhouse.changed';
/** Tells the other tabs of this browser. */
export function tell(signal:Signal){
  if(typeof BroadcastChannel==='function'){
    const c=new BroadcastChannel(channel);
    c.postMessage(signal);
    c.close();
  }else try{localStorage.setItem(item,JSON.stringify({...signal,at:Date.now()}));}catch{/* They find out when they next read something. */}
}
export function hear(heard:(signal:Partial<Signal>)=>void):()=>void{
  if(typeof BroadcastChannel==='function'){
    const c=new BroadcastChannel(channel);
    c.onmessage=e=>heard(Object(e.data));
    return ()=>c.close();
  }
  const stored=(e:StorageEvent)=>{if(e.key===item&&e.newValue)heard(JSON.parse(e.newValue));};
  addEventListener('storage',stored);
  return ()=>removeEventListener('storage',stored);
}
