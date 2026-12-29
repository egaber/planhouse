import type { Flight,Piece,Pt,Room,Wall } from '../house/model';
import { areaOf,boundsOf,clamp,heartOf,inside,lengthOf } from '../house/geometry';
import { spanOf } from './areas';
import { flat } from './catalog';
import { dirOf,go } from './joints';
import { swings } from './openings';

export interface Label {at:Pt;/** Height of the name in metres. */size:number;name:string[];area?:string;sides?:string}
interface Box {x:number;y:number;u:number;v:number;/** How much it hurts to write there. */k?:number}
const known=new WeakMap<Room,{on:readonly unknown[];label:Label}>();

export const squareMetres=(area:number)=>`${area.toFixed(area<9.95?1:0)} m²`;
/** Sizes as they stand on a drawing, in metres. */
export const metres=(v:number)=>(Math.round(v*100)/100).toFixed(2);
export interface Around {pieces:readonly Piece[];flights:readonly Flight[];/** Stairs that arrive from below. */wells:readonly Flight[];walls:readonly Wall[]}
/** Name and size of a room, where they cover the least of what is drawn around them. `least` metres high, if there is room for that. */
export function labelFor(r:Room,{pieces,flights,wells,walls}:Around,sizes:boolean,least=0):Label{
  const old=known.get(r),on=[pieces,flights,wells.length?wells:0,walls,sizes,least];
  if(old&&old.on.every((v,i)=>v===on[i]))return old.label;
  const label=place(r,[...busy(r,pieces,[...flights,...wells]),...sweeps(walls),...standing(r,walls)],sizes,least);
  known.set(r,{on,label});
  return label;
}
const swept=new WeakMap<readonly Wall[],Box[]>();
/** Where the doors open. */
function sweeps(walls:readonly Wall[]):Box[]{
  let out=swept.get(walls);
  if(!out){
    out=walls.flatMap(w=>{
      const u=dirOf(w),n:Pt=[-u[1],u[0]];
      return w.openings.filter(o=>swings(o.kind)).map((o):Box=>{
        const r=o.kind==='double'?o.w/2:o.w,[x,y]=go(go(w.a,u,o.at+o.w/2),n,(o.side??1)*(w.t+r)/2),along=o.w/2,off=r/2;
        return {x,y,u:Math.abs(u[0])*along+Math.abs(u[1])*off,v:Math.abs(u[1])*along+Math.abs(u[0])*off};
      });
    });
    swept.set(walls,out);
  }
  return out;
}
function busy(r:Room,pieces:readonly Piece[],flights:readonly Flight[]):Box[]{
  const b=boundsOf(r.poly),out:Box[]=[];
  for(const p of pieces){
    if(flat(p.k)||p.x<b.x-1||p.x>b.X+1||p.y<b.y-1||p.y>b.Y+1)continue;
    const a=p.a*Math.PI/180,c=Math.abs(Math.cos(a)),s=Math.abs(Math.sin(a)),seats=p.k==='dining'?.4:0;
    out.push({x:p.x,y:p.y,u:(p.w*c+p.d*s)/2+seats,v:(p.d*c+p.w*s)/2+seats});
  }
  for(const f of flights)for(let i=1;i<f.path.length;i++){
    const [a,c]=[f.path[i-1],f.path[i]];
    out.push({x:(a[0]+c[0])/2,y:(a[1]+c[1])/2,u:Math.abs(a[0]-c[0])/2+f.w/2,v:Math.abs(a[1]-c[1])/2+f.w/2});
  }
  return out;
}
/** Walls that end inside of a room, or stand in it. */
function standing(r:Room,walls:readonly Wall[]):Box[]{
  const b=boundsOf(r.poly);
  return walls.flatMap(w=>{
    const l=lengthOf(w),u=dirOf(w),n=Math.min(Math.abs(u[0]),Math.abs(u[1]))<.01?1:Math.ceil(l/.3),half=l/n/2,across=Math.abs(u[0])*half+Math.abs(u[1])*w.t/2,up=Math.abs(u[1])*half+Math.abs(u[0])*w.t/2;
    return Array.from({length:n},(_,i):Box=>{const [x,y]=go(w.a,u,l*(i+.5)/n);return {x,y,u:across,v:up,k:4};}).filter(q=>q.x+q.u>b.x&&q.x-q.u<b.X&&q.y+q.v>b.y&&q.y-q.v<b.Y);
  });
}
/** One line, or two of about the same length. */
function split(name:string):string[]{
  const words=name.split(/\s+/);
  let best=[name],long=Infinity;
  for(let i=1;i<words.length;i++){
    const two=[words.slice(0,i).join(' '),words.slice(i).join(' ')],l=Math.max(...two.map(t=>t.length));
    if(l<long){long=l;best=two;}
  }
  return best;
}
const wide=(text:string,size:number)=>text.length*size*.55;
function place(r:Room,taken:readonly Box[],sizes:boolean,least:number):Label{
  const area=areaOf(r.poly),heart=heartOf(r.poly),b=boundsOf(r.poly),span=spanOf(r.poly);
  const full:Omit<Label,'at'|'size'|'name'>={...(r.use==='void'?{}:{area:squareMetres(area)}),...(sizes&&span.square?{sides:`${metres(span.w)} × ${metres(span.d)}`}:{})};
  // First two lines, then the name alone where it would become too small to read, then smaller.
  for(let size=Math.max(least,clamp(.13+.034*Math.sqrt(area),.16,.32));size>.1;size*=.84)for(const rest of size<Math.max(.14,least*.8)?[full,{}]:[full])for(const name of r.name.includes(' ')?[[r.name],split(r.name)]:[[r.name]]){
    const w=Math.max(...name.map(t=>wide(t,size)),wide(rest.area??'',size*.8),wide(rest.sides??'',size*.8))+.06,h=name.length*size*1.12+(rest.area?size:0)+(rest.sides?size:0);
    const at=w<b.X-b.x&&h<b.Y-b.y&&spot(r.poly,b,heart,w/2,h/2,taken);
    if(at)return {at,size,name,...rest};
  }
  return {at:heart.at,size:.1,name:split(r.name)};
}
function spot(poly:readonly Pt[],b:{x:number;y:number;X:number;Y:number},heart:{at:Pt;room:number},u:number,v:number,taken:readonly Box[]):Pt|undefined{
  const step=Math.max(.12,Math.sqrt((b.X-b.x)*(b.Y-b.y))/22);
  let best:Pt|undefined,cost=Infinity;
  const consider=(x:number,y:number)=>{
    for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1],[0,1],[0,-1],[1,0],[-1,0]])if(!inside(poly,x+i*(u+.04),y+j*(v+.04)))return;
    let c=Math.hypot(x-heart.at[0],y-heart.at[1])*.05;
    for(const q of taken){
      const p=Math.min(x+u,q.x+q.u)-Math.max(x-u,q.x-q.u),s=Math.min(y+v,q.y+q.v)-Math.max(y-v,q.y-q.v);
      if(p>0&&s>0)c+=(q.k??1)*(.12+p*s/(4*u*v));
    }
    if(c<cost-1e-9){cost=c;best=[x,y];}
  };
  consider(...heart.at);
  for(let x=b.x+u;x<=b.X-u+1e-6;x+=step)for(let y=b.y+v;y<=b.Y-v+1e-6;y+=step)consider(x,y);
  return best&&[Math.round(best[0]*100)/100,Math.round(best[1]*100)/100];
}
