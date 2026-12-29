import type { Slot,Speaker,Spot,Wash } from '../kit/fixtures';
import type { Design,Opening,Pt,Room,RoomUse } from './model';
import { entryUnit,type EntryDesign } from './entryUnit';
import { boundsOf,heartOf,inside,offsetPolygon,toOutline,unit } from './geometry';
import type { Placed } from './nav';
import { outdoor,type LevelPlan } from './shell';

export const heightDefaults={personHeight:160,glazingDrop:0,gypsumDrop:10,gypsumGap:15} as const;
export const heightRanges={personHeight:[100,210],glazingDrop:[0,95],gypsumDrop:[4,60],gypsumGap:[0,50],tvHeight:[120,320]} as const;
export const minLedGap=2,minCurtainGap=12;
/** Glass from the floor up: what the drop of the glazing lowers. Room doors and the front door keep their height. */
export const fullGlass=(o:Pick<Opening,'kind'|'sill'>,outer:boolean)=>o.sill<.05&&(o.kind==='window'||o.kind==='sliding'||(o.kind==='door'||o.kind==='double')&&outer);

export interface Panel {poly:readonly Pt[];/** Metres below the bare ceiling. */drop:number}
/** An edge of a lowered ceiling with a gap beside it; `out` points into the gap. */
export interface Cove {a:Pt;b:Pt;out:Pt}
export interface CeilingPlan {panels:Panel[];coves:Cove[];gap:number;led:boolean;curtains:boolean;dropAt:(at:Pt)=>number}

const at=(i:Placed,x:number,y:number):Pt=>{
  const a=i.a*Math.PI/180,k=i.scale??1;
  return [i.x+k*(Math.cos(a)*x-Math.sin(a)*y),i.y+k*(Math.sin(a)*x+Math.cos(a)*y)];
};
export function ceilingPlan(p:LevelPlan,d:Design,ground:boolean,pieces:readonly Placed[]):CeilingPlan{
  const whole=ground&&d.ceiling==='ground',gap=(whole?d.gypsumGap??heightDefaults.gypsumGap:0)/100,drop=(d.gypsumDrop??heightDefaults.gypsumDrop)/100;
  const panels:Panel[]=[],coves:Cove[]=[];
  if(whole)for(const r of p.floor.rooms){
    if(outdoor(r)||r.use==='void'||r.use==='lift'||r.use==='stairs')continue;
    const poly=gap?offsetPolygon(r.poly,-gap):[...r.poly];
    // Too narrow for a gap all around: lower the room from wall to wall.
    const fits=!gap||heartOf(r.poly).room>gap+.25;
    panels.push({poly:fits?poly:r.poly,drop});
    if(gap&&fits)poly.forEach((a,i)=>{const b=poly[(i+1)%poly.length],u=unit(a,b);coves.push({a,b,out:[u[1],-u[0]]});});
  }
  for(const i of pieces)if(i.k==='gypsum'&&!i.gone)
    panels.push({poly:[at(i,-i.w/2,-i.d/2),at(i,i.w/2,-i.d/2),at(i,i.w/2,i.d/2),at(i,-i.w/2,i.d/2)],drop:(i.mount??20)/100});
  const dropAt=([x,y]:Pt)=>panels.reduce((most,q)=>q.drop>most&&inside(q.poly,x,y)?q.drop:most,0);
  return {panels,coves,gap,dropAt,led:gap*100>=minLedGap-1e-6&&(d.perimeterLed??true),curtains:!!d.curtains&&gap*100>=minCurtainGap-1e-6};
}

export interface LightPlan {spots:Spot[];slots:Slot[];washes:Wash[];speakers:Speaker[];/** Soft light for the night, one or two in each room. */glow:Pt[]}
const spacing:Partial<Record<RoomUse,number>>={bath:1.5,wc:1.4,kitchen:1.9,hall:2,garage:2.8,laundry:1.8,closet:1.6,cinema:2.6};
const dark:readonly RoomUse[]=['void','lift'];
/** A regular grid of downlights, as far from the walls as from each other. */
function grid(r:Room):Pt[]{
  const b=boundsOf(r.poly),pitch=spacing[r.use]??2.35,w=b.X-b.x,d=b.Y-b.y;
  const nx=Math.max(1,Math.round(w/pitch)),ny=Math.max(1,Math.round(d/pitch)),out:Pt[]=[];
  for(let i=0;i<nx;i++)for(let j=0;j<ny;j++){
    const q:Pt=[b.x+w*(i+.5)/nx,b.y+d*(j+.5)/ny];
    if(inside(r.poly,...q)&&toOutline(r.poly,q)>Math.min(.42,Math.min(w,d)*.3))out.push(q);
  }
  return out.length?out:[heartOf(r.poly).at];
}
export function lightPlan(p:LevelPlan,ceiling:CeilingPlan,pieces:readonly Placed[],below:boolean,soffit?:(at:Pt)=>number,design:EntryDesign={}):LightPlan{
  const {clear,rooms}=p.floor,plan:LightPlan={spots:[],slots:[],washes:[],speakers:[],glow:[]};
  const mountAt=(q:Pt)=>soffit?soffit(q)-.133:clear-ceiling.dropAt(q);
  const open=[...p.up.flatMap(s=>s.holes)],free=(q:Pt)=>!open.some(h=>inside(h,...q));
  for(const r of rooms){
    if(outdoor(r)||dark.includes(r.use))continue;
    const b=boundsOf(r.poly),wide=b.X-b.x>b.Y-b.y,long=Math.max(b.X-b.x,b.Y-b.y),heart=heartOf(r.poly);
    for(const q of grid(r))if(free(q)&&inside(r.poly,...q)){
      const m=mountAt(q);
      plan.spots.push({at:q,aim:q,height:0,intensity:(below?9.5:5.6)*(soffit?(m/clear)**2:1),mount:m,kind:soffit?'cylinder':r.use==='living'&&long>4?'pair':'downlight'});
    }
    if((r.use==='living'||r.use==='dining'||r.use==='hall'&&long>3.6)&&heart.room>.6&&free(heart.at)){
      // One line of light across the heart of the room, kept on one ceiling height.
      const length=Math.min(3.4,long*.42,heart.room*2.1),m=mountAt(heart.at),u:Pt=wide?[1,0]:[0,1];
      const ends=[-1,1].map((s):Pt=>[heart.at[0]+u[0]*s*length/2,heart.at[1]+u[1]*s*length/2]);
      if(length>.9&&ends.every(e=>inside(r.poly,...e)&&free(e)&&Math.abs(mountAt(e)-m)<.01)&&!soffit)plan.slots.push({at:heart.at,length,angle:wide?0:90,mount:m});
    }
    if(b.X-b.x>.9&&b.Y-b.y>.9){
      plan.glow.push(heart.at);
      if(long>5.2){const far:Pt=[heart.at[0]+(wide?long*.3:0),heart.at[1]+(wide?0:long*.3)];if(inside(r.poly,...far))plan.glow.push(far);}
    }
  }
  const covered=(q:Pt)=>rooms.some(r=>!outdoor(r)&&inside(r.poly,...q))&&free(q);
  for(const i of pieces){
    if(i.gone)continue;
    const here:Pt=[i.x,i.y];
    if(i.k==='downlight'||i.k==='pendant'||i.k==='speaker'){
      if(!covered(here))continue;
      const m=mountAt(here);
      if(i.k==='speaker')plan.speakers.push({at:here,mount:m});
      else plan.spots.push({at:here,aim:here,height:0,intensity:i.k==='pendant'?4.2:6.2,mount:m-(i.mount??0)/100,kind:i.k});
    }else if(i.k==='media'&&i.style===1){
      plan.washes.push({source:'hearth',at:at(i,0,-i.d/2-.014),angle:i.a,length:i.w*.68,height:.39});
      for(const x of [-.64,.64]){
        const q=at(i,x,-1.1);
        if(covered(q))plan.spots.push({at:q,aim:at(i,x,-.13),height:1.44,intensity:3.45,mount:mountAt(q),kind:'downlight'});
      }
    }else if(i.k==='lamp'&&i.style===1)plan.washes.push({source:'globe',at:here,height:1.226*(i.scale??1),length:.14*(i.scale??1),angle:i.a});
    else if(i.k==='entryCloset'){
      const u=entryUnit(i,clear,design);
      plan.washes.push({source:'niche',at:at(i,u.seat,u.y-u.depth*.28),angle:i.a,length:u.bench.opening-.08,height:u.bench.soffit-.035});
    }
    else if(i.k==='kitchen'){
      const q=at(i,0,-.86),length=i.w-.54;
      if(length>.6&&covered(q)&&!soffit)plan.slots.push({at:q,length,angle:i.a,mount:mountAt(q)});
      if(i.fit!=='return'&&i.fit!=='window-run'&&i.w>1.4)plan.washes.push({source:'niche',at:at(i,0,.03),height:1.545,length:i.w*.62,angle:i.a});
    }
  }
  for(const s of plan.slots)plan.washes.push({at:s.at,length:s.length,angle:s.angle,source:'slot',height:s.mount-.026});
  if(ceiling.led)for(const {a,b,out} of ceiling.coves){
    const l=Math.hypot(b[0]-a[0],b[1]-a[1]);
    if(l>.05)plan.washes.push({source:'perimeter',at:[(a[0]+b[0])/2+out[0]*.007,(a[1]+b[1])/2+out[1]*.007],angle:Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,length:l,height:clear-ceiling.dropAt([(a[0]+b[0])/2-out[0]*.02,(a[1]+b[1])/2-out[1]*.02])+.018});
  }
  return plan;
}
