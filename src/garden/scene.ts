import { Group,Mesh } from 'three';
import { Batch } from '../kit/batch';
import type { Nursery,Tree } from '../kit/foliage';
import { growLawn,type Lawn } from '../kit/lawn';
import type { Palette } from '../kit/materials';
import { lensesIn,type YardLights } from '../kit/night';
import { plantingFor } from '../kit/planting';
import type { Basin } from '../kit/poolWater';
import { deckMesh,fittingsMesh,groundMesh,plant,poolMesh,wallMesh,type YardMaterials } from '../kit/yard';
import { GroundMap,type Fitting } from '../kit/yardPlans';
import { boundsOf,corners,rect,unit } from '../house/geometry';
import type { Pt } from '../house/model';
import { blockAt,railBlocks,type Block,type Placed } from '../house/nav';
import { balustrade } from '../tour/walls';
import { frontWall,wallWidth } from './arrive';
import type { GardenPlan } from './compose';
import { Masses } from './masses';
import type { Pit } from './survey';

export interface GardenShop {p:Palette;m:YardMaterials;nursery:Nursery}
export interface Garden {
  group:Group;
  plants:Group;
  water:Group;
  trees:Tree[];
  beds:Mesh[];
  lawn:Lawn;
  lights:YardLights;
  basin?:Basin;
  blocks:Block[];
  seats:Placed[];
  dispose():void;
}
/** The garden of a plan in 3D. */
export function buildGarden(plan:GardenPlan,{p,m,nursery}:GardenShop):Garden{
  const map=new GroundMap(plan),plants=plant(plantingFor(plan,soilOf(plan,map)),nursery),lawn=growLawn(plan.lawns.map(l=>boundsOf(l.shape)),(x,y)=>map.at(x,y)==='lawn',-.014,m.lawn.map!);
  const group=new Group(),water=poolMesh(plan,p,m),decks=plan.paving.filter(q=>q.kind==='deck').map(q=>boundsOf(q.shape));
  plants.group.add(lawn.group);
  group.name='Garden';
  group.add(groundMesh(plan,p,m),wallMesh(plan.walls,p,m),gates(plan,p,m),fittingsMesh(plan,p,m),plants.group);
  if(decks.length)group.add(deckMesh(decks,m));
  if(plan.survey.pits.length)group.add(pits(plan.survey.pits,p));
  const {lamps,pool}=plan,wet=pool?[pool.water]:[],lit=lamps.lit.map(t=>({...t,z:-.045}));
  return {group,plants:plants.group,water,trees:plants.trees,beds:plants.beds,lawn,basin:pool&&{water:pool.water,steps:pool.steps},
    lights:{path:lamps.path,terrace:lamps.terrace,pools:wet,lenses:lensesIn(wet),trees:lit.map(({x,y}):Pt=>[x,y]),uplights:lit,spots:lit,lanterns:lamps.tables.map(([x,y])=>[x,y,1.7,.5])},
    blocks:blocksOf(plan),seats:plan.fittings.flatMap(seatOf),dispose(){
      plants.dispose();lawn.dispose();
      for(const root of [group,water])root.traverse(o=>{if(o instanceof Mesh&&!o.userData.shared&&!isPlant(o,plants.group))o.geometry.dispose();});
    }};
}
/** Plants share their shapes with others of their kind, and let go of their own part themselves. */
function isPlant(o:Mesh,plants:Group){for(let q:Mesh['parent']=o;q;q=q.parent)if(q===plants)return true;return false;}

/** How much open bed there is around a point. A garden wall behind a plant takes nothing away from it. */
function soilOf({F,walls}:GardenPlan,ground:GroundMap){
  const fence=F.mask(),other=F.mask(),{nx,size}=F;
  for(const {r} of walls)F.fill(fence,corners(r));
  for(let k=0;k<size;k++)if(!fence[k]&&ground.at(F.x(k%nx),F.y(Math.floor(k/nx)))!=='bed')other[k]=1;
  const clear=F.distance(other),wall=F.distance(fence),at=(x:number,y:number,m:Float32Array)=>{const k=F.at(x,y);return k<0||fence[k]?0:Math.max(0,m[k]-F.cell/2);};
  return {ground,clear:(x:number,y:number)=>at(x,y,clear),wall:(x:number,y:number)=>at(x,y,wall)};
}

/** A small gate that stands open, and a sliding one behind the wall beside the drive. */
function gates({gates:all,walls,survey:{plot}}:GardenPlan,p:Palette,m:YardMaterials){
  const b=new Batch(),y=plot.y,h=frontWall,front=walls.filter(w=>w.r.y===y&&w.r.X-w.r.x>w.r.Y-w.r.y);
  const leaf=(w:number)=>{
    const n=Math.max(2,Math.round((h-.12)/.115));
    for(const s of [0,1])b.box(s*(w-.05)+.025,0,.06,.05,.045,h-.1,p.coal,.004);
    for(let i=0;i<n;i++)b.box(w/2,0,.10+i*(h-.16)/(n-1)-.035,w-.1,.022,.075,m.teak,.003);
  };
  for(const {x,X,cars} of all){
    const left=front.find(w=>Math.abs(w.r.X-x)<.45),right=front.find(w=>Math.abs(w.r.x-X)<.45);
    if(!left&&!right)continue;
    if(!cars){
      // Its leaf stands along the path, on the side away from the letter box.
      const side=right??left!,at=right?X-.02:x+.02;
      b.at(at,y+wallWidth+.02,0,90,()=>leaf(Math.min(1.05,X-x-.06)));
      const box=right?left:right,u=box?(box===left?x-.28:X+.28):side===right?X+.28:x-.28;
      b.box(u,y-.02,.52,.34,.10,.36,p.coal,.006);b.box(u,y-.073,.80,.26,.012,.022,p.steel,.002);
      b.box(u,y-.072,.60,.07,.010,.07,p.led,.002);
      continue;
    }
    const wide=X-x,room=[left&&{r:left.r,at:left.r.X-wide},right&&{r:right.r,at:right.r.x}].find(q=>q&&q.r.X-q.r.x>=wide-.3);
    if(room)b.at(room.at,y+wallWidth+.05,0,0,()=>leaf(wide));
    for(const w of [left,right])if(w){const u=w===left?w.r.X-.09:w.r.x+.09;b.box(u,y+wallWidth/2,-.1,.24,.26,h+.24,p.plaster);b.box(u,y+wallWidth/2,h+.14,.30,.32,.045,m.slab,.006);}
  }
  return b.finish('Garden gates');
}

/** The edge of every opening in the ground, a rail where one could fall, and gratings to walk on. */
function pits(all:readonly Pit[],p:Palette){
  const group=new Group(),b=new Batch(),bars=new Masses(),t=.14;
  for(const {poly,rims,guards,grate,low} of all){
    for(const [list,top] of [[rims,-.002],[guards,.05]] as const)for(const [a,z] of list){
      const u=unit(a,z),n:Pt=[u[1],-u[0]],p0:Pt=[a[0]-u[0]*t,a[1]-u[1]*t],p1:Pt=[z[0]+u[0]*t,z[1]+u[1]*t];
      b.treadPrism([p0,[p0[0]+n[0]*t,p0[1]+n[1]*t],[p1[0]+n[0]*t,p1[1]+n[1]*t],p1],Math.min(low,-.25)-.02,top-Math.min(low,-.25)+.02,p.concrete);
      if(top>0){
        const l=Math.hypot(z[0]-a[0],z[1]-a[1]);
        b.at(a[0]+n[0]*t/2,a[1]+n[1]*t/2,top,Math.atan2(u[1],u[0])*180/Math.PI,()=>balustrade(b,{axis:'x',line:0,lo:0,hi:l,t:.08,gaps:[]},1.05,p));
      }
    }
    if(!grate)continue;
    const r=boundsOf(poly),wide=r.X-r.x>=r.Y-r.y,[lo,hi]=wide?[r.x,r.X]:[r.y,r.Y],n=Math.round((hi-lo)/.042);
    /** Where a line across the opening runs over it. */
    const across=(at:number,along:boolean)=>{
      const cuts:number[]=[];
      poly.forEach(([x0,y0],i)=>{const [x1,y1]=poly[(i+1)%poly.length],[a,c,d,e]=along?[x0,x1,y0,y1]:[y0,y1,x0,x1];if(a>at!==c>at)cuts.push(d+(e-d)*(at-a)/(c-a));});
      cuts.sort((q,s)=>q-s);
      return Array.from({length:cuts.length>>1},(_,i)=>[cuts[2*i],cuts[2*i+1]]);
    };
    const bar=(at:number,along:boolean,w:number,h:number)=>{for(const [a,z] of across(at,along))if(along)bars.box(at,(a+z)/2,-h-.003,w,z-a,h,p.gunmetal,true);else bars.box((a+z)/2,at,-h-.003,z-a,w,h,p.gunmetal,true);};
    for(let i=0;i<=n;i++)bar(lo+Math.max(.004,Math.min(hi-lo-.004,(hi-lo)*i/n)),wide,.010,.030);
    const [from,to]=wide?[r.y,r.Y]:[r.x,r.X];
    for(let v=from+.012;v<to;v+=.5)bar(v,!wide,.012,.026);
    bar(to-.012,!wide,.012,.030);
  }
  group.name='Light wells and outside stairs';
  group.add(b.finish('Edges and rails'),bars.finish('Gratings'));
  return group;
}

function blocksOf({walls,fittings,trees,survey:s}:GardenPlan):Block[]{
  const solid=(r:{x:number;y:number;X:number;Y:number},h:number)=>blockAt((r.x+r.X)/2,(r.y+r.Y)/2,0,r.X-r.x,r.Y-r.y,-.1,h);
  return [
    ...walls.map(w=>solid(w.r,w.h)),
    ...trees.map(t=>{const m=t.crown==='screen'?.34:.17;return solid(rect(t.x-m,t.y-m,t.x+m,t.y+m),2.1);}),
    ...fittings.flatMap(f=>{
      if(f.k==='shower')return [blockAt(f.x,f.y,f.a,.12,.12,0,f.h)];
      // A finger's width less, so that one can brush past a chair.
      const own=blockAt(f.x,f.y,f.a,f.w-.05,f.d-.05,0,f.h);
      if(f.k!=='bar')return [own];
      const a=f.a*Math.PI/180;
      return [own,blockAt(f.x-.98*Math.cos(a)-1.05*Math.sin(a),f.y-.98*Math.sin(a)+1.05*Math.cos(a),f.a,1,.71,0,f.h)];
    }),
    ...s.pits.flatMap(q=>q.guards.flatMap(([a,b])=>railBlocks([[...a,0],[...b,0]]))),
  ];
}
/** Garden furniture that one can sit on, as pieces of the house. */
function seatOf(f:Fitting,i:number):Placed[]{
  return f.k==='sofa'||f.k==='armchair'||f.k==='lounge'||f.k==='bench'||f.k==='sunbed'?[{id:`yard${i}`,k:'patioSeat',x:f.x,y:f.y,w:f.w,d:f.d,a:f.a,style:0}]:[];
}
