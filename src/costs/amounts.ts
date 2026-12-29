import { sum } from './areas';
import type { Factors } from './assumptions';
import { attached,dry,wet,type Face,type Level,type Run,type Takeoff } from './takeoff';

export interface Concrete {volume:number;/** Formwork on both sides. */form:number;/** Formwork where the neighbour stands behind the wall. */oneSided:number}
export interface StoreyAmounts {
  level:Level;
  /** From the concrete floor to the underside of the slab above. */
  height:number;
  /** Outer walls of blocks, their length, and light walls inside. */
  block:number;
  blockRun:number;
  partition:number;
  /** Outer walls of a basement. */
  shell:Concrete;
  /** Bearing walls inside. */
  bearing:Concrete;
  wells:Concrete;
  safe:Concrete;
  facade:number;
  plaster:number;
  tiles:number;
  skirting:number;
}
export interface Amounts {
  storeys:readonly StoreyAmounts[];
  /** Below the basement, and below the parts of the ground floor without one. */
  raft:{area:number;volume:number};
  plinth:{area:number;volume:number};
  /** From the ground to the bottom of the excavation, and the area dug. */
  depth:number;
  pit:number;
  dig:number;
  backfill:number;
  /** Bank that is too close to the boundary for a slope, and bank against the house next door. */
  shoring:number;
  neighbour:number;
  soilFace:number;
  wellFace:number;
  stairs:{volume:number;form:number;treads:number;landing:number;risers:number};
}
const none=():Concrete=>({volume:0,form:0,oneSided:0});
/** Finished floor above the concrete, and the rim of a light well above the yard. */
const floorBuild=.10,kerb=.20;
const heightOf=(l:Level,f:Factors)=>l.vaulted?l.clear:l.rise-f.slab;
const wellHeight=(l:Level)=>l.rise+(l.k===-1?kerb:0);
const solid=(face:Face,h=face.h)=>Math.max(0,face.run*h+face.lift-sum(face.holes,o=>o.w*(o.top-o.sill)));
/** Tiles reach up to a given height and leave out what doors and windows take of it. */
const tiled=(face:Face,to:number)=>Math.max(0,face.run*Math.min(face.h,to)-sum(face.holes,o=>o.w*Math.max(0,Math.min(o.top,to)-o.sill)));

/** Thin walls inside are light partitions, thicker ones carry the slab. Outer walls are blocks between columns, and concrete against the soil. */
function wallKind({place,t,safe}:Run,k:number):'safe'|'shell'|'wells'|'bearing'|'partition'|'block'{
  if(safe)return 'safe';
  if(place==='inner')return t<(k<0?.14:.175)?'partition':'bearing';
  return k>=0?'block':place==='outer'?'shell':'wells';
}
function storeyAmounts(level:Level,f:Factors,gables:number):StoreyAmounts{
  const height=heightOf(level,f),{k,runs,faces}=level;
  const out:StoreyAmounts={level,height,block:0,blockRun:0,partition:0,shell:none(),bearing:none(),wells:none(),safe:none(),facade:0,plaster:0,tiles:0,skirting:0};
  const outer=level.vaulted?level.clear:level.rise;
  if(k>=0)out.facade=level.rim*outer+gables;
  for(const r of runs){
    const kind=wallKind(r,k),area=Math.max(0,r.run*(r.h??(kind==='wells'?wellHeight(level):height))+r.lift-r.holes);
    if(kind==='partition')out.partition+=area;
    else if(kind==='block'){out.block+=area;if(r.h===undefined)out.blockRun+=r.run;}
    else{
      out[kind].volume+=area*(kind==='safe'?Math.max(r.t,.20):r.t);
      if(r.party)out[kind].oneSided+=area;else out[kind].form+=2*area;
    }
    if(k<0)continue;
    if(r.place==='free'||r.place==='well')out.facade+=2*area;
    else if(r.place==='outer'&&!r.party)out.facade+=r.lift-r.holes-(r.h===undefined?0:r.run*Math.max(0,outer-r.h));
  }
  if(k>=0)out.block+=gables;
  for(const face of faces){
    const tiles=wet(face.use)?tiled(face,f.tileHeight):0;
    out.tiles+=tiles;out.plaster+=solid(face)-tiles;
    if(dry(face.use))out.skirting+=Math.max(0,face.run-face.doors);
  }
  return out;
}

export function measure(t:Takeoff,f:Factors):Amounts{
  const {levels,ground,stairs:{flights}}=t,lowest=levels.findIndex(l=>l.gross>0),below=lowest<0?[]:levels.slice(lowest,ground).reverse(),top=levels.length-1;
  const storeys=levels.map((l,i)=>storeyAmounts(l,f,i===top&&i>=ground?t.roof.gables:0)),home=levels[ground];
  const raft=sum(below,l=>l.base),plinth=home?.base??0,under=floorBuild+f.lean+f.subbase;
  // A deeper basement needs a hole through all storeys above it.
  const hole=(areas:readonly number[])=>areas.length?sum(below,l=>l.rise*areas[-1-l.k])+areas[0]*(under+f.raft-f.ground):0;
  const pits=t.pit(f.workspace),cellar=hole(pits)*(1+f.slope/100),depth=below.length?sum(below,l=>l.rise)+under+f.raft-f.ground:Math.max(0,under+f.groundRaft-f.ground);
  const near=t.banks.filter(b=>b.room>=attached&&b.room<depth*.7),shoring=sum(near,b=>b.length);
  return {
    storeys,raft:{area:raft,volume:raft*f.raft},plinth:{area:plinth,volume:plinth*f.groundRaft},depth,pit:pits[0]??plinth,
    dig:cellar+plinth*Math.max(0,under+f.groundRaft-f.ground),backfill:Math.max(0,cellar-hole(t.pit(0))),
    shoring:shoring&&shoring+3,neighbour:sum(t.banks.filter(b=>b.room<attached),b=>b.length),
    soilFace:sum(below,l=>l.soil*l.rise)+(below.length?below[below.length-1].soil*f.raft:0),
    wellFace:sum(below,l=>sum(l.wells,face=>solid(face,wellHeight(l)))),
    stairs:{volume:sum(flights,s=>s.slant*f.stairWaist+s.plan*s.step/2+s.landing*.18),form:sum(flights,s=>s.slant+s.landing+s.risers*s.w*s.step)*1.12,
      treads:sum(flights,s=>s.treads),landing:sum(flights,s=>s.landing),risers:sum(flights,s=>s.risers)},
  };
}
