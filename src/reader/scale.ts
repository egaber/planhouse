import type { Line } from './lines';
import type { Sight } from './sight';

/** Brightest places of a heat map at half size, in pixels of the full picture. */
export function peaks(map:Uint8Array,w:number,h:number,least=90,reach=3):[number,number,number][]{
  const out:[number,number,number][]=[];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const v=map[y*w+x];
    if(v<least)continue;
    let top=true,sx=0,sy=0,all=0;
    for(let j=-reach;j<=reach&&top;j++)for(let i=-reach;i<=reach;i++){
      const X=x+i,Y=y+j;
      if(X<0||Y<0||X>=w||Y>=h)continue;
      const q=map[Y*w+X];
      if(q>v||q===v&&(j<0||j===0&&i<0)){top=false;break;}
      if(Math.abs(i)<3&&Math.abs(j)<3){sx+=q*i;sy+=q*j;all+=q;}
    }
    if(top)out.push([(x+.5+sx/all)*2,(y+.5+sy/all)*2,v]);
  }
  return out;
}

export type Unit='cm'|'mm'|'m'|'ft';
/** The lengths in metres that a figure on a dimension line can stand for. */
export function lengthsOf(text:string):{unit:Unit;metres:number}[]{
  const t=text.replace(/\s+/g,'').replace(/m$|m\.$/,'').replace(/,/g,'.');
  const feet=/^(\d{1,3})'-?(?:(\d{1,2})(?:\d\/\d)?["']{0,2})?$/.exec(t),inches=/^(\d{1,3})"$/.exec(t);
  if(feet)return [{unit:'ft',metres:(+feet[1]*12+ +(feet[2]??0))*.0254}];
  if(inches)return [{unit:'ft',metres:+inches[1]*.0254}];
  if(/^\d{1,3}\.\d{1,3}$/.test(t)){
    const v=+t;
    // 1.200 is a thousand millimetres with a point as often as it is a metre.
    return v>=.05&&v<60?[{unit:'m',metres:v}]:[];
  }
  if(!/^\d{1,5}$/.test(t)||t.length>1&&t[0]==='0')return [];
  const v=+t,out:{unit:Unit;metres:number}[]=[];
  if(v>=5&&v<=6000)out.push({unit:'cm',metres:v/100});
  if(v>=50)out.push({unit:'mm',metres:v/1000});
  return out;
}

/** Both sides of a room in metres, as written in it: 3.20 x 4.10, 320x410, 14'0" x 12'8" or 12x14 in feet. */
export function sidesOf(text:string):[number,number]|undefined{
  const m=/^(.+?)[x*](.+)$/.exec(text.toLowerCase().replace(/\s+/g,'').replace(/(?:mts?|cm|ft|m)\.?$/,'').replace(/(?:m|cm|ft)(?=x)/,''));
  if(!m)return;
  const whole=/^\d{1,2}$/,small=(v:number)=>v>=.7&&v<=30;
  // Bare figures below a hundred are feet: nobody writes a room of 12 by 14 metres that way.
  if(whole.test(m[1])&&whole.test(m[2])){const [a,b]=[+m[1]*.3048,+m[2]*.3048];return small(a)&&small(b)?[a,b]:undefined;}
  const one=(t:string)=>{
    // 10'0" loses its first mark easily.
    const inch=/^(\d{1,2})['"-]{1,2}(\d{1,2})["']{0,2}$/.exec(t)??/^(\d{1,2})(\d)["']{1,2}$/.exec(t.length>3?t:'');
    return inch&&+inch[2]<12?[{unit:'ft' as Unit,metres:(+inch[1]*12+ +inch[2])*.0254}]:lengthsOf(t);
  },p=one(m[1]),q=one(m[2]);
  for(const a of p)for(const b of q)if(a.unit===b.unit&&small(a.metres)&&small(b.metres))return [a.metres,b.metres];
}

interface Vote {log:number;weight:number;unit:Unit;line:number}
export interface Scale {/** Pixels per metre. */ppm:number;/** 0 to 1 */sure:number;/** How many figures agree. */agree:number;unit?:Unit}
/**
 * Every figure between two ticks tells how many pixels a metre has. Many are misread or belong
 * to other ticks, but only the right scale gets the votes of most of them.
 */
export function scaleOf(sight:Sight,lines:readonly Line[],prior=sight.guess):Scale{
  const {hw,hh,w,h,wall,window,door}=sight,ticks=peaks(sight.tick,hw,hh),votes:Vote[]=[],spread=.85;
  const figures=lines.map((line,i)=>({line,i,lengths:lengthsOf(line.text)})).filter(f=>f.lengths.length&&f.line.sure>.35);
  const add=(px:number,f:typeof figures[number],weight:number)=>{
    for(const {unit,metres} of f.lengths){
      const log=Math.log2(px/metres);
      if(prior&&Math.abs(log-Math.log2(prior))>spread)continue;
      votes.push({log,weight:weight*f.line.sure*Math.min(1,Math.sqrt(metres/1.2)),unit,line:f.i});
    }
  };
  for(const f of figures){
    const {x,y,angle,h:tall,w:long}=f.line,c=Math.cos(angle),s=Math.sin(angle),near:{at:number;off:number;v:number}[]=[];
    for(const [tx,ty,v] of ticks){
      const dx=tx-x,dy=ty-y,off=dy*c-dx*s;
      if(Math.abs(off)<tall*1.9)near.push({at:dx*c+dy*s,off,v});
    }
    for(const a of near)for(const b of near){
      if(a.at>-long*.1||b.at<long*.1||Math.abs(a.off-b.off)>tall*.4)continue;
      const away=Math.abs(a.at+b.at)/(b.at-a.at),line=(a.off+b.off)/2,weak=Math.min(a.v,b.v);
      if(away>.3)continue;
      // The next ticks on the same line count most. Strokes of the figure itself are none.
      let between=0;
      for(const t of near)if(t.at>a.at+2&&t.at<b.at-2&&Math.abs(t.off-line)<tall*.35&&t.v>weak*.7&&Math.abs(t.at)>long*.5)between++;
      if(between<4)add(b.at-a.at,f,(1-away/.3)*Math.min(1,weak/130)*(b.at-a.at<long?.5:1)/(1+between));
    }
    // A figure in a room often tells how far its walls are apart.
    for(const side of [-.9,0,.9]){
      const reach=[-1,1].map(d=>{
        for(let k=long*.3;k<2400;k++){
          const X=Math.floor(x+c*d*k-s*side*tall),Y=Math.floor(y+s*d*k+c*side*tall);
          if(X<0||Y<0||X>=w||Y>=h)return 0;
          const q=Y*w+X;
          if(wall[q]+window[q]+door[q]>128)return k;
        }
        return 0;
      });
      if(reach[0]&&reach[1])add(reach[0]+reach[1],f,.25);
    }
  }
  if(!votes.length)return {ppm:prior,sure:0,agree:0};
  const wide=.022;
  let best={score:0,log:Math.log2(prior||56),unit:undefined as Unit|undefined};
  for(const v of votes){
    // One figure has one voice, however many ticks are around it.
    const heard=new Map<number,number>();
    for(const o of votes)if(o.unit===v.unit&&Math.abs(o.log-v.log)<wide*2)heard.set(o.line,Math.max(heard.get(o.line)??0,o.weight*(1-Math.abs(o.log-v.log)/(wide*2))));
    let score=0;
    for(const x of heard.values())score+=x;
    if(prior)score*=1-.25*Math.min(1,Math.abs(v.log-Math.log2(prior))/spread);
    if(score>best.score)best={score,log:v.log,unit:v.unit};
  }
  const mine=votes.filter(v=>v.unit===best.unit&&Math.abs(v.log-best.log)<wide*1.6).sort((a,b)=>a.log-b.log),half=mine.reduce((s,v)=>s+v.weight,0)/2,agree=new Set(mine.map(v=>v.line)).size;
  let sum=0,log=best.log;
  for(const v of mine)if((sum+=v.weight)>=half){log=v.log;break;}
  const asked=new Set(votes.filter(v=>v.unit===best.unit).map(v=>v.line)).size;
  // Two or three figures can agree by chance, unless the shapes say the same.
  const near=prior?Math.max(0,1-Math.abs(log-Math.log2(prior))/.5):0,sure=Math.min(1,(agree-1)/(agree<4?9-5*near:5))*Math.min(1,agree/Math.max(3,asked)*2);
  return sure>.3?{ppm:2**log,agree,unit:best.unit,sure}:{ppm:prior||2**log,agree,sure:0};
}
