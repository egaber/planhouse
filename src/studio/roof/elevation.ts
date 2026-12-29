import type { House,Pt,Roof } from '../../house/model';
import { dist,mm,toWorld,unit } from '../../house/geometry';
import { components,loops,outline,type Trap } from '../../house/regions';
import { parapetHeight,pointOn,roofOutlines,roofPart,roofPlan,roofTop,tileBed,whole,type Crease,type RoofPlan } from '../../house/roof';
import { levelPlan,levelPlans,openEdges,outsideAt,standsOn } from '../../house/shell';

/** The house seen from one side without perspective. Metres: u to the right, z above the ground floor. */
export type Part='wall'|'cap'|'glass'|'door'|'rail'|'roof'|'verge'|'ridge'|'valley';
/** `ridge` and `valley` are lines, everything else is filled. */
export interface Face {part:Part;rings:Pt[][];/** Metres away from the eye. */depth:number}
export interface Elevation {
  /** Farthest first. */
  faces:Face[];
  from:number;to:number;
  /** Highest point, with the caps of the ridge or the parapet. */
  top:number;
  /** Lower edge of the roof, where it is pitched. */
  eaves?:number;
}
const dot=(a:Pt,b:Pt)=>a[0]*b[0]+a[1]*b[1],middle=(a:Pt,b:Pt):Pt=>[(a[0]+b[0])/2,(a[1]+b[1])/2],/** Tiles above the lining, on average. */tiles=tileBed+.035;
/** The outlines of an area, such as the ceiling of a floor. */
export const ringsOf=(area:readonly Trap<unknown>[])=>components(area).flatMap(part=>loops(outline(part)).map(p=>whole(p)).filter(p=>p.length>2));
const edgesOf=(ring:readonly Pt[])=>ring.map((a,i)=>{const b=ring[(i+1)%ring.length],u=unit(a,b);return {a,b,u,out:[u[1],-u[0]] as Pt};});

/** The four sides one can look from, first the front, for a house that may stand askew on its sheet. */
export function sidesOf(h:House):Pt[]{
  const walls=h.floors[h.ground]?.walls.filter(w=>w.kind==='wall')??[],long=walls.reduce<typeof walls[number]|undefined>((m,w)=>!m||dist(w.a,w.b)>dist(m.a,m.b)?w:m,undefined);
  const u=long?unit(long.a,long.b):[1,0] as Pt,turns:Pt[]=[u,[-u[1],u[0]],[-u[0],-u[1]],[u[1],-u[0]]],front=turns.reduce((m,v)=>v[1]<m[1]?v:m);
  return [front,[-front[1],front[0]],[-front[0],-front[1]],[front[1],-front[0]]];
}
/** The heights of the roof along a line, as few points as its shape needs. */
function profile(a:Pt,b:Pt,height:(x:number,y:number)=>number):[Pt,number][]{
  const n=Math.max(1,Math.ceil(dist(a,b)/.08)),all=Array.from({length:n+1},(_,i):[Pt,number]=>{const k=i/n,p:Pt=[a[0]+(b[0]-a[0])*k,a[1]+(b[1]-a[1])*k];return [p,height(...p)];});
  return all.filter(([,z],i)=>!i||i===n||Math.abs(all[i-1][1]+all[i+1][1]-2*z)>1e-4);
}
/** `out` points from the house to the eye. */
export function elevation(h:House,out:Pt):Elevation{
  const right:Pt=[-out[1],out[0]],faces:Face[]=[],plans=levelPlans(h),last=plans.length-1,roof=roofPlan(h),far=(p:Pt)=>-dot(p,out),at=(p:Pt,z:number):Pt=>[mm(dot(p,right)),mm(z)];
  const wall=(part:Part,a:Pt,b:Pt,z:number,Z:number,depth=far(middle(a,b)))=>faces.push({part,rings:[[at(a,z),at(b,z),at(b,Z),at(a,Z)]],depth});
  plans.forEach((plan,i)=>{
    if(i<h.ground)return;
    const {z,floor}=plan,above=plans[i+1],pitched=i===last?roof:undefined,seen=ringsOf(plan.lid).flatMap(edgesOf).filter(e=>dot(e.out,out)>.06);
    for(const e of seen){
      if(!pitched){wall('wall',e.a,e.b,z,z+floor.rise);continue;}
      faces.push({part:'wall',rings:[[at(e.a,z),at(e.b,z),...profile(e.a,e.b,pitched.height).reverse().map(([p,v])=>at(p,z+v))]],depth:far(middle(e.a,e.b))});
    }
    // A low wall goes around a flat roof, except where the house goes on beside it.
    if(!pitched)for(const e of ringsOf(plan.lid.filter(t=>t.tag==='sky')).flatMap(edgesOf)){
      const m=middle(e.a,e.b);
      if(dot(e.out,out)>.06&&!(above&&standsOn(above,m[0]+e.out[0]*.4,m[1]+e.out[1]*.4)))wall('cap',e.a,e.b,z+floor.rise,z+floor.rise+(above?.3:parapetHeight),far(m)-.001);
    }
    for(const w of plan.walls)if(w.wall.kind==='wall')for(const o of w.wall.openings){
      const side=outsideAt(w,o),f=w.frame;
      if(!side||dot([-f.s*side,f.c*side],out)<.06)continue;
      const [a,b]=[f.lo+o.at,f.lo+o.at+o.w].map(u=>toWorld(f,u,side*w.wall.t/2)),m=middle(a,b),on=seen.reduce<{off:number;depth:number}>((best,e)=>{
        const u=dot([m[0]-e.a[0],m[1]-e.a[1]],e.u),off=u<0||u>dist(e.a,e.b)?Infinity:Math.abs(dot([m[0]-e.a[0],m[1]-e.a[1]],e.out));
        return off<best.off?{off,depth:far(middle(e.a,e.b))}:best;
      },{off:.6,depth:NaN});
      if(on.off<.6)wall(o.kind==='window'||o.kind==='sliding'?'glass':'door',a,b,z+o.sill,z+Math.min(o.sill+o.h,w.wall.h??floor.clear),on.depth-.001);
    }
    if(i>h.ground)for(const e of openEdges(plan))if(!e.well&&dot(e.out,out)>.06)wall('rail',e.a,e.b,z,z+1.05);
  });
  if(roof)pitchedFaces(roof,plans[last].z,out,faces,at,far);
  faces.sort((a,b)=>b.depth-a.depth);
  const us=faces.flatMap(f=>f.rings.flat().map(p=>p[0]));
  return {faces,from:Math.min(...us),to:Math.max(...us),top:roofTop(h),...(roof?{eaves:plans[last].z+roof.base-roof.pitch*roof.eaves}:{})};
}
function pitchedFaces({parts,pitch,base,eaves:e,height}:RoofPlan,z:number,out:Pt,faces:Face[],at:(p:Pt,z:number)=>Pt,far:(p:Pt)=>number){
  for(const part of parts){
    const depths=part.sides.map(s=>far(middle(s.a,s.b))),shown=part.sides.map(s=>-dot(s.n,out)>.06),rise=(side:number,p:Pt)=>{const s=part.sides[side];return z+base+pitch*((p[0]-s.a[0])*s.n[0]+(p[1]-s.a[1])*s.n[1]);};
    for(const s of part.slopes)if(shown[s.side])faces.push({part:'roof',rings:s.loops.map(p=>p.map(q=>at(q,rise(s.side,q)+tiles))),depth:depths[s.side]-.002});
    part.sides.forEach((s,i)=>{
      if(!s.gable||!shown[i])return;
      const line=profile(pointOn(s,-e,-e),pointOn(s,s.l+e,-e),height);
      faces.push({part:'verge',rings:[[...line.map(([p,v])=>at(p,z+v-.09)),...[...line].reverse().map(([p,v])=>at(p,z+v+tiles+.05))]],depth:depths[i]-.004});
    });
    for(const c of part.creases){
      const near=c.sides.filter((i):i is number=>i!==undefined&&shown[i]);
      if(c.kind!=='verge'&&near.length)faces.push({part:c.kind==='valley'?'valley':'ridge',rings:[[at(c.a,rise(c.sides[0],c.a)+tiles+.04),at(c.b,rise(c.sides[0],c.b)+tiles+.04)]],depth:Math.min(...near.map(i=>depths[i]))-.003});
    }
  }
}

/** The lines of a gable roof from above, for each way its ridge can run. */
export function ridgeWays(h:House):{way:Roof['ridge'];rings:Pt[][];lines:Crease[]}[]{
  const rounds=h.floors.length&&h.floors.length>h.ground?roofOutlines(levelPlan(h,h.floors.length-1)):[];
  return (['auto','x','y'] as const).map(way=>{
    const parts=rounds.map(o=>roofPart(o,{kind:'gable',ridge:way,eaves:0}).part);
    return {way,rings:rounds.flat(),lines:parts.flatMap(p=>p.creases.filter(c=>c.kind!=='verge'))};
  });
}
export const angleOf=(percent:number)=>Math.round(Math.atan(percent/100)*1800/Math.PI)/10;