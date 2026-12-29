/// <reference types="vite/client" />
import * as T from 'three';
import type { Palette } from './materials';
import { Person,PersonData } from './person';
import dataUrl from './assets/person.bin?url';
import body from './assets/person-body.webp';
import bodyNormal from './assets/person-body-normal.webp';
import bodyMaps from './assets/person-body-maps.webp';
import head from './assets/person-head.webp';
import headNormal from './assets/person-head-normal.webp';
import headMaps from './assets/person-head-maps.webp';
import hair from './assets/person-hair.webp';

/** Decoded away from the page, so that the walk goes on in the meantime. */
async function picture(url:string,colour=false){
  const image=await new T.ImageBitmapLoader().setOptions({imageOrientation:'flipY',premultiplyAlpha:'none'}).loadAsync(url),t=new T.Texture(image);
  t.flipY=false;t.anisotropy=8;t.needsUpdate=true;
  if(colour)t.colorSpace=T.SRGBColorSpace;
  return t;
}
async function numbers(url:string){
  const r=await fetch(url);
  if(!r.ok)throw new Error(`${r.status} ${r.statusText}`);
  return new PersonData(await r.arrayBuffer());
}
/** His body, his clothes and his movements are 1.7 MB. They are fetched when somebody first wants to see him. */
export async function invitePerson(p:Pick<Palette,'shadow'>):Promise<Person>{
  const [data,skin,skinNormal,skinMaps,face,faceNormal,faceMaps,locks]=await Promise.all([numbers(dataUrl),
    picture(body,true),picture(bodyNormal),picture(bodyMaps),picture(head,true),picture(headNormal),picture(headMaps),picture(hair,true)]);
  return new Person(data,p,{body:skin,bodyNormal:skinNormal,bodyMaps:skinMaps,head:face,headNormal:faceNormal,headMaps:faceMaps,hair:locks});
}
