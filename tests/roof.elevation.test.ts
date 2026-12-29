import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultRoof,type House,type Pt } from '../src/house/model';
import { areaOf,boundsOf,corners,inside,rotate } from '../src/house/geometry';
import { inTrap,totalArea } from '../src/house/regions';
import { parapetHeight,ridgeCap,roofPlan,roofTop } from '../src/house/roof';
import { levelPlans } from '../src/house/shell';
import { angleOf,elevation,ridgeWays,sidesOf,type Face } from '../src/studio/roof/elevation';
import { dice,floorOf,footprint,gap,houseOf,pick,randomHouse,shapes,shell,span,union } from './entryHouses';

const near=(a:number,b:number,eps:number,what='')=>assert.ok(Math.abs(a-b)<eps,`${what} ${a} is not ${b}`);
const box=(x:number,y:number,X:number,Y:number):Pt[]=>[[x,y],[X,y],[X,Y],[x,Y]];
const parts=(f:readonly Face[],part:Face['part'])=>f.filter(q=>q.part===part),high=(f:readonly Face[])=>Math.max(...f.flatMap(q=>q.rings.flat().map(p=>p[1])));
const roofed=(h:House,more:Partial<House['roof']>):House=>({...h,roof:{...defaultRoof,kind:'gable',...more}});
/** What one sees first at a height, along a line through the house: found by walking along it. */
function look(h:House,out:Pt,u:number,z:number){
  const plans=levelPlans(h),last=plans.length-1,roof=roofPlan(h),all=boundsOf(plans.flatMap(p=>p.lid.flatMap((t):Pt[]=>[[t.x0,t.y],[t.X0,t.y],[t.x1,t.Y],[t.X1,t.Y]]))),r=Math.hypot(all.X-all.x,all.Y-all.y)+3,mid:Pt=[(all.x+all.X)/2,(all.y+all.Y)/2],from=mid[0]*out[0]+mid[1]*out[1];
  let before=false;
  for(let t=r;t>-r;t-=.02){
    const x=-out[1]*u+out[0]*(from+t),y=out[0]*u+out[1]*(from+t),i=plans.findIndex((p,k)=>k>=h.ground&&z>=p.z&&(z<p.z+p.floor.rise||k===last));
    if(i<0)return;
    const plan=plans[i],on=plan.lid.some(q=>inTrap(q,x,y)),top=!roof||i<last?plan.floor.rise+(i===last?parapetHeight:0):roof.height(x,y)+.147;
    if(on&&z<plan.z+top)return before?'roof':'wall';
    // The overhang is a thin sheet of its own.
    if(roof&&!on&&z>plans[last].z+roof.base-roof.pitch*roof.eaves-.2)return 'eaves';
    before=on;
  }
}

test('a gable shows its triangle at the end and its slope at the side',()=>{
  const h=roofed(houseOf([floorOf(shell(box(0,0,10,6)))]),{pitch:50,eaves:.4}),plan=roofPlan(h)!,[front,right]=sidesOf(h).map(s=>elevation(h,s));
  assert.deepEqual(sidesOf(h).map(s=>s.map(v=>v+0)),[[0,-1],[1,0],[0,1],[-1,0]]);
  near(high(parts(right.faces,'wall')),plan.top,1e-3,'the gable wall reaches the ridge');
  assert.equal(parts(right.faces,'verge').length,1);assert.equal(parts(right.faces,'roof').length,0);
  const slope=parts(front.faces,'roof');
  assert.equal(slope.length,1);near(Math.max(...slope[0].rings.flat().map(p=>p[0]))-Math.min(...slope[0].rings.flat().map(p=>p[0])),10.8,2e-3);
  near(high(parts(front.faces,'wall')),3.08,2e-3);near(front.top,3.08+1.5+ridgeCap,2e-3);near(front.eaves!,3.08-.2,1e-6);
  near(front.from,-.4,2e-3);near(front.to,10.4,2e-3);
});
test('a flat roof ends in a parapet, and doors and windows show on their own side only',()=>{
  const walls=shell(box(0,0,10,6)),h=houseOf([floorOf([{...walls[0],openings:[gap('entrance',2,1),gap('window',5,2)]},...walls.slice(1)])]),seen=sidesOf(h).map(s=>elevation(h,s));
  near(seen[0].top,roofTop(h),1e-9);near(high(seen[0].faces),3.1+parapetHeight,1e-6);
  assert.deepEqual(seen.map(e=>[parts(e.faces,'door').length,parts(e.faces,'glass').length]),[[1,1],[0,0],[0,0],[0,0]]);
  const [door]=parts(seen[0].faces,'door'),us=door.rings[0].map(p=>p[0]);
  near(Math.min(...us),2.15,2e-3);near(Math.max(...us),3.15,2e-3);
});
test('of any house one sees what a ray through it meets first',()=>{
  let asked=0;const wrong:string[]=[];
  for(let k=0;k<60;k++){
    const r=dice(k+400),kind=pick(r,['flat','gable','hip'] as const),h=roofed(randomHouse(k+1),{kind,pitch:span(r,20,90,5),eaves:span(r,0,.7),ridge:pick(r,['auto','x','y'] as const)});
    for(const out of sidesOf(h)){
      const e=elevation(h,out),plans=levelPlans(h),solid=e.faces.filter(f=>!['ridge','valley','rail'].includes(f.part)),name=`house ${k} ${kind} from ${out.map(v=>v.toFixed(1))}`;
      assert.ok(e.faces.every(f=>f.rings.every(p=>p.length>1&&p.flat().every(Number.isFinite))),name);
      assert.ok(high(e.faces)<=e.top+.02,`${name}: ${high(e.faces)} is above ${e.top}`);
      const at=(u:number,z:number)=>{
        const f=solid.findLast(q=>q.rings.reduce((n,p)=>n!==inside(p,u,z),false));
        return !f?undefined:f.part==='roof'||f.part==='verge'?'roof':'wall';
      };
      for(let i=0;i<30;i++){
        const u=e.from+(e.to-e.from)*r(),z=.1+(e.top-.1)*r(),truth=look(h,out,u,z);
        // Where a hand's breadth changes the answer, the drawing may differ from the ray.
        if(truth==='eaves'||plans.some((p,q)=>q<plans.length-1&&Math.abs(z-p.z-p.floor.rise-.15)<.25)||[[.12,0],[-.12,0],[0,.12],[0,-.12]].some(([a,b])=>look(h,out,u+a,z+b)!==truth))continue;
        asked++;
        if(at(u,z)!==truth)wrong.push(`${name} at ${u.toFixed(2)},${z.toFixed(2)}: ${at(u,z)} instead of ${truth}`);
      }
    }
  }
  assert.ok(asked>3000,`${asked} points`);
  assert.ok(wrong.length<asked*.004,`${wrong.length} of ${asked}: ${wrong.slice(0,6).join('; ')}`);
});
test('a slope looks as high as it rises',()=>{
  for(let k=0;k<80;k++){
    const r=dice(k+90),ring=footprint(r,shapes[k%shapes.length]),h=roofed(houseOf([floorOf(shell(ring))]),{kind:'hip',pitch:span(r,20,100,5),eaves:.3}),plan=roofPlan(h)!;
    const seen=sidesOf(h).flatMap(s=>parts(elevation(h,s).faces,'roof')).reduce((sum,f)=>sum+areaOf(f.rings[0]),0);
    const meant=sidesOf(h).reduce((sum,s)=>sum+plan.parts.flatMap(p=>p.slopes.map(q=>{const n=p.sides[q.side].n,k=-n[0]*s[0]-n[1]*s[1];return k>.06?totalArea(q.bands)*plan.pitch*k:0;})).reduce((a,b)=>a+b,0),0);
    near(seen,meant,meant*.01,`house ${k}`);
  }
});
test('a house that stands askew is seen square to its walls',()=>{
  const turned=union([box(0,0,10,5),box(0,0,4,9)]).map(p=>rotate(p,20)),h=houseOf([floorOf(shell(turned))]),sides=sidesOf(h);
  near(sides[0][0],Math.sin(20*Math.PI/180),1e-3);near(sides[0][1],-Math.cos(20*Math.PI/180),1e-3);
  assert.equal(parts(elevation(h,sides[0]).faces,'wall').length,1);
  assert.equal(parts(elevation(h,sides[2]).faces,'wall').length,2);
});
test('the sketches show how the ridge can run',()=>{
  const h=houseOf([floorOf(shell(box(0,0,10,6)))]),ways=ridgeWays(h),run=(i:number)=>{const c=ways[i].lines.find(l=>l.kind==='ridge')!;return [Math.abs(c.a[0]-c.b[0]),Math.abs(c.a[1]-c.b[1])].map(v=>Math.round(v*10)/10+0);};
  assert.deepEqual(ways.map(w=>w.way),['auto','x','y']);
  assert.deepEqual([run(0),run(1),run(2)],[[10,0],[10,0],[0,6]]);
  assert.deepEqual(ridgeWays({...h,floors:[]}).map(w=>w.rings.length),[0,0,0]);
  assert.equal(angleOf(100),45);assert.equal(angleOf(40),21.8);
});
test('an upper terrace shows its rail',()=>{
  const low=floorOf(shell(box(0,0,10,8)),{above:1}),upper=shell(box(0,3,10,8)),top=floorOf(upper,{above:1,index:1}),deck={id:'deck',name:'Terrace',use:'terrace' as const,poly:corners(boundsOf([[0,0],[10,3]]))};
  const h=houseOf([low,{...top,rooms:[...top.rooms,deck]}]),rail=parts(elevation(h,[0,-1]).faces,'rail');
  assert.ok(rail.length>=1&&rail.some(f=>Math.abs(f.rings[0][2][1]-4.15)<.02),JSON.stringify(rail.map(f=>f.rings)));
});