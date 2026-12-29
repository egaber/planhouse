import { Batch,type M } from '../kit/batch';
import { interiorFrame } from '../kit/doors';
import type { Frame as FrameStyle,LeafProfile } from '../kit/designLibrary';
import { paneGlass,type Palette } from '../kit/materials';
import { rect,sillOf,wallParts,wallRect,type Gap,type Wall as KitWall } from '../kit/plan';
import { wallToRoof } from '../kit/roof';
import { divisions,frameCategory,grille } from '../kit/styleGeometry';
import type { Opening } from '../house/model';
import { fullGlass } from '../house/ceiling';
import { slideOf } from '../house/nav';
import { outdoor,outsideAt,roomBeside,type Stretch,type WallPlan } from '../house/shell';
import type { StairSpans } from '../house/stairWalls';

/** Finishes of the walls of one floor. */
export interface Skin {
  outer:M;
  inner:M;
  /** Bathrooms, up to the ceiling. */
  wet:M;
  /** Beside a flight of stairs. */
  stairs:M;
  /** Doors and their frames inside the house. */
  room:Pick<Palette,'lacquer'|'inset'|'black'|'brass'|'bronze'|'gunmetal'|'glass'|'reeded'|'frosted'>;
  profile?:LeafProfile;
  frame(g:Gap):{style:FrameStyle;material:M}|undefined;
}
export const cutHeight=.99;

/** How an opening of the document is built. Lengths run along the wall's own axis. */
export function gapOf(p:WallPlan,o:Opening,headroom=0,clear=Infinity):Gap{
  const at=p.frame.lo+o.at,out=outsideAt(p,o),top=Math.min((p.wall.h??Infinity)-.02,clear);
  // Only glass comes down with the glazing. Room doors and the front door keep their height.
  const low=headroom>0&&fullGlass(o,!!out);
  const h=Math.min(o.h,top-o.sill,low?headroom:Infinity);
  const g:Gap={at,w:o.w,h,sill:o.sill,pass:o.kind!=='window',id:o.id,hinge:o.hinge==='b'?'hi':'lo',swingSide:o.side??(out?(-out as 1|-1):1),glass:o.glass};
  if(o.kind==='entrance')return {...g,leaf:'entrance'};
  if(o.kind==='sliding'){
    const {lo,hi,right}=slideOf(o);
    return {...g,slider:{lo:p.frame.lo+lo,hi:p.frame.lo+hi,right}};
  }
  if(o.kind==='door'||o.kind==='double')return {...g,leaf:out||o.glass?'glazed':'interior',pair:o.kind==='double'};
  // A doorless opening has plain plaster returns.
  if(o.kind==='opening')return {...g,id:undefined};
  return g;
}
/** A wall seen along its own axis, as the kit builds it. */
export function kitWall(p:WallPlan,headroom=0,clear=Infinity):KitWall{
  const w=p.wall;
  return {axis:'x',line:0,lo:p.frame.lo,hi:p.frame.hi,t:w.t,height:w.h,...(w.kind==='glass'?{guard:'glass' as const}:{}),
    gaps:[...w.openings].sort((a,b)=>a.at-b.at).map(o=>gapOf(p,o,headroom,clear))};
}
/** Draw in the wall's own metres: x along it, y to its left. */
export const alongWall=(b:Batch,{frame:f}:WallPlan,draw:()=>void)=>b.at(-f.s*f.line,f.c*f.line,0,f.deg,draw);

function face(p:WallPlan,s:Stretch|undefined,skin:Skin,p0:Palette):M{
  const {kind}=p.wall,room=s?.room;
  if(kind==='garden')return p0.plaster;
  if(!outdoor(room))return room!.use==='bath'||room!.use==='wc'?skin.wet:skin.inner;
  return skin.outer;
}
export function buildWall(b:Batch,plan:WallPlan,wall:KitWall,cap:number,clear:number,p:Palette,skin:Skin,options:{roof?:(x:number,y:number)=>number;street:boolean;stairs?:StairSpans}){
  const f=plan.frame;
  if(wall.guard==='glass'){balustrade(b,wall,Math.min(wall.height??1.05,cap),p);return;}
  const parts=wallParts(wall,clear),beside=(side:readonly Stretch[],u:number)=>side.find(s=>u>=s.lo&&u<=s.hi)??side[0];
  // Where a flight of stairs runs along the wall, that side of it has its own finish.
  const {stairs}=options,climb=stairs?[...stairs.left,...stairs.right].flat():[];
  const faceAt=(side:'left'|'right',u:number)=>stairs?.[side].some(([lo,hi])=>u>lo&&u<hi)?skin.stairs:face(plan,beside(plan[side],u),skin,p);
  const solid=(u:number,bottom:number,top:number)=>parts.some(q=>q.type==='wall'&&u>q.bounds.x&&u<q.bounds.X&&q.bottom<=bottom+.001&&q.top>=top-.001);
  const outside=[...plan.left,...plan.right].some(s=>outdoor(s.room));
  for(const q of parts){
    const top=Math.min(cap,q.top),r=q.bounds;
    if(q.type==='glass'){if(top>q.bottom)b.block(r,q.bottom,top-q.bottom,paneGlass(p,q.glass));continue;}
    // Reach the slab, and past it where the wall goes on to a pitched roof.
    const reach=options.roof&&q.top>=clear-.002&&!wall.height;
    if(top>q.bottom){
      const cuts=[r.x,...new Set([...[...plan.left,...plan.right].map(s=>s.hi),...climb].filter(u=>u>r.x+.004&&u<r.X-.004)),r.X].sort((x,y)=>x-y);
      for(let i=1;i<cuts.length;i++){
        const a=cuts[i-1],z=cuts[i],mid=(a+z)/2,left=beside(plan.left,mid),right=beside(plan.right,mid);
        const jamb=outside&&outdoor(left?.room)!==outdoor(right?.room)?skin.outer:skin.inner;
        const first=i===1&&Math.abs(a-f.lo)<.001,last=i===cuts.length-1&&Math.abs(z-f.hi)<.001,{ends}=plan;
        b.skins(rect(a,r.y,z,r.Y),q.bottom,top,{
          north:faceAt('left',mid),south:faceAt('right',mid),
          west:i===1&&!solid(a-.003,q.bottom,q.top)?jamb:undefined,east:i===cuts.length-1&&!solid(z+.003,q.bottom,q.top)?jamb:undefined,
          up:top===q.top&&!wall.height&&q.top>=clear-.002?undefined:top<q.top?p.plaster:plan.wall.kind==='wall'?skin.inner:skin.outer,
          down:q.bottom>.001?jamb:undefined,
        },{ends:[first?f.lo+ends.right[0]:a,last?f.lo+ends.right[1]:z,first?f.lo+ends.left[0]:a,last?f.lo+ends.left[1]:z],across:f.line});
        if(q.bottom===0)for(const [s,sign] of [[left,1],[right,-1]] as const){
          if(outdoor(s?.room)?!options.street||plan.wall.kind!=='wall':s!.room!.use==='bath')continue;
          b.box(mid,sign*(wall.t/2+.0055),0,z-a,.011,Math.min(top,.077),p.trim);
        }
      }
    }
    if(reach&&cap>=clear){
      const world=(u:number,v:number)=>options.roof!(f.c*u-f.s*(v+f.line),f.s*u+f.c*(v+f.line)),runs=[r.x,...climb.filter(u=>u>r.x+.004&&u<r.X-.004),r.X].sort((x,y)=>x-y);
      for(let i=1;i<runs.length;i++){
        const mid=(runs[i-1]+runs[i])/2;
        wallToRoof(b,runs[i-1],runs[i],wall.t,clear,world,{left:faceAt('left',mid),right:faceAt('right',mid),ends:outside?skin.outer:skin.inner});
      }
    }
  }
  // A coping keeps the rain off a parapet or a garden wall.
  if(plan.wall.kind!=='wall'&&wall.height&&wall.height<=cap)
    b.box((wall.lo+wall.hi)/2,0,wall.height,wall.hi-wall.lo+.02,wall.t+.05,.035,plan.wall.kind==='garden'?p.limestone:p.gunmetal,.004);
  for(const g of wall.gaps)openingTrim(b,wall,g,parts,cap,p,skin,outsideOf(plan,g));
}
function outsideOf(plan:WallPlan,g:Gap){
  const u=g.at+g.w/2,l=outdoor(roomBeside(plan.left,u)),r=outdoor(roomBeside(plan.right,u));
  return l===r?0:l?1:-1;
}
function openingTrim(b:Batch,w:KitWall,g:Gap,parts:ReturnType<typeof wallParts>,cap:number,p:Palette,skin:Skin,out:number){
  if(g.leaf==='interior'){interiorFrame(b,w,g,cap,skin.room,skin.profile);return;}
  if(!g.id&&!g.leaf)return;
  const bar=(lo:number,hi:number,t:number,bottom:number,h:number,m:M)=>{
    if(bottom<cap&&hi-lo>.0005)b.block(wallRect(w,lo,hi,t),bottom,Math.min(h,cap-bottom),m);
  };
  const frame=g.leaf==='entrance'?undefined:skin.frame(g),entrance=g.leaf==='entrance';
  const lo=g.at,hi=g.at+g.w,s=sillOf(g),top=s+g.h,jamb=entrance?.04:Math.min(frame?frame.style.bar*1.45:.035,g.h/4,g.w/4),mat=entrance?p.black:frame?.material??p.coal;
  const depth=entrance?w.t+.017:.078;
  bar(lo,lo+jamb,depth,s,g.h,mat);bar(hi-jamb,hi,depth,s,g.h,mat);bar(lo,hi,depth,top-jamb,jamb,mat);
  if(entrance){
    bar(lo,hi,w.t+.006,s,.014,p.bronze);
    if(out&&cap>top)porch(b,w,g,out,p);
    return;
  }
  if(out&&s>.05&&s<cap)b.box((lo+hi)/2,out*(w.t/2+.012),s-.026,g.w+.07,.075,.026,p.limestone,.003);
  if(g.leaf==='glazed'){bar(lo,hi,.083,s,.012,mat);return;}
  bar(lo,hi,g.slider?.102:.083,s,g.pass||g.slider?.012:Math.min(.032,jamb),mat);
  if(g.slider)bar(lo,hi,.102,top-.040,.040,mat);
  // Follow the actual panes: a partly open door must stay unobstructed.
  for(const q of parts){
    if(q.type!=='glass'||q.bounds.x<lo-.0001||q.bounds.X>hi+.0001)continue;
    const a=q.bounds.x,z=q.bounds.X,half=(frame?.style.bar??.022)/2;
    if(a>lo+.001)bar(a-half,a+half,.04,s,g.h,mat);
    if(z<hi-.001)bar(z-half,z+half,.04,s,g.h,mat);
    if(frame)grille(b,w,a,z,q.bottom,q.top,cap,frame);
    else{
      // Without a chosen style, mullions follow the width of the glass.
      const n=Math.max(1,Math.round((z-a)/(g.h>1.9?1.45:1.15)));
      for(let j=1;j<n;j++){const x=a+(z-a)*j/n;bar(x-.011,x+.011,.048,s,g.h,mat);}
    }
  }
}
/** Bronze trim around the front door, with a lamp, a bell and a number plate beside it. */
function porch(b:Batch,w:KitWall,g:Gap,out:number,p:Palette){
  const face=out*w.t/2,x=g.w/2+.17,right=g.at+g.w+.32<w.hi,hand=right?1:-1;
  b.at(g.at+g.w/2,face,0,0,()=>{
    for(const s of [-1,1])b.box(s*(g.w/2+.014),out*.009,.014,.028,.020,g.h-.014,p.bronze,.002);
    b.box(0,out*.009,g.h,g.w+.056,.020,.028,p.bronze,.002);
    b.box(hand*x,out*.012,1.966,.115,.026,.398,p.coal,.005);
    b.box(hand*x,out*.048,2.006,.076,.058,.318,p.led,.009);
    for(const z of [1.982,2.324])b.box(hand*x,out*.048,z,.091,.078,.024,p.bronze,.003);
    b.box(hand*x,out*.009,1.204,.075,.020,.138,p.black,.005);
    b.rod(hand*x,out*.019,1.273,hand*x,out*.027,1.273,.024,p.brass,.024,24);
    b.rod(hand*x,out*.027,1.273,hand*x,out*.031,1.273,.016,p.coal,.016,24);
  });
}
/** Where the lamp beside a front door shines from, in the wall's own metres. */
export function porchLamp(w:KitWall,g:Gap,out:number){
  const hand=g.at+g.w+.32<w.hi?1:-1;
  return {u:g.at+g.w/2+hand*(g.w/2+.17),v:out*(w.t/2+.24)};
}
/** Frameless glass on a steel shoe. */
export function balustrade(b:Batch,w:KitWall,top:number,p:Palette){
  const n=Math.max(1,Math.ceil((w.hi-w.lo)/1.20)),span=(w.hi-w.lo)/n,base=.058;
  b.block(wallRect(w,w.lo,w.hi,.08),0,base,p.gunmetal);
  b.block(wallRect(w,w.lo,w.hi,.033),base,.006,p.coal);
  if(top<=base)return;
  for(let j=0;j<n;j++){
    const lo=w.lo+j*span+.006,hi=w.lo+(j+1)*span-.006;
    b.block(wallRect(w,lo,hi,.016),base,top-base,p.glass);
    for(const edge of [lo,hi])b.block(wallRect(w,edge-.002,edge+.002,.017),base,top-base,p.glassEdge);
    b.block(wallRect(w,lo,hi,.017),top-.004,.004,p.glassEdge);
  }
}

/** The moving leaf of a sliding opening, hung beside the fixed panes. */
export function slidingPanel(w:KitWall,g:Gap,p:Palette,skin:Skin){
  const {lo,hi,right}=g.slider!,center=(lo+hi)/2,width=hi-lo,b=new Batch(),at=-.028,h=g.h-.052;
  const frame=skin.frame(g),profile=frame?.material??p.gunmetal,s=sillOf(g);
  b.box(center,at,s+.012,width,.012,h,paneGlass(p,g.glass));
  for(const edge of [lo,hi])b.box(edge,at,s+.012,frame?.style.bar??.017,.027,h,profile);
  for(const z of [s+.012,s+h-.028])b.box(center,at,z,width,.027,.040,profile);
  if(frame&&divisions(frame.style.division,width,g.h).length)grille(b,{...w,line:at},lo,hi,s,s+g.h,s+g.h,frame,true);
  for(const side of [-1,1]){
    const x=right?lo+.04:hi-.04;
    for(const z of [.90,1.27])b.rod(x,at,z,x,at+side*.044,z,.007,p.gunmetal);
    b.rod(x,at+side*.044,.86,x,at+side*.044,1.31,.009,p.gunmetal);
  }
  const group=b.finish('Sliding panel');
  /** u, v: the visitor in the wall's own metres. */
  function position(walking:boolean,u:number,v:number){
    const distance=Math.hypot(v,Math.max(0,Math.abs(u-center)-width/2)),t=Math.min(1,Math.max(0,(distance-.34)/.94)),ease=t*t*(3-2*t);
    const dx=walking?(right?-width:width)*(1-ease):0;
    if(group.position.x===dx)return false;
    group.position.x=dx;return true;
  }
  return {group,position,category:frameCategory(g)};
}
