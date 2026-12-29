import * as T from 'three';
import { enough,Viewfinder } from '../kit/viewfinder';
import { byShader,compiling,depthLayer,live,Stage } from '../kit/stage';
import { Pace,Stopwatch } from '../kit/pace';
import { Reality } from '../kit/reality';
import { RoomLight } from '../kit/roomLight';
import { nightLighting } from '../kit/night';
import { breeze,Glimpse } from '../kit/breeze';
import { Ripples } from '../kit/ripples';
import { clearWater,poolUniforms,setBasins,setPoolLamps } from '../kit/poolWater';
import { PoolMirror } from '../kit/reflections';
import type { Assets } from '../kit/assets';
import { expect,picturesOf,send } from '../kit/pictures';
import type { Wash } from '../kit/fixtures';
import type { Televisions } from '../kit/television';
import { rect } from '../house/geometry';
import type { HouseModel } from './house';
import type { State } from './state';

const haze=(color=0xd9e1d9)=>new T.FogExp2(color,.0075);
/**
 * Draws the house: the sun and the sky, the lamps of the rooms, water and mirrors, and the samples
 * of the picture. The tour decides what to look at and when.
 */
export class Studio {
  readonly scene=new T.Scene();
  readonly renderer:T.WebGLRenderer;
  readonly camera=new T.PerspectiveCamera(65,1,.038,220);
  readonly stage:Stage;
  readonly pace=new Pace();
  readonly watch:Stopwatch;
  readonly night:ReturnType<typeof nightLighting>;
  readonly roomLight:RoomLight;
  finder:Viewfinder;
  reality?:Reality;
  preparing=true;
  shadowsDue=false;
  /** What the televisions show, once one of them has been turned on. */
  tvs?:Televisions;
  /** Done when no shader is being compiled ahead of time. */
  underway:Promise<unknown>=Promise.resolve();
  private alive=true;
  private sun=new T.DirectionalLight();
  private hemi=new T.HemisphereLight();
  private lamps:T.SpotLight[]=[];
  private washes:T.RectAreaLight[]=[];
  private environment:T.WebGLRenderTarget;
  private nightEnvironment:T.WebGLRenderTarget;
  private pool=poolUniforms();
  private poolMirror=new PoolMirror();
  private ripples?:Ripples;
  private glimpse=new Glimpse();
  private airs=0;
  private shadowAge=0;
  private mirrorAge=0;
  private mirrorEdge=0;
  private mirrorDue=true;
  private mirrored=new T.Matrix4();
  private sight=new T.Matrix4();
  private lastLightAt:[number,number]=[Infinity,Infinity];
  /** Middle and reach of the house, for the sun's shadow and the views from outside. */
  readonly centre=new T.Vector3();
  reach=14;
  constructor(readonly canvas:HTMLCanvasElement,private assets:Assets,readonly model:HouseModel,private state:State){
    // The house is drawn into the viewfinder's own buffers. The canvas only receives the finished picture.
    this.renderer=new T.WebGLRenderer({canvas,antialias:false,depth:false,powerPreference:'high-performance',alpha:false});
    const r=this.renderer;
    r.outputColorSpace=T.SRGBColorSpace;r.toneMapping=T.ACESFilmicToneMapping;
    r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap;r.shadowMap.autoUpdate=false;
    r.setOpaqueSort(byShader(r));
    const {p,yard}=model;
    this.night=nightLighting(p,assets.sky.image.width,Object.values(yard));
    const generator=new T.PMREMGenerator(r);
    this.environment=generator.fromEquirectangular(assets.sky);
    this.nightEnvironment=generator.fromEquirectangular(this.night.sky);
    this.scene.add(model.group,this.night.group);
    if(Ripples.supported(r))this.ripples=new Ripples(breeze.strength);
    clearWater(p.water,this.pool);
    this.pool.sunMatrix.value=this.sun.shadow.matrix;
    if(this.ripples){this.pool.ripples.value=this.ripples.slopes;this.pool.caustics.value=this.ripples.caustics;}
    this.sun.castShadow=true;this.sun.shadow.mapSize.setScalar(Math.min(3072,r.capabilities.maxTextureSize));
    this.sun.shadow.normalBias=.010;this.sun.shadow.bias=-.00008;
    this.scene.add(this.sun,this.sun.target,this.hemi);
    for(let i=0;i<8;i++){const light=new T.SpotLight(0xffebce,0,5.7,.74,.81,2);this.lamps.push(light);this.scene.add(light,light.target);}
    for(let i=0;i<3;i++){const light=new T.RectAreaLight(0xffd9ae,0);this.washes.push(light);this.scene.add(light);}
    this.roomLight=new RoomLight(r,this.scene,p,generator);
    this.camera.layers.enable(1);this.camera.layers.enable(depthLayer);
    this.stage=new Stage(this.scene);
    this.finder=new Viewfinder(r);
    this.watch=new Stopwatch(r.getContext() as WebGL2RenderingContext);
    // Shaders depend on whether there are lamps, a sky and haze, but not on what they look like.
    this.scene.environment=this.environment.texture;this.scene.fog=haze();
    this.stage.sync();
    this.finder.prepare();this.announce(model.outdoors);this.announceShadows();
  }
  /**
   * These finishes will be needed. The driver takes longer to prepare their shaders than it takes to build the house,
   * but it does so on the side. So it hears of them while the walls are still going up.
   */
  announce(finishes:Iterable<T.Material>){
    const cast=this.stage.rehearse(finishes);
    void this.compile(cast).catch(()=>{});
    for(const {material} of cast)for(const t of picturesOf(this.renderer,material))expect(t);
  }
  /** The shaders that draw the shadow of the sun: walls from behind, thin things from both sides, and leaves by their outline. */
  private announceShadows(){
    const depth=(side:T.Side,more:T.MeshDepthMaterialParameters={})=>new T.MeshDepthMaterial({depthPacking:T.RGBADepthPacking,side,...more}),[leaves,herbs,wood]=this.model.plantShadows;
    wood.side=T.BackSide;
    // They are drawn without haze.
    const scene=new T.Scene(),cast=[depth(T.BackSide),depth(T.DoubleSide),depth(T.DoubleSide,{map:this.assets.hedgeLeaves,alphaTest:.47}),leaves,herbs,wood].map(m=>new T.Mesh(new T.BufferGeometry(),m));
    scene.children=this.stage.scene.children.filter(o=>o instanceof T.Light);
    void this.compile(cast,scene).catch(()=>{});
  }
  private get fast(){return this.state.quality==='fast';}
  get sky(){return this.assets.sky;}
  addLive(o:T.Object3D){this.scene.add(live(o));}
  /** The house or its garden has a new shape. */
  fit(){
    const {site}=this.model,{house:h,plot}=site,top=this.model.levels.at(-1);
    this.reach=Math.max(9,Math.hypot(h.X-h.x,h.Y-h.y)/2);
    this.centre.set((h.x+h.X)/2,top?(top.plan.z+top.plan.floor.rise)/2:3,-(h.y+h.Y)/2);
    const c=this.sun.shadow.camera,r=Math.min(24,this.reach+7);
    Object.assign(c,{left:-r,right:r,top:r+2,bottom:-r,near:.6,far:84});c.updateProjectionMatrix();
    this.night.lay(site.lights,plot,this.model.nightSources());site.night(this.state.light==='night');
    setBasins(this.pool,site.basin?.water??rect(0,0,0,0),site.basin);
    setPoolLamps(this.pool,this.night.lenses());
    this.glimpse=new Glimpse();
    this.glimpse.watch(site.water,m=>m.material===this.model.p.water);
    for(const m of [...site.trees.map(t=>t.leaves),...site.beds,...site.lawn?[site.lawn.group]:[]])this.glimpse.watch(m);
    for(const m of this.model.levels)m.furniture.userData.indoors=m.flights.userData.indoors=m.lowFlights.userData.indoors=true;
    this.ripples?.update(this.renderer,breeze.time.value);
    this.reality?.invalidate();this.roomLight.invalidate();
  }
  async prepare(){
    this.stage.invalidate();this.stage.sync();
    // Lay out the hidden rooms too. Doing it later would interrupt a walk.
    this.stage.warm(Infinity);
    const {shown}=this.stage,shaders=this.compile(shown);
    try{
      // While the driver is busy with them, there is time for the pictures and the sky.
      await this.load(shown);
      if(this.alive)this.openSky();
      // The room probe draws most of the scene. Let the driver finish compiling
      // its materials before that draw can block the page or a refinement frame.
      await shaders;
    }finally{this.preparing=false;}
  }
  /** Draw or decode the pictures on these parts, and hand them to the graphics card. In small steps, so that the page stays alive. */
  async load(parts:readonly T.Object3D[]){
    const {renderer:r}=this,pictures=new Set(parts.flatMap(o=>o instanceof T.Mesh?([o.material].flat() as T.Material[]).flatMap(m=>picturesOf(r,m)):[]));
    let since=performance.now();
    pictures.forEach(expect);
    for(const t of pictures){
      if(performance.now()-since>24){await new Promise(done=>setTimeout(done));since=performance.now();}
      await send(r,t,()=>this.alive);
    }
  }
  /** The first look at the sky turns its picture into a cube. */
  private openSky(){
    const sky=new T.Scene(),{stage:{scene},renderer:r}=this,{needsUpdate}=r.shadowMap;
    Object.assign(sky,{background:scene.background,fog:scene.fog,matrixWorldAutoUpdate:false,children:scene.children.filter(o=>o instanceof T.Light)});
    r.shadowMap.needsUpdate=false;r.setRenderTarget(this.finder.target);
    try{r.render(sky,this.camera);}
    finally{r.setRenderTarget(null);r.shadowMap.needsUpdate=needsUpdate;}
  }
  /** Submit all these materials together, before a draw waits on any one of them. */
  compile(objects:T.Object3D[],scene=this.stage.scene){
    const job=this.compiled(objects,scene);
    // Batches overlap when the visitor stands still.
    this.underway=Promise.allSettled([this.underway,job]);
    return job;
  }
  private async compiled(objects:T.Object3D[],scene:T.Scene){
    const batch=new T.Group(),r=this.renderer,target=r.getRenderTarget();
    // Listed, not added: they keep their places in the model.
    batch.children=objects;
    // The renderer counts lamps in both the batch and the stage, but they are the same ones.
    batch.traverseVisible=()=>{};
    // The shaders depend on where they draw to. The target can go back as soon as they are submitted.
    r.setRenderTarget(this.finder.target);
    let materials:T.Material[];
    try{materials=[...r.compile(batch,this.camera,scene)];}
    finally{r.setRenderTarget(target);}
    // Not `compileAsync`: it never ends when a change of the house throws one of these materials away meanwhile.
    while(this.alive&&materials.some(m=>compiling(r,m)))await new Promise(done=>setTimeout(done,10));
  }
  resize(){
    if(this.preparing)return false;
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;if(!w||!h)return false;
    // Every pixel of the screen, up to about three million of them.
    const most=Math.sqrt((this.fast?1.1e6:[3.1e6,1.9e6,1.2e6][this.pace.ease])/(w*h));
    this.renderer.setPixelRatio(Math.min(Math.max(1,window.devicePixelRatio||1),this.fast?1:2,most));
    this.renderer.setSize(w,h,false);
    const {x,y}=this.renderer.getDrawingBufferSize(new T.Vector2());this.finder.size(x,y);
    this.camera.aspect=w/h;
    return true;
  }
  /** The way to the sun, or to the moon. */
  get sunward(){return this.sun.position.clone().sub(this.sun.target.position).normalize();}
  placeSun(){
    const {solar,light}=this.state,late=light==='late',night=light==='night',{sun}=this;
    sun.target.position.copy(this.centre).setY(1.2);
    if(solar){
      const {x,y,z}=solar.direction;
      // Keep the plot near the middle of the shadow camera's depth range.
      sun.position.set(x,y,z).multiplyScalar(40);
      sun.intensity=3.30*T.MathUtils.clamp(solar.elevation/12,0,1);
    }else{
      if(night)sun.position.set(14,24,-16);
      else sun.position.set(late?-22:-11,late?10:21,late?-21:-23);
      sun.intensity=night?.34:late?3.4:3.30;
    }
    sun.position.add(sun.target.position);sun.updateMatrixWorld();sun.target.updateMatrixWorld();
    this.renderer.shadowMap.needsUpdate=true;
  }
  applyLight(){
    const late=this.state.light==='late',night=this.state.light==='night',{scene}=this;
    this.model.site.night(night);
    this.sun.color.set(night?0x9ebfff:late?0xffc487:0xffebd0);
    this.placeSun();
    this.hemi.color.set(night?0xb0caff:late?0xf9dac2:0xeef3ff);
    this.hemi.groundColor.set(night?0x988881:late?0xaa7959:0xc2aa8d);this.hemi.intensity=night?.18:late?.31:.41;
    scene.environment=night?this.nightEnvironment.texture:this.environment.texture;
    scene.environmentIntensity=night?.64:late?.56:.69;
    scene.backgroundRotation.y=late?-1.40:-.86;scene.environmentRotation.copy(scene.backgroundRotation);
    scene.fog=haze(night?0x223553:late?0xeed3b7:0xd9e1d9);
    this.renderer.toneMappingExposure=night?1.16:late?1.07:1.06;
  }
  background(){
    const night=this.state.light==='night',{scene}=this;
    scene.background=this.state.mode==='walk'?(night?this.night.sky:this.assets.sky):new T.Color(night?0x111b30:0xe9e5dd);
    scene.backgroundIntensity=night?1:this.state.light==='late'?1.1:1.43;
  }
  private lightRooms(at:{x:number;y:number;h:number;level:number},eye:number){
    const {state,model}=this,night=state.light==='night',late=state.light==='late',lit=state.mode==='walk'||night;
    const level=state.mode==='house'?model.house.ground:state.level,m=model.levels[level];
    if(!m)return;
    // Keep the shader light count bounded as rooms change.
    const distance=({at:[x,y]}:{at:[number,number]})=>(at.x-x)**2+(at.y-y)**2;
    const spots=[...m.lights.spots].sort((a,b)=>distance(a)-distance(b));
    const washDistance=(s:Wash)=>{
      if(s.source!=='perimeter')return distance(s);
      const a=s.angle*Math.PI/180,dx=at.x-s.at[0],dy=at.y-s.at[1],u=dx*Math.cos(a)+dy*Math.sin(a),v=dy*Math.cos(a)-dx*Math.sin(a);
      return v**2+Math.max(0,Math.abs(u)-s.length/2)**2;
    };
    const ranked=[...m.lights.washes].sort((a,b)=>washDistance(a)-washDistance(b));
    // Keep at least two of the existing room lights when standing in a corner.
    const cove=ranked.find(s=>s.source==='perimeter'),washes=ranked.filter(s=>s.source!=='perimeter'||s===cove);
    const trees=this.night.update(night,state.mode,at,eye,model.house.ground),{z}=m.plan;
    this.pool.lampPower.value=night&&state.mode!=='cutaway'?1:0;
    this.lamps.forEach((v,i)=>{
      const tree=trees[i];
      if(tree){
        v.position.set(tree.u,.136,-tree.v);
        v.target.position.set(tree.x,tree.h*.72,-tree.y);v.target.updateMatrixWorld();
        v.color.set(0xffd099);v.angle=.71;v.distance=tree.h+1.2;v.intensity=12;return;
      }
      const s=spots[i-trees.length];
      if(!lit||!s){v.intensity=0;return;}
      v.position.set(s.at[0],z+s.mount-.043,-s.at[1]);
      v.target.position.set(s.aim[0],z+s.height,-s.aim[1]);v.target.updateMatrixWorld();
      v.color.set(night?0xffc792:late?0xffcf9e:0xffe8d1);v.angle=s.height?.56:night?.86:.75;v.distance=5.7;
      v.intensity=s.intensity*(night?1.85:late?1.48:1);
    });
    this.washes.forEach((v,i)=>{
      // A television that is on takes the last of them.
      if(i===this.washes.length-1&&this.tvs?.shine(v,level,at.x,at.y,night))return;
      const s=washes[i];
      if(!lit||!s){v.intensity=0;return;}
      const fire=s.source==='hearth',strip=s.source==='perimeter';
      v.width=s.length;v.height=fire?.16:strip?.014:s.source==='globe'?s.length:.045;
      v.position.set(s.at[0],z+s.height,-s.at[1]);
      v.rotation.set(fire?0:strip?Math.PI/2:-Math.PI/2,T.MathUtils.degToRad(s.angle)+(fire?Math.PI:0),0,'YXZ');
      v.color.set(fire?0xff802f:strip?0xffc78e:night?0xffbd80:late?0xffcd95:0xffe0b8);
      v.intensity=(fire?1.9:strip?24:s.source==='niche'?6.8:13)*(night?1.75:late?1.35:1);
    });
    for(const o of [...this.lamps,...this.washes,this.sun,this.sun.target])o.updateMatrixWorld();
  }
  refresh(at:{x:number;y:number;h:number;level:number},eye:number){
    this.lightRooms(at,eye);
    this.reality?.update(()=>this.model.sky(),{cutaway:this.state.mode==='cutaway',level:this.state.level,light:this.state.light});
    if(!this.preparing)this.capture(at);
  }
  capture({x,y}:{x:number;y:number}){
    const {state,model}=this,m=model.levels[state.level];
    this.lastLightAt=[x,y];
    if(m)this.roomLight.update(m.plan,x,y,state.light,state.mode==='walk',this.fast,model.solids(state.level));
  }
  /** Has the visitor gone far enough for the room to be lit anew? */
  strayed(x:number,y:number){return Math.hypot(x-this.lastLightAt[0],y-this.lastLightAt[1])>2.2;}
  /** Draw one more side of the room's reflection. */
  probe(visitor:T.Object3D){
    const {visible}=visitor,{mirrorReady}=this.pool,ready=mirrorReady.value,draw=()=>this.roomLight.step(this.stage.scene);
    // The mirror images were made for the visitor's eyes, not for the middle of the room.
    visitor.visible=false;mirrorReady.value=0;
    try{
      this.stage.sync();
      if(this.reality)this.reality.plainly(draw);else draw();
    }finally{visitor.visible=visible;mirrorReady.value=ready;}
  }
  private get wet(){const {site}=this.model;return site.basin&&site.water.visible?[site.basin.water]:[];}
  /** Nearby trees show every leaf. Distant ones draw fewer, slightly larger leaves. */
  tend(still=false){
    const {site}=this.model,eye=this.camera.position,plain=this.pace.ease===2&&!still,budget=this.fast?.34:plain?.5:1;
    for(const t of site.trees)t.detail(Math.hypot(eye.x-t.group.position.x,Math.max(0,eye.y-2.6),eye.z-t.group.position.z),budget);
    site.lawn?.tend(eye,this.fast?.55:plain?.75:1);
  }
  /** Mirror images in the pool and, in Insane Reality, in the glass. True if there are new ones. */
  private reflect(moving:boolean,airing:boolean,changed:boolean){
    const {renderer:r,camera,pool,reality}=this,edge=moving?512:1024;
    camera.updateMatrixWorld();
    // Zooming shows another part of the mirror as well.
    const sight=this.sight.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),turned=!this.mirrored.equals(sight);
    // A change that comes too soon after the last reflection is only put off, not forgotten. At rest they get finer.
    this.mirrorDue||=turned||airing||changed||edge!==this.mirrorEdge;
    // Reflections follow the camera at a third of its rate, which the water hides. Ripples alone need them less often.
    const pause=moving?this.pace.ease?3:2:airing&&!turned&&!changed?3:0;
    // Behind a swinging door the shadows are drawn anew. One of the two is enough for a frame.
    if(!this.mirrorDue||++this.mirrorAge<=pause||moving&&r.shadowMap.needsUpdate)return false;
    this.mirrorAge=0;this.mirrorDue=false;this.mirrorEdge=edge;this.mirrored.copy(sight);
    // The water is also drawn into its own mirror image, which it cannot read at the same time.
    pool.mirrorScene.value=null;pool.mirrorReady.value=0;
    const wet=this.wet,lawn=this.model.site.lawn?.group;
    this.stage.outdoors=true;
    try{
      if(wet.length&&!this.fast&&(this.pace.ease<2||!moving))this.poolMirror.render(r,this.stage.scene,camera,wet,reality?768:640,moving,lawn?[lawn]:[]);
      else this.poolMirror.clear();
    }finally{this.stage.outdoors=false;}
    pool.mirrorScene.value=this.poolMirror.texture;pool.mirrorView.value.copy(this.poolMirror.view);
    pool.mirrorReady.value=this.poolMirror.texture?1:0;
    reality?.reflect(r,this.stage.scene,camera,edge,moving);
    return true;
  }
  /** Draw the next sample of the picture. `acting`: a person or a screen moves while the visitor stands still. */
  picture(share:number,visitor:T.Object3D,{moving=false,airing=false,changed=false,acting=false}={}){
    this.stage.sync();
    // A sharper reflection after a walk starts the picture anew.
    if(this.reflect(moving,airing,changed)&&!moving)changed=true;
    this.reality?.sample(this.finder.calm);
    this.finder.draw(this.stage.scene,this.camera,{share,restless:airing||acting||changed,figure:visitor.visible?visitor:undefined,dark:this.fast||moving&&this.pace.ease===2?0:.91,rich:this.reality&&this.state.light});
  }
  /** One frame. `changed` starts a new picture; otherwise the samples add up. */
  frame(dt:number,visitor:T.Object3D,{moving,airing,changed,acting=false}:{moving:boolean;airing:boolean;changed:boolean;acting?:boolean}){
    // At rest there is time for larger frames, and leaves need only half as many of them. On a slow card they must not delay the next step.
    const share=Math.min(1,this.pace.share*(moving||this.fast?1:airing||acting?1.25:1.7)),{shadowMap}=this.renderer;
    this.watch.start(share);
    try{
      if(airing)this.air(dt,moving);
      this.tend();
      // A swinging door redraws its shadow in every other frame, and once more when it stops.
      if(this.shadowsDue&&(!moving||++this.shadowAge%2===0)){shadowMap.needsUpdate=true;this.shadowsDue=false;changed=true;}
      if(shadowMap.needsUpdate)changed=true;
      // On the move, one side of the room in each frame. At rest all of it, or its reflections would visibly come later.
      if(this.roomLight.pending){
        do this.probe(visitor);while(!moving&&this.roomLight.pending);
        changed=true;
      }
      this.glimpse.look(this.state.breeze?this.camera:undefined);this.tvs?.watch(this.camera);
      this.picture(share,visitor,{moving,airing,changed,acting});
      this.glimpse.look(undefined);this.tvs?.watch();
    }finally{this.watch.stop();}
  }
  private air(dt:number,moving:boolean){
    // Keep the clock small, so the shaders' sines stay exact during a long visit.
    breeze.time.value=(breeze.time.value+dt)%7200;
    if(this.wet.length)this.ripples?.update(this.renderer,breeze.time.value);
    // Shadows of the leaves move too, at half the rate. Nobody misses that in the middle of a walk.
    if(this.model.site.trees.length&&!moving&&this.pace.ease===0&&++this.airs%2===0)this.shadowsDue=true;
  }
  /** Do leaves or water in view keep moving? */
  airing(now:number){
    if(!this.state.breeze||document.hidden)return false;
    const {seen,waiting}=this.glimpse.poll(now);
    return seen||waiting;
  }
  wakeAir(){this.glimpse.wake();}
  setReality(on:boolean){
    this.reality?.dispose();
    this.reality=on?new Reality(this.scene,this.model.p,this.sun):undefined;
    if(on)this.finder.prepare(true);
    // On a slow card even the resting picture stays modest.
    this.pace.limit(this.fast?{least:.4,most:.7}:{least:.45,most:1});
    this.finder.cut();this.mirrorDue=true;
    this.roomLight.invalidate();
  }
  /** As many samples as fit in about a second and a half, and never too few for smooth edges. */
  private stillSamples(pixels:number){
    const ms=this.pace.full*pixels/(this.finder.target.width*this.finder.target.height);
    return ms?T.MathUtils.clamp(Math.round(1500/ms),6,enough):8;
  }
  /** Draw one finished picture of this size on the canvas, and hand it to `take` before the canvas goes back to its own size. */
  still<R>(width:number,height:number,visitor:T.Object3D,take:()=>R):R{
    const live=this.finder,samples=this.stillSamples(width*height);
    this.finder=new Viewfinder(this.renderer);
    try{
      this.renderer.setPixelRatio(1);this.renderer.setSize(width,height,false);
      this.finder.size(width,height);
      // What a walk may finish a little later has to be in the picture now.
      while(this.roomLight.pending)this.probe(visitor);
      if(this.shadowsDue){this.renderer.shadowMap.needsUpdate=true;this.shadowsDue=false;}
      this.tend(true);
      for(let i=0;i<samples;i++)this.picture(1,visitor,{changed:!i});
      // Request the pixels in the same frame; WebGL need not preserve its backbuffer.
      return take();
    }finally{this.finder.dispose();this.finder=live;this.resize();}
  }
  dispose(){
    this.alive=false;
    this.model.dispose();this.reality?.dispose();this.roomLight.dispose();this.night.dispose();this.poolMirror.dispose();this.ripples?.dispose();
    this.sun.shadow.dispose();this.stage.dispose();this.finder.dispose();this.watch.dispose();this.environment.dispose();this.nightEnvironment.dispose();
    const materials=new Set<T.Material>(),textures=new Set<T.Texture>();
    this.scene.traverse(o=>{if(o instanceof T.Mesh)for(const m of Array.isArray(o.material)?o.material:[o.material])materials.add(m);});
    this.model.paints.collect(materials,textures);
    for(const v of Object.values(this.model.p))if(v instanceof T.Material)materials.add(v);
    for(const m of materials){for(const v of Object.values(m))if(v instanceof T.Texture)textures.add(v);m.dispose();}
    for(const t of textures)t.dispose();
    this.renderer.dispose();
  }
}
