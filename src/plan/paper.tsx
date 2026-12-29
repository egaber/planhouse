import type { CarSpot,Floor,Site } from '../house/model';
import { floorArea } from '../house/rooms';
import { Dims,outerDims,roomDims } from './dims';
import { inkFor } from './ink';
import { spanOf } from './areas';
import { squareMetres } from './labels';
import { markup } from './markup';
import type { Shown } from './PieceMark';
import { planBounds,PlanDrawing } from './PlanDrawing';

export interface PaperOptions {
  below?:Floor;
  pieces?:readonly Shown[];
  cars?:readonly CarSpot[];
  dims:boolean;
  site?:Pick<Site,'address'|'bearing'>;
  date?:Date;
}
export interface Paper {svg:string;/** Millimetres. */width:number;height:number;scale:number}
const scales=[20,25,50,75,100,125,150,200,250,300,400,500,750,1000,2000],frame=9,strip=17,long=297,short=210;
const font="'Segoe UI Variable Text','Segoe UI',system-ui,sans-serif";

/** A floor on a sheet of A4, to scale, with its name, a scale bar and north. */
export function paperOf(floor:Floor,{below,pieces,cars,dims,site,date=new Date()}:PaperOptions):Paper{
  const b=planBounds({...floor,pieces:pieces??floor.pieces}),chain=6;
  let scale=scales.at(-1)!,wide=true;
  for(const s of scales){
    // Dimension chains keep their distance on paper, whatever the scale.
    const rim=dims?chain*3.6:4,w=(b.X-b.x)*1000/s+2*rim,h=(b.Y-b.y)*1000/s+2*rim,fits=(W:number,H:number)=>w<=W-2*frame-4&&h<=H-2*frame-strip-4;
    const flat=w>=h?[true,false]:[false,true],way=flat.find(q=>q?fits(long,short):fits(short,long));
    if(way===undefined)continue;
    scale=s;wide=way;break;
  }
  const width=wide?long:short,height=wide?short:long,k=1000/scale,metre=.18/k,ink=inkFor('paper',{print:true,metre}),middle=[(b.x+b.X)/2,(b.y+b.Y)/2];
  const cy=frame+(height-2*frame-strip)/2,base=height-frame-strip,bar=[1,2,5,10,20].findLast(m=>m*k<=52)??1,ruler=width-frame-12-bar*k;
  const outer=dims?outerDims(floor,chain/k):[],inner=dims?floor.rooms.filter(r=>r.use!=='void'&&!spanOf(r.poly).square).flatMap(r=>roomDims(r,1.9/k)):[];
  const facts=[`Scale 1:${scale}`,`${squareMetres(floorArea(floor))} clear floor`,`Clear height ${floor.clear.toFixed(2)} m`,date.toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric'})];
  const svg=<svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${width} ${height}`} width={`${width}mm`} height={`${height}mm`} fontFamily={font}>
    <rect width={width} height={height} fill="#ffffff"/>
    <g transform={`translate(${width/2} ${cy}) scale(${k}) translate(${-middle[0]} ${middle[1]})`}>
      <PlanDrawing floor={floor} below={below} pieces={pieces} cars={cars} sizes={dims} ink={ink}/>
      {dims&&<g transform="scale(1 -1)"><Dims dims={outer} ink={ink} px={metre}/><Dims dims={inner} ink={ink} px={metre} size={10} faint/></g>}
    </g>
    <path d={`M${frame} ${frame}H${width-frame}V${height-frame}H${frame}ZM${frame} ${base}H${width-frame}`} fill="none" stroke="#242424" strokeWidth=".3"/>
    <text x={frame+6} y={base+8} fontSize="5" fontWeight="650" fill="#242424">{floor.name}</text>
    <text x={frame+6} y={base+13.2} fontSize="2.7" fill="#5c5c5c">{[site?.address,...facts].filter(Boolean).join('   ·   ')}</text>
    <g transform={`translate(${ruler} ${base+7.4})`}>
      <rect width={bar*k} height="1.5" fill="#ffffff" stroke="#242424" strokeWidth=".25"/><rect width={bar*k/2} height="1.5" fill="#242424"/>
      {[0,bar/2,bar].map(m=><text key={m} x={m*k} y="5.2" fontSize="2.5" textAnchor="middle" fill="#5c5c5c">{m===bar?`${m} m`:m}</text>)}
    </g>
    {site&&<g transform={`translate(${ruler-14} ${base+strip/2}) rotate(${-site.bearing})`}>
      <circle r="5.2" fill="none" stroke="#242424" strokeWidth=".25"/><path d="M0 -5.2L1.5 2.6L0 1.6L-1.5 2.6Z" fill="#6d5330"/><text y="-5.9" fontSize="2.4" fontWeight="700" textAnchor="middle" fill="#242424">N</text>
    </g>}
  </svg>;
  return {svg:markup(svg),width,height,scale};
}

export function saveFile(name:string,blob:Blob){
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download=name.replace(/[\\/:*?"<>|]+/g,' ').trim();
  document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),30_000);
}
/** The sheet as an image at 300 dots per inch. */
export async function paperPng({svg,width,height}:Paper):Promise<Blob>{
  const dots=300/25.4,image=new Image(),url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml'}));
  try{
    image.src=url;
    await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=Math.round(width*dots);canvas.height=Math.round(height*dots);
    canvas.getContext('2d')!.drawImage(image,0,0,canvas.width,canvas.height);
    return await new Promise((done,fail)=>canvas.toBlob(b=>b?done(b):fail(new Error('This browser could not draw the picture.')),'image/png'));
  }finally{URL.revokeObjectURL(url);}
}
/** Print the sheet at its true scale, one page for each floor. */
export function printPapers(papers:readonly Paper[],title:string){
  document.querySelector('iframe[data-plan-print]')?.remove();
  const frame=document.createElement('iframe');
  frame.dataset.planPrint='';frame.setAttribute('aria-hidden','true');frame.tabIndex=-1;
  frame.style.cssText='position:fixed;left:0;top:0;width:0;height:0;border:0;visibility:hidden';
  document.body.append(frame);
  const doc=frame.contentDocument!,pages=papers.map((p,i)=>`<section style="page:p${i}">${p.svg}</section>`).join('');
  doc.open();
  doc.write(`<!doctype html><title></title><style>${papers.map((p,i)=>`@page p${i}{size:${p.width}mm ${p.height}mm;margin:0}`).join('')}html,body{margin:0}section{break-after:page}section:last-child{break-after:auto}svg{display:block;-webkit-print-color-adjust:exact;print-color-adjust:exact}</style>${pages}`);
  doc.close();
  doc.title=title;
  const view=frame.contentWindow!;
  view.addEventListener('afterprint',()=>setTimeout(()=>frame.remove(),500));
  // One frame, so that the pages are laid out before they are printed.
  requestAnimationFrame(()=>{view.focus();view.print();});
}
