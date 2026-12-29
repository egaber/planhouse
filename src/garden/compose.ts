import { boundsOf,clamp,corners,rect } from '../house/geometry';
import type { CarSpot,House,Pt } from '../house/model';
import type { Paving,YardId,YardPlan } from '../kit/yardPlans';
import { bayOf,bayRect,before,frontWall,groundsOf,reachOf,stretches,wallWidth,type Bay,type Grounds } from './arrive';
import { carOf } from './cars';
import type { Field } from './field';
import { mow,placeLamps,plantTrees,type Lamps,type Mown } from './green';
import { layCourts,layWay,layoutOf } from './layouts';
import { pergolaOn } from './lean';
import { findWay,legs,type Way } from './routes';
import { aimAt,gardenSide,outlineOf,Sheet,type Aim } from './sheet';
import { surveyOf,type Survey } from './survey';
import { furnishTerrace,layTerraces,yardOf,type Terrace } from './terrace';

/** An opening in the wall at the street. */
export interface Gate {x:number;X:number;cars:boolean}
/** The whole plot as a plan: what lies, stands and grows where. Everything in 3D and every drawing follows it. */
export interface GardenPlan extends YardPlan {
  survey:Survey;
  F:Field;
  aim:Aim;
  terraces:readonly Terrace[];
  /** From the street to the door first, then the others. */
  ways:readonly Way[];
  gates:readonly Gate[];
  bays:readonly Bay[];
  lamps:Lamps;
  /** Squares of grass, and squares where nobody can stand. */
  grass:Mown['mask'];
  taken:Uint8Array;
  /** The layout has a pool, but there was no room for it. */
  dry:boolean;
}
const known=new WeakMap<Survey,Map<string,GardenPlan>>();
/** Cars in their bays do not change the garden. Any other place for a car needs paving of its own. */
export function carsKey(bays:readonly Bay[],cars:readonly CarSpot[]){
  return cars.map(c=>{const i=bayOf(bays,c),b=bays[i];return b&&Math.abs(Math.sin((c.a-b.a)*Math.PI/180))<.12?i:[c.model,...[c.x,c.y].map(v=>Math.round(v*5)),Math.round(c.a/5)].join('.');}).sort().join();
}
/** Nothing may stand where the feet of a pergola are, and no tree may grow into its roof. */
export const feetKey=(h:House)=>pergolaOn(h)?.feet.map(p=>p.map(v=>Math.round(v*10)).join('.')).join()??'';
export function gardenPlan(h:House,id:YardId=h.site.yard):GardenPlan{
  const survey=surveyOf(h),grounds=groundsOf(survey),key=[id,carsKey(grounds.bays,h.site.cars),feetKey(h)].join('/');
  let plans=known.get(survey);
  if(!plans)known.set(survey,plans=new Map());
  let plan=plans.get(key);
  if(!plan){
    if(plans.size>23)plans.clear();
    plans.set(key,plan=compose(h,grounds,layoutOf(id).id));
  }
  return plan;
}

function compose(h:House,g:Grounds,id:YardId):GardenPlan{
  const {survey:s,F,area}=g,{plot}=s,sheet=new Sheet(g),ways:Way[]=[],front:Paving='tile';
  // How one arrives, and where the cars stand.
  if(g.path){for(const r of legs(g.path)){sheet.lay(front,r);sheet.keep(r);}ways.push(g.path);}
  for(const r of g.drives)sheet.lay('drive',r);
  const cars=h.site.cars.map(c=>{const {w,d}=carOf(c.model);return {...c,w,d};}),used=new Set(cars.map(c=>bayOf(g.bays,c)).filter(i=>i>=0));
  g.bays.forEach((b,i)=>{if(i<2||used.has(i)){const r=bayRect(b);sheet.lay('drive',rect(r.x,Math.min(r.y,r.y<plot.y+.2?plot.y:r.y-.1),r.X,r.Y));}});
  for(const c of cars){
    F.fill(sheet.stood,outlineOf(c));
    if(bayOf(g.bays,c)<0)for(const p of padOf(c,g))sheet.lay('drive',p);
  }
  for(const {door,poly} of g.aprons)if(door.kind==='garage'||door===s.welcome?.door)sheet.lay(door.kind==='garage'?'drive':front,poly);
  // Nothing may stand where one steps out.
  for(const d of s.doors)if(d.kind!=='window')sheet.keep(before(d,d.w+.1,0,d.pass?1.2:.45));
  const shade=pergolaOn(h);
  for(const [x,y] of shade?.feet??[])sheet.keep(rect(x-.25,y-.25,x+.25,y+.25));

  // The garden: terraces along the house, what the layout wants, and the ways between everything.
  const aim=aimAt(gardenSide(g,h.site)),yard=yardOf(g,aim),terraces=layTerraces(sheet,aim,yard,id==='lane'||id==='east'?'tile':'flag',id!=='lawn');
  // The ways to all doors come first, so that neither a table nor the pool can cut them off.
  const net=link(sheet,terraces,ways);
  furnishTerrace(sheet,aim,h,terraces);
  const {pool}=layCourts(sheet,aim,id,yard,terraces);
  net.visit(aim);

  // The wall at the street stands where nothing comes in.
  const walls=[...g.walls],gates=gatesOf(sheet,g),fence=F.mask();
  if(h.site.front>=1.25)for(const [a,b] of stretches(area.x,area.X,x=>{const k=F.at(x,plot.y+.1),l=F.at(x,plot.y+.4);return k>=0&&!g.solid[k]&&!g.solid[l]&&!gates.some(q=>x>q.x&&x<q.X);},.25))
    walls.push({r:rect(a,plot.y,b,plot.y+wallWidth),h:frontWall});
  for(const {r} of walls){F.fill(fence,corners(r));F.fill(sheet.solid,corners(r));}
  const deep=Math.min(area.X-area.x,area.Y-area.y),turf=mow(sheet,aim,yard,fence,clamp(.045*deep,.5,1.2));
  plantTrees(sheet,aim,id,yard,turf,terraces,walls,shade?.roof);
  const lamps=placeLamps(sheet,aim,yard,turf,ways,terraces);

  // A tree in the grass stands in a round bed.
  const rings=sheet.trees.filter(t=>{const k=F.at(t.x,t.y);return k>=0&&turf.mask[k];}).map(({x,y,crown})=>({x,y,r:crown==='screen'?.42:.52})),taken=sheet.solid.slice();
  if(sheet.pool)F.fill(taken,corners(sheet.pool.water));
  for(let k=0;k<taken.length;k++)if(sheet.stood[k])taken[k]=1;
  return {id,survey:s,F,aim,area,holes:[...s.pits.map(p=>p.poly),...s.fences,...s.built],lawns:turf.lawns,rings,paving:sheet.patches,stones:sheet.stones,pool:sheet.pool,trees:sheet.trees,fittings:sheet.fittings,
    walls,terraces,ways,gates,bays:g.bays,lamps,grass:turf.mask,taken,dry:id!=='lawn'&&!pool};
}
/** Paving under a car that stands outside the bays, and its way to the street. */
function padOf(c:CarSpot&{w:number;d:number},{F,solid,survey:{plot}}:Grounds):Pt[][]{
  const a=c.a*Math.PI/180,ahead:Pt=[-Math.sin(a),Math.cos(a)],down:Pt=ahead[1]>0?[-ahead[0],-ahead[1]]:ahead,out=[outlineOf({...c,w:c.w+.7,d:c.d+.5})];
  if(down[1]>-.5)return out;
  const at:Pt=[c.x+down[0]*c.d/2,c.y+down[1]*c.d/2],far=(at[1]-plot.y)/-down[1];
  if(far>0&&reachOf(F,solid,at,down,far)>far-.4)out.push(before({at,out:down},c.w+.7,0,far+1.2));
  return out;
}
/** Where paving reaches the street. */
function gatesOf(sheet:Sheet,{path,survey:{plot}}:Grounds):Gate[]{
  const ends=sheet.patches.map(p=>({kind:p.kind,r:boundsOf(p.shape)})).filter(p=>p.r.y<plot.y+.15&&p.kind==='drive').map(p=>[p.r.x-.04,p.r.X+.04] as [number,number]).sort((a,b)=>a[0]-b[0]),merged:[number,number][]=[];
  for(const [a,b] of ends){const last=merged.at(-1);if(last&&a<last[1]+.3)last[1]=Math.max(last[1],b);else merged.push([a,b]);}
  const gates=merged.map(([x,X]):Gate=>({x,X,cars:true})),end=path?.line.at(-1);
  if(end&&!gates.some(q=>end[0]>q.x&&end[0]<q.X)){const w=Math.min(path!.w,1.25)/2;gates.push({x:end[0]-w,X:end[0]+w,cars:false});}
  return gates;
}

/** Paths to every door that has none yet, and from the front to the garden. `visit` leads on to the seats in it. */
function link(sheet:Sheet,terraces:readonly Terrace[],ways:Way[]){
  const {F,g}=sheet,{survey:s,room}=g,own=s.terraces.map(r=>r.poly);
  const net=sheet.paved.slice(),terrace=F.mask(),along=F.mask();
  for(const t of terraces)F.fill(terrace,t.poly,1,true);
  // On a terrace the way goes on to the strip along the house, where nothing will stand.
  for(let k=0;k<net.length;k++)if(terrace[k]){if(sheet.clear[k])along[k]=1;else net[k]=0;}
  for(const p of own){F.fill(net,p,1,true);F.fill(along,p,1,true);}
  const on=(m:Uint8Array)=>(x:number,y:number)=>{const k=F.at(x,y);return k>=0&&!!m[k];};
  // Rather around a table than through it.
  const tax=(k:number)=>sheet.stood[k]?6:sheet.paved[k]?.45:1;
  const go=(from:Pt,goal:(x:number,y:number)=>boolean,out?:Pt,most=80,free=room)=>{
    for(const need of [.5,.4,.3,.22]){
      const line=findWay(F,{from,out,goal,room:free,need,tax,most});
      if(!line||line.length<2)continue;
      const way={line,w:.92};
      layWay(sheet,line);ways.push(way);
      for(const r of legs(way))F.fill(net,corners(r),1,true);
      return true;
    }
    return false;
  };
  // Around the house first: the other doors on the way are then beside a path.
  const start=g.path?.line[0]??(s.welcome&&([s.welcome.at[0]+s.welcome.out[0]*.6,s.welcome.at[1]+s.welcome.out[1]*.6] as Pt));
  if(start&&terraces.length&&!on(along)(...start))go(start,on(along));
  for(const {door,poly} of g.aprons){
    if(!door.pass&&door.kind!=='glass'||door.kind==='garage'||door===s.welcome?.door)continue;
    const [x,y]=door.at,[u,v]=door.out,reach=reachOf(F,g.solid,door.at,door.out,1.6),mid:Pt=[x+u*Math.min(.6,reach/2),y+v*Math.min(.6,reach/2)];
    if(on(terrace)(...mid)||on(net)(...mid))continue;
    const beside=boundsOf(poly),touches=[[beside.x-.15,mid[1]],[beside.X+.15,mid[1]],[mid[0],beside.y-.15],[mid[0],beside.Y+.15]].some(([a,b])=>on(net)(a,b));
    sheet.lay('tile',poly);
    if(door.pass&&reach>.3&&!touches)go(mid,on(net),door.out);
    F.fill(net,poly,1,true);
  }
  return {visit(aim:Aim){
    if(!sheet.goals.length)return;
    // By now furniture and water are in the way too.
    const taken=sheet.solid.slice();
    for(let k=0;k<taken.length;k++)if(sheet.stood[k])taken[k]=1;
    const free=F.distance(taken,true);
    for(const p of sheet.goals)go(p,on(terraces.length?terrace:net),[-aim.out[0],-aim.out[1]],24,free);
  }};
}
