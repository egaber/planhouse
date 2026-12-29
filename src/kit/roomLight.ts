import * as T from 'three';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { inside,toWorld } from '../house/geometry';
import { wallBlocks,type Block } from '../house/nav';
import { outdoor,outsideAt,type LevelPlan } from '../house/shell';
import { coarse,depthLayer } from './stage';
import type { Palette } from './materials';
import type { Light } from './solar';

/** Does the line of sight between two points cross a block? */
function crosses(x:number,y:number,X:number,Y:number,b:Block){
  let a=.015,z=.985;
  const px=(x-b.x)*b.c+(y-b.y)*b.s,py=(y-b.y)*b.c-(x-b.x)*b.s,dx=(X-x)*b.c+(Y-y)*b.s,dy=(Y-y)*b.c-(X-x)*b.s;
  for(const [p,d,half] of [[px,dx,b.u],[py,dy,b.v]]){
    if(Math.abs(d)<1e-8){if(Math.abs(p)>half)return false;continue;}
    const u=(-half-p)/d,v=(half-p)/d;a=Math.max(a,Math.min(u,v));z=Math.min(z,Math.max(u,v));
  }return a<=z;
}
export class RoomLight {
  private portals:T.RectAreaLight[]=[];
  private probe:T.WebGLRenderTarget|null=null;
  // Use a normalized local probe: a single non-finite grazing highlight in a
  // float cube can poison the roughness convolution for the entire room.
  // As large as the outdoor one, or every glossy finish would need a second shader indoors.
  private cube=new T.WebGLCubeRenderTarget(256,{type:T.UnsignedByteType,colorSpace:T.SRGBColorSpace,generateMipmaps:false});
  private eye=new T.CubeCamera(.08,90,this.cube);
  private reflective:T.MeshStandardMaterial[];
  private key='';
  /** The next of the six sides to draw, or none. */
  private side=-1;
  /** `pmrem` blurs reflections for rough surfaces, and belongs to the room from now on. */
  constructor(private r:T.WebGLRenderer,scene:T.Scene,p:Palette,private pmrem:T.PMREMGenerator){
    RectAreaLightUniformsLib.init();
    this.reflective=[p.lacquer,p.inset,p.sage,p.pine,p.brass,p.gold,p.television,p.travertine,p.smokedQuartz,p.paleQuartz,p.marble,p.gunmetal,p.smokedGlass,p.chrome,p.bronze,p.steel,p.screen,p.glass,p.windowGlass,p.frosted,p.reeded,p.mirror,p.oakFloor,p.water,p.porcelain];
    // The mark names the finish itself. A copy of it, for a car or another room, has no part in these reflections.
    for(const m of this.reflective)m.userData.reflectsRoom=m.uuid;
    this.eye.layers.enable(1);this.eye.layers.enable(depthLayer);pmrem.compileCubemapShader();
    for(const side of this.eye.children)coarse(side as T.PerspectiveCamera);
    for(let k=0;k<3;k++){
      const a=new T.RectAreaLight(0xe9f1ff,0,1,1);a.userData.daylightProxy=true;this.portals.push(a);scene.add(a);
    }
  }
  invalidate(){this.key='';}
  /** `solids` are tall pieces of furniture that stand in the light. */
  update(l:LevelPlan,x:number,y:number,light:Light,interior:boolean,fast:boolean,solids:readonly Block[]=[]){
    const late=light==='late',{clear}=l.floor;
    const room=interior?l.floor.rooms.find(r=>!outdoor(r)&&inside(r.poly,x,y)):undefined,indoor=!!room;
    const blockers=indoor?[...l.walls.flatMap(w=>wallBlocks(w.wall,0,clear,w.frame)).filter(b=>b.v>.03),...solids].filter(b=>b.low<1.6&&b.high>1.6):[];
    const apertures=indoor&&light!=='night'?l.walls.flatMap(w=>w.wall.openings.filter(o=>o.kind==='window'||o.kind==='sliding').flatMap(o=>{
      const out=outsideAt(w,o);
      if(!out)return [];
      const [px,py]=toWorld(w.frame,w.frame.lo+o.at+o.w/2,-out*(w.wall.t/2+.05)),area=o.w*o.h;
      const open=o.glass==='frosted'?.90:o.glass==='reeded'?.96:1;
      return [{id:o.id,px,py,dx:out*w.frame.s,dy:-out*w.frame.c,z:o.sill+o.h/2,w:o.w,h:o.h,open,score:open*area/(1+(px-x)**2+(py-y)**2)}];
    })).filter(v=>!blockers.some(b=>crosses(x,y,v.px,v.py,b))).sort((a,b)=>b.score-a.score).slice(0,3):[];
    const next=[l.floor.id,light,room?.id,fast,Math.floor(x/4),Math.floor(y/5),...apertures.map(g=>g.id).sort()].join('/');
    if(next===this.key)return;this.key=next;
    this.portals.forEach((a,i)=>{
      const g=apertures[i];a.intensity=g?g.open*(late?1.55:2.55):0;
      if(g){a.width=g.w*.94;a.height=g.h*.90;a.color.set(late?0xffead1:0xe9f1ff);
        a.position.set(g.px,l.z+g.z,-g.py);a.lookAt(a.position.x+g.dx,a.position.y,a.position.z-g.dy);}
      a.updateMatrixWorld();
    });
    this.side=-1;
    if(!indoor||fast){this.reflect();return;}
    // Sample the actual furnished room, not just the outdoor panorama, for glossy finishes.
    // The room before it stays in the reflections until this one is complete.
    this.eye.position.set(x,l.z+1.54,-y);
    if(this.eye.coordinateSystem!==this.r.coordinateSystem){this.eye.coordinateSystem=this.r.coordinateSystem;this.eye.updateCoordinateSystem();}
    this.eye.updateMatrixWorld();
    this.side=0;
  }
  private wear(probe:T.WebGLRenderTarget|null){
    for(const m of this.reflective){m.envMap=probe?.texture??null;m.envMapIntensity=probe?.94:1;}
  }
  private reflect(probe:T.WebGLRenderTarget|null=null){
    this.wear(probe);
    this.probe?.dispose();this.probe=probe;
  }
  get pending(){return this.side>=0;}
  /** Draw one side of the room, and after the last one blur them for rough surfaces: seven short steps instead of one long pause in a walk. */
  step(scene:T.Scene){
    if(this.side<0)return;
    const {r,cube}=this,target=r.getRenderTarget(),face=r.getActiveCubeFace(),level=r.getActiveMipmapLevel();
    try{
      if(this.side<6){
        // The room is reflected as it stands in daylight, not with an older reflection of itself.
        this.wear(null);
        r.setRenderTarget(cube,this.side);
        r.render(scene,this.eye.children[this.side] as T.PerspectiveCamera);
        this.wear(this.probe);
        this.side++;
      }else{this.side=-1;this.reflect(this.pmrem.fromCubemap(cube.texture));}
    }finally{r.setRenderTarget(target,face,level);}
  }
  dispose(){this.probe?.dispose();this.cube.dispose();this.pmrem.dispose();}
}
