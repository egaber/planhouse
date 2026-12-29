import type { House,Pt,Roof } from './model';
import { areaOf,boundsOf,corners,dist,inside,offsetPolygon,rect,rotate,signedArea,tidy,unit } from './geometry';
import { components,layAreas,loops,outline,totalArea,type Trap } from './regions';
import { levelPlan,outdoor,type LevelPlan } from './shell';

/**
 * A pitched roof over an outline of any shape. A plane rises from every eave. Around an outward corner
 * the lower of two planes counts, around an inward corner the higher one; so hips, ridges and valleys
 * come about by themselves. A gable has no plane of its own: the planes beside it run through to it.
 */
export interface Side {a:Pt;b:Pt;l:number;/** Along the eave, with the house on the left, and into the house. */u:Pt;n:Pt;gable:boolean}
/** What one side covers. Bands are in its own metres: x along the wall from `a`, y inwards from the wall. */
export interface Slope {side:number;loops:Pt[][];bands:Trap<1>[]}
/** Lines where two slopes meet, and the edges that show at a gable, from the lower end to the higher. */
export interface Crease {a:Pt;b:Pt;kind:'ridge'|'hip'|'valley'|'verge';sides:[number,number?]}
export interface RoofPart {
  sides:Side[];
  /** The outline and its courtyards, as indices of sides. */
  rings:number[][];
  slopes:Slope[];
  creases:Crease[];
  /** How far a point lies above the eaves for a pitch of 100%, and the side that covers it. */
  over(x:number,y:number):{h:number;side:number};
}
export interface RoofPlan {
  parts:RoofPart[];
  /** Rise over run, the overhang, and the height at which the lining meets the outside of the walls, above the top floor. */
  pitch:number;eaves:number;base:number;
  vaulted:boolean;
  /** Height of the lining, and of the highest ridge without its tiles, above the top floor. */
  height(x:number,y:number):number;
  top:number;
}

type Rule=number|{least:boolean;parts:readonly Rule[]};
const cross=(u:Pt,v:Pt)=>u[0]*v[1]-u[1]*v[0],dot=(u:Pt,v:Pt)=>u[0]*v[0]+u[1]*v[1];
const away=(s:Pick<Side,'a'|'n'>,x:number,y:number)=>(x-s.a[0])*s.n[0]+(y-s.a[1])*s.n[1];
export const pointOn=(s:Side,x:number,y:number):Pt=>[s.a[0]+s.u[0]*x+s.n[0]*y,s.a[1]+s.u[1]*x+s.n[1]*y];

// ---- The outline ---------------------------------------------------------------------------

/** Steps in the wall that a roof passes over, in metres. */
export const jog=.62;
/** An outline without the hairline cracks that remain between two walls in a corner. */
export function whole(loop:readonly Pt[],eps=.01):Pt[]{
  let p=tidy(loop,eps);
  for(;;){
    const n=p.length,crack=p.findIndex((b,i)=>{
      const a=p[(i+n-1)%n],c=p[(i+1)%n],u=unit(a,b),v=unit(b,c);
      return dot(u,v)<-.9&&(dist(a,c)<2*eps||Math.abs(cross(u,v))*Math.min(dist(a,b),dist(b,c))<eps);
    });
    if(crack<0||n<4)return p;
    p=tidy(p.filter((_,i)=>i!==crack),eps);
  }
}
/** An outline without its small steps, chamfers and niches. It never gets smaller. */
export function plainOutline(loop:readonly Pt[],least=jog):Pt[]{
  let p=whole(loop);
  for(let turn=0;turn<60&&p.length>4;turn++){
    const n=p.length,at=(i:number)=>p[(i+n)%n],dir=(i:number)=>unit(at(i),at(i+1));
    const short=p.map((_,i)=>i).filter(i=>dist(at(i),at(i+1))<least).sort((i,j)=>dist(at(i),at(i+1))-dist(at(j),at(j+1)));
    let next:Pt[]|undefined;
    for(const i of short){
      const [before,here,after]=[dir(i-1),dir(i),dir(i+1)],first=cross(before,here),second=cross(here,after),turnBack=dot(before,after);
      // Leave out the corners from `from` on and put one in their place, where two of the sides meet.
      const join=(from:number,count:number,l:number,m:number)=>{
        const q=meet(at(l),dir(l),at(m),dir(m));
        if(q)next=[q,...Array.from({length:n-count},(_,k)=>at(from+count+k))];
      };
      if(Math.abs(cross(before,after))<.2&&turnBack>0){
        // A step: carry on along the outer one of the two walls.
        if(first>0)join(i,3,i-1,i+2);else join(i-1,3,i-2,i+1);
      }else if(Math.abs(cross(before,after))<.2){
        // A niche is covered, a pillar keeps its own bit of roof.
        if(first>0||second>0)continue;
        if(dist(at(i-1),at(i))<=dist(at(i+1),at(i+2)))join(i-1,3,i-2,i+1);else join(i,3,i-1,i+2);
      }else if(first*second>0)join(i,2,i-1,i+1);
      if(next)break;
    }
    const tidied=next&&tidy(next,.01);
    if(!tidied||tidied.length<4||Math.sign(signedArea(tidied))!==Math.sign(signedArea(p)))break;
    p=tidied;
  }
  return p;
}
/** Sides that are all but square to the longest one become so, and every corner lies exactly where two of them meet. */
export function squared(p:readonly Pt[]):Pt[]{
  const ends=p.map((a,i)=>[a,p[(i+1)%p.length]] as const),[a,b]=ends.reduce((m,e)=>dist(...e)>dist(...m)?e:m),near=(u:Pt,v:Pt)=>Math.abs(cross(u,v))<.006&&dot(u,v)>0;
  const turns=(u:Pt):Pt[]=>[u,[-u[1],u[0]],[-u[0],-u[1]],[u[1],-u[0]]],plain=turns([1,0]),main=plain.find(v=>near(unit(a,b),v))??unit(a,b),ways=turns(main);
  const lines=ends.map(([c,d])=>{const u=unit(c,d);return {at:[(c[0]+d[0])/2,(c[1]+d[1])/2] as Pt,u:ways.find(v=>near(u,v))??u};});
  return lines.map((l,i)=>{const k=lines[(i+lines.length-1)%lines.length],q=meet(k.at,k.u,l.at,l.u);return q&&dist(q,p[i])<.1?q:p[i];});
}
function meet(p:Pt,u:Pt,q:Pt,v:Pt):Pt|undefined{
  const d=cross(u,v);
  if(Math.abs(d)<.05)return;
  const k=cross([q[0]-p[0],q[1]-p[1]],v)/d;
  return [p[0]+u[0]*k,p[1]+u[1]*k];
}
/** What the roof of a floor covers, one list of rings for each part: the outline first, then its courtyards. */
export function roofOutlines({lid,floor}:Pick<LevelPlan,'lid'|'floor'>):Pt[][][]{
  const open=floor.rooms.filter(r=>outdoor(r)).map(r=>r.poly);
  return components(lid.filter(t=>t.tag==='sky')).flatMap(part=>{
    const rings=loops(outline(part)).sort((p,q)=>areaOf(q)-areaOf(p)),[outer,...holes]=rings;
    if(!outer||areaOf(outer)<1.5)return [];
    // Shafts that are no rooms are covered.
    const yards=holes.filter(p=>areaOf(p)>1&&open.some(q=>{const b=boundsOf(q);return inside(p,(b.x+b.X)/2,(b.y+b.Y)/2);}));
    return [[squared(plainOutline(outer)),...yards.map(p=>squared(whole(p)))]];
  });
}

// ---- Planes --------------------------------------------------------------------------------

const far=1e3;
/** Two stretches of a line, or 0 where they cross. */
function apart(a:Pt,b:Pt,c:Pt,d:Pt){
  const u:Pt=[b[0]-a[0],b[1]-a[1]],v:Pt=[d[0]-c[0],d[1]-c[1]],det=cross(u,v),w:Pt=[c[0]-a[0],c[1]-a[1]];
  if(Math.abs(det)>1e-9){const s=cross(w,v)/det,t=cross(w,u)/det;if(s>=0&&s<=1&&t>=0&&t<=1)return 0;}
  const off=(p:Pt,q:Pt,r:Pt)=>{const x=r[0]-q[0],y=r[1]-q[1],l=x*x+y*y,k=l?Math.max(0,Math.min(1,((p[0]-q[0])*x+(p[1]-q[1])*y)/l)):0;return Math.hypot(p[0]-q[0]-k*x,p[1]-q[1]-k*y);};
  return Math.min(off(a,c,d),off(b,c,d),off(c,a,b),off(d,a,b));
}
/**
 * The area on the left of a row of sides, as "all of" and "any of" half planes, each used once. Cut the
 * row at a corner whose two sides, drawn on, meet no other side; one on the convex hull always does.
 */
function ruleOf(sides:readonly Side[],row:readonly number[]):Rule{
  if(row.length===1)return row[0];
  const go=(p:Pt,v:Pt,k:number):Pt=>[p[0]+v[0]*k,p[1]+v[1]*k];
  let best=-1,cut=1;
  for(let i=1;i<row.length;i++){
    const p=sides[row[i-1]],q=sides[row[i]],room=Math.min(far,...row.flatMap((k,j)=>{
      if(j===i-1||j===i)return [];
      const s=sides[k],a=j?s.a:go(s.a,s.u,-far),b=j<row.length-1?s.b:go(s.b,s.u,far);
      return [apart(p.b,go(p.b,p.u,far),a,b),apart(q.a,go(q.a,q.u,-far),a,b)];
    }));
    if(room>best+1e-9){best=room;cut=i;}
  }
  return {least:cross(sides[row[cut-1]].u,sides[row[cut]].u)>=0,parts:[ruleOf(sides,row.slice(0,cut)),ruleOf(sides,row.slice(cut))]};
}
function ringRule(sides:readonly Side[],ring:readonly number[],outer:boolean):Rule{
  const first=ring.reduce((m,i,k)=>{const [x,y]=sides[i].a,[u,v]=sides[ring[m]].a;return x<u-1e-6||x<u+1e-6&&y<v?k:m;},0),n=ring.length,at=(k:number)=>ring[(first+k)%n];
  let half=1;
  for(let k=1;k<n;k++)if(dist(sides[at(k)].a,sides[at(0)].a)>dist(sides[at(half)].a,sides[at(0)].a))half=k;
  const row=Array.from({length:n},(_,k)=>at(k));
  return {least:outer,parts:[ruleOf(sides,row.slice(0,half)),ruleOf(sides,row.slice(half))]};
}
function overOf(sides:readonly Side[],rule:Rule,x:number,y:number):{h:number;side:number}{
  if(typeof rule==='number')return {h:sides[rule].gable?Infinity:away(sides[rule],x,y),side:rule};
  let best=overOf(sides,rule.parts[0],x,y);
  for(const r of rule.parts.slice(1)){const o=overOf(sides,r,x,y);if(rule.least?o.h<best.h:o.h>best.h)best=o;}
  return best;
}
/** Which side covers what of a convex area. */
function covers(sides:readonly Side[],rule:Rule,area:Pt[]):{side:number;poly:Pt[]}[]{
  if(typeof rule==='number')return [{side:rule,poly:area}];
  return rule.parts.slice(1).reduce((all,part)=>{
    const others=covers(sides,part,area),out:typeof all=[];
    const add=(side:number,poly:Pt[])=>{if(poly.length>2&&areaOf(poly)>1e-6)out.push({side,poly});};
    for(const p of all)for(const q of others){
      const both=q.poly.reduce<Pt[]>((poly,a,i)=>{const b=q.poly[(i+1)%q.poly.length];return clip(poly,(x,y)=>cross([b[0]-a[0],b[1]-a[1]],[x-a[0],y-a[1]]));},p.poly);
      if(both.length<3)continue;
      const s=sides[p.side],t=sides[q.side];
      if(s.gable||t.gable){add(s.gable===rule.least&&!(t.gable&&s.gable)?q.side:p.side,both);continue;}
      const less=(x:number,y:number)=>(away(t,x,y)-away(s,x,y))*(rule.least?1:-1);
      if(both.every(v=>Math.abs(less(...v))<1e-7)){add(p.side,both);continue;}
      add(p.side,clip(both,less));add(q.side,clip(both,(x,y)=>-less(x,y)));
    }
    return out;
  },covers(sides,rule.parts[0],area));
}
/** The part of a convex area where a linear measure is not negative. */
function clip(p:readonly Pt[],f:(x:number,y:number)=>number):Pt[]{
  const v=p.map(q=>f(...q)),out:Pt[]=[];
  p.forEach((a,i)=>{
    const j=(i+1)%p.length,b=p[j];
    if(v[i]>=0)out.push(a);
    if(v[i]>0&&v[j]<0||v[i]<0&&v[j]>0){const k=v[i]/(v[i]-v[j]);out.push([a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k]);}
  });
  // A cut through a corner leaves it twice, and a side without length has no direction.
  return out.filter((q,i)=>dist(q,out[(i+out.length-1)%out.length])>1e-7);
}

/** The short ends of the wings become gables, if the slopes beside them meet there in a plain triangle. */
function pickGables(sides:Side[],rings:readonly number[][],rule:Rule,ridge:Roof['ridge']){
  const box=rings.length===1&&rings[0].length===4,ends=rings[0].map((i,k,ring)=>{
    const before=sides[ring[(k+ring.length-1)%ring.length]],s=sides[i],after=sides[ring[(k+1)%ring.length]];
    return {s,before,after,first:ridge!=='auto'&&Math.abs(s.n[ridge==='x'?0:1])>.7?0:1};
  }).filter(({s,before,after})=>cross(before.u,s.u)>.77&&cross(s.u,after.u)>.77&&(box||s.l<1.15*Math.max(before.l,after.l))).sort((p,q)=>p.first-q.first||p.s.l-q.s.l);
  const plain=({s,before,after}:typeof ends[number])=>[.08,.2,.35,.5,.65,.8,.92].every(k=>{
    const [x,y]=pointOn(s,s.l*k,0);
    return Math.abs(overOf(sides,rule,x,y).h-Math.min(away(before,x,y),away(after,x,y)))<.03;
  });
  for(const end of ends){
    if(end.before.gable||end.after.gable)continue;
    end.s.gable=true;
    if(!ends.every(e=>!e.s.gable||plain(e)))end.s.gable=false;
  }
}

// ---- The plan ------------------------------------------------------------------------------

/** Eaves must not touch across a niche or a courtyard. */
function overhang(sides:readonly Side[],rings:readonly number[][],wanted:number){
  let most=wanted;
  rings.forEach((ring,r)=>ring.forEach((i,k)=>{
    const before=sides[ring[(k+ring.length-1)%ring.length]],after=sides[ring[(k+1)%ring.length]];
    if(r||cross(before.u,sides[i].u)<0&&cross(sides[i].u,after.u)<0)most=Math.min(most,sides[i].l*.36);
  }));
  return most;
}
/**
 * The roof over one outline with its courtyards. Areas are cut into level bands, which fails now and then
 * where sides are almost but not quite level: then it is worked out on a turned sheet.
 */
export function roofPart(outlines:readonly (readonly Pt[])[],roof:Pick<Roof,'kind'|'ridge'|'eaves'>):{part:RoofPart;eaves:number}{
  let best:ReturnType<typeof laidOut>|undefined;
  for(const deg of [0,13.7,31.3,-8.9]){
    const made=laidOut(outlines,roof,deg);
    if(!best||made.missing<best.missing)best=made;
    if(best.missing<.002)break;
  }
  return best!;
}
function laidOut(outlines:readonly (readonly Pt[])[],{kind,ridge,eaves:wanted}:Pick<Roof,'kind'|'ridge'|'eaves'>,deg:number){
  const sides:Side[]=[],rings=outlines.map(loop=>loop.map((a,i)=>{
    const b=loop[(i+1)%loop.length],u=unit(a,b);
    return sides.push({a,b,l:dist(a,b),u,n:[-u[1],u[0]],gable:false})-1;
  }));
  const rules=rings.map((ring,i)=>ringRule(sides,ring,!i)),rule:Rule=rules.length>1?{least:true,parts:rules}:rules[0];
  if(kind==='gable')pickGables(sides,rings,rule,ridge);
  const eaves=overhang(sides,rings,wanted),edge=outlines.map(p=>offsetPolygon(p,eaves)),b=boundsOf(edge[0]),to=(p:Pt)=>deg?rotate(p,deg):p,back=(p:Pt)=>deg?rotate(p,-deg):p;
  const pieces=covers(sides,rule,corners(rect(b.x-.2,b.y-.2,b.X+.2,b.Y+.2))),areas=[...edge.map(poly=>({poly:poly.map(to),tag:-1})),...pieces.map(p=>({poly:p.poly.map(to),tag:p.side}))];
  const laid=layAreas<number>(areas,at=>{
    if(at[0]!==0||at.some(k=>k>0&&k<edge.length))return null;
    const k=at.find(q=>q>=edge.length);
    return k===undefined?null:areas[k].tag;
  });
  const slopes=sides.flatMap((s,side):Slope[]=>{
    const mine=laid.filter(t=>t.tag===side);
    if(s.gable||!mine.length)return [];
    const rounds=loops(outline(mine)).map(p=>whole(p.map(back),.002)).filter(p=>p.length>2&&areaOf(p)>1e-4);
    const own=rounds.map(p=>({poly:p.map(([x,y]):Pt=>[(x-s.a[0])*s.u[0]+(y-s.a[1])*s.u[1],away(s,x,y)]),tag:signedArea(p)>0?1 as const:null}));
    return rounds.length?[{side,loops:rounds,bands:layAreas(own.sort((p,q)=>areaOf(q.poly)-areaOf(p.poly)))}]:[];
  });
  const whole0=areaOf(edge[0])-edge.slice(1).reduce((s,p)=>s+areaOf(p),0),part:RoofPart={sides,rings,slopes,creases:[],over:(x,y)=>overOf(sides,rule,x,y)};
  part.creases=creasesOf(part,edge);
  return {part,eaves,missing:Math.abs(slopes.reduce((s,q)=>s+totalArea(q.bands),0)/whole0-1)};
}
/** Cut the outlines of the slopes at each other's corners, and see what lies on the far side. */
function creasesOf({sides,slopes,over}:RoofPart,edge:readonly (readonly Pt[])[]):Crease[]{
  const points=slopes.flatMap(s=>s.loops.flat()),out:Crease[]=[],covered=(x:number,y:number)=>inside(edge[0],x,y)&&!edge.slice(1).some(p=>inside(p,x,y));
  for(const s of slopes)for(const loop of s.loops)loop.forEach((a,i)=>{
    const b=loop[(i+1)%loop.length],u=unit(a,b),l=dist(a,b),cuts=[0,l,...points.flatMap(p=>{
      const x=(p[0]-a[0])*u[0]+(p[1]-a[1])*u[1],y=(p[1]-a[1])*u[0]-(p[0]-a[0])*u[1];
      return Math.abs(y)<.002&&x>.01&&x<l-.01?[x]:[];
    })].sort((p,q)=>p-q);
    for(let k=1;k<cuts.length;k++){
      if(cuts[k]-cuts[k-1]<.01)continue;
      const m=(cuts[k]+cuts[k-1])/2,x=a[0]+u[0]*m+u[1]*.002,y=a[1]+u[1]*m-u[0]*.002,own=sides[s.side];
      const p:Pt=[a[0]+u[0]*cuts[k-1],a[1]+u[1]*cuts[k-1]],q:Pt=[a[0]+u[0]*cuts[k],a[1]+u[1]*cuts[k]],rise=dot(own.n,u);
      const add=(kind:Crease['kind'],other?:number)=>out.push({...(rise>=0?{a:p,b:q}:{a:q,b:p}),kind,sides:other===undefined?[s.side]:[s.side,other]});
      if(!covered(x,y)){if(Math.abs(rise)>.05)add('verge');continue;}
      const {side}=over(x,y),other=sides[side],ahead:Pt=[u[1],-u[0]];
      if(side<=s.side||dist(other.n,own.n)<1e-4)continue;
      add(dot(own.n,ahead)<dot(other.n,ahead)?'valley':Math.abs(rise)<.004?'ridge':'hip',side);
    }
  });
  return joined(out);
}
/** Join lines of one kind that run on. */
function joined(list:readonly Crease[]):Crease[]{
  const left=[...list],out:Crease[]=[],near=(p:Pt,q:Pt)=>dist(p,q)<.004;
  while(left.length){
    let e=left.pop()!;
    for(let i=0;i<left.length;i++){
      const f=left[i];
      if(f.kind!==e.kind||e.kind==='verge'&&f.sides[0]!==e.sides[0]||Math.abs(cross(unit(e.a,e.b),unit(f.a,f.b)))>.002)continue;
      const ends:[Pt,Pt]|undefined=near(e.b,f.a)?[e.a,f.b]:near(f.b,e.a)?[f.a,e.b]:e.kind==='ridge'&&near(e.a,f.a)?[e.b,f.b]:e.kind==='ridge'&&near(e.b,f.b)?[e.a,f.a]:undefined;
      if(!ends)continue;
      e={...e,a:ends[0],b:ends[1]};left.splice(i,1);i=-1;
    }
    out.push(e);
  }
  return out;
}

const plans=new WeakMap<LevelPlan,{key:string;plan?:RoofPlan}>();
/** The pitched roof of a house, or undefined for a flat one. */
export function roofPlan(h:House):RoofPlan|undefined{
  const {roof,floors}=h,index=floors.length-1;
  if(index<0||roof.kind==='flat'||index<h.ground)return;
  const level=levelPlan(h,index),key=JSON.stringify(roof),known=plans.get(level);
  if(known?.key===key)return known.plan;
  const {floor}=level,made=roofOutlines(level).map(o=>roofPart(o,roof)),parts=made.map(m=>m.part),pitch=roof.pitch/100,base=roof.vaulted?floor.clear:floor.rise-.02;
  let plan:RoofPlan|undefined;
  if(parts.length){
    const over=(x:number,y:number)=>parts.reduce((most,p)=>Math.max(most,p.over(x,y).h),-Infinity);
    const top=Math.max(0,...parts.flatMap(p=>p.slopes.flatMap(s=>s.bands.map(t=>t.Y))));
    plan={parts,pitch,eaves:Math.min(...made.map(m=>m.eaves)),base,vaulted:roof.vaulted,top:base+pitch*top,height:(x,y)=>{const o=over(x,y);return base+pitch*(Number.isFinite(o)?o:0);}};
  }
  plans.set(level,{key,plan});
  return plan;
}
/** The tiles lie this much above the lining, and the caps of the ridge that much. */
export const tileBed=.112,ridgeCap=.26;
/** Height of the ridge with its caps above the ground floor, for a roof of any kind. */
export function roofTop(h:House):number{
  const plan=roofPlan(h),last=h.floors.length-1;
  if(last<0)return 0;
  const {z,floor}=levelPlan(h,last);
  return plan?z+plan.top+ridgeCap:z+floor.rise+parapetHeight+.03;
}
export const parapetHeight=.42;
