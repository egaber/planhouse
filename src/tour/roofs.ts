import { Batch,type M } from '../kit/batch';
import type { Palette } from '../kit/materials';
import { downpipe,tiledRoof,wallToRoof } from '../kit/roof';
import type { StylePaints } from '../kit/styleMaps';
import { areaOf,dist,frameOf,toWorld,unit } from '../house/geometry';
import type { House,Pt } from '../house/model';
import { components,inTrap,loops,outline,type Trap } from '../house/regions';
import { parapetHeight,roofPlan,whole,type RoofPlan } from '../house/roof';
import { levelPlan,levelPlans,standsOn,walled,type LevelPlan } from '../house/shell';
import type { RoofOver } from './level';

export type TopRoof=RoofPlan;
export const pitchedRoof=roofPlan;
export const roofOver=(r?:TopRoof):RoofOver|undefined=>r&&{height:r.height,vaulted:r.vaulted};
const ringsOf=(area:readonly Trap<unknown>[])=>components(area).flatMap(part=>loops(outline(part)).map(whole).filter(p=>p.length>2&&areaOf(p)>.05));

/** Everything above the highest ceiling, and the edges of lower roofs. Stands in the metres of the sheet, heights from the ground floor. */
export function buildRoof(h:House,p:Palette,paints:StylePaints,pitched=pitchedRoof(h)){
  const b=new Batch(),last=h.floors.length-1,plans=levelPlans(h);
  if(pitched){
    const {floor,z,lid}=plans[last],outer=paints.bind(p.plaster,'exterior',floor.id);
    b.at(0,0,z,0,()=>{
      tiledRoof(b,p,pitched);
      if(!pitched.vaulted)for(const ring of ringsOf(lid))ring.forEach((a,i)=>closeWall(b,outer,a,ring[(i+1)%ring.length],Math.max(floor.clear,floor.rise-.195),pitched));
    });
    downpipes(b,p,h.ground,plans,pitched);
  }
  plans.forEach((plan,i)=>{
    if(i<h.ground||pitched&&i===last)return;
    const open=plan.lid.filter(t=>t.tag==='sky'),above=plans[i+1];
    if(open.length)b.at(0,0,plan.z,0,()=>{
      for(const ring of ringsOf(open))parapet(b,p,paints.bind(p.plaster,'exterior',plan.floor.id),ring,plan.floor.rise,above?.3:parapetHeight,(x,y)=>!!above&&standsOn(above,x,y));
    });
  });
  return b.finish('Roof');
}
/** The strip of wall between the top slab and the roof, and the triangle of a gable. The house lies to the left of a–b. */
function closeWall(b:Batch,m:M,a:Pt,z:Pt,from:number,roof:RoofPlan){
  const f=frameOf({a,b:z}),t=.24;
  b.at(-f.s*(f.line+t/2),f.c*(f.line+t/2),0,f.deg,()=>wallToRoof(b,f.lo,f.hi,t,from,(x,y)=>roof.height(...toWorld(f,x,y+t/2))+.02,{right:m}));
}

/** One pipe for about every fifty square metres, near a corner where no window and no terrace is in its way. */
function downpipes(b:Batch,p:Palette,ground:number,plans:readonly LevelPlan[],{parts,eaves,base,pitch}:RoofPlan){
  const last=plans.length-1,top=plans[last].z+base-pitch*eaves;
  function footOf(x:number,y:number,out:Pt,along:Pt):number|undefined{
    for(let i=last;i>=ground;i--){
      const plan=plans[i],at=(off:number,by:number):Pt=>[x+out[0]*off+along[0]*by,y+out[1]*off+along[1]*by];
      if(standsOn(plan,...at(.15,0)))return plan.z;
      if(i<last&&plan.lid.some(t=>inTrap(t,...at(.15,0))))return plan.z+plan.floor.rise;
      if(![-.14,0,.14].every(by=>[.3,1.2,2.1].every(h=>walled(plan,...at(-.1,by),h))))return;
    }
    return 0;
  }
  const hung:Pt[]=[];
  for(const part of parts){
    let left=Math.max(2,Math.min(5,Math.round(part.slopes.reduce((s,q)=>s+q.loops.reduce((a,l)=>a+areaOf(l),0),0)/50)));
    for(const s of [...part.sides].sort((q,r)=>r.l-q.l)){
      if(s.gable||s.l<1.8||!left)continue;
      for(const x of [s.l-.22,.22,s.l-.5,.5]){
        const at:Pt=[s.a[0]+s.u[0]*x,s.a[1]+s.u[1]*x],out:Pt=[-s.n[0],-s.n[1]],foot=footOf(...at,out,s.u);
        if(foot===undefined||top-foot<1.2||hung.some(q=>dist(q,at)<4))continue;
        downpipe(b,p,at,out,eaves,top,foot);hung.push(at);left--;break;
      }
    }
  }
}

/** A low wall on the edge of a flat roof, except where the house or a terrace goes on beside it. */
function parapet(b:Batch,p:Palette,m:M,ring:readonly Pt[],from:number,height:number,built:(x:number,y:number)=>boolean){
  const t=.20,sides:{a:Pt;b:Pt;u:Pt;wall:boolean}[]=[];
  ring.forEach((a,i)=>{
    const z=ring[(i+1)%ring.length],u=unit(a,z),l=dist(a,z),n=Math.max(1,Math.round(l/.15)),at=(k:number):Pt=>[a[0]+u[0]*l*k/n,a[1]+u[1]*l*k/n];
    let start=0,wall=false;
    for(let k=0;k<=n;k++){
      const [x,y]=at(k+.5),now=k<n&&!built(x+u[1]*.4,y-u[0]*.4);
      if(k===n||k&&now!==wall){sides.push({a:at(start),b:at(k),u,wall});start=k;}
      wall=now;
    }
  });
  // Both faces of the wall run on to where they meet those of the next one.
  const n=sides.length,end=(i:number,j:number,at:Pt,off:number):Pt=>{
    const s=sides[i],q=sides[j],line:Pt=[at[0]-s.u[1]*off,at[1]+s.u[0]*off],det=s.u[0]*q.u[1]-s.u[1]*q.u[0];
    if(!q.wall||Math.abs(det)<.05)return line;
    const other:Pt=[at[0]-q.u[1]*off,at[1]+q.u[0]*off],k=((other[0]-line[0])*q.u[1]-(other[1]-line[1])*q.u[0])/det;
    return [line[0]+s.u[0]*k,line[1]+s.u[1]*k];
  };
  sides.forEach((s,i)=>{
    if(!s.wall)return;
    const f=frameOf(s),ends=(off:number)=>[end(i,(i+n-1)%n,s.a,off),end(i,(i+1)%n,s.b,off)] as const;
    for(const [off,flip] of [[0,false],[t,true]] as const){
      const [a,z]=ends(off);
      b.surface(1,1,(u,v)=>[a[0]+(z[0]-a[0])*u,a[1]+(z[1]-a[1])*u,from+height*v],m,1,1,flip,(x,y,h):Pt=>[f.c*x+f.s*y,h]);
    }
    const [a,z]=ends(-.03),[c,d]=ends(t+.03);
    b.treadPrism([a,z,d,c],from+height,.032,p.gunmetal);
  });
}
