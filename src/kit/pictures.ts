import * as T from 'three';

/**
 * Pictures from files. A browser decodes a picture only when it is needed, which means in the middle
 * of the first frame that shows it. Here that happens on the side, while the house is being built.
 */
const files=new WeakMap<T.Texture,Blob>(),early=new WeakMap<T.Texture,Promise<ImageBitmap|undefined>>();
const upright={colorSpaceConversion:'none',premultiplyAlpha:'none'} as const,turned={...upright,imageOrientation:'flipY'} as const;

/** Some browsers do not turn pictures over when they are asked to. This one has a white pixel above a black one. */
let able:Promise<boolean>|undefined;
async function turns(){
  try{
    const dot=await createImageBitmap(new Blob([Uint8Array.from(atob('Qk0+AAAAAAAAADYAAAAoAAAAAQAAAAIAAAABABgAAAAAAAgAAAATCwAAEwsAAAAAAAAAAAAAAAAAAP///wA='),c=>c.charCodeAt(0))],{type:'image/bmp'}),turned);
    const g=Object.assign(document.createElement('canvas'),{width:1,height:2}).getContext('2d')!;
    g.drawImage(dot,0,0);dot.close();
    return g.getImageData(0,0,1,1).data[0]<128;
  }catch{return false;}
}

export async function loadPicture(url:string){
  const reply=await fetch(url);
  if(!reply.ok)throw new Error(`A picture is missing (${reply.status}): ${url}`);
  const file=await reply.blob(),image=new Image(),t=new T.Texture(image);
  // Others draw with this picture, or look at its size.
  image.src=URL.createObjectURL(file);
  try{await new Promise((done,failed)=>{image.onload=done;image.onerror=()=>failed(new Error(`A picture cannot be read: ${url}`));});}
  finally{URL.revokeObjectURL(image.src);}
  files.set(t,file);t.needsUpdate=true;
  return t;
}
/** The picture will be needed soon. */
export function expect(t:T.Texture){
  const file=files.get(t);
  if(!file||early.has(t))return;
  early.set(t,(able??=turns()).then(ok=>ok?createImageBitmap(file,t.flipY?turned:upright):undefined).catch(()=>undefined));
}
/** Hand a picture to the graphics card, if it is not there yet. */
export async function send(r:T.WebGLRenderer,t:T.Texture,wanted:()=>boolean){
  const bitmap=await early.get(t);
  early.delete(t);files.delete(t);
  if(!wanted()){bitmap?.close();return;}
  if(!bitmap){r.initTexture(t);return;}
  // Only for this moment: the card gets the decoded copy, and nobody has to keep it.
  const {image,flipY}=t;
  t.image=bitmap;t.flipY=false;
  try{r.initTexture(t);}
  finally{t.image=image;t.flipY=flipY;bitmap.close();}
}
/** All pictures that this finish shows, also those that only its shader knows. */
export function picturesOf(r:T.WebGLRenderer,m:T.Material){
  const {uniforms={}}=(r.properties.has(m)?r.properties.get(m):{}) as {uniforms?:Record<string,T.IUniform>};
  return [...Object.values(m),...Object.values(uniforms).map(u=>u.value as unknown)].filter((v):v is T.Texture=>v instanceof T.Texture&&!v.isRenderTargetTexture&&v.version>0);
}
