import { ShaderChunk,Vector3,Matrix4,PointLight,RectAreaLight,SpotLight,type Camera,type Frustum,type Object3D } from 'three';

/** Room for the lamps in their shared buffer, counted in groups of four numbers. Every lamp takes four groups. */
const room=128;

// The scene keeps a constant number of lamps so that shaders never recompile. Most of them
// are off in daylight, and the rest light a small part of the picture. The renderer would
// send all of them again with every change of finish, a hundred times in a frame. Here all
// finishes read one buffer, and it holds only the lamps that shine into the view.
// Most of the time that a shader takes to prepare goes into the code for lamps. So there is
// one loop for bulbs and spots, and one for windows and strips. None of this changes the image.
function edit(chunk:string,from:string,to:string){
  if(!chunk.includes(from))throw new Error(`Unexpected light shader: ${from} is missing`);
  return chunk.replace(from,()=>to);
}
/** Put something else in place of all that stands between two marks. The second one stays. */
function between(chunk:string,from:string,to:string,put:string){
  const start=chunk.indexOf(from),end=chunk.indexOf(to,start);
  if(start<0||end<0)throw new Error(`Unexpected light shader: ${start<0?from:to} is missing`);
  return chunk.slice(0,start)+put+chunk.slice(end);
}
ShaderChunk.lights_pars_begin=edit(edit(ShaderChunk.lights_pars_begin,'uniform vec3 ambientLightColor;',/* glsl */`uniform vec3 ambientLightColor;
#if NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 || NUM_RECT_AREA_LIGHTS > 0
	#if NUM_POINT_LIGHT_SHADOWS > 0 || NUM_SPOT_LIGHT_SHADOWS > 0 || NUM_SPOT_LIGHT_MAPS > 0
		#error Only the sun casts a shadow in this house.
	#endif
	layout( std140 ) uniform Lamps {
		ivec4 lampsLit; // Bulbs and spots, then windows and strips.
		vec4 lampData[ ${room} ];
	};
#endif`),'#if NUM_DIR_LIGHTS > 0',/* glsl */`#if NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0
	// A bulb is a spot with a cone wider than any angle. Outside its cone or beyond its range a lamp adds nothing.
	void getLampInfo( const in int i, const in vec3 geometryPosition, out IncidentLight light ) {
		vec4 place = lampData[ 4 * i ], power = lampData[ 4 * i + 1 ], aim = lampData[ 4 * i + 2 ];
		vec3 lVector = place.xyz - geometryPosition;
		float lightDistance = length( lVector );
		light.direction = lVector / lightDistance;
		light.color = power.rgb * getSpotAttenuation( aim.w, lampData[ 4 * i + 3 ].x, dot( light.direction, aim.xyz ) );
		light.color *= getDistanceAttenuation( lightDistance, place.w, power.w );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_DIR_LIGHTS > 0`);
let lights=ShaderChunk.lights_fragment_begin;
lights=between(lights,'#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )','#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )',/* glsl */`#if ( NUM_POINT_LIGHTS > 0 || NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	for ( int i = 0; i < lampsLit.x; i ++ ) {
		getLampInfo( i, geometryPosition, directLight );
		if ( directLight.visible ) RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
#endif
`);
lights=between(lights,'#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )','#if defined( RE_IndirectDiffuse )',/* glsl */`#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RE_Direct_RectArea( geometryPosition, geometryNormal, geometryViewDir, material, reflectedLight );
#endif
`);
// A face turned away from the sun is dark before its shadow is looked up. Leaves
// and other two-sided surfaces also let the light through, so they always look.
lights=edit(lights,'getDirectionalLightInfo( directionalLight, directLight );',/* glsl */`getDirectionalLightInfo( directionalLight, directLight );
		#if !defined( DOUBLE_SIDED ) && !defined( USE_CLEARCOAT )
			directLight.visible = dot( geometryNormal, directLight.direction ) > 0.0;
		#endif`);
ShaderChunk.lights_fragment_begin=lights;

// The four corners of a lamp are worked out together, and what depends only on the surface just once.
// The matte part needs no axes of its own: turning everything around changes neither lengths nor heights.
ShaderChunk.lights_physical_pars_fragment=between(ShaderChunk.lights_physical_pars_fragment,'void RE_Direct_RectArea_Physical(','#endif',/* glsl */`vec3 LTC_VectorFormFactor( in vec4 x, in vec4 y, in vec4 z ) {
		vec4 size = inversesqrt( x * x + y * y + z * z );
		x *= size; y *= size; z *= size;
		// The next corner, and the angle between the two.
		vec4 X = x.yzwx, Y = y.yzwx, Z = z.yzwx, c = x * X + y * Y + z * Z, a = abs( c );
		vec4 v = ( 0.8543985 + ( 0.4965155 + 0.0145206 * a ) * a ) / ( 3.4175940 + ( 4.1616724 + a ) * a );
		vec4 k = mix( 0.5 * inversesqrt( max( 1.0 - c * c, 1e-7 ) ) - v, v, vec4( greaterThan( c, vec4( 0.0 ) ) ) );
		return vec3( dot( y * Z - z * Y, k ), dot( z * X - x * Z, k ), dot( x * Y - y * X, k ) );
	}
	void RE_Direct_RectArea_Physical( const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		if ( lampsLit.y == 0 ) return;
		vec3 T1 = normalize( geometryViewDir - geometryNormal * dot( geometryViewDir, geometryNormal ) ), T2 = - cross( geometryNormal, T1 );
		vec2 uv = LTC_Uv( geometryNormal, geometryViewDir, material.roughness );
		// These tables have no smaller versions.
		vec4 t1 = textureLod( ltc_1, uv, 0.0 ), t2 = textureLod( ltc_2, uv, 0.0 );
		vec3 matte = vec3( 0.0 ), gloss = vec3( 0.0 );
		const vec4 along = vec4( 1.0, - 1.0, - 1.0, 1.0 ), up = vec4( - 1.0, - 1.0, 1.0, 1.0 );
		for ( int i = 0; i < lampsLit.y; i ++ ) {
			int at = 4 * ( lampsLit.x + i );
			vec3 p = lampData[ at + 1 ].xyz - geometryPosition, w = lampData[ at + 2 ].xyz, h = lampData[ at + 3 ].xyz;
			vec4 x = p.x + w.x * along + h.x * up, y = p.y + w.y * along + h.y * up, z = p.z + w.z * along + h.z * up;
			vec4 above = geometryNormal.x * x + geometryNormal.y * y + geometryNormal.z * z;
			// They shine to one side only, and not on what faces away from all their corners.
			if ( dot( cross( w, h ), p ) >= 0.0 && any( greaterThan( above, vec4( 0.0 ) ) ) ) {
				vec3 f = LTC_VectorFormFactor( x, y, z );
				float l = length( f );
				matte += lampData[ at ].rgb * max( ( l * l - dot( f, geometryNormal ) ) / ( l + 1.0 ), 0.0 );
				vec4 u = T1.x * x + T1.y * y + T1.z * z;
				f = LTC_VectorFormFactor( t1.x * u + t1.z * above, T2.x * x + T2.y * y + T2.z * z, t1.y * u + t1.w * above );
				l = length( f );
				gloss += lampData[ at ].rgb * max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
			}
		}
		reflectedLight.directDiffuse += matte * material.diffuseColor;
		// LTC Fresnel approximation by Stephen Hill.
		reflectedLight.directSpecular += gloss * ( material.specularColor * t2.x + ( vec3( 1.0 ) - material.specularColor ) * t2.y );
	}
`);

type Lamp=PointLight|SpotLight|RectAreaLight;
const shows=(o:Object3D|null):boolean=>!o||o.visible&&shows(o.parent);
const place=new Vector3(),aim=new Vector3(),turn=new Matrix4();

/** The lamps as the current camera sees them, in the buffer that every finish reads. */
export class Lamps {
  private lamps:Lamp[]=[];
  private bytes=new Uint8Array(16*(room+1));
  readonly lit=new Int32Array(this.bytes.buffer,0,4);
  readonly values=new Float32Array(this.bytes.buffer,16);
  private gl?:WebGL2RenderingContext;
  private buffer:WebGLBuffer|null=null;
  /** Follow the lamps among these objects, also while they are off. */
  watch(objects:Object3D[]){
    this.lamps=[];
    for(const root of objects)root.traverse(o=>{if(o instanceof PointLight||o instanceof SpotLight||o instanceof RectAreaLight)this.lamps.push(o);});
    // Windows and strips come after all the others.
    this.lamps.sort((a,b)=>+(a instanceof RectAreaLight)-+(b instanceof RectAreaLight));
  }
  /** List the lamps that shine into the view, not those that are dark, hidden or too far away. Returns how many numbers they take. */
  pack(camera:Camera,view:Frustum){
    const {lit,values}=this,eye=camera.matrixWorldInverse;
    let n=0;
    const put=(x:number,y:number,z:number,w:number)=>{values[n++]=x;values[n++]=y;values[n++]=z;values[n++]=w;};
    lit.fill(0);
    for(const lamp of this.lamps){
      const {color:{r,g,b},intensity:i,matrixWorld}=lamp;
      if(i*(r+g+b)<=0||n+16>values.length||!shows(lamp))continue;
      place.setFromMatrixPosition(matrixWorld);
      if(lamp instanceof RectAreaLight){
        place.applyMatrix4(eye);
        const e=turn.multiplyMatrices(eye,matrixWorld).extractRotation(turn).elements,w=lamp.width/2,h=lamp.height/2;
        put(r*i,g*i,b*i,0);put(place.x,place.y,place.z,0);put(e[0]*w,e[1]*w,e[2]*w,0);put(e[4]*h,e[5]*h,e[6]*h,0);
        lit[1]++;
      }else{
        const {distance,decay}=lamp,spot=lamp instanceof SpotLight;
        if(distance&&view.planes.some(p=>p.distanceToPoint(place)<-distance))continue;
        if(spot)aim.setFromMatrixPosition(lamp.target.matrixWorld).subVectors(place,aim).transformDirection(eye);else aim.set(0,0,0);
        place.applyMatrix4(eye);
        put(place.x,place.y,place.z,distance);put(r*i,g*i,b*i,decay);
        put(aim.x,aim.y,aim.z,spot?Math.cos(lamp.angle):-3);put(spot?Math.cos(lamp.angle*(1-lamp.penumbra)):-2,0,0,0);
        lit[0]++;
      }
    }
    return n;
  }
  send(gl:WebGL2RenderingContext,camera:Camera,view:Frustum){
    const n=this.pack(camera,view);
    if(!this.buffer){
      this.gl=gl;this.buffer=gl.createBuffer();
      gl.bindBuffer(gl.UNIFORM_BUFFER,this.buffer);gl.bufferData(gl.UNIFORM_BUFFER,this.bytes.length,gl.DYNAMIC_DRAW);
    }
    // A program reads its only block from the first binding, unless it is told otherwise.
    gl.bindBufferBase(gl.UNIFORM_BUFFER,0,this.buffer);
    gl.bufferSubData(gl.UNIFORM_BUFFER,0,this.bytes,0,16+4*n);
  }
  dispose(){this.gl?.deleteBuffer(this.buffer);this.buffer=null;}
}
