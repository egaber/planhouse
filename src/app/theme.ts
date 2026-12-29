import { useEffect,useState } from 'react';

export type Theme='light'|'dark'|'system';
const item='planhouse.theme';
function read():Theme{
  try{
    const kept=localStorage.getItem(item);
    return kept==='light'||kept==='dark'?kept:'system';
  }catch{return 'system';}
}
/** The chosen theme, and a way to change it. `index.html` applies it before the first drawing. */
export function useTheme(){
  const [theme,setTheme]=useState(read);
  useEffect(()=>{
    const night=matchMedia('(prefers-color-scheme: dark)');
    const show=()=>document.documentElement.setAttribute('data-theme',theme==='system'?night.matches?'dark':'light':theme);
    show();
    if(theme!=='system')return;
    night.addEventListener('change',show);
    return ()=>night.removeEventListener('change',show);
  },[theme]);
  const choose=(next:Theme)=>{
    try{if(next==='system')localStorage.removeItem(item);else localStorage.setItem(item,next);}catch{/* It holds for this visit. */}
    setTheme(next);
  };
  return [theme,choose] as const;
}
