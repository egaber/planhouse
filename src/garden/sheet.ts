import { clamp,mm,rect,type Rect } from '../house/geometry';
import type { Pt,Site } from '../house/model';
import type { Fitting,Patch,Paving,YardPool,YardTree } from '../kit/yardPlans';
import type { Grounds } from './arrive';
import type { Field } from './field';

/**
 * The garden as one sees it from the house: `u` runs to the right along it, `v` away from it. All
 * layouts are drawn like this, so a garden can lie behind the house, beside it or before it.
 */
export interface Aim {
  side:'rear'|'left'|'front'|'right';
  /** What to add to an angle. */
  deg:number;
  /** Away from the house. */
  out:Pt;
  pt(u:number,v:number):Pt;
  rect(u:number,v:number,U:number,V:number):Rect;
  /** Back from the metres of the sheet. */
  local(p:Pt):Pt;
  box(r:Rect):Rect;
}
const sides:Record<Aim['side'],{deg:number;out:Pt;to:(u:number,v:number)=>Pt;back:(x:number,y:number)=>Pt}>={
  rear:{deg:0,out:[0,1],to:(u,v)=>[u,v],back:(x,y)=>[x,y]},
  left:{deg:90,out:[-1,0],to:(u,v)=>[-v,u],back:(x,y)=>[y,-x]},
  front:{deg:180,out:[0,-1],to:(u,v)=>[-u,-v],back:(x,y)=>[-x,-y]},
  right:{deg:-90,out:[1,0],to:(u,v)=>[v,-u],back:(x,y)=>[-y,x]},
};
const span=([a,b]:Pt,[c,d]:Pt)=>rect(Math.min(a,c),Math.min(b,d),Math.max(a,c),Math.max(b,d));
export function aimAt(side:Aim['side']):Aim{
  const {deg,out,to,back}=sides[side];
  return {side,deg,out,pt:to,rect:(u,v,U,V)=>span(to(u,v),to(U,V)),local:([x,y])=>back(x,y),box:r=>span(back(r.x,r.y),back(r.X,r.Y))};
}
/** The side of the house with the best garden: large, and with doors and glass towards it. */
export function gardenSide({survey:s,F,solid,bays}:Grounds,site:Pick<Site,'front'|'rear'|'left'|'right'>):Aim['side']{
  const {house,plot}=s,all=F.sums(solid),cars=bays.length?Math.min(site.front,5.3):0;
  const zones:Record<Aim['side'],[Rect,number]>={
    rear:[rect(plot.x,house.Y,plot.X,plot.Y),1],left:[rect(plot.x,house.y,house.x,plot.Y),.8],right:[rect(house.X,house.y,plot.X,plot.Y),.8],
    front:[rect(plot.x,plot.y+cars,plot.X,house.y),.45],
  };
  let best:Aim['side']='rear',most=-1;
  for(const side of ['rear','left','right','front'] as const){
    const [r,favour]=zones[side],deep=site[side]-(side==='front'?cars:0),{out}=sides[side];
    if(deep<.6)continue;
    const cells=Math.round((r.X-r.x)*(r.Y-r.y)/F.cell**2),taken=F.count(all,rect(Math.max(plot.x,r.x),Math.max(plot.y,r.y),Math.min(plot.X,r.X),Math.min(plot.Y,r.Y)));
    // Beyond some twelve metres more depth makes no better place to sit.
    const area=Math.max(0,cells-(Number.isFinite(taken)?taken:0))*F.cell**2*Math.min(1,12/deep);
    const glass=s.doors.reduce((n,d)=>n+(d.kind!=='window'&&d.kind!=='entrance'&&d.out[0]*out[0]+d.out[1]*out[1]>.7?d.w:0),0);
    const score=area*favour*(.55+.45*Math.min(1,glass/4))*(deep<2?.6:1);
    if(score>most){most=score;best=side;}
  }
  return best;
}

/** The garden while it is being laid out: what lies where, and what must stay free. */
export class Sheet {
  readonly F:Field;
  readonly patches:Patch[]=[];
  /** Single slabs with gaps between them. */
  readonly stones:Patch[]=[];
  readonly fittings:Fitting[]=[];
  readonly trees:YardTree[]=[];
  /** Places that a path should lead to. */
  readonly goals:Pt[]=[];
  pool?:YardPool;
  /** Hard ground, decks and water. */
  readonly paved:Uint8Array;
  /** Ways and the ground before doors: nothing may stand there. */
  readonly clear:Uint8Array;
  /** Furniture, trees and cars. */
  readonly stood:Uint8Array;
  readonly solid:Uint8Array;
  readonly over:Uint8Array;
  constructor(readonly g:Grounds){
    const {F}=g;
    this.F=F;this.solid=g.solid.slice();
    this.paved=F.mask();this.clear=F.mask();this.stood=F.mask();this.over=F.mask();
    for(const p of g.survey.over)F.fill(this.over,p);
    for(const {poly,grate} of g.survey.pits)if(grate){F.fill(this.paved,poly,1,true);F.fill(this.clear,poly);}
  }
  /** `below` puts it under everything that lies there already. */
  lay(kind:Paving,shape:Pt[]|Rect,how?:'stone'|'below'){
    const poly=clip(Array.isArray(shape)?shape:[[shape.x,shape.y],[shape.X,shape.y],[shape.X,shape.Y],[shape.x,shape.Y]],this.g.area);
    if(poly.length<3)return;
    const p:Patch={kind,shape:poly.map(([x,y]):Pt=>[mm(x),mm(y)])};
    if(how==='below')this.patches.unshift(p);
    else (how?this.stones:this.patches).push(p);
    this.F.fill(this.paved,p.shape,1,true);
  }
  keep(...shapes:(readonly Pt[]|Rect)[]){for(const s of shapes)this.F.fill(this.clear,'x' in s?[[s.x,s.y],[s.X,s.y],[s.X,s.Y],[s.x,s.Y]]:s);}
  stand(f:Fitting){
    this.fittings.push({...f,x:mm(f.x),y:mm(f.y)});
    this.F.fill(this.stood,outlineOf(f));
    // The cook stands behind the bar.
    if(f.k==='bar'){const a=f.a*Math.PI/180;this.F.fill(this.stood,outlineOf({...f,x:f.x-.98*Math.cos(a),y:f.y-.98*Math.sin(a),w:1}));}
  }
  /** Squares that fail a test, ready to be counted. */
  blocked(taken:(k:number)=>boolean|number){
    const m=this.F.mask();
    for(let k=0;k<m.length;k++)if(taken(k))m[k]=1;
    return this.F.sums(m);
  }
}
/** The ground that a piece covers. */
export function outlineOf({x,y,w,d,a}:Pick<Fitting,'x'|'y'|'w'|'d'|'a'>,by=0):Pt[]{
  const r=a*Math.PI/180,c=Math.cos(r),s=Math.sin(r),u=w/2+by,v=d/2+by;
  return [[-u,-v],[u,-v],[u,v],[-u,v]].map(([p,q]):Pt=>[x+c*p-s*q,y+s*p+c*q]);
}
/** The part of an outline inside a rectangle. */
export function clip(poly:readonly Pt[],r:Rect):Pt[]{
  let out=[...poly];
  for(const [axis,at,sign] of [[0,r.x,1],[0,r.X,-1],[1,r.y,1],[1,r.Y,-1]] as const){
    const from=out;
    out=[];
    from.forEach((p,i)=>{
      const q=from[(i+1)%from.length],a=sign*(p[axis]-at),b=sign*(q[axis]-at);
      if(a>=0)out.push(p);
      if(a>=0!==b>=0){const t=a/(a-b);out.push([p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t]);}
    });
  }
  return out;
}

/** The free place for a rectangle that costs least, or nothing. All in the metres of the garden. */
export function findSpot(F:Field,aim:Aim,taken:Int32Array,box:Rect,w:number,d:number,cost:(u:number,v:number)=>number):Rect|undefined{
  let best:Rect|undefined,least=Infinity;
  const look=(u0:number,U0:number,v0:number,V0:number,step:number)=>{
    for(let v=v0;v<=V0+1e-6;v+=step)for(let u=u0;u<=U0+1e-6;u+=step){
      const c=cost(u,v);
      if(c>=least-1e-6||F.count(taken,aim.rect(u,v,u+w,v+d)))continue;
      least=c;best=rect(u,v,u+w,v+d);
    }
  };
  if(box.X-box.x<w-1e-6||box.Y-box.y<d-1e-6)return;
  const step=(box.X-box.x)*(box.Y-box.y)>120?.3:.15;
  look(box.x,box.X-w,box.y,box.Y-d,step);look(box.X-w,box.X-w,box.y,box.Y-d,step);look(box.x,box.X-w,box.Y-d,box.Y-d,step);
  if(best){const {x,y}=best;look(clamp(x-step,box.x,box.X-w),clamp(x+step,box.x,box.X-w),clamp(y-step,box.y,box.Y-d),clamp(y+step,box.y,box.Y-d),.05);}
  return best;
}
