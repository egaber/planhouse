const scale:Record<string,number>={mm:.001,cm:.01,m:1};
/** Metres out of what somebody typed: centimetres by themselves, or `4.2 m`, `35 mm`, `120+45`. */
export function readLength(text:string):number|undefined{
  const terms=[...text.replace(/,/g,'.').matchAll(/\s*([+-]?)\s*(\d*\.?\d+|\d+\.)\s*(mm|cm|m)?\s*/gi)];
  if(!terms.length||terms.map(t=>t[0]).join('').length!==text.length||terms.some((t,i)=>i>0&&!t[1]))return;
  return Math.round(terms.reduce((sum,[,sign,n,unit])=>sum+(sign==='-'?-1:1)*Number(n)*scale[unit?.toLowerCase()??'cm'],0)*1e4)/1e4;
}
/** Centimetres, to the millimetre where it matters. */
export const inCm=(metres:number)=>String(Math.round(metres*1000)/10);
export function readNumber(text:string):number|undefined{
  const n=Number(text.replace(',','.').replace(/[°%\s]/g,''));
  return text.trim()&&Number.isFinite(n)?n:undefined;
}
