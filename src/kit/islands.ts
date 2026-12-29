import { Mesh,type Group,type Object3D } from 'three';
import { Batch } from './batch';
import { cabinetTrim,islandDrawers,frontIsland,fruitDish,hangingLight,induction,slab,spinPendant,top,wineCooler,cup,type CabinetDetail } from './kitchen';
import { frontBody,islandLayout,islandSeats } from './kitchenFit';
import type { Palette } from './materials';
import type { Item,Pt } from './plan';
import { counterStool } from './seating';

export interface IslandDesign {
  islandEnd?:'waterfall'|'oak'|'fluted';
  islandFront?:'oak'|'glass';
  worktop?:'quartz'|'marble';
}
const under=top-slab,toe=.099;

function display(b:Batch,l:number,r:number,y:number,p:Palette&CabinetDetail){
  const w=r-l,x=(l+r)/2,h=under-toe;
  b.box(x,y+.195,toe,w,.016,h,p.litOak);
  for(const side of [-1,1])b.box(x+side*(w/2-.009),y+.09,toe,.018,.217,h,p.brushedOak);
  for(const z of [toe,.36,.609,under-.019]){
    b.box(x,y+.09,z,w-.036,.196,.019,p.litOak,.002);
    b.box(x,y-.01,z,w-.035,.005,.009,p.bronze);
    if(z>toe)b.box(x,y-.012,z-.004,w-.042,.006,.005,p.glow);
  }
  const v=y+.084;
  for(let j=0;j<3;j++){
    const X=l+w*(.13+.096*j);
    b.turned(X,v,.118,[[0,0],[.052,0],[.064,.012],[.069,.105],[.049,.138],[.024,.149],[.024,.184],[.018,.183],[.018,.138]],j===1?p.ceramic:p.chalk,20);
  }
  for(let j=0;j<3;j++)for(let k=0;k<4+j;k++)
    b.turned(l+w*(.53+.16*j),v,.118+.017*k,[[0,0],[.048,0],[.083,.023],[.081,.030],[.046,.011],[0,.011]],p.porcelain,24);
  for(let j=0;j<4;j++){
    const X=l+w*(.105+.115*j);
    for(let k=0;k<3;k++)b.turned(X,v,.379+.039*k,[[0,0],[.042,.002],[.060,.019],[.068,.058],[.064,.061],[.042,.015],[0,.011]],j%2?p.tableware??p.sage:p.chalk,24);
    cup(b,l+w*(.538+.111*j),v,.379,1.18,p,j%2?p.pine:p.porcelain);
  }
  for(let j=0;j<Math.floor((w-.10)/.115);j++){
    const X=l+.104+j*.115;
    b.cyl(X,v,.628,.036,.035,.004,p.glass);
    b.cyl(X,v,.632,.003,.003,.086,p.glass,10);
    b.turned(X,v,.715,[[0,0],[.022,.007],[.038,.025],[.043,.058],[.034,.112],[.032,.112],[.041,.058],[.036,.026],[0,.004]],p.glass,16);
    b.turned(X,v,.825,[[.032,0],[.035,0],[.034,.002],[.032,.002]],p.steel,16);
  }
  // One uninterrupted bronze-framed pane, recessed clear of the tucked stool backs.
  b.box(x,y-.021,toe+.014,w-.028,.006,h-.028,p.smokedGlass);
  for(const z of [toe,under-.017])b.box(x,y-.022,z,w,.021,.017,p.gunmetal,.002);
  for(const u of [l+.009,r-.009])b.box(u,y-.022,toe,.018,.021,h,p.gunmetal,.002);
  b.box(r-.036,y-.040,.402,.012,.018,.183,p.brass,.003);
}
function reeded(b:Batch,l:number,r:number,y:number,p:Palette){
  const count=Math.max(1,Math.round((r-l)/.034)),pitch=(r-l)/count;
  b.box((l+r)/2,y+.012,toe,r-l,.024,under-toe,p.walnut);
  for(let j=0;j<count;j++)b.box(l+(j+.5)*pitch,y-.006,toe,pitch-.003,.023,under-toe-.004,p.brushedOak,.009);
}
interface Fit {start:number;displayEnd:number;last:number;face:number;back:number;cookEnd:number;d:number}
function panels(b:Batch,p:Palette&CabinetDetail,{start,displayEnd,last,face,back,cookEnd,d}:Fit,design:IslandDesign,stoneUV?:(x:number,y:number,z:number)=>Pt){
  const end=design.islandEnd??'waterfall';
  if(end==='waterfall'){
    b.box(cookEnd-slab/2,0,0,slab,d,under,p.paleQuartz,.002,stoneUV);
    b.box((last+cookEnd-slab)/2,(face+back)/2,toe,cookEnd-slab-last,back-face,under-toe,p.brushedOak);
  }else if(end==='oak')b.box(last+.009,(face+back)/2,toe,.018,back-face,under-toe,p.brushedOak,.003);
  else b.at(last,0,0,90,()=>reeded(b,face,back,0,p));
  if(displayEnd-start<.2)return;
  if(design.islandFront==='glass')display(b,start,displayEnd,face,p);
  else if(end==='fluted')reeded(b,start,displayEnd,face,p);
  else{
    const n=Math.max(1,Math.round((displayEnd-start)/.52)),dw=(displayEnd-start)/n;
    for(let j=0;j<n;j++){
      const x=start+(j+.5)*dw;
      b.box(x,face-.011,toe+.003,dw-.004,.022,under-toe-.006,p.brushedOak,.002);
      cabinetTrim(b,x,face-.022,toe+.004,dw-.006,under-toe-.008,p.brushedOak,p);
    }
  }
}

/** An island with its stools and pendants, about its own centre. The people sit at the front and at the left end. */
export function buildIsland(i:Item,ceil:number,palette:Palette&CabinetDetail,design:IslandDesign,pulls?:readonly number[]):Group{
  const p=design.worktop==='marble'?{...palette,paleQuartz:palette.marble}:palette,b=new Batch();
  if(i.fit==='pine'){
    const {left,right,front,back,w}=frontBody(i);
    frontIsland(b,i,ceil,p);
    panels(b,p,{start:left,displayEnd:right,face:front,back,last:w/2,cookEnd:i.w/2,d:i.d},design);
    return withStools(b.finish('Island with a row of stools'),i,p,pulls);
  }
  const {hob,cookEnd,start,deep,last,face,spine,back,wineW,wineX,displayEnd,drawers,pitch}=islandLayout(i);
  const mid=(start+last)/2,short=(start+deep)/2,wide=(deep+last)/2,shelfBack=face+.205;
  b.disc(mid,0,.008,last-start+.42,i.d*1.1,p.shadow);
  // The narrow spine leaves knee space on both sides. Only the cooking half
  // has full-depth drawers on the work-aisle side.
  b.box(mid,.016,0,last-start-.076,spine-face-.07,toe,p.coal);
  b.box(wide,(back+spine)/2,0,last-deep-.076,back-spine,toe,p.coal);
  b.box(short,(shelfBack+spine)/2,toe,deep-start,spine-shelfBack,under-toe,p.brushedOak);
  b.box(start+.008,(face+shelfBack)/2,toe,.016,shelfBack-face,under-toe,p.brushedOak);
  b.box(displayEnd+.007,face+.148,toe,.014,.296,under-toe,p.brushedOak);
  b.box(last-.007,(face+back)/2,toe,.014,back-face,under-toe,p.brushedOak);
  b.box(deep+.007,(spine+back)/2,toe,.014,back-spine,under-toe,p.brushedOak);
  if(deep>start)b.box(short,spine+.008,toe,deep-start,.016,under-toe,p.brushedOak,.003);
  for(let j=0;j<drawers;j++){
    const x=deep+(j+.5)*pitch;
    islandDrawers(b,x,back+.022,pitch,toe,under,[.357,.623],face,x+pitch/2>displayEnd,p);
  }
  // Cut from the same slab, with a vein crossing the fold on every island width.
  const stoneUV=(x:number,y:number,z:number):[number,number]=>[2.66+x-cookEnd+top-z,y];
  b.box(0,0,under,i.w,i.d,slab,p.paleQuartz,.003,stoneUV);
  induction(b,hob.x,hob.y,top,hob.w,p,false,hob.d);
  if(i.w>1.7)fruitDish(b,-.19,p);
  const lamps=i.w>2.2?3:i.w>1.5?2:1;
  for(let j=0;j<lamps;j++)hangingLight(b,(j-(lamps-1)/2)*i.w*.62/Math.max(1,lamps-1),0,light=>spinPendant(light,0,ceil,.16,p));
  wineCooler(b,wineX,face,wineW,p);
  panels(b,p,{start,displayEnd,last,face,back,cookEnd,d:i.d},design,stoneUV);
  return withStools(b.finish('Island'),i,p,pulls);
}
/** Each stool is a part of its own, so that it can be pulled out without building the island again. */
function withStools(group:Group,i:Item,p:Palette,pulls?:readonly number[]):Group{
  const b=new Batch();
  counterStool(b,p);
  const prototype=b.finish('Oak stool');
  for(const s of islandSeats(i)){
    const stool=prototype.clone();
    stool.userData.stool=s.slot;group.add(stool);
  }
  pullStools(group,i,pulls);
  return group;
}
export function pullStools(group:Object3D,i:Item,pulls?:readonly number[]){
  const at=new Map(islandSeats(i,pulls).map(s=>[s.slot,s]));
  for(const o of group.children){
    const s=at.get(o.userData.stool as number);
    if(s){o.rotation.y=s.a*Math.PI/180;o.position.set(s.x,0,-s.y);}
  }
}
export const disposeGroup=(g:Group)=>g.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});
