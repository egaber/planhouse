import * as T from 'three';
import type { Assets } from './assets';
import { random } from './materials';
import type { Palette } from './materials';
import type { Pt,Rect } from './plan';

export type StreetBase=Pick<Palette,'plaster'|'bark'|'grass'|'shadow'|'leaf'|'leafDark'>;
export type StreetPhotos=Pick<Assets,'hedgeLeaves'|'treeLeaves'>;

// Batch surfaces have metre UVs. Keep the small paver joints in the texture,
// not thousands of separate bevelled bricks along the length of the street.
function paving(kind:'asphalt'|'slabs'|'stone'){
  const n=512,data=new Uint8ClampedArray(n*n*4),r=random(507);
  const stone=kind==='stone',road=kind==='asphalt',cols=8,rows=stone?16:8;
  const blocks=Array.from({length:cols*rows},()=>(r()*25-12)*(stone?1:.6));
  const base=road?[88,89,92]:stone?[206,190,166]:[176,171,162];
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const u=x/n,v=y/n,k=(x+n*y)*4;
    let shade=(r()+r()-1)*(road?40:28);
    shade+=2*Math.sin((u*7+v*11)*Math.PI*2)+2*Math.sin((u*4-v)*Math.PI*2);
    if(!road){
      const row=Math.floor(v*rows),a=u*cols+(row%2)*.5,b=v*rows;
      shade+=blocks[row*cols+Math.floor(a)%cols];
      const joint=stone?Math.min((a%1)*2,b%1):Math.min(a%1,b%1),wide=stone?.048:.026;
      if(joint<wide)shade-=stone?54:30;
      else if(joint<wide*1.8)shade+=stone?15:7;
    }else if(r()<.032)shade+=r()*87-40;
    data[k]=base[0]+shade;data[k+1]=base[1]+shade;data[k+2]=base[2]+shade;data[k+3]=255;
  }
  const t=new T.DataTexture(new Uint8Array(data.buffer),n,n);
  t.colorSpace=T.SRGBColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;
  t.repeat.setScalar(1/(road?5.6:stone?4:3.2));t.anisotropy=8;
  t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.needsUpdate=true;
  return t;
}

/** Light of the street lamps on the ground of a rectangle. */
function lampSpill(lamps:readonly Pt[],r:Rect){
  const fine=Math.min(4,512/(r.X-r.x)),w=Math.ceil((r.X-r.x)*fine),h=Math.ceil((r.Y-r.y)*fine),data=new Uint8Array(w*h*4);
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=r.x+(i+.5)/fine,y=r.y+(j+.5)/fine,k=(j*w+i)*4;
    let power=0;
    for(const [u,v] of lamps)power+=Math.max(0,1-((x-u)**2+(y-v)**2)/105)**3;
    data[k]=Math.min(255,230*power);data[k+1]=Math.min(255,132*power);data[k+2]=Math.min(255,57*power);data[k+3]=255;
  }
  const map=new T.DataTexture(data,w,h);
  map.repeat.set(fine/w,fine/h);map.offset.set(-r.x*fine/w,-r.y*fine/h);
  map.minFilter=map.magFilter=T.LinearFilter;map.needsUpdate=true;return map;
}

/** Everything that the street and its houses are made of. Made once for a model. */
export function streetMaterials(base:StreetBase,photos:StreetPhotos){
  const solid=(color:number,roughness=.8,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
  const blocks=(name:string,map:T.Texture)=>new T.MeshStandardMaterial({name,map,bumpMap:map,bumpScale:.008,roughness:.94});
  const asphalt=blocks('Asphalt',paving('asphalt')),walk=blocks('Pavement',paving('slabs'));
  const curb=solid(0xb2aba0),receivers=[asphalt,walk,curb];
  let spill:T.Texture|undefined;
  /** Put the lamps in their places. */
  function light(lamps:readonly Pt[],ground:Rect){
    const old=spill;
    spill=lampSpill(lamps,ground);
    for(const m of receivers)m.lightMap=spill;
    old?.dispose();
  }
  light([],{x:0,y:0,X:1,Y:1});
  const lamp=solid(0xeae3d3),lit=solid(0x687783,.27,.21);
  lamp.name='Street lamp';lamp.emissive.set(0xffd797);
  lit.name='Window with a light';lit.emissive.set(0xffbb75);
  const spray=(map:T.Texture,color:number)=>new T.MeshStandardMaterial({map,color,side:T.DoubleSide,alphaTest:.47,
    roughness:1,emissiveMap:map,emissive:0xe4e8bf,emissiveIntensity:.32});
  const crown=spray(photos.treeLeaves,0xeff0cc),hedge=spray(photos.hedgeLeaves,0xb6ca9b);
  function setNight(night:boolean){
    for(const m of receivers)m.lightMapIntensity=night?4.2:0;
    lamp.emissiveIntensity=night?5:0;lit.emissiveIntensity=night?.88:0;
    crown.emissiveIntensity=hedge.emissiveIntensity=night?.012:.32;
  }
  setNight(false);
  const plaster=(color:number)=>{const m=base.plaster.clone();m.color.set(color);return m;};
  return {crown,hedge,trunk:solid(0x837563),leaf:base.leaf,leafDark:base.leafDark,bark:base.bark,shadow:base.shadow,grass:base.grass,
    asphalt,walk,curb,lit,lamp,setNight,light,
    white:plaster(0xf7f4ee),cream:plaster(0xf0e8da),sand:plaster(0xe2d5c1),grey:plaster(0xcfccc4),recess:plaster(0xb2a694),
    limestone:blocks('Coursed limestone',paving('stone')),dark:solid(0x292b2b,.61,.27),aluminium:solid(0xa8a7a0,.46,.53),railing:solid(0x514941,.46,.45),
    window:solid(0x4e6474,.22,.31),blind:solid(0xa79b87),roofTile:solid(0xa9603f),slate:solid(0x6d6b68),door:solid(0x6b5542,.6),
    tyre:solid(0x191b1e),carGlass:solid(0x3e5262,.16,.44),trim:solid(0xe8e8e2,.24,.31),plate:solid(0xeceae2,.43),tail:solid(0xab241b,.27)};
}
export type StreetMaterials=ReturnType<typeof streetMaterials>;