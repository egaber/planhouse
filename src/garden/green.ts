import { areaOf,clamp,corners,inside,signedArea } from '../house/geometry';
import type { Pt } from '../house/model';
import type { Crown,Turf,WallRun,YardId } from '../kit/yardPlans';
import { chance,drift,simplify } from './field';
import type { Way } from './routes';
import { clip,type Aim,type Sheet } from './sheet';
import type { Terrace } from './terrace';

export interface Mown {
  lawns:Turf[];
  /** Squares of grass. */
  mask:Uint8Array;
}
/**
 * Everything that is left becomes lawn, with a bed along the walls and the house. The bed swings a
 * little, corners are round, and strips too narrow to mow are planted.
 */
export function mow(sheet:Sheet,aim:Aim,yard:Uint8Array,fence:Uint8Array,wide:number):Mown{
  const {F,g,paved,solid}=sheet,{nx,size}=F,house=F.distance(g.solid.map((v,k)=>v&&!fence[k]?1:0)),wall=F.distance(fence,true),wave=drift(11+aim.deg),round=.55;
  const low=new Uint8Array(size);
  for(let k=0;k<size;k++){
    if(paved[k])continue;
    const x=F.x(k%nx),y=F.y(Math.floor(k/nx)),swing=wave(x*.42,y*.42),main=yard[k];
    if(solid[k]||wall[k]<(main?wide*(.72+.75*swing):.48+.2*swing)||house[k]<(main?.5+.3*swing:.42))low[k]=1;
  }
  // Take away what a mower of this size cannot reach, and give back the round corners.
  const inner=F.distance(low),core=F.mask();
  for(let k=0;k<size;k++)if(inner[k]>round)core[k]=1;
  const back=F.distance(core),grass=F.mask();
  for(let k=0;k<size;k++)if(back[k]<round&&!paved[k]&&!solid[k])grass[k]=1;
  const bare=F.distance(grass.map(v=>1-v)),heart=F.mask();
  for(let k=0;k<size;k++)if(bare[k]>.34)heart[k]=1;
  const near=F.distance(heart),h=new Float32Array(size);
  for(let k=0;k<size;k++){if(grass[k]&&near[k]>.5)grass[k]=0;}
  const beside=F.distance(grass),coping=F.mask();
  if(sheet.pool)F.fill(coping,corners(sheet.pool.outer));
  for(let k=0;k<size;k++)h[k]=grass[k]?Math.max(.03,Math.min(.2,round-back[k])):paved[k]&&!coping[k]&&beside[k]<1.1*F.cell?.2:-.12;
  const outlines:Pt[][]=[],islands:Pt[][]=[];
  for(const loop of F.contour(soften(h,nx))){
    const line=simplify(loop,.035);
    if(line.length<4)continue;
    if(signedArea(line)>0){if(areaOf(line)>2.5)outlines.push(clip(line,g.area));continue;}
    // Under paving it makes no difference whether there is grass.
    const seen=loop.some(([x,y])=>{const k=F.at(x,y);return k>=0&&!paved[k]&&!solid[k];});
    if(seen&&areaOf(line)>.12)islands.push(line.reverse());
  }
  const mask=F.mask(),lawns=outlines.map((shape):Turf=>({shape,beds:islands.filter(p=>p.every(([x,y])=>inside(shape,x,y)))}));
  for(const {shape,beds} of lawns){F.fill(mask,shape,1,true);for(const p of beds)F.fill(mask,p,0,true);}
  for(let k=0;k<size;k++)if(paved[k]||solid[k])mask[k]=0;
  return {lawns,mask};
}
/** Average with the neighbours: the squares no longer show in the outline. */
function soften(h:Float32Array,nx:number){
  const out=h.slice(),n=h.length;
  for(let k=nx+1;k<n-nx-1;k++){
    const i=k%nx;
    if(i&&i<nx-1)out[k]=(h[k]*4+(h[k-1]+h[k+1]+h[k-nx]+h[k+nx])*2+h[k-nx-1]+h[k-nx+1]+h[k+nx-1]+h[k+nx+1])/16;
  }
  return out;
}

/** Trees at the walls, one or two that stand out, and one in the front garden. `roof` is that of a pergola. */
export function plantTrees(sheet:Sheet,aim:Aim,id:YardId,yard:Uint8Array,turf:Mown,terraces:readonly Terrace[],walls:readonly WallRun[],roof?:readonly Pt[]){
  const {F,g,paved,clear,stood,trees}=sheet,{survey:s,area}=g,r=chance(177+Math.round((area.X-area.x)*10)),house=F.mask(),most=26;
  for(const p of [...s.built,...s.over,...roof?[roof]:[]])F.fill(house,p);
  const toHouse=F.distance(house),toPaving=F.distance(paved),toWall=g.room,busy=F.mask();
  for(let k=0;k<F.size;k++)if(clear[k]||stood[k])busy[k]=1;
  const toBusy=F.distance(busy),water=sheet.pool?.water;
  const add=(x:number,y:number,reach:number,h:number,crown:Crown,{trunk=.26,apart=.62}={})=>{
    const k=F.at(x,y);
    if(k<0||trees.length>=most||sheet.solid[k]||paved[k]||toBusy[k]<(crown==='screen'?.36:.42)||toPaving[k]<trunk||toWall[k]<.24||toHouse[k]<(crown==='screen'?.9:Math.max(.9,reach*.82)))return false;
    if(water&&x>water.x-.5&&x<water.X+.5&&y>water.y-.5&&y<water.Y+.5||trees.some(t=>Math.hypot(t.x-x,t.y-y)<(t.r+reach)*apart))return false;
    trees.push({x:Math.round(x*100)/100,y:Math.round(y*100)/100,r:Math.round(reach*100)/100,h:Math.round(h*10)/10,crown});
    F.fill(stood,[[x-.2,y-.2],[x+.2,y-.2],[x+.2,y+.2],[x-.2,y+.2]]);
    return true;
  };
  // The ones that stand out come first, so that the rows at the walls make room for them.
  const own=[...terraces].sort((a,b)=>(b.box.X-b.box.x)*(b.box.Y-b.box.y)-(a.box.X-a.box.x)*(a.box.Y-a.box.y))[0],spot=(u:number,v:number)=>aim.pt(u,v);
  const near=(u:number,v:number,reach:number,h:number,crown:Crown)=>{
    for(let q=0;q<2.6;q+=.3)for(let a=0;a<(q?8:1);a++)if(add(...spot(u+q*Math.cos(a*.785),v+q*Math.sin(a*.785)),reach,h,crown))return true;
    return false;
  };
  const open=F.distance(turf.mask.map(v=>1-v));
  const middle=(ok:(k:number)=>boolean|number,least:number)=>{
    let best=-1,most=least;
    for(let k=0;k<F.size;k++){const d=Math.min(open[k],toHouse[k]*.8);if(ok(k)&&d>most&&!clear[k]){most=d;best=k;}}
    return best<0?undefined:{x:F.x(best%F.nx),y:F.y(Math.floor(best/F.nx)),room:most};
  };
  if(id==='lawn'){const m=middle(k=>yard[k],1.5);if(m)add(m.x,m.y,clamp(m.room*.75,1.4,2.1),clamp(m.room*2.2,4.2,6),'broad',{trunk:.3});}
  if(own){
    const {x,X,Y}=own.box;
    near(x+.5,Y+1.0,1.05,3.2,'olive');
    if(X-x>7&&id!=='east')near(X-.4,Y+1.1,1.15,3.7,'light');
  }
  const front=middle(k=>!yard[k]&&F.y(Math.floor(k/F.nx))<s.house.y,.75);
  if(front)add(front.x,front.y,clamp(front.room*.95,.9,1.35),3.4,'olive',{trunk:.3});
  const total=walls.reduce((n,{r:w})=>n+Math.max(w.X-w.x,w.Y-w.y),0),loose=Math.max(1,total/62);
  for(const run of walls){
    const {r:w,h}=run,upright=w.Y-w.y>w.X-w.x,from=upright?w.y:w.x,to=upright?w.Y:w.X;
    if(h<1.3&&!upright)continue;
    for(const side of [1,-1]){
      const face=upright?side>0?w.X:w.x:side>0?w.Y:w.y,at=(t:number,off:number):Pt=>upright?[face+side*off,t]:[t,face+side*off];
      const probe=F.at(...at((from+to)/2,.5));
      if(probe<0)continue;
      const inYard=(t:number)=>{const k=F.at(...at(t,.6));return k>=0&&!!yard[k];},far=(t:number)=>{const [,v]=aim.local(at(t,0));return v>aim.box(area).Y-.5;};
      let t=from+.9,n=0;
      while(t<to-.5){
        const main=inYard(t),end=far(t),wet=water&&Math.abs((upright?water.x+water.X:water.y+water.Y)/2-face)<3.4&&t>(upright?water.y:water.x)-.3&&t<(upright?water.Y:water.X)+.3;
        // Evergreens close the view behind the water and at the far end. Lighter trees stand between them.
        const hedge=main&&(wet&&id!=='plan'||end&&(id==='lane'||n%5));
        if(hedge)add(...at(t,.40),.75,3.2+.5*r(),'screen',{trunk:.2,apart:.7});
        else if(main||h>1.3||n%2===0)add(...at(t,.55+.2*r()),1.05+.25*r(),3.3+1.0*r(),end&&n%2===0?'broad':'light');
        t+=(hedge?1.72:main?3.1:4.4)*loose*(.94+.12*r());n++;
      }
    }
  }
  // A large garden goes on as a loose orchard.
  if((area.X-area.x)*(area.Y-area.y)>1100)for(let i=0;i<90&&trees.length<most;i++){
    const x=area.x+1.5+r()*(area.X-area.x-3),y=area.y+1.5+r()*(area.Y-area.y-3),k=F.at(x,y);
    if(k>=0&&turf.mask[k]&&open[k]>1.2&&toHouse[k]>7)add(x,y,1.2+.5*r(),3.8+1.6*r(),r()<.5?'broad':'light',{apart:1.7});
  }
}
export interface Lamps {path:Pt[];terrace:Pt[];lit:{x:number;y:number;h:number;u:number;v:number}[];tables:Pt[]}
/** Lanterns along the ways and in the beds, lights in the terrace, and a lamp under the finest trees. */
export function placeLamps(sheet:Sheet,aim:Aim,yard:Uint8Array,turf:Mown,ways:readonly Way[],terraces:readonly Terrace[]):Lamps{
  const {F,g,paved,solid,stood,trees}=sheet,path:Pt[]=[],terrace:Pt[]=[],edge=F.distance(paved);
  const lamp=(x:number,y:number,apart:number)=>{
    const k=F.at(x,y);
    if(k<0||paved[k]||solid[k]||stood[k]||sheet.clear[k]||g.room[k]<.14||path.length>=24||path.some(p=>Math.hypot(p[0]-x,p[1]-y)<apart)||trees.some(t=>Math.hypot(t.x-x,t.y-y)<.4))return false;
    path.push([Math.round(x*100)/100,Math.round(y*100)/100]);
    return true;
  };
  for(const {line,w} of ways){
    let hand=1;
    line.slice(1).forEach((b,i)=>{
      const a=line[i],l=Math.hypot(b[0]-a[0],b[1]-a[1]),u:Pt=[(b[0]-a[0])/l,(b[1]-a[1])/l];
      for(let t=.9;t<l-.3;t+=2.3){
        const p=(s:number):Pt=>[a[0]+u[0]*t-u[1]*s*(w/2+.2),a[1]+u[1]*t+u[0]*s*(w/2+.2)];
        if(!lamp(...p(hand),1.7))lamp(...p(-hand),1.7);
        hand=-hand;
      }
    });
  }
  // Around the water and along the terrace, where a bed borders on paving.
  for(let k=0,n=0;k<F.size;k++)if(yard[k]&&!turf.mask[k]&&edge[k]>.14&&edge[k]<.3&&++n%7===0)lamp(F.x(k%F.nx),F.y(Math.floor(k/F.nx)),3.1);
  for(const {box,own} of terraces)if(!own){
    const n=Math.max(1,Math.round((box.X-box.x-1)/2.6)),rows=box.Y-box.y>3?[.75,box.Y-box.y-.4]:[Math.min(.8,(box.Y-box.y)/2)];
    for(const d of rows)for(let i=0;i<n;i++){
      const [x,y]=aim.pt(box.x+(box.X-box.x)*(i+.5)/n,box.y+d),k=F.at(x,y);
      if(k>=0&&paved[k]&&!stood[k]&&!solid[k]&&terrace.length<12&&!g.survey.pits.some(q=>inside(q.poly,x,y)))terrace.push([x,y]);
    }
  }
  const middle=terraces[0]?aim.pt((terraces[0].box.x+terraces[0].box.X)/2,terraces[0].box.Y):[(g.area.x+g.area.X)/2,(g.area.y+g.area.Y)/2] as Pt;
  const lit=trees.filter(t=>t.crown!=='screen').sort((a,b)=>b.r-a.r-(Math.hypot(b.x-middle[0],b.y-middle[1])-Math.hypot(a.x-middle[0],a.y-middle[1]))*.12).flatMap(t=>{
    const l=Math.hypot(middle[0]-t.x,middle[1]-t.y)||1,u=t.x+(middle[0]-t.x)/l*.55,v=t.y+(middle[1]-t.y)/l*.55,k=F.at(u,v);
    return k>=0&&!solid[k]&&!stood[k]?[{x:t.x,y:t.y,h:t.h,u,v}]:[];
  }).slice(0,5);
  return {path,terrace,lit,tables:sheet.fittings.filter(f=>f.k==='coffee'||f.k==='dining').map((f):Pt=>[f.x,f.y])};
}
