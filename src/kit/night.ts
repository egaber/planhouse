import * as T from 'three';
import { glow } from './glow';
import { Batch } from './batch';
import { random } from './materials';
import type { Palette } from './materials';
import { inside,rect,type Pt,type Rect } from './plan';

function nightSky(width:number){
  const height=width/2,data=new Uint16Array(width*height*4);
  const horizon=new T.Color(0x495b83),zenith=new T.Color(0x08132e),rng=random(437);
  const half=T.DataUtils.toHalfFloat;
  for(let y=0;y<height;y++){
    const elevation=y/height*2-1;
    const color=zenith.clone().lerp(horizon,Math.exp(-Math.abs(elevation)*5));
    for(let x=0;x<width;x++){
      const star=elevation>.08&&rng()<.002 ? .16+rng()*.45 : 0;
      const i=(y*width+x)*4;
      data[i]=half(color.r+star);data[i+1]=half(color.g+star);data[i+2]=half(color.b+star);data[i+3]=half(1);
    }
  }
  const sky=new T.DataTexture(data,width,height,T.RGBAFormat,T.HalfFloatType);
  sky.mapping=T.EquirectangularReflectionMapping;sky.colorSpace=T.LinearSRGBColorSpace;
  sky.minFilter=sky.magFilter=T.LinearFilter;sky.needsUpdate=true;
  return sky;
}

const amber=0xffbc76,ice=0x64e0ff,resolution=16;
export interface Uplight {x:number;y:number;h:number;/** Where its lamp stands, and on which height. */u:number;v:number;z?:number}
/** Path markers, recessed deck lights, pool lenses and lit trees of a garden. */
export interface YardLights {path:Pt[];terrace:Pt[];pools:Rect[];lenses:Pt[];trees:Pt[];uplights:Uplight[];spots:Uplight[];/** Lanterns on tables and counters: place, reach and power. */lanterns:[number,number,number,number][]}
export const noLights:YardLights={path:[],terrace:[],pools:[],lenses:[],trees:[],uplights:[],spots:[],lanterns:[]};
/** Three lenses along each long side of a pool. */
export const lensesIn=(pools:readonly Rect[])=>pools.flatMap(pool=>{
  const wide=pool.X-pool.x>=pool.Y-pool.y,lo=wide?pool.x:pool.y,hi=wide?pool.X:pool.Y;
  return (wide?[pool.y,pool.Y]:[pool.x,pool.X]).flatMap(line=>[lo+.76,(lo+hi)/2,hi-.76].map((at):Pt=>wide?[at,line]:[line,at]));
});

// The ground batches already have metre-scale plan UVs. Bake the local spill once
// rather than adding a fragment-shader light for every marker on the plot.
function groundLight(lights:YardLights,plot:Rect){
  const fine=Math.min(resolution,1536/Math.max(plot.X-plot.x,plot.Y-plot.y)),width=Math.ceil((plot.X-plot.x)*fine),height=Math.ceil((plot.Y-plot.y)*fine);
  const data=new Uint8Array(width*height*4);
  function spill(x:number,y:number,radius:number,power:number,tint=amber){
    const c=new T.Color(tint),cx=(x-plot.x)*fine,cy=(y-plot.y)*fine,r=radius*fine;
    for(let j=Math.max(0,Math.floor(cy-r));j<=Math.min(height-1,cy+r);j++)for(let i=Math.max(0,Math.floor(cx-r));i<=Math.min(width-1,cx+r);i++){
      const d=((i+.5-cx)**2+(j+.5-cy)**2)/(r*r);
      if(d>=1)continue;
      // The coping separates the submerged lenses from the dry planting bed.
      if(lights.pools.some(pool=>inside(pool,(i+.5)/fine+plot.x,(j+.5)/fine+plot.y))!==(tint===ice))continue;
      const gain=255*power*(1-d)**3/(1+6*d),k=4*(j*width+i);
      data[k]=Math.min(255,data[k]+gain*c.r);
      data[k+1]=Math.min(255,data[k+1]+gain*c.g);
      data[k+2]=Math.min(255,data[k+2]+gain*c.b);
      data[k+3]=255;
    }
  }
  for(const [x,y] of lights.path)spill(x,y,2.18,.93);
  for(const [x,y] of lights.terrace)spill(x,y,1.35,.42);
  for(const [x,y] of lights.trees)spill(x,y,2.05,.82);
  for(const [x,y,reach,power] of lights.lanterns)spill(x,y,reach,power);
  for(const [x,y] of lights.lenses)spill(x,y,2.25,1.5,ice);
  const map=new T.DataTexture(data,width,height);
  map.repeat.set(1/(plot.X-plot.x),1/(plot.Y-plot.y));map.offset.set(-plot.x/(plot.X-plot.x),-plot.y/(plot.Y-plot.y));
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;
  return map;
}

const lampGlass=()=>new T.MeshStandardMaterial({name:'Garden opal',emissive:amber,emissiveIntensity:3.6});
function gardenLamps(p:Palette,warm:T.Material,{path,terrace,uplights}:YardLights){
  const b=new Batch(),shine=new Batch();
  for(const [x,y] of path){
    // The foot goes down into the bed.
    b.cyl(x,y,-.07,.075,.075,.08,p.concrete);
    b.cyl(x,y,.01,.085,.088,.026,p.coal);
    b.cyl(x,y,.036,.048,.053,.405,p.coal);
    b.cyl(x,y,.441,.065,.055,.025,p.bronze);
    b.cyl(x,y,.466,.055,.055,.125,warm);
    b.cyl(x,y,.591,.063,.093,.036,p.coal);
    shine.picture(x,y,.32,.42,.42,p.halo);
    shine.at(x,y,.32,90,()=>shine.picture(0,0,0,.42,.42,p.halo));
  }
  for(const [x,y] of terrace){
    b.cyl(x,y,.01,.076,.076,.009,p.bronze);
    b.cyl(x,y,.019,.052,.052,.004,warm);
    shine.disc(x,y,.025,.62,.62,p.halo);
  }
  for(const {u,v,z:base=.064} of uplights){
    b.cyl(u,v,base,.085,.073,.047,p.coal);
    b.cyl(u,v,base+.047,.062,.062,.006,warm);
  }
  const group=b.finish('Path lanterns, olive uplights and recessed deck lights'),halos=shine.finish('Glow of the lanterns');
  group.add(halos);
  return {group,halos};
}

/** A lamp that shines at night: in a room, or outside at a porch or a table. */
export interface NightSource {level:number;porch:boolean;x:number;y:number;z:number;intensity?:number}
export type View='walk'|'cutaway'|'house';
export function nightLighting(p:Palette,skyWidth:number,ground3d:readonly T.MeshStandardMaterial[]=[]){
  const sky=nightSky(skyWidth),group=new T.Group(),glass=lampGlass();
  let lights=noLights,spill=groundLight(noLights,rect(0,0,1,1)),garden=new T.Group(),halos=new T.Group(),glowing=false,sources:readonly NightSource[]=[];
  // Keep the shader's light counts constant across time of day, floors and views.
  const fills=Array.from({length:8},()=>new T.PointLight(0xffcc94,0,3.85));
  group.add(garden,...fills);
  const receivers=[p.grass,p.pavers,p.water,...ground3d.filter(m=>!m.userData.ownGlow)];
  for(const m of receivers)m.lightMap=spill;
  /** Follow a new garden with the lanterns, the pool lenses and their light on the ground. */
  function lay(next:YardLights,plot:Rect,rooms:readonly NightSource[]){
    sources=rooms;
    const {visible}=garden;
    lights=next;
    garden.removeFromParent();
    garden.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
    ({group:garden,halos}=gardenLamps(p,glass,lights));garden.visible=visible;halos.visible=glowing;group.add(garden);
    spill.dispose();spill=groundLight(lights,plot);
    glow.glowMap.value=spill;glow.glowRect.value.set(plot.x,plot.y,plot.X-plot.x,plot.Y-plot.y);
    for(const m of receivers)m.lightMap=spill;
  }
  /** Returns the trees that take a spotlight. */
  function update(enabled:boolean,mode:View,at:{x:number;y:number;h:number;level:number},eyeHeight:number,ground:number):Uplight[]{
    garden.visible=mode!=='cutaway';halos.visible=glowing=enabled&&garden.visible;
    glass.emissiveIntensity=glowing?3.6:0;
    for(const m of receivers)m.lightMapIntensity=glowing?6:0;
    glow.glowPower.value=glowing?6:0;
    p.water.emissive.set(glowing?0x075372:0x000000);
    const far=(s:NightSource)=>(s.x-at.x)**2+(s.y-at.y)**2+(s.z-at.h-eyeHeight)**2;
    const near=enabled?sources.filter(s=>{
      if(mode==='house')return s.level>=ground&&!s.porch;
      if(mode==='cutaway')return s.level===at.level&&!s.porch;
      return s.level>=ground||at.level===s.level;
    }).sort((a,b)=>far(a)-far(b)):[];
    fills.forEach((lamp,i)=>{
      const s=near[i];
      if(!s){lamp.intensity=0;return;}
      lamp.position.set(s.x,s.z,-s.y);lamp.color.set(s.porch?amber:0xffcc94);
      lamp.intensity=s.intensity??(s.porch?1.45:1.8);lamp.distance=s.porch?3.3:3.85;
      // They change places during a walk, when nothing else in the model moves.
      lamp.updateMatrixWorld();
    });
    if(!glowing||mode==='walk'&&at.level<ground)return [];
    return [...lights.spots].sort((a,b)=>(a.x-at.x)**2+(a.y-at.y)**2-(b.x-at.x)**2-(b.y-at.y)**2).slice(0,3);
  }
  return {group,sky,update,lay,lenses:()=>lights.lenses,dispose(){sky.dispose();spill.dispose();}};
}
