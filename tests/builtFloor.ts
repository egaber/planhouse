import { Texture } from 'three';
import { sampleHouse } from '../src/app/sample';
import type { Assets } from '../src/kit/assets';
import { palette } from '../src/kit/materials';
import { StylePaints } from '../src/kit/styleMaps';
import { buildLevel } from '../src/tour/level';

/** The real finishes, with empty photographs. What the app draws itself is never asked for here. */
export function testPalette(){
  const photos=new Proxy({depth:{width:96}} as Record<string,unknown>,{get:(all,name)=>all[name as string]??=new Texture()});
  return {...palette(photos as unknown as Assets),stoneDepth:()=>.02};
}
/** One floor of the sample house in 3D. */
export function builtFloor(i=0){
  return buildLevel({p:testPalette(),paints:new StylePaints({},{}),frame:()=>new Texture()},sampleHouse(),i);
}
