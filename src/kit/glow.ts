import { DataTexture,Vector4,type Texture } from 'three';

const dark=new DataTexture(new Uint8Array([0,0,0,255]),1,1);
dark.needsUpdate=true;
/**
 * Light that the garden lanterns spill on the ground at night, baked by `night.ts` over the
 * whole plot. Grass and low plants stand in the same light as the paving.
 * `glowRect` holds the corner of the plot nearest to the origin of the plan, and its size.
 */
export const glow={glowMap:{value:dark as Texture},glowPower:{value:0},glowRect:{value:new Vector4(0,0,1,1)}};
/** Adds that light in a fragment shader. `at` is a world position. */
export const glowLight=(at:string,strength='1.')=>
  `reflectedLight.indirectDiffuse += texture2D(glowMap,(vec2(${at}.x,-${at}.z)-glowRect.xy)/glowRect.zw).rgb*glowPower*${strength}*BRDF_Lambert(diffuseColor.rgb);`;
