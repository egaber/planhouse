import type { Pt } from './model';

/**
 * Floors, ceilings and roofs are areas laid over one another: the last one wins. They are cut
 * into flat bands with straight sides, which works for slanted walls as well as square ones.
 */
export interface Area<T> {poly:readonly Pt[];/** null cuts a hole. */tag:T|null}
/** A piece between two levels y < Y. Left side from (x0,y) to (x1,Y), right side from (X0,y) to (X1,Y). */
export interface Trap<T> {y:number;Y:number;x0:number;x1:number;X0:number;X1:number;tag:T}
export interface Edge {a:Pt;b:Pt;/** Points away from the area. */out:Pt}

const fine=(v:number)=>Math.round(v*1e5)/1e5;
interface Side {x0:number;x1:number;mid:number;area:number;into:boolean}

/** `resolve` decides about overlaps in another way: it gets the areas at hand, lowest first. */
export function layAreas<T>(areas:readonly Area<T>[],resolve?:(at:readonly number[])=>T|null):Trap<T>[]{
  const polys=areas.map(a=>a.poly.map(([x,y]):Pt=>[fine(x),fine(y)]));
  const ys=new Set<number>(),slanted:[Pt,Pt][]=[],upright:[Pt,Pt][]=[];
  for(const p of polys)for(let i=0;i<p.length;i++){
    const a=p[i],b=p[(i+1)%p.length];
    ys.add(a[1]);
    if(a[1]===b[1])continue;
    (a[0]===b[0]?upright:slanted).push(a[1]<b[1]?[a,b]:[b,a]);
  }
  // Sides that cross inside a band would swap places: start a new band there.
  slanted.forEach((s,i)=>{
    // Not rounded: where a side is almost level, a hair's breadth in y is a hand's breadth in x.
    for(const q of [...slanted.slice(i+1),...upright]){const y=crossing(s,q);if(y!==undefined)ys.add(y);}
  });
  const levels=[...ys].sort((a,b)=>a-b),out:Trap<T>[]=[];
  for(let k=1;k<levels.length;k++){
    const y=levels[k-1],Y=levels[k];
    if(Y-y<1e-9)continue;
    const m=(y+Y)/2,sides:Side[]=[];
    polys.forEach((p,area)=>{
      const cuts:Side[]=[];
      for(let i=0;i<p.length;i++){
        const [a,b]=p[i],[c,d]=p[(i+1)%p.length];
        if(b>m===d>m)continue;
        const at=(v:number)=>a===c?a:a+(c-a)*(v-b)/(d-b);
        cuts.push({x0:at(y),x1:at(Y),mid:at(m),area,into:false});
      }
      cuts.sort((q,r)=>q.mid-r.mid).forEach((c,i)=>{c.into=i%2===0;});
      sides.push(...cuts);
    });
    sides.sort((a,b)=>a.mid-b.mid);
    const open=new Set<number>();
    let last:Trap<T>|undefined;
    for(let i=0;i<sides.length;i++){
      const s=sides[i];
      if(s.into)open.add(s.area);else open.delete(s.area);
      const n=sides[i+1];
      if(!n||n.mid-s.mid<1e-6)continue;
      const at=[...open].sort((a,b)=>a-b),tag=resolve?resolve(at):at.length?areas[at[at.length-1]].tag:null;
      if(tag===null){last=undefined;continue;}
      if(last&&last.tag===tag&&Math.abs(last.X0-s.x0)<1e-6&&Math.abs(last.X1-s.x1)<1e-6){last.X0=n.x0;last.X1=n.x1;continue;}
      last={y,Y,x0:s.x0,x1:s.x1,X0:n.x0,X1:n.x1,tag};
      out.push(last);
    }
  }
  return stack(out);
}
function crossing([a,b]:[Pt,Pt],[c,d]:[Pt,Pt]){
  const lo=Math.max(a[1],c[1]),hi=Math.min(b[1],d[1]);
  if(hi-lo<1e-6)return;
  const at=(p:Pt,q:Pt,y:number)=>p[0]+(q[0]-p[0])*(y-p[1])/(q[1]-p[1]),g=at(a,b,lo)-at(c,d,lo),h=at(a,b,hi)-at(c,d,hi);
  if(Math.abs(g)<1e-6||Math.abs(h)<1e-6||g>0===h>0)return;
  return lo+(hi-lo)*g/(g-h);
}
/** Join pieces that continue straight up with the same finish. */
function stack<T>(traps:Trap<T>[]){
  const out:Trap<T>[]=[],tops=new Map<string,Trap<T>>();
  const key=(y:number,l:number,r:number)=>`${fine(y)}/${fine(l)}/${fine(r)}`;
  for(const t of traps){
    const below=tops.get(key(t.y,t.x0,t.X0)),slope=(q:Trap<T>,l:'x'|'X')=>(q[`${l}1`]-q[`${l}0`])/(q.Y-q.y);
    if(below&&below.tag===t.tag&&Math.abs(slope(below,'x')-slope(t,'x'))<1e-6&&Math.abs(slope(below,'X')-slope(t,'X'))<1e-6){
      tops.delete(key(below.Y,below.x1,below.X1));
      below.Y=t.Y;below.x1=t.x1;below.X1=t.X1;
      tops.set(key(below.Y,below.x1,below.X1),below);
      continue;
    }
    out.push(t);tops.set(key(t.Y,t.x1,t.X1),t);
  }
  return out;
}

export function inTrap(t:Trap<unknown>,x:number,y:number){
  if(y<t.y||y>t.Y)return false;
  const k=(y-t.y)/(t.Y-t.y);
  return x>=t.x0+(t.x1-t.x0)*k-1e-9&&x<=t.X0+(t.X1-t.X0)*k+1e-9;
}
export const trapAt=<T>(traps:readonly Trap<T>[],x:number,y:number)=>traps.find(t=>inTrap(t,x,y));
export const trapArea=(t:Trap<unknown>)=>(t.Y-t.y)*((t.X0-t.x0)+(t.X1-t.x1))/2;
export const totalArea=(traps:readonly Trap<unknown>[])=>traps.reduce((s,t)=>s+trapArea(t),0);

/** Corners of a piece including those of its neighbours that lie on its sides, so that meshes have no cracks. */
export function cornersIn(t:Trap<unknown>,all:readonly Trap<unknown>[]):Pt[]{
  const low=new Set<number>(),high=new Set<number>(),left=new Set<number>(),right=new Set<number>();
  const at=(y:number,a:number,b:number)=>a+(b-a)*(y-t.y)/(t.Y-t.y);
  for(const q of all){
    if(q===t||q.Y<t.y-1e-6||q.y>t.Y+1e-6)continue;
    for(const [x,y] of [[q.x0,q.y],[q.X0,q.y],[q.x1,q.Y],[q.X1,q.Y]] as Pt[]){
      if(Math.abs(y-t.y)<1e-6){if(x>t.x0+1e-5&&x<t.X0-1e-5)low.add(x);}
      else if(Math.abs(y-t.Y)<1e-6){if(x>t.x1+1e-5&&x<t.X1-1e-5)high.add(x);}
      else if(y>t.y&&y<t.Y){
        if(Math.abs(x-at(y,t.x0,t.x1))<1e-5)left.add(y);
        else if(Math.abs(x-at(y,t.X0,t.X1))<1e-5)right.add(y);
      }
    }
  }
  const up=(s:Set<number>)=>[...s].sort((a,b)=>a-b),down=(s:Set<number>)=>[...s].sort((a,b)=>b-a);
  const p:Pt[]=[[t.x0,t.y],...up(low).map((x):Pt=>[x,t.y]),[t.X0,t.y],...up(right).map((y):Pt=>[at(y,t.X0,t.X1),y]),
    [t.X1,t.Y],...down(high).map((x):Pt=>[x,t.Y]),[t.x1,t.Y],...down(left).map((y):Pt=>[at(y,t.x0,t.x1),y])];
  return p.filter((a,i)=>{const b=p[(i+1)%p.length];return Math.abs(a[0]-b[0])>1e-6||Math.abs(a[1]-b[1])>1e-6;});
}

/** Outline of an area made of pieces, as straight edges with the area on their left. */
export function outline(traps:readonly Trap<unknown>[]):Edge[]{
  const edges:Edge[]=[];
  const spans=(y:number,above:boolean)=>merge(traps.flatMap((t):[number,number][]=>above?Math.abs(t.y-y)<1e-6?[[t.x0,t.X0]]:[]:Math.abs(t.Y-y)<1e-6?[[t.x1,t.X1]]:[]).filter(([a,b])=>b-a>1e-6));
  for(const y of new Set(traps.flatMap(t=>[t.y,t.Y]))){
    // Pieces may pass a level that starts or ends another one; those cover it too.
    const through=traps.filter(t=>t.y<y-1e-6&&t.Y>y+1e-6).map((t):[number,number]=>{const k=(y-t.y)/(t.Y-t.y);return [t.x0+(t.x1-t.x0)*k,t.X0+(t.X1-t.X0)*k];});
    const up=merge([...spans(y,true),...through]),down=merge([...spans(y,false),...through]);
    for(const [a,b] of without(up,down))edges.push({a:[a,y],b:[b,y],out:[0,-1]});
    for(const [a,b] of without(down,up))edges.push({a:[b,y],b:[a,y],out:[0,1]});
  }
  // Sides: cut at every level where another piece begins, and keep the parts with nothing beside them.
  for(const t of traps)for(const right of [false,true]){
    const [l,h]=right?[t.X0,t.X1]:[t.x0,t.x1],cuts=[...new Set([t.y,t.Y,...traps.flatMap(q=>[q.y,q.Y]).filter(y=>y>t.y+1e-6&&y<t.Y-1e-6)])].sort((a,b)=>a-b);
    const at=(y:number)=>l+(h-l)*(y-t.y)/(t.Y-t.y),len=Math.hypot(h-l,t.Y-t.y),out:Pt=right?[(t.Y-t.y)/len,-(h-l)/len]:[-(t.Y-t.y)/len,(h-l)/len];
    for(let i=1;i<cuts.length;i++){
      const y=cuts[i-1],Y=cuts[i];
      // Beside this piece lies another one if its near side runs along here, in the same direction.
      const near=(q:Trap<unknown>,v:number)=>{const k=(v-q.y)/(q.Y-q.y);return right?q.x0+(q.x1-q.x0)*k:q.X0+(q.X1-q.X0)*k;},dx=at(Y)-at(y),dy=Y-y;
      if(traps.some(q=>{
        if(q===t||q.y>y+1e-9||q.Y<Y-1e-9)return false;
        const p=near(q,y),P=near(q,Y),length=Math.hypot(dx,dy)*Math.hypot(P-p,dy);
        return Math.abs((p-at(y))*out[0])<1e-4&&Math.abs((P-at(Y))*out[0])<1e-4&&(P-p)*dx+dy*dy>.9998*length;
      }))continue;
      edges.push(right?{a:[at(y),y],b:[at(Y),Y],out}:{a:[at(Y),Y],b:[at(y),y],out});
    }
  }
  return chain(edges);
}
function merge(list:[number,number][]){
  const out:[number,number][]=[];
  for(const [a,b] of list.sort((p,q)=>p[0]-q[0])){
    const last=out.at(-1);
    if(last&&a<=last[1]+1e-6)last[1]=Math.max(last[1],b);else out.push([a,b]);
  }
  return out;
}
function without(from:[number,number][],holes:[number,number][]){
  let out=from.map((s):[number,number]=>[...s]);
  for(const [a,b] of holes)out=out.flatMap(([l,h]):[number,number][]=>b<=l||a>=h?[[l,h]]:[[l,Math.min(h,a)],[Math.max(l,b),h]]).filter(([l,h])=>h-l>1e-5);
  return out;
}
/** Join edges that run on in the same direction. */
function chain(edges:Edge[]):Edge[]{
  const near=(p:Pt,q:Pt)=>Math.abs(p[0]-q[0])<1e-4&&Math.abs(p[1]-q[1])<1e-4,left=[...edges],out:Edge[]=[];
  while(left.length){
    let e=left.pop()!;
    for(let again=true;again;){
      again=false;
      for(let i=0;i<left.length;i++){
        const f=left[i];
        if(Math.abs(e.out[0]-f.out[0])>1e-4||Math.abs(e.out[1]-f.out[1])>1e-4)continue;
        if(near(e.b,f.a))e={...e,b:f.b};else if(near(f.b,e.a))e={...e,a:f.a};else continue;
        left.splice(i,1);again=true;break;
      }
    }
    // A splinter that a longer edge has run past would lead astray.
    if(Math.hypot(e.b[0]-e.a[0],e.b[1]-e.a[1])>2e-4)out.push(e);
  }
  return out;
}
/** The outline as closed loops: anticlockwise around the area, clockwise around its holes. */
export function loops(edges:readonly Edge[]):Pt[][]{
  const left=[...edges],out:Pt[][]=[];
  while(left.length){
    const first=left.pop()!,loop:Pt[]=[first.a];
    let end=first.b;
    for(;;){
      let i=-1,nearest=1e-3;
      left.forEach((e,k)=>{const d=Math.max(Math.abs(e.a[0]-end[0]),Math.abs(e.a[1]-end[1]));if(d<nearest){nearest=d;i=k;}});
      if(i<0)break;
      loop.push(end);end=left.splice(i,1)[0].b;
    }
    if(loop.length>2)out.push(loop);
  }
  return out;
}
/** Pieces of one area that hang together. Pieces of the same band never touch each other. */
export function components<T>(traps:readonly Trap<T>[]):Trap<T>[][]{
  const parent=traps.map((_,i)=>i),find=(i:number):number=>parent[i]===i?i:parent[i]=find(parent[i]);
  const tops=new Map<number,number[]>();
  traps.forEach((t,i)=>{const k=Math.round(t.Y*1e4);tops.set(k,[...tops.get(k)??[],i]);});
  traps.forEach((t,i)=>{
    for(const j of tops.get(Math.round(t.y*1e4))??[])
      if(Math.min(t.X0,traps[j].X1)-Math.max(t.x0,traps[j].x1)>.004)parent[find(i)]=find(j);
  });
  const groups=new Map<number,Trap<T>[]>();
  traps.forEach((t,i)=>{const k=find(i);groups.set(k,[...groups.get(k)??[],t]);});
  return [...groups.values()];
}
