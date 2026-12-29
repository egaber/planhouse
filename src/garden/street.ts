import { Group,Mesh,MeshStandardMaterial } from 'three';
import { Batch } from '../kit/batch';
import type { Nursery,SpeciesId,Tree } from '../kit/foliage';
import { streetPlanting } from '../kit/streetPlanting';
import { streetMaterials,type StreetBase,type StreetMaterials,type StreetPhotos } from '../kit/streetMaterials';
import { clamp,corners,rect,type Rect } from '../house/geometry';
import type { House,Pt } from '../house/model';
import { blockAt,type Block } from '../house/nav';
import { layAreas } from '../house/regions';
import { carOf } from './cars';
import { carMesh,disposeCars } from './carMesh';
import type { GardenPlan } from './compose';
import { chance } from './field';
import { Masses } from './masses';

/** Levels of the pavement and the road, and how the street is divided: metres from the edge of the plot. */
const pave=-.012,road=-.085,near=2.45,kerb=.14,lane=6.5,far=near+kerb+lane+kerb,opposite=far+2.1;
type Paint='white'|'cream'|'sand'|'grey';
export interface Building {
  /** Middle of the front, and the way it faces: 0 looks down the sheet, to the street. */
  x:number;y:number;deg:number;
  w:number;d:number;floors:number;
  roof:'flat'|'hip'|'gable';paint:Paint;seed:number;
  /** Too far away for frames and sills. */
  plain?:boolean;
  /** The side with the garden is turned to us. */
  back?:boolean;
}
export type Side='left'|'right'|'rear';
export interface StreetPlan {
  plot:Rect;
  /** Where a visitor can walk. */
  walk:Rect;
  houses:(Building&{side?:Side})[];
  trees:{id:SpeciesId;x:number;y:number;h:number;r:number;side?:Side}[];
  lamps:Pt[];
  cars:{model:string;x:number;y:number;a:number}[];
  bushes:{x:number;y:number;w:number;h:number;side?:Side}[];
  drives:[number,number][];
}
const paints:readonly Paint[]=['white','cream','sand','grey'],roofs:readonly Building['roof'][]=['flat','hip','flat','gable'];

/** A quiet street with houses that could stand anywhere. It only depends on the size of the plot and the house. */
export function streetPlan(p:GardenPlan,h:House):StreetPlan{
  const {plot,house}=p.survey,r=chance(4711),cx=(plot.x+plot.X)/2,line=clamp(house.y,plot.y+3.5,plot.y+9),above=h.floors.length-h.ground;
  const houses:StreetPlan['houses']=[],trees:StreetPlan['trees']=[],bushes:StreetPlan['bushes']=[];
  let n=0;
  const add=(b:Partial<Building>&Pick<Building,'x'|'y'>&{side?:Side})=>{n++;houses.push({deg:0,w:10.5+3*r(),d:9.5+r(),floors:2,roof:roofs[n%4],paint:paints[(n*3)%4],seed:n*31,...b});};
  for(const side of ['left','right'] as const){
    const s=side==='left'?-1:1,edge=side==='left'?plot.x:plot.X,attached=h.site[side]<.5&&!looksOut(h,edge);
    let x=edge;
    if(attached){
      // Row houses share the wall.
      const w=clamp(house.X-house.x,5,9),d=house.Y-house.y;
      for(let k=0;k<3;k++){add({x:x+s*(.02+w/2+k*w),y:house.y+(k%2?.4:0),w,d,floors:above,roof:'flat',paint:paints[k],side:k?undefined:side});}
      x+=s*3*w;
    }
    for(let k=0;k<(attached?1:3);k++){
      const w=10.5+3*r(),gap=k||attached?5.5:2.8;
      add({x:x+s*(gap+w/2),y:line+(r()-.4)*2,w,floors:k%2?1:2,side:k?undefined:side,plain:k>1});
      if(!k&&!attached){trees.push({id:s<0?'shade':'feather',x:edge+s*1.9,y:clamp(house.Y+2,plot.y+4,plot.Y-2),h:5.6,r:1.7,side});bushes.push(...[.35,.75].map(t=>({x:edge+s*1.1,y:plot.y+(plot.Y-plot.y)*t,w:3.2,h:2.5+r(),side})));}
      x+=s*(gap+w);
    }
  }
  for(let k=-2;k<=2;k++)add({x:cx+k*16.5+(r()-.5)*2,y:plot.y-opposite-5-1.5*r(),deg:180,w:11+3*r(),floors:k%2?3:2,plain:Math.abs(k)>1});
  for(let k=-1;k<=1;k++)add({x:cx+k*18+(r()-.5)*3,y:plot.Y+8.5+2*r(),w:11.5+2.5*r(),side:'rear',back:true});
  // The town goes on: larger blocks in the distance.
  for(const [x,y,w,d,floors] of [[-46,-44,20,13,4],[-14,-52,16,12,5],[20,-48,24,12,4],[52,-40,18,14,3],[-40,48,18,12,4],[2,56,22,13,5],[42,46,17,12,3],[-66,4,14,22,4],[68,8,14,20,3]])
    add({x:cx+x*1.12,y:(y<0?plot.y-14:plot.Y)+y*.8,deg:y<0?180:0,w,d,floors,roof:'flat',plain:true});

  const drives=p.gates.filter(g=>g.cars).map((g):[number,number]=>[g.x-.3,g.X+.3]),stand=p.gates.map(g=>[g.x-1.4,g.X+1.4]),middle=(house.x+house.X)/2;
  for(const [i,x] of [plot.x-5.5,plot.x+1.6,plot.X-1.6,plot.X+6].entries())
    if(!stand.some(([a,b])=>x>a&&x<b)&&(Math.abs(x-middle)>(house.X-house.x)*.36||i%3===0))trees.push({id:i%2?'myrtle':'shade',x,y:plot.y-.85,h:4.6+r(),r:1.35+.3*r()});
  trees.push({id:'shade',x:cx-11,y:plot.y-opposite+.8,h:5.6,r:1.7},{id:'feather',x:cx+13,y:plot.y-opposite+.8,h:5.2,r:1.6});
  for(const [i,t] of [.16,.55,.86].entries())trees.push({id:(['shade','column','feather'] as const)[i],x:plot.x+(plot.X-plot.x)*t,y:plot.Y+2.1+1.4*r(),h:5+1.3*r(),r:i===1?1:1.7,side:'rear'});
  for(let k=0;k<14;k++)bushes.push({x:cx+(k-6.5)*6.4,y:plot.y-opposite-1.2,w:4.4,h:1.5+1.3*r()});
  for(let k=0;k<6;k++)bushes.push({x:plot.x+(plot.X-plot.x)*(k+.5)/6,y:plot.Y+1.3,w:3.6,h:2.3+1.2*r(),side:'rear'});
  for(let k=0;k<30;k++){const a=k*2.4,q=44+30*r();bushes.push({x:cx+Math.cos(a)*q*1.25,y:(plot.y+plot.Y)/2+Math.sin(a)*q,w:8.5,h:4.6+3.4*r()});}
  // Two lamps beside the plot, so far apart that it is darker between them.
  const left=plot.x-3.2,right=Math.max(plot.X+3.2,left+17),lamps:Pt[]=[[left,plot.y-near+.3],[right,plot.y-near+.3],[cx,plot.y-opposite+.5],[left-20,plot.y-near+.3],[right+20,plot.y-near+.3]];
  const kerbside=plot.y-far+1.05+kerb,cars=[{model:'i20',x:cx-9.5,a:90},{model:'sportage',x:cx+8.6,a:-90},{model:'picanto',x:cx+22,a:90}].map(c=>({...c,y:kerbside}));
  return {plot,walk:rect(plot.x-12,plot.y-opposite,plot.X+12,plot.y),houses,trees,lamps,cars,bushes,drives};
}
/** Does a window or a door of the house look out over this side of the plot? */
function looksOut(h:House,edge:number){
  return h.floors.slice(h.ground).some(f=>f.walls.some(w=>w.kind==='wall'&&Math.abs(w.a[0]-w.b[0])<.05&&Math.abs(w.a[0]-edge)<w.t/2+.5&&w.openings.length>0));
}

/** One window: frame, glass, sill, and perhaps a shutter that is half down. */
function opening(b:Masses,m:StreetMaterials,x:number,z:number,w:number,h:number,{lit,blind,plain}:{lit:boolean;blind:number;plain:boolean}){
  const y=plain?-.03:-.062;
  if(!plain){b.box(x,-.03,z,w,.06,h,m.dark,true);b.box(x,-.08,z-.06,w+.16,.2,.06,m.white,true);}
  const l=x-w/2+.05,r=x+w/2-.05,t=z+h-.05;
  b.face(lit?m.lit:m.window,[[l,y,z+.05],[r,y,z+.05],[r,y,t],[l,y,t]],[0,-1,0],([u,,v])=>[u,v]);
  if(plain)return;
  const n=Math.max(1,Math.round(w/.95));
  for(let i=1;i<n;i++)b.box(x+w*(i/n-.5),-.07,z,.045,.04,h,m.aluminium,true);
  if(blind)b.box(x,-.08,z+h-blind,w-.07,.03,blind,m.blind,true);
}
function balcony(b:Masses,m:StreetMaterials,x:number,z:number,w:number,plain:boolean){
  const d=1.35;
  b.box(x,-d/2,z-.2,w,d,.2,m.white,true);
  if(plain){b.box(x,-d+.05,z,w,.1,.95,m.white);return;}
  const bars=Math.round(w/.13),side=Math.round(d/.13);
  b.box(x,-d+.04,z+1.0,w,.05,.04,m.railing,true);
  for(let i=0;i<=bars;i++)b.box(x+w*(i/bars-.5)*.99,-d+.04,z,.018,.018,1,m.railing);
  for(const s of [-1,1]){
    b.box(x+s*(w/2-.02),-d/2,z+1.0,.05,d,.04,m.railing,true);
    for(let i=1;i<side;i++)b.box(x+s*(w/2-.02),-d*i/side,z,.018,.018,1,m.railing);
  }
}
function house(b:Masses,m:StreetMaterials,s:Building){
  const {w,d,floors,plain=false}=s,h=floors*3.05+.2,r=chance(s.seed*97+5),paint=m[s.paint];
  b.at(s.x,s.y,s.deg,()=>{
    b.box(0,d/2,-.12,w,d,h+.12,paint);
    if(!plain)b.box(0,d/2,-.12,w+.05,d+.05,.42,m.limestone);
    b.at(0,d/2,0,()=>{
      if(s.roof==='flat'){
        for(const [x,y,W,D] of [[0,-d/2+.1,w,.2],[0,d/2-.1,w,.2],[-w/2+.1,0,.2,d-.4],[w/2-.1,0,.2,d-.4]]){b.box(x,y,h,W,D,.5,paint);b.box(x,y,h+.5,W+.08,D+.08,.05,m.aluminium,true);}
        if(floors>2)b.box(w*.18,d*.1,h,3.4,2.8,2.1,m.grey);
      }else{
        const tile=s.seed%2?m.roofTile:m.slate,W=w+.9,D=d+.9;
        b.box(0,0,h-.02,W,D,.16,m.white,true);
        b.roof(W,D,h+.14,Math.min(W,D)*.27,tile,s.roof==='gable'?paint:undefined);
      }
    });
    const face=(length:number,x:number,y:number,deg:number,front:boolean)=>b.at(x,y,deg,()=>{
      const bays=Math.max(1,Math.round((length-1)/3.1)),pitch=(length-1)/bays,door=front&&!s.back&&!plain?Math.floor(r()*bays):-1;
      for(let i=0;i<bays;i++){
        const u=(i-(bays-1)/2)*pitch,kind=r(),tall=(front||kind>.7)&&kind>.45,wide=tall?1.5+1.1*r():kind<.14?.7:1.35;
        for(let j=0;j<floors;j++){
          const z=.2+j*3.05,lit=r()<.24,blind=!tall&&r()<.4?.3+.6*r():0;
          if(!j&&i===door){
            b.box(u,-.03,.02,1.15,.06,2.35,m.dark,true);b.box(u,-.05,.06,1.0,.04,2.2,m.door,true);
            b.box(u,-.55,2.55,2.1,1.1,.14,m.white,true);b.box(u,-.5,-.1,1.7,1,.2,m.limestone);
            continue;
          }
          opening(b,m,u,tall?z+.02:z+.95,Math.min(wide,pitch-.6),tall?2.25:1.35,{lit,blind,plain});
          if(j&&tall)balcony(b,m,u,z,Math.min(wide+1.1,pitch-.2),plain);
        }
      }
    });
    face(w,0,0,0,true);
    if(!plain||s.deg===0)face(d,-w/2,d/2,-90,false);
    if(!plain||s.deg===0)face(d,w/2,d/2,90,false);
    if(!plain)face(w,0,d,180,false);
  });
}

function publicWay(b:Masses,g:Batch,m:StreetMaterials,s:StreetPlan){
  const {plot}=s,y=plot.y,x=plot.x-115,X=plot.X+115;
  const strip=(from:number,to:number,top:number,mat:StreetMaterials['walk'])=>b.face(mat,[[x,y-to,top],[X,y-to,top],[X,y-from,top],[x,y-from,top]],[0,0,1],([u,v])=>[u,v]);
  strip(0,near,pave,m.walk);strip(near+kerb,near+kerb+lane,road,m.asphalt);strip(far,opposite,pave,m.walk);
  // Kerb stones, lower where cars cross the pavement.
  const stone=(from:number,to:number,at:number,low:boolean)=>{for(let u=from;u<to-.01;u+=1){const w=Math.min(1,to-u);b.box(u+w/2,y-at-kerb/2,road-.1,w-.012,kerb,(low?.045:pave+.012-road)+.1,m.curb,false,true);}};
  let at=x;
  for(const [a,z] of [...s.drives].sort((p,q)=>p[0]-q[0])){
    if(a<at)continue;
    stone(at,a,near,false);stone(a,z,near,true);at=z;
  }
  stone(at,X,near,false);stone(x,X,far-kerb,false);
  // Grass and gardens beyond, with an opening for the plot.
  const open=layAreas<1>([{poly:corners(rect(plot.x-160,y-160,plot.X+160,plot.Y+160)),tag:1},{poly:corners(rect(plot.x-160,y-opposite,plot.X+160,y)),tag:null},{poly:corners(plot),tag:null}]);
  g.slab(open,-.3,-.05,{over:()=>m.grass});
  // Low walls before the gardens of the neighbours.
  for(const [a,z,v] of [[plot.x-62,plot.x-.4,y+.1],[plot.X+.4,plot.X+62,y+.1],[x+50,X-50,y-opposite-.1]]){
    for(let u=a;u<z;u+=9.5){const w=Math.min(8.3,z-u);if(w<1)continue;b.box(u+w/2,v,-.1,w,.2,.95,m.cream);b.box(u+w/2,v,.85,w+.06,.26,.05,m.limestone,true);}
  }
}
function lamp(b:Batch,m:StreetMaterials,[x,y]:Pt,to:1|-1){
  b.turned(x,y,pave,[[.14,0],[.14,.08],[.09,.13],[.07,.62],[.055,.66],[.042,5.6]],m.railing,12);
  b.tube([[x,y,5.0],[x,y+to*.45,5.6],[x,y+to*1.35,5.78]],.034,m.railing);
  b.ball(x,y+to*1.4,5.68,.26,.62,.14,m.dark);b.ball(x,y+to*1.4,5.65,.22,.50,.07,m.lamp);
}
export interface Street {group:Group;sides:Record<Side,Group>;trees:Tree[];blocks:Block[];dispose():void}
/** The street with its materials. It stays from one garden to the next as long as the plot stays the same. */
export class Town {
  readonly m:StreetMaterials;
  private key='';
  private street?:Street;
  constructor(base:StreetBase,photos:StreetPhotos,private nursery:Nursery){this.m=streetMaterials(base,photos);}
  show(s:StreetPlan):Street{
    const key=JSON.stringify(s),{plot}=s;
    if(this.street&&key===this.key)return this.street;
    // The new trees use the shaders of the old ones, which have to stay until these are on the screen.
    const old=this.street;
    if(old){old.group.removeFromParent();setTimeout(()=>old.dispose(),1500);}
    this.key=key;
    this.m.light(s.lamps,rect(plot.x-60,plot.y-20,plot.X+60,plot.y+2));
    return this.street=buildStreet(s,this.m,this.nursery);
  }
  dispose(){
    this.street?.dispose();disposeCars(this.m);
    for(const v of Object.values(this.m))if(v instanceof MeshStandardMaterial){v.map?.dispose();v.lightMap?.dispose();v.dispose();}
  }
}
function buildStreet(s:StreetPlan,m:StreetMaterials,nursery:Nursery):Street{
  const group=new Group(),sides={left:new Group(),right:new Group(),rear:new Group()},trees:Tree[]=[],blocks:Block[]=[],way=new Masses(),soft=new Batch();
  group.name='Street and neighbours';
  const into=(side?:Side)=>side?sides[side]:group;
  publicWay(way,soft,m,s);
  s.lamps.forEach((p,i)=>{lamp(soft,m,p,i===2?1:-1);blocks.push(blockAt(p[0],p[1],0,.2,.2,-.1,5));});
  group.add(way.finish('Public street'),soft.finish('Ground and lamps of the street'));
  for(const side of [undefined,'left','right','rear'] as const){
    const walls=new Masses(),green=new Batch(),plants=streetPlanting(green,m);
    for(const b of s.houses)if(b.side===side)house(walls,m,b);
    for(const q of s.bushes)if(q.side===side)plants.thicket(q.x,q.y,-.08,q.w,q.h);
    into(side).add(walls.finish('Neighbouring houses'),green.finish('Hedges of the neighbours'));
    for(const t of s.trees)if(t.side===side){
      const tree=nursery.tree(t.id,t.x,t.y,t.h,t.r,t.x*1.7);
      trees.push(tree);into(side).add(tree.group);
      if(!side){
        blocks.push(blockAt(t.x,t.y,0,.34,.34,-.1,2.1));
        soft.box(t.x,t.y,pave,1.1,1.1,.016,m.curb);soft.box(t.x,t.y,pave+.016,.94,.94,.006,m.grass);
      }
    }
  }
  group.add(soft.finish('Tree pits'));
  for(const c of s.cars){
    const {w,d,h}=carOf(c.model),car=carMesh(carOf(c.model),m);
    car.position.set(c.x,road,-c.y);car.rotation.y=c.a*Math.PI/180;
    group.add(car);blocks.push(blockAt(c.x,c.y,c.a,w,d,-.1,h));
  }
  for(const [k,g] of Object.entries(sides)){g.name=`Neighbour, ${k}`;group.add(g);}
  const green=new Set<unknown>(trees.map(t=>t.group));
  return {group,sides,trees,blocks,dispose(){
    group.removeFromParent();
    // Trees and cars share their shapes with others.
    for(const t of trees)t.dispose();
    group.traverse(o=>{if(o instanceof Mesh&&!o.userData.shared&&!green.has(o.parent))o.geometry.dispose();});
  }};
}
