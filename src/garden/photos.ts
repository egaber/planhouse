import { CanvasTexture,FrontSide,Mesh,MeshStandardMaterial,PlaneGeometry,SRGBColorSpace,type Texture } from 'three';
import type { Rect } from '../house/geometry';
import type { Pt } from '../house/model';

/** A side of the plot that can show one of the owner's photographs. */
export type Boundary='left'|'right'|'rear';
export const boundaries:readonly Boundary[]=['left','right','rear'];
const tallest=6.4,least=2.6,foot=-.12;

/**
 * How a picture of any shape fills a side that is `length` metres long: its height in 3D, and the
 * part of it that is shown, from the bottom and from the left, as fractions.
 */
export function framePhoto(length:number,aspect:number){
  const full=length/aspect,height=Math.min(tallest,Math.max(least,full));
  // A tall picture loses sky before ground. A wide one loses both ends.
  return full>=height?{height,x:0,y:(1-height/full)*.3,w:1,h:height/full}:{height,x:(1-full/height)/2,y:0,w:full/height,h:1};
}
/** It stands just outside the wall, and is seen only from the garden. */
export function boundaryPhoto(side:Boundary,map:Texture,{x,y,X,Y}:Rect){
  const off=.06,[from,to]:[Pt,Pt]=side==='left'?[[x-off,y],[x-off,Y+off]]:side==='right'?[[X+off,Y+off],[X+off,y]]:[[x-off,Y+off],[X+off,Y+off]];
  const length=Math.hypot(to[0]-from[0],to[1]-from[1]),image=map.image as {width:number;height:number},f=framePhoto(length,image.width/image.height);
  map.repeat.set(f.w,f.h);map.offset.set(f.x,f.y);
  // The picture is already sunlit. Most of its light is its own, so that it stays as it was taken.
  const material=new MeshStandardMaterial({name:'Photograph of the boundary',map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:.75,color:0x777777,roughness:1,side:FrontSide});
  const mesh=new Mesh(new PlaneGeometry(length,f.height),material);
  mesh.name=side;mesh.position.set((from[0]+to[0])/2,f.height/2+foot,-(from[1]+to[1])/2);mesh.rotation.y=Math.atan2(to[1]-from[1],to[0]-from[0]);
  mesh.receiveShadow=mesh.castShadow=false;
  return mesh;
}
export function photosAtNight(photos:readonly Mesh[],night:boolean){
  for(const {material:m} of photos)if(m instanceof MeshStandardMaterial){
    m.color.set(night?0x465676:0x777777);m.emissive.set(night?0x93b6ff:0xffffff);m.emissiveIntensity=night?.095:.75;
  }
}
/** A picture on a canvas, at most `most` pixels long. It is unpacked beside the page, so that nothing waits for it. */
async function drawn(data:Blob,most=Infinity){
  const picture=await createImageBitmap(data),k=Math.min(1,most/Math.max(picture.width,picture.height)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(picture.width*k));c.height=Math.max(1,Math.round(picture.height*k));
  const g=c.getContext('2d')!;
  g.imageSmoothingQuality='high';g.drawImage(picture,0,0,c.width,c.height);picture.close();
  return c;
}
export async function loadPhoto(get:(id:string)=>Promise<Blob>,id:string):Promise<Texture>{
  const map=new CanvasTexture(await drawn(await get(id)));
  map.colorSpace=SRGBColorSpace;map.anisotropy=8;
  return map;
}
/** A photograph from a camera, made small enough to keep with the plan. */
export async function shrinkPhoto(data:Blob,most=2048):Promise<Blob>{
  const c=await drawn(data,most);
  return new Promise((done,fail)=>c.toBlob(b=>b?done(b):fail(new Error('The picture could not be stored.')),'image/jpeg',.86));
}