import { Batch,type Point3 } from './batch';
import { cushion } from './atelier';
import { chairsAt,round,tableHeight } from './diningFit';
import { vase } from './interiors';
import { hangingLight,spinPendant } from './kitchen';
import type { Palette } from './materials';
import type { Item } from './plan';

export * from './diningFit';
// A steam-bent oak dining chair, seat centred on the origin, facing negative Y.
function oakChair(b:Batch,p:Palette){
  const oak=p.brushedOak,h=.415;
  b.disc(0,.02,.012,.56,.56,p.shadow);
  for(const s of [-1,1]){
    b.rod(s*.205,-.205,0,s*.192,-.188,h,.0135,oak,.019,12);
    b.rod(s*.188,.212,0,s*.183,.196,h,.0135,oak,.019,12);
    b.rod(s*.183,.196,h,s*.172,.252,.83,.016,oak,.0135,12);
    b.rod(s*.196,-.17,.17,s*.186,.18,.17,.0095,oak,.0095,8);
  }
  b.rod(-.193,-.02,.19,.193,-.02,.19,.0095,oak,.0095,8);
  b.box(0,0,h,.44,.43,.034,oak,.012);
  cushion(b,0,-.008,h+.031,.405,.39,.042,p.sand);
  const back=(x:number)=>.228+.038*(1-(x/.176)**2);
  const arc=(z:number)=>Array.from({length:13},(_,k):Point3=>{
    const x=(k/6-1)*.176;return [x,back(x),z];
  });
  b.tube(arc(.80),.024,oak,false,36);
  b.tube(arc(.60),.011,oak,false,30);
  for(const x of [-.075,0,.075])b.rod(x,back(x),h+.03,x,back(x),.79,.0075,oak,.0075,8);
}
// One rolled upholstered back, wrapping around the oak uprights.
function softChair(b:Batch,p:Palette){
  b.disc(0,0,.012,.52,.54,p.shadow);
  for(const side of [-1,1])for(const end of [-1,1]){
    b.rod(side*.169,end*.17,0,side*.147,end*.132,.415,.012,p.brushedOak,.019,12);
    if(end>0)b.rod(side*.147,.132,.412,side*.161,.123,.654,.015,p.brushedOak,.012,12);
  }
  b.box(0,0,.392,.378,.371,.045,p.brushedOak,.022);
  cushion(b,0,0,.423,.398,.392,.058,p.sand);
  b.surface(28,16,(u,v)=>{
    const a=(u-.5)*2.62,t=v*2*Math.PI,rad=.197+.016*Math.cos(t);
    return [rad*Math.sin(a),rad*Math.cos(a),.677+.09*Math.sin(t)+.035*Math.cos(a)];
  },p.sand,.54,.45,true);
}

/** A chair as a part of its own, so that somebody who sits down can draw it out from the table. */
export function loose(chair:number,draw:(b:Batch)=>void){
  const b=new Batch();
  draw(b);
  const group=b.finish('Chair');
  group.userData.chair=chair;
  return group;
}

/** Style 0 is all oak; style 1 has a travertine top and upholstered chairs. */
export function buildDining(b:Batch,i:Item,p:Palette,ceil:number){
  const {w,d,style}=i,z=tableHeight,stone=style===1;
  b.disc(0,0,.013,w+.5,d+.5,p.shadow);
  if(round(i)){
    const r=w/2;
    if(stone){
      b.cyl(0,0,.004,.208,.212,.022,p.bronze,64);
      b.surface(240,8,(u,v)=>{
        const a=u*2*Math.PI,radius=.186-.049*Math.sin(v*Math.PI)+.006*Math.cos(48*a);
        return [radius*Math.cos(a),radius*Math.sin(a),.026+.68*v];
      },p.brushedOak,1.10,.68);
      b.cyl(0,0,.706,r-.04,.20,.012,p.bronze,64);
      b.turned(0,0,.718,[[0,0],[r-.021,0],[r,.016],[r,.035],[r-.006,.042],[0,.042]],p.travertine,80);
    }else{
      b.turned(0,0,0,[[0,0],[.33,0],[.345,.012],[.335,.03],[.24,.052],[.15,.085],[.098,.15],[.082,.36],[.088,.56],[.118,.645],[.165,.68],[0,.68]],p.brushedOak,64);
      b.cyl(0,0,.68,.36,.36,.044,p.brushedOak,64);
      b.turned(0,0,z-.038,[[0,0],[r-.022,0],[r-.004,.008],[r,.02],[r-.002,.031],[r-.012,.038],[0,.038]],p.brushedOak,120);
    }
  }else{
    for(const s of [-1,1])b.box(s*w*.28,0,0,.13,d*.6,z-.046,p.brushedOak,.03);
    b.box(0,0,z-.046,w,d,.046,stone?p.travertine:p.brushedOak,.014);
  }
  vase(b,.09,-.05,z,.62,p,true);
  b.turned(-.16,.09,z,[[0,0],[.075,0],[.115,.022],[.14,.058],[.135,.06],[.108,.03],[.07,.012],[0,.012]],p.ceramic,40);
  chairsAt(i).forEach((c,k)=>b.at(c.x,c.y,0,c.a,()=>b.attach(loose(k,q=>stone?softChair(q,p):oakChair(q,p)))));
  if(round(i)||stone)hangingLight(b,0,0,light=>{
    light.cyl(0,0,ceil-.026,.204,.204,.026,p.black,48);
    for(const [x,y,h,size] of [[-.12,.04,1.86,.16],[.07,.10,2.03,.14],[.063,-.115,1.77,.18]]){
      light.rod(x,y,ceil-.026,x,y,h+size,.003,p.coal);
      light.cyl(x,y,h+size-.008,.013,.022,.046,p.brass,24);
      light.ball(x,y,h,size,size,size,p.opal,32);
    }
  });else for(const s of [-1,1])hangingLight(b,s*w*.26,0,light=>spinPendant(light,0,ceil,.19,p,p.brass,1.72));
}
