import { Box3,Group,Mesh,Vector3,type MeshStandardMaterial } from 'three';
import { Batch,type M } from '../kit/batch';
import { separateGlass } from '../kit/glassLayer';
import type { StreetMaterials } from '../kit/streetMaterials';
import type { CarModel } from './cars';

/** The body, about its own middle, with the front along +x. */
function body(b:Batch,m:StreetMaterials,{id,shape,axles,d:length,h:height}:CarModel,paint:M){
  const coupe=shape==='coupe',back=coupe?-1.01:id==='picanto'?-1.68:shape==='small'?-1.33:-1.51,tail=coupe?-2.01:id==='picanto'?-1.99:-1.96;
  // The outer faces of the two plates define the overall length of the shape.
  const span=2*(2.162+.034/2),axle=span*axles/length/2,h=span*height/length-.11;
  b.box(0,0,.175,4.28,1.69,.47,paint,.157);
  b.box(-.32,0,.427,3.65,1.768,.487,paint,.156);
  b.box(1.52,0,.427,1.30,1.72,.365,paint,.14);
  const profile=[[tail,.782,.911],[back,.635,h],[.46,.631,h-.023],[1.32,.776,.86],[2.07,.742,.747]];
  for(let i=0;i<profile.length-1;i++){
    const [a,w,t]=profile[i],[A,W,T]=profile[i+1];
    b.surface(4,4,(u,v)=>[a+u*(A-a),(w+u*(W-w))*(2*v-1),t+u*(T-t)+.048*Math.sin(Math.PI*v)+(i===1?.068:.016)*Math.sin(Math.PI*u)],i%2&&!(coupe&&i===1)?paint:m.carGlass);
  }
  for(const s of [-1,1]){
    b.surface(4,2,(u,v)=>[(tail+(1.32-tail)*u)*(1-v)+(back+(.46-back)*u)*v,s*(.78-.147*v+.047*Math.sin(v*Math.PI)),
      (.911-.051*u)*(1-v)+(h+.068*Math.sin(Math.PI*u)-.023*u)*v],m.carGlass,1,1,s>0);
    b.tube([[tail,s*.782,.91],[back,s*.636,h],[(back+.46)/2,s*.641,h+.057],[.46,s*.635,h-.023],[1.32,s*.78,.86]],.033,paint,false,14);
    b.rod(-.23,s*.804,.89,-.28,s*.65,h+.026,.04,m.dark,.04,5);
    b.rod(tail,s*.795,.911,1.32,s*.796,.86,.016,m.aluminium);
    b.rod(-1.19,s*.875,.76,1.17,s*.875,.71,.011,m.aluminium);
    b.rod(-.24,s*.887,.81,-.24,s*.874,.32,.007,m.railing);
    b.box(0,s*.862,.194,2.04,.048,.074,m.dark);
    b.ball(.96,s*.84,.94,.24,.20,.13,paint,8);
    for(const u of [-1.12,.11])b.box(u,s*.878,.73,.17,.024,.028,m.aluminium);
    b.box(s*2.162,0,.437,.034,.45,.12,m.plate);
    b.box(2.12,s*.595,.60,.088,.42,coupe?.065:.123,m.trim,.034);
    b.box(-2.10,s*.662,.61,.13,.32,.18,m.tail,.041);
    for(const u of [-axle,axle]){
      b.rod(u,s*.705,.321,u,s*.907,.321,.328,m.tyre,.328,18);
      b.tube(Array.from({length:9},(_,i)=>[u+.36*Math.cos(i*Math.PI/8),s*.864,.31+.36*Math.sin(i*Math.PI/8)]),.027,paint,false,12);
      b.rod(u,s*.907,.321,u,s*.917,.321,.217,m.aluminium,.217,16);
      b.rod(u,s*.917,.321,u,s*.919,.321,.174,m.dark,.174,16);
      for(let k=0;k<9;k++){
        const a=k*Math.PI*2/9;
        b.rod(u,s*.928,.321,u+.19*Math.cos(a),s*.926,.321+.19*Math.sin(a),.027,m.aluminium,.013,4);
      }
    }
  }
  if(coupe){
    b.box(2.153,0,.641,.026,1.32,.024,m.trim);
    b.box(-2.151,0,.718,.027,1.42,.038,m.tail);
  }else b.box(2.161,0,.575,.035,.83,.133,m.dark);
  b.box(2.13,0,.345,.033,1.30,.074,m.dark);
}
const made=new WeakMap<StreetMaterials,Map<string,{shape:Group;paint:MeshStandardMaterial}>>();
/** A car in its real size, facing up the sheet. Cars of one model share their shape and their paint. */
export function carMesh(c:CarModel,m:StreetMaterials):Group{
  let all=made.get(m);
  if(!all)made.set(m,all=new Map());
  let known=all.get(c.id);
  if(!known){
    const b=new Batch(),paint=m.trim.clone();
    paint.color.set(c.paint);paint.name=`Paint, ${c.name}`;
    b.at(0,0,0,90,()=>body(b,m,c,paint));
    const inner=b.finish(c.name),box=new Box3().setFromObject(inner,true),size=box.getSize(new Vector3());
    inner.scale.set(c.w/size.x,c.h/size.y,c.d/size.z);
    inner.position.y=-box.min.y*inner.scale.y;
    b.disc(0,0,.012,c.w+.55,c.d+.72,m.shadow);
    b.attach(inner);
    const shape=b.finish(`Parked ${c.name}`);
    shape.traverse(o=>{if(o instanceof Mesh)o.userData.shared=true;});
    separateGlass(shape);
    all.set(c.id,known={shape,paint});
  }
  return known.shape.clone();
}
export function disposeCars(m:StreetMaterials){
  for(const {shape,paint} of made.get(m)?.values()??[]){shape.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});paint.dispose();}
  made.delete(m);
}
