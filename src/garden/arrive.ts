import { clamp,dist,mm,rect,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';
import { Field,widen } from './field';
import { findWay,legs,widthOf,type Way } from './routes';
import type { Door,Survey } from './survey';

/** A place for a car: its middle, the way the car faces as in the document, and its size. */
export interface Bay {x:number;y:number;a:number;w:number;l:number}
export interface WallRun {r:Rect;h:number}
/** Everything about the plot that does not depend on the layout of the garden: its walls, the way in and the places for cars. */
export interface Grounds {
  survey:Survey;
  F:Field;
  /** Inside the walls of the plot. The street side has its wall only where nothing comes in. */
  area:Rect;
  walls:WallRun[];
  /** From the street to the front door. */
  path?:Way;
  /** Paving before each door and tall window. */
  aprons:{door:Door;poly:Pt[]}[];
  /** From the street to a garage. */
  drives:Rect[];
  /** Up to four, the first ones to be used first. */
  bays:Bay[];
  /** The house alone. */
  built:Uint8Array;
  /** The house, its pits and all walls: nothing can be laid here. */
  solid:Uint8Array;
  /** Metres to the nearest of them. */
  room:Float32Array;
}
export const wallWidth=.2,yardWall=1.6,frontWall=1.05;
const bayWidth=2.5,bayLength=5;
const kerbLength=5.7,kerbWidth=2.35;

/** A strip before a door: `w` wide, from `near` to `far` metres out. */
export function before({at:[x,y],out:[u,v]}:Pick<Door,'at'|'out'>,w:number,near:number,far:number):Pt[]{
  const h=w/2,p=(s:number,d:number):Pt=>[mm(x+v*s+u*d),mm(y-u*s+v*d)];
  // Anticlockwise, whichever way the door faces.
  return [p(-h,far),p(-h,near),p(h,near),p(h,far)];
}
/** How far one can go straight on before something is in the way. */
export function reachOf(F:Field,solid:Uint8Array,[x,y]:Pt,[u,v]:Pt,most:number){
  for(let d=.06;d<most;d+=.05){const k=F.at(x+u*d,y+v*d);if(k<0||solid[k])return d<.12?0:d-.05;}
  return most;
}
/** The stretches of a line where a test holds. */
export function stretches(from:number,to:number,ok:(t:number)=>boolean,least=.3,step=.1):[number,number][]{
  const out:[number,number][]=[],n=Math.max(1,Math.round((to-from)/step)),at=(k:number)=>from+(to-from)*k/n;
  let start=-1;
  for(let k=0;k<=n;k++){
    const here=k<n&&ok(at(k+.5));
    if(here&&start<0)start=k;
    if(!here&&start>=0){if(at(k)-at(start)>=least-1e-6)out.push([at(start),at(k)]);start=-1;}
  }
  return out;
}

const known=new WeakMap<Survey,Grounds>();
export function groundsOf(s:Survey):Grounds{
  let g=known.get(s);
  if(!g)known.set(s,g=lay(s));
  return g;
}
function lay(s:Survey):Grounds{
  const {plot,house}=s,F=new Field(plot,Math.max(plot.X-plot.x,plot.Y-plot.y)>48?.2:.1),built=F.mask();
  for(const p of s.built)F.fill(built,p);
  const solid=built.slice(),t=wallWidth,walls:WallRun[]=[];
  // One can walk on a grating like on paving.
  for(const p of [...s.pits.filter(q=>!q.grate).map(q=>q.poly),...s.fences])F.fill(solid,p);
  const free=(x:number,y:number)=>{const k=F.at(x,y);return k>=0&&!built[k];};
  // Lower where the front garden is, and nowhere along the house itself.
  const side=(x:number,X:number,mid:number,beyond:number)=>{
    for(const [a,b] of stretches(plot.y,plot.Y,y=>free(mid,y)&&free(beyond,y))){
      const step=clamp(house.y,a,b);
      if(step-a>.05)walls.push({r:rect(x,a,X,step),h:frontWall});
      if(b-step>.05)walls.push({r:rect(x,step,X,b),h:yardWall});
    }
  };
  side(plot.x,plot.x+t,plot.x+.1,plot.x+.32);side(plot.X-t,plot.X,plot.X-.1,plot.X-.32);
  const [west,east]=[plot.x+.1,plot.X-.1].map(x=>walls.some(({r})=>x>r.x&&x<r.X&&r.Y>plot.Y-.05));
  for(const [a,b] of stretches(plot.x+(west?t:0),plot.X-(east?t:0),x=>free(x,plot.Y-.1)&&free(x,plot.Y-.32)))walls.push({r:rect(a,plot.Y-t,b,plot.Y),h:yardWall});
  for(const {r} of walls)F.fill(solid,[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]]);
  const area=rect(plot.x+(walls.some(w=>w.r.x===plot.x&&w.r.X<plot.x+.3)?t:0),plot.y,plot.X-(walls.some(w=>w.r.X===plot.X&&w.r.x>plot.X-.3)?t:0),plot.Y-(walls.some(w=>w.r.Y===plot.Y&&w.r.y>plot.Y-.3&&w.r.X-w.r.x>.3)?t:0));
  const room=F.distance(solid),path=arrival(s,F,solid,room);

  const aprons=s.doors.filter(d=>d.kind!=='window').map(door=>{
    const deep=reachOf(F,solid,door.at,door.out,2),front=s.welcome&&!s.welcome.porch&&s.welcome.door===door;
    const [w,far]=front?[Math.max(door.w+.7,1.7),1.6]:door.kind==='garage'?[door.w+.3,1.2]:[Math.max(door.w+.4,1.1),door.pass?1.15:.8];
    // A strip that is almost as deep as the garden there fills it.
    return {door,poly:before(door,w,0,deep<far+.45&&deep>.3?deep:far)};
  });
  const drives=s.doors.filter(d=>d.kind==='garage').flatMap(d=>driveOf(d,F,solid,room,plot)),keep=solid.slice();
  for(const {poly} of aprons)F.fill(keep,poly);
  for(const {x,y,X,Y} of [...drives,...path?legs(path).map(r=>widen(r,.12)):[]])F.fill(keep,[[x,y],[X,y],[X,Y],[x,Y]]);
  return {survey:s,F,area,walls,path,aprons,drives,bays:[...baysOn(drives,plot),...baysIn(F,F.sums(keep),area,plot,path)].slice(0,4),built,solid,room};
}
function arrival({plot,welcome:w}:Survey,F:Field,solid:Uint8Array,room:Float32Array):Way|undefined{
  if(!w)return;
  const deep=reachOf(F,solid,w.at,w.out,3),street=w.at[1]-plot.y;
  // A door right at the street needs no path.
  if(w.out[1]<-.9&&street<1.5)return street>.05?{line:[w.at,[w.at[0],plot.y]],w:Math.max(1.2,Math.min(w.w+.4,2))}:undefined;
  const off=clamp(deep/2,.12,.8),from:Pt=[mm(w.at[0]+w.out[0]*off),mm(w.at[1]+w.out[1]*off)],goal=(_x:number,y:number)=>y<plot.y+.26;
  for(const need of [.65,.5,.4,.3,.2]){
    const line=findWay(F,{from,out:w.out,goal,room,need});
    if(!line)continue;
    line[line.length-1]=[line[line.length-1][0],plot.y];
    return {line,w:clamp(widthOf(F,room,line),.6,1.35)};
  }
}
/** Straight to the street if possible, or around the house. */
function driveOf(d:Door,F:Field,solid:Uint8Array,room:Float32Array,plot:Rect):Rect[]{
  const h=d.w/2+.15,[x,y]=d.at,sums=F.sums(solid);
  if(d.out[1]<-.98){
    const r=rect(x-h,plot.y,x+h,y);
    if(!F.count(sums,widen(r,-.16)))return [r];
  }
  const off=Math.min(1.4,reachOf(F,solid,d.at,d.out,3)/2),line=off>.7?findWay(F,{from:[x+d.out[0]*off,y+d.out[1]*off],out:d.out,goal:(_x,v)=>v<plot.y+.26,room,need:1.2}):undefined;
  if(!line)return [];
  line[line.length-1]=[line[line.length-1][0],plot.y];
  return legs({line,w:2.6},off);
}
/** A drive to a garage has room for cars itself. */
function baysOn(drives:readonly Rect[],plot:Rect):Bay[]{
  return drives.filter(r=>r.y===plot.y&&r.X-r.x>=2.3&&r.Y-r.y>=bayLength-.2).flatMap(r=>{
    const abreast=Math.max(1,Math.floor((r.X-r.x+.1)/2.4)),w=Math.min(bayWidth,(r.X-r.x)/abreast);
    return Array.from({length:abreast},(_,i):Bay=>({x:mm((r.x+r.X)/2+(i-(abreast-1)/2)*w),y:mm(r.Y-Math.min(.1,r.Y-r.y-bayLength)-bayLength/2),a:0,w,l:bayLength}));
  });
}
function baysIn(F:Field,sums:Int32Array,area:Rect,plot:Rect,path?:Way):Bay[]{
  const y=plot.y+.04,depth=(row:number)=>y+(row+1)*bayLength+row*.05;
  const fits=(x:number,w:number,to:number)=>!F.count(sums,rect(x+.02,y,x+w-.02,to));
  const starts=(w:number,to:number)=>{
    const runs:[number,number][]=[];
    let last=-1e9;
    for(let x=area.x+.05;x<=area.X-w-.049;x+=.1)if(fits(x,w,to)){if(x-last>.11)runs.push([x,x]);else runs[runs.length-1][1]=x;last=x;}
    return runs;
  };
  const gate=path?.line.at(-1)![0];
  const pack=([a,b]:[number,number],w:number)=>{
    // From the boundary inward, so that the garden stays in one piece.
    const n=1+Math.floor((b-a+.02)/w),left=a<area.x+.2?true:b+w>area.X-.2?false:gate!==undefined&&gate>b;
    return Array.from({length:n},(_,i)=>left?a+i*w:b-i*w);
  };
  const runs=starts(bayWidth,depth(0)).map(r=>pack(r,bayWidth));
  // Two cars side by side where the least of the garden is lost, and others behind them.
  const roomy=runs.filter(r=>r.length>1).sort((p,q)=>p.length-q.length),first=roomy[0]??runs.sort((p,q)=>q.length-p.length)[0];
  if(first){
    const near=first.slice(0,2),behind=[1,2].flatMap(row=>near.filter(x=>fits(x,bayWidth,depth(row))).map(x=>({x,row})));
    return [...near.map(x=>({x,row:0})),...behind,...[...first.slice(2),...runs.filter(r=>r!==first).flat()].map(x=>({x,row:0}))]
      .map(({x,row})=>({x:mm(x+bayWidth/2),y:mm(depth(row)-bayLength/2),a:0,w:bayWidth,l:bayLength}));
  }
  return starts(kerbLength,y+kerbWidth).flatMap(r=>pack(r,kerbLength)).map(x=>({x:mm(x+kerbLength/2),y:mm(y+kerbWidth/2),a:90,w:kerbWidth,l:kerbLength}));
}
export const bayRect=(b:Bay)=>{const w=b.a%180?b.l:b.w,d=b.a%180?b.w:b.l;return rect(b.x-w/2,b.y-d/2,b.x+w/2,b.y+d/2);};
/** The bay that a car stands in. */
export const bayOf=(bays:readonly Bay[],at:{x:number;y:number})=>bays.findIndex(b=>Math.abs(b.x-at.x)<(b.a%180?b.l:b.w)/2&&dist([0,b.y],[0,at.y])<(b.a%180?b.w:b.l)/2);
