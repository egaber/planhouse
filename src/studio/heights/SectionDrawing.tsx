import type { House } from '../../house/model';
import { eyeHeight } from '../../house/nav';
import { heightsOf,type Ceiling } from './heights';

const line=(x:number,y:number,X:number,Y:number)=>`M${x} ${y}L${X} ${Y}`,box=(x:number,y:number,w:number,h:number)=>`M${x} ${y}h${w}v${h}h${-w}z`;
const metres=(cm:number)=>`${(cm/100).toFixed(2)} m`;
/** A section through one floor at its outer wall, to scale. Everything in centimetres, the finished floor at 0. */
export function SectionDrawing({house,level,ceiling:c}:{house:House;level:number;ceiling:Ceiling}){
  const f=house.floors[level],rise=f.rise*100,clear=f.clear*100,ground=level===house.ground,person=house.design.personHeight??160,eye=eyeHeight(person)*100;
  const finished=ground?c.finished*100:clear,lowered=ground&&c.on,W=430,wall=26,inner=wall+(lowered?c.gap:0),font=20,{top,open}=heightsOf(house,level);
  // Under rafters the roof starts on the wall. It is cut off where the drawing ends.
  const pitch=house.roof.pitch/100,over=Math.min(48,house.roof.eaves*100),end=Math.min(W,130/pitch),slope=(x:number)=>-clear-pitch*x,above=open?-slope(end)+26:rise;
  // The tallest opening of this floor stands for its windows.
  const openings=f.walls.filter(w=>w.kind==='wall').flatMap(w=>w.openings.filter(o=>o.kind==='window'||o.kind==='sliding')),tall=[...openings].sort((a,b)=>b.sill+b.h-a.sill-a.h)[0];
  const glass=ground&&c.glass?{low:0,top:c.glass.top*100}:tall?{low:tall.sill*100,top:Math.min(clear,(tall.sill+tall.h)*100)}:undefined;
  const right=W+14,far=W+62,left=-20,px=250,k=person/160,said=[...open?[`Walls ${metres(clear)} high, open up to the rafters`]:[`Floor to ${top?'roof':'floor'} ${metres(rise)}`,`clear height ${metres(clear)}`],...lowered?[`lowered ceiling at ${metres(finished)}`]:[],...glass?[`top of the glass at ${metres(glass.top)}`]:[],`a person of ${person} centimetres`].join(', ');
  const measure=(x:number,low:number,top:number,text:string)=>top-low>4&&<g key={text}>
    <path d={line(x,-low,x,-top)+line(x-5,-low,x+5,-low)+line(x-5,-top,x+5,-top)} stroke="var(--cp-text-muted)" strokeWidth="1.3"/>
    <text transform={`translate(${x+font*.98} ${-(low+top)/2}) rotate(-90)`} textAnchor="middle" fontSize={font} fontWeight="600" fill="var(--cp-text)">{text}</text>
  </g>;
  return <svg className="toolDrawing sectionDrawing" viewBox={`-74 ${-above-16} ${W+74+88} ${above+44}`} role="img" aria-label={`Section of ${f.name}, to scale. ${said}.`}>
    <defs><linearGradient id="section-led" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stopColor="var(--cp-warning)" stopOpacity=".75"/><stop offset="1" stopColor="var(--cp-warning)" stopOpacity="0"/></linearGradient></defs>
    {level<house.ground?<path d={box(-74,-above-16,74,above+44)} fill="var(--cp-text-muted)" opacity=".16"/>:ground&&<path d={line(-74,2,0,2)} stroke="var(--cp-success,var(--cp-text-muted))" strokeWidth="4"/>}
    <path d={box(0,0,W,20)+(open?`M${-over} ${slope(-over)}L${end} ${slope(end)}v-22L${-over} ${slope(-over)-22}z`:box(0,-rise,W,rise-clear))} fill="var(--cp-text-muted)" opacity=".55"/>
    <path d={glass?box(0,-glass.low,wall,glass.low)+box(0,-clear,wall,clear-glass.top):box(0,-clear,wall,clear)} fill="var(--cp-text-muted)" opacity=".75"/>
    {glass&&<><path d={box(wall/2-3,-glass.top,6,glass.top-glass.low)} fill="color-mix(in srgb,#7fb4c9 55%,var(--cp-surface))" stroke="var(--cp-text-muted)" strokeWidth="1"/>
      <path d={line(left-8,-glass.top,wall/2,-glass.top)} stroke="var(--cp-accent)" strokeWidth="1.4" strokeDasharray="4 3"/>
      <text transform={`translate(${left-12} ${-(glass.low+glass.top)/2}) rotate(-90)`} textAnchor="middle" fontSize={font} fontWeight="600" fill="var(--cp-accent)">Glass {metres(glass.top)}</text></>}
    {lowered&&<>
      {c.led.on&&<path d={box(wall,-clear,c.gap,clear-finished+26)} fill="url(#section-led)"/>}
      <path d={box(inner,-clear,W-inner,clear-finished)} fill="var(--cp-surface)" stroke="var(--cp-border-strong)" strokeWidth="1"/>
      <path d={line(inner,-finished,W,-finished)} stroke="var(--cp-text)" strokeWidth="3.5"/>
      {c.led.on&&<path d={box(inner-3,-finished-6,4,6)} fill="var(--cp-warning)"/>}
      {c.curtains.on&&<path d={`M${wall+c.gap/2} ${-clear+3}${Array.from({length:12},(_,i)=>`q${i%2?-7:7} ${(clear-8)/24} 0 ${(clear-8)/12}`).join('')}`} fill="none" stroke="var(--cp-text)" strokeWidth="2.4"/>}
    </>}
    <g fill="var(--cp-text)" opacity=".82" transform={`translate(${px} 0) scale(${k})`}>
      <circle cx="0" cy="-149" r="10.5"/><path d="M-16-131q16-9 32 0l5 54q.6 5-4 5l-4-37v45l2 63q0 4-4 4h-7l-4-58-4 58h-7q-4 0-4-4l2-63v-45l-4 37q-4.600 0-4-5z"/>
    </g>
    <path d={line(wall+6,-eye,px-13*k,-eye)} stroke="var(--cp-text-muted)" strokeWidth="1.2" strokeDasharray="7 5"/>
    <text x={px-24*k} y={-eye-6} textAnchor="end" fontSize={font*.92} fill="var(--cp-text-muted)">Eyes {metres(eye)}</text>
    {measure(right,0,finished,metres(finished))}{!open&&measure(far,0,rise,metres(rise))}
  </svg>;
}
