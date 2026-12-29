import type { Pt,RoomUse } from '../house/model';

/** Colours and pens of a drawing. On screen lines keep their width at every zoom. */
export type Tone='paper'|'blueprint'|'overlay'|'photo';
export interface Pen {strokeWidth:number;vectorEffect?:'non-scaling-stroke';strokeDasharray?:string}
export interface Ink {
  tone:Tone;
  wall:string;
  /** Walls below the cut: parapets and garden walls. */
  low:string;
  floor:string;
  line:string;
  soft:string;
  hatch:string;
  glass:string;
  pane:string;
  door:string;
  /** Basins and tubs. */
  water:string;
  /** Rugs. */
  weave:string;
  accent:string;
  text:string;
  muted:string;
  halo:string;
  tint(use:RoomUse):string;
  /** Pixels on screen; dashes too. */
  pen(width:number,...dash:number[]):Pen;
}

const light={bg:'#fcfbf8',surface:'#ffffff','surface-soft':'#f5f3ef',border:'#e2ddd5','border-strong':'#948b7f',text:'#242424','text-muted':'#5c5c5c',accent:'#6d5330'} as const;
type Name=keyof typeof light;
const hex=(c:string)=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16));
const blend=(a:string,k:number,b:string)=>{const p=hex(a),q=hex(b);return `#${p.map((v,i)=>Math.round(v*k+q[i]*(1-k)).toString(16).padStart(2,'0')).join('')}`;};
/** Theme colours that fall back to the light theme outside of the app, or the light ones as they are, for files and print. */
const live={of:(n:Name)=>`var(--cp-${n},${light[n]})`,mix:(a:string,k:number,b:string)=>`color-mix(in srgb,${a} ${Math.round(k*100)}%,${b})`};
const fixed={of:(n:Name)=>light[n] as string,mix:blend};

const wood='#c08a4a',water='#4f93a6',cloth='#7487b0',stone='#8b887f',leaf='#7d9a62';
const hues:Record<RoomUse,string>={
  living:wood,dining:wood,hall:wood,office:wood,cinema:cloth,gym:cloth,room:wood,kitchen:'#cf7f45',bedroom:cloth,bath:water,wc:water,laundry:water,
  closet:stone,storage:stone,safe:stone,garage:stone,tech:stone,stairs:wood,lift:stone,terrace:leaf,well:stone,void:stone,
};
/** The colour of a use, strong enough for a small patch beside its name. */
export const swatch=(use:RoomUse)=>live.mix(hues[use],.42,live.of('surface'));
/** The colour of the sheet that a blueprint is drawn on. */
export const blueprint='#173a5e';

/** `metre` is the width of a pixel in metres: then lines grow with the picture, as in a file. */
export function inkFor(tone:Tone,{print=false,metre}:{print?:boolean;metre?:number}={}):Ink{
  const pen:Ink['pen']=metre===undefined
    ?(width,...dash)=>({strokeWidth:width,vectorEffect:'non-scaling-stroke',...(dash.length?{strokeDasharray:dash.join(' ')}:{})})
    :(width,...dash)=>({strokeWidth:tidy(width*metre),...(dash.length?{strokeDasharray:dash.map(d=>tidy(d*metre)).join(' ')}:{})});
  if(tone==='blueprint'){
    const on=(k:number)=>blend('#ffffff',k,blueprint);
    return {tone,pen,wall:'#eef5fc',low:on(.34),floor:on(.05),line:'#b4cde6',soft:on(.42),hatch:on(.17),glass:'#a9d8fb',pane:on(.16),door:'#d5e5f5',water:on(.2),weave:on(.09),accent:'#ffd7a1',text:'#f3f8fd',muted:'#b9d0e6',halo:on(.05),tint:use=>use==='void'||use==='well'?blueprint:on(hues[use]===water?.09:.05)};
  }
  if(tone==='photo'){
    // White lines over a picture.
    const on=(k:number)=>`rgb(255 255 255 / ${k})`,sky='#c4e3f3';
    return {tone,pen,wall:'#ffffff',low:on(.5),floor:'none',line:on(.62),soft:on(.34),hatch:on(.2),glass:sky,pane:'rgb(196 227 243 / .4)',door:on(.7),water:on(.14),weave:on(.08),accent:'#ffd7a1',text:'#ffffff',muted:on(.8),halo:'none',tint:()=>'none'};
  }
  if(tone==='overlay'){
    // On a scanned drawing, which is black on white in both themes.
    const bronze='#b4601a',blue='#1c74ad',thin=(c:string,k:number)=>print?blend(c,k,'#ffffff'):`${c}${Math.round(k*255).toString(16).padStart(2,'0')}`;
    return {tone,pen,wall:thin(bronze,.62),low:thin(bronze,.3),floor:'none',line:thin(bronze,.85),soft:thin(bronze,.5),hatch:thin(bronze,.25),glass:blue,pane:thin(blue,.22),door:blue,water:thin(blue,.12),weave:thin(bronze,.1),accent:bronze,text:'#5b2f0c',muted:'#7a4a22',halo:thin('#ffffff',.85),tint:use=>thin(hues[use],.13)};
  }
  const {of,mix}=print?fixed:live,text=of('text'),surface=of('surface'),strong=of('border-strong'),line=mix(of('text-muted'),.4,strong);
  return {tone,pen,wall:text,low:mix(text,.2,surface),floor:surface,line,soft:mix(line,.55,surface),hatch:mix(strong,.24,surface),
    glass:of('accent'),pane:mix(of('accent'),.13,surface),door:mix(text,.78,surface),water:mix(water,.2,surface),weave:mix(wood,.2,surface),accent:of('accent'),text,muted:of('text-muted'),halo:surface,tint:use=>mix(hues[use],use==='void'?.03:.09,surface)};
}

const tidy=(n:number)=>Math.round(n*1e4)/1e4;
/** Path data of a row of points. */
export const trace=(points:readonly Pt[],closed=true)=>points.length?`M${points.map(([x,y])=>`${tidy(x)} ${tidy(y)}`).join('L')}${closed?'Z':''}`:'';
export const bar=(x:number,y:number,X:number,Y:number)=>trace([[x,y],[X,y],[X,Y],[x,Y]]);
export const ring=(x:number,y:number,rx:number,ry=rx)=>`M${tidy(x-rx)} ${tidy(y)}a${tidy(rx)} ${tidy(ry)} 0 1 0 ${tidy(2*rx)} 0a${tidy(rx)} ${tidy(ry)} 0 1 0 ${tidy(-2*rx)} 0Z`;
/** A box with rounded corners. */
export function soft(x:number,y:number,X:number,Y:number,r:number){
  const k=tidy(Math.max(0,Math.min(r,(X-x)/2,(Y-y)/2))),arc=(dx:number,dy:number)=>`a${k} ${k} 0 0 1 ${dx} ${dy}`;
  return k<.002?bar(x,y,X,Y):`M${tidy(x+k)} ${tidy(y)}H${tidy(X-k)}${arc(k,k)}V${tidy(Y-k)}${arc(-k,k)}H${tidy(x+k)}${arc(-k,-k)}V${tidy(y+k)}${arc(k,-k)}Z`;
}
