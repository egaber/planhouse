import * as T from 'three';
import '../kit/leanLights';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import type { Assets } from '../kit/assets';
import { finishesOf } from '../kit/stage';
import { enough } from '../kit/viewfinder';
import { cabinetAt,type CabinetPart } from '../kit/cabinets';
import { rememberBreeze } from '../kit/breeze';
import type { Cinema,Projection } from '../kit/cinema';
import { Follow } from '../kit/follow';
import { Annotator,Picker,align,furnitureTags,metres,reading,roomSpan } from '../kit/measure';
import type { Person } from '../kit/person';
import { dimensions,png,type PhotoSet } from '../kit/photograph';
import { screensIn,type Screen } from '../kit/screens';
import { placeOf,sunAt,type Light } from '../kit/solar';
import type { Televisions } from '../kit/television';
import type { CarSpot,Design,House,PieceEdit,Pt } from '../house/model';
import { inside } from '../house/geometry';
import { eyeHeight,layoutOf,type Placed,type Pose } from '../house/nav';
import { roomAt } from '../house/rooms';
import { outdoor } from '../house/shell';
import type { Stop } from '../house/views';
import { Chairs } from './chairs';
import { doorsAhead,Handles } from './handles';
import { HouseModel } from './house';
import { perchFor,seatAt,seatNear,seatsOn,sittingEye,type Offer,type Seat } from './seats';
import { firstState,type Mode,type Quality,type State } from './state';
import { Studio } from './studio';

const keys=new Set(['KeyW','KeyS','KeyA','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','ShiftLeft','ShiftRight']);
/** A view from high up is straight down, unless it is taken from a place beside what it shows. */
const slanted=({pos,look}:Stop)=>Math.hypot(pos[0]-look[0],pos[1]-look[1])>.5;
/** Somebody has asked his device for less movement. */
const still=()=>window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const up=new T.Vector3(0,1,0),typing='input,select,textarea,[role="dialog"],[contenteditable="true"]';
/** Lets an editor take over the pointer in the picture. A handler returns true to keep the event. */
export interface Hands {
  down?(e:PointerEvent):boolean;move?(e:PointerEvent):boolean;up?(e:PointerEvent):void;
  marks?(m:Annotator):void;
}
/** Do two plans differ in nothing but the person who walks through the house? */
const sameHouse=(a:House,b:House)=>(Object.keys({...a,...b}) as (keyof House)[]).every(k=>k==='design'||a[k]===b[k])&&
  (Object.keys({...a.design,...b.design}) as (keyof Design)[]).every(k=>k==='personHeight'||k==='thirdPerson'||a.design[k]===b.design[k]);

export class Tour {
  readonly studio:Studio;
  readonly model:HouseModel;
  readonly picker:Picker;
  readonly orbit:OrbitControls;
  state:State={...firstState};
  ready:Promise<void>;
  private house:House;
  private marks:Annotator|null;
  /** The person who is seen from behind. He comes when somebody first wants to see him. */
  private person?:Person;
  private coming?:Promise<void>;
  private readonly nobody=new T.Group();
  /** He already stands where the visitor is. */
  private embodied=false;
  private chase=new Follow();
  private chasing=false;
  /** Where the camera swings to when he sits down with his back to a wall. */
  private swing?:number;
  private stirs=false;
  private shade={at:0,here:false,lit:false};
  /** Keeps the choice between his own eyes and the view from behind with the plan. */
  onView?:(behind:boolean)=>void;
  private pose:Pose={x:0,y:0,h:0,level:0};
  private eye=1.5;
  private pitch=0;
  private stop?:Stop;
  private walkZoom=100;
  private orbitDistance=1;
  private seats:Seat[]=[];
  private screens:Screen[]=[];
  /** What the seats and the televisions were last looked up for. */
  private placed:unknown[]=[];
  private seatedAt:Offer|null=null;
  /** What the televisions show. It is made when the first of them is turned on. */
  private film?:Promise<Televisions>;
  private tuning=false;
  private handles=new Handles();
  private chairs=new Chairs();
  /** The cushion that is put away while he lies on the bed. */
  private pillow?:T.Object3D;
  private waits=0;
  private events=new AbortController();
  private ro:ResizeObserver;
  private pressed=new Set<string>();
  private joy:Pt=[0,0];
  private pointers=new Map<number,Pt>();
  private pulse:[number,number,number]=[0,0,0];
  private disabled=true;
  private alive=true;
  private raf=0;
  private time=0;
  private dirty=true;
  private looking=false;
  private engaged=false;
  private overlayDirty=false;
  private lastMove=0;
  private lastChange=0;
  private worked=0;
  private announceTime=0;
  private refreshTimer?:number;
  private chore=0;
  private told?:State;
  private hands?:Hands;
  /** Whole walls while a window is edited from the outside. */
  private wholeWalls=false;
  private cinemaTime=0;
  private opened=new Set<CabinetPart>();
  private movingCabinet?:{part:CabinetPart;from:number;to:number;time:number};
  private tapes:{a:T.Vector3;b:T.Vector3}[]=[];
  private anchor:T.Vector3|null=null;
  private aim:{point:T.Vector3;corner:boolean;aligned:boolean}|null=null;
  private cursor:Pt|null=null;
  private presses=new Map<number,{x:number;y:number;moved:boolean}>();
  private readout='';
  private publishedAt=0;
  private publishTimer=0;

  constructor(readonly canvas:HTMLCanvasElement,assets:Assets,house:House,private notify:(s:State)=>void,private message:(s:string)=>void,overlay?:HTMLElement,private follow?:(s:State)=>void,first:Partial<State>={}){
    this.house=house;
    Object.assign(this.state,first,{level:house.ground,personHeight:house.design.personHeight??160,thirdPerson:!!house.design.thirdPerson});
    this.marks=overlay?new Annotator(overlay):null;
    this.model=new HouseModel(assets);
    this.studio=new Studio(canvas,assets,this.model,this.state);
    this.model.update(house,part=>this.studio.announce(finishesOf(part)));
    this.picker=new Picker(this.studio.scene);
    this.studio.fit();
    this.readLight();
    this.orbit=new OrbitControls(this.camera,canvas);
    Object.assign(this.orbit,{enabled:false,enableDamping:false,minDistance:2.4,maxDistance:150,minPolarAngle:.055,maxPolarAngle:Math.PI*.482});
    this.orbit.addEventListener('change',()=>{
      if(this.state.mode!=='walk'){
        const zoom=100*this.orbitDistance/this.orbit.getDistance();
        if(Math.abs(zoom-this.state.zoom)>.001){this.state.zoom=zoom;this.emit();}
      }
      this.drawMotion();
    });
    if(this.state.quality==='insane'&&this.studio.renderer.extensions.has('EXT_color_buffer_float'))this.studio.setReality(true);
    else if(this.state.quality==='insane')this.state.quality='standard';
    this.ro=new ResizeObserver(()=>this.resize());this.ro.observe(canvas);
    this.bind();
    this.studio.applyLight();
    this.enter(this.home());
    if(this.state.thirdPerson)this.invite();
    this.ready=this.prepare();
  }
  private get camera(){return this.studio.camera;}
  private get walk(){return this.model.walk;}
  private get tvs(){return this.studio.tvs;}
  /** The person, while he is seen from behind. Measuring, looking into cupboards and editing need his own eyes. */
  private get figure(){const s=this.state;return s.mode==='walk'&&s.thirdPerson&&!s.measuring&&!s.cabinet&&!this.hands?this.person:undefined;}
  private get visitor(){return this.person?.group??this.nobody;}
  private get seatHeight(){
    const cm=this.state.personHeight,perch=this.seatedAt?.perch;
    if(!perch)return eyeHeight(cm);
    return (this.state.lying&&perch.bunk?perch.bunk.top+.24:sittingEye(perch.top,cm))-perch.floor;
  }
  private levelZ(i=this.state.level){return this.model.levels[i]?.plan.z??0;}
  get stops(){return this.model.stops;}
  /** Where a visit begins: the living room of the ground floor. */
  private home():Stop|undefined{
    const {stops,house}=this.model;
    return stops[house.ground]?.[0]??stops.flat()[0];
  }
  private async prepare(){
    await this.studio.prepare();
    // The person belongs into the first picture, unless he is long in coming.
    if(this.coming)await Promise.race([this.coming,new Promise(done=>window.setTimeout(done,2500))]);
    if(!this.alive)return;
    this.studio.capture(this.pose);
    while(this.studio.roomLight.pending)this.studio.probe(this.visitor);
    this.resize();
    // A background tab may not receive its first animation frame until it is focused.
    cancelAnimationFrame(this.raf);this.tick(performance.now());
    this.readyRest();
  }
  /** Get the other floors ready while the visitor stands still, or he would wait at their doors. */
  private readyRest(){
    window.clearTimeout(this.chore);
    let queue:T.Object3D[]|undefined;
    const next=()=>{
      this.chore=0;
      if(!this.alive)return;
      const busy=this.studio.preparing||this.engaged||document.hidden;
      if(!busy&&!this.studio.stage.warm(6)){
        queue??=this.studio.stage.hidden;
        if(!queue.length)return;
        // One finish at a time, or somebody who sets off just now would notice. A failure shows up again, with its message, when it is first drawn.
        const one=queue.splice(0,1);
        void Promise.all([this.studio.compile(one),this.studio.load(one)]).catch(()=>{});
      }
      this.chore=window.setTimeout(next,busy?600:90);
    };
    this.chore=window.setTimeout(next,1200);
  }

  // ---- The document ------------------------------------------------------------------------

  /** Show a changed house. The visitor stays where he is, if there is still room for him. */
  show(house:House){
    const before=this.house,{design:d}=house,s=this.state;
    this.house=house;
    if(sameHouse(before,house)){
      this.model.house=house;
      const behind=this.become(d);
      if(!this.seatedAt&&!this.walk.step(this.pose,this.pose.x,this.pose.y))this.stepAside();
      if(behind)this.perspective();
      this.emit();this.drawSoon();
      return;
    }
    const sunMoved=JSON.stringify([d.light,d.sun,house.site.bearing,house.site.latitude,house.site.longitude])!==JSON.stringify([before.design.light,before.design.sun,before.site.bearing,before.site.latitude,before.site.longitude]);
    const spot=this.stopOf(s.stop),wandered=!spot||spot.kind!=='above'&&Math.hypot(this.pose.x-spot.pos[0],this.pose.y-spot.pos[1])>.9;
    const grounded=Math.abs(this.pose.h-this.levelZ(this.pose.level))<.02,{built,moved,site}=this.model.update(house);
    const behind=this.become(d);
    if(built){
      this.resetCabinets();
      this.picker.invalidate();
      if(site||before.floors.length!==house.floors.length)this.studio.fit();else this.studio.night.lay(this.model.site.lights,this.model.site.plot,this.model.nightSources());
      for(const m of this.model.levels)m.furniture.userData.indoors=m.flights.userData.indoors=m.lowFlights.userData.indoors=true;
    }
    // He stays on his floor when one below it comes or goes and the others change their numbers.
    const now=(i:number)=>{const at=house.floors.findIndex(f=>f.id===before.floors[i]?.id);return at<0?Math.max(0,Math.min(i,house.floors.length-1)):at;};
    s.level=now(s.level);this.pose={...this.pose,level:now(this.pose.level)};
    if(this.stop)this.stop={...this.stop,level:now(this.stop.level)};
    if(built||moved){
      this.handles.release(this.walk);
      // He stays on his seat, wherever it stands now.
      if(this.seatedAt)this.places();
      if(!this.seatedAt){
        // Rise and fall with the floor or the step under his feet.
        const {x,y,level}=this.pose,on=this.walk.step(grounded?{x,y,level,h:this.levelZ(level)}:this.pose,x,y);
        if(!on)this.stepAside();
        else if(on.h!==this.pose.h){this.pose={...on,level};this.eye=on.h+this.seatHeight;}
      }
    }
    if(!this.stopOf(s.stop)&&s.stop!=='free'){s.stop='free';s.spot='Free walk';}
    // A new garden has the same viewpoints in other places.
    const there=site&&!wandered?this.stopOf(s.stop):undefined;
    if(there&&(there.kind==='outside'&&s.mode==='walk'||there.kind==='above'&&s.mode==='house'))this.enter(there);
    if(sunMoved)this.readLight();
    this.studio.roomLight.invalidate();
    // Colours alone need no new sky, but every change may show in the glass.
    if(built||moved)this.studio.reality?.invalidate();
    if(sunMoved)this.studio.applyLight();
    this.visibility();
    if(behind)this.perspective();
    this.emit();this.drawSoon();
    if(built)this.readyRest();
  }
  /** The person of the plan: how tall he is, and whether one looks through his eyes. True if that is another view than before. */
  private become({personHeight=160,thirdPerson}:Design){
    const s=this.state,turned=s.thirdPerson!==!!thirdPerson;
    s.personHeight=personHeight;s.thirdPerson=!!thirdPerson;this.walk.stature=personHeight/100;
    return turned;
  }
  /** Follow a piece of furniture or a stool while it is dragged, before the change becomes part of the document. */
  preview(edits:Readonly<Record<string,PieceEdit>>|undefined,stools?:House['design']['stools']){
    this.model.levels[this.state.level]?.arrange(edits??layoutOf(this.house),stools);
    this.picker.invalidate();
    this.studio.renderer.shadowMap.needsUpdate=true;
    this.drawSoon();
  }
  /** Follow a car while it is dragged, before the change becomes part of the document. */
  park(cars:readonly CarSpot[]=this.house.site.cars){
    this.model.site.park(cars);
    this.picker.invalidate();this.studio.renderer.shadowMap.needsUpdate=true;this.drawSoon();
  }
  /** Where the photographs along the boundary come from. */
  showPhotos(from:(id:string)=>Promise<Blob>){
    this.model.onArrival=()=>{if(this.alive){this.visibility();this.drawSoon();}};
    this.model.showPhotos(from);
  }
  private stepAside(){
    const {level,x,y}=this.pose,free=this.walk.near(level,x,y,5)??this.model.stops[level]?.[0]?.pos;
    if(!free)return;
    this.pose={x:free[0],y:free[1],h:this.levelZ(level),level};
    this.eye=this.pose.h+this.seatHeight;
    // From above one still sees the same place.
    if(this.state.mode==='house'&&this.stop?.kind==='above')return;
    this.state.stop='free';this.state.spot='Free walk';
    if(this.state.mode==='walk')this.walkCam();
  }
  private readLight(){
    const {design:d,site}=this.house,sun=d.sun&&sunAt({...d.sun,bearing:site.bearing},placeOf(site));
    this.state.solar=sun??null;
    this.state.light=sun?sun.sky:d.light??'day';
  }
  /** Try a light without storing it: while the slider of the sun moves. */
  light(choice:Light|{date:string;minute:number}){
    const previous=this.state.light,sun=typeof choice==='string'?null:sunAt({...choice,bearing:this.house.site.bearing},placeOf(this.house.site));
    if(typeof choice!=='string'&&!sun)return;
    this.state.solar=sun;this.state.light=sun?sun.sky:choice as Light;
    this.studio.roomLight.invalidate();
    // Smaller frames keep up with the slider.
    if(sun&&previous===this.state.light){this.studio.placeSun();this.deferRefresh();this.drawMotion();}
    else{this.studio.applyLight();this.visibility();this.drawSoon();}
    this.emit();
  }

  // ---- Views -------------------------------------------------------------------------------

  /** A stop of the house, or the one that a tool has made for this visit. */
  private stopOf(id:string){return this.model.stops.flat().find(s=>s.id===id)??(this.stop?.id===id?this.stop:undefined);}
  private enter(stop?:Stop){
    this.depart();
    if(!stop){
      const level=this.state.level,at=this.walk.near(level,this.model.site.house.x+1,this.model.site.house.y+1,12)??[0,0];
      this.pose={x:at[0],y:at[1],h:this.levelZ(level),level};this.eye=this.pose.h+this.seatHeight;
      this.state.stop='free';this.state.spot='Free walk';
      this.applyView();
      return;
    }
    const free=stop.h!==undefined||this.walk.standing(stop.level,...stop.pos)?stop.pos:this.walk.near(stop.level,...stop.pos,3)??stop.pos;
    this.pose={x:free[0],y:free[1],h:this.levelZ(stop.level)+(stop.h??0),level:stop.level};
    Object.assign(this.state,{level:stop.level,stop:stop.id,spot:stop.name,yaw:Math.atan2(free[0]-stop.look[0],stop.look[1]-free[1])});
    this.pitch=stop.pitch;this.eye=this.pose.h+this.seatHeight;this.stop=stop;
    this.clearInput();this.studio.finder.cut();
    if(stop.kind==='above')this.state.mode='house';
    else if(this.state.mode==='house')this.state.mode='walk';
    // A view that a tool has made shows something, not the person.
    if(this.state.thirdPerson&&this.model.stops[stop.level]?.includes(stop))this.makeRoom();
    this.applyView();
  }
  /** He goes somewhere else at once. Nobody sits any more, and doors work by themselves again. */
  private depart(){
    this.seatedAt=null;Object.assign(this.state,{seated:false,lying:false});this.makeBed();
    this.embodied=false;this.swing=undefined;this.handles.release(this.walk);
  }
  visit(id:string,mode:Mode='walk'){
    const stop=this.stopOf(id);
    if(!stop){this.message('This viewpoint is no longer in the house. Choose another room.');return;}
    this.look(stop,mode);
  }
  /** Go to a viewpoint that is not on the list, such as the one a tool has worked out for a door. */
  look(stop:Stop,mode:Mode='walk'){
    this.state.mode=stop.kind==='above'?'house':mode;
    this.enter(stop);
  }
  level(i:number){
    if(!this.model.levels[i])return;
    if(this.state.mode==='house')this.state.mode='cutaway';
    const {mode}=this.state;
    this.state.level=i;
    this.enter(this.model.stops[i]?.[0]);
    if(this.state.mode!==mode){this.state.mode=mode;this.applyView();}
  }
  mode(m:Mode){
    this.stand();this.depart();this.clearInput();
    if(document.pointerLockElement===this.canvas)document.exitPointerLock();
    // Pressed again over a view straight down, it shows the whole house.
    if(m==='house'&&this.state.mode===m&&this.stopOf(this.state.stop)?.kind==='above')Object.assign(this.state,{stop:'free',spot:'Outside'});
    this.state.mode=m;this.stop=this.stopOf(this.state.stop);this.studio.finder.cut();this.applyView();
  }
  /** Stand at a point of the plan. False if there is no room. */
  place(level:number,x:number,y:number){
    const z=this.levelZ(level),at={x,y,h:z,level},free=this.walk.standing(level,x,y)&&this.walk.step(at,x,y);
    if(!free||Math.abs(free.h-z)>.02)return false;
    this.depart();
    this.pose=at;Object.assign(this.state,{level,mode:'walk',stop:'free',spot:roomAt(this.house.floors[level],x,y)?.name??'Outside'});
    this.eye=z+this.seatHeight;this.pitch=-.045;this.stop=undefined;this.clearInput();this.studio.finder.cut();this.applyView();
    return true;
  }
  private project(){
    const {camera,state:s,stop}=this;
    if(s.mode==='walk'){
      // Frame wide rooms on portrait screens too.
      const fov=stop&&s.stop===stop.id?stop.fov:0,half=T.MathUtils.degToRad(fov)/2;
      const vertical=2*T.MathUtils.radToDeg(Math.atan(Math.tan(half)/camera.aspect));
      camera.fov=T.MathUtils.clamp(vertical,57,96);
      const least=100*Math.tan(T.MathUtils.degToRad(camera.fov/2))/Math.tan(T.MathUtils.degToRad(62));
      s.minZoom=Math.max(50,Math.ceil(least));s.maxZoom=200;s.zoom=Math.max(s.minZoom,this.walkZoom);
      // From behind, zooming brings the camera closer instead of narrowing its view.
      camera.zoom=this.figure?1:s.zoom/100;
    }else{camera.fov=42;camera.zoom=1;}
    camera.updateProjectionMatrix();
  }
  private setZoom(value:number){
    const s=this.state,zoom=T.MathUtils.clamp(value,s.minZoom,s.maxZoom);
    if(s.mode==='walk'){this.walkZoom=zoom;this.project();this.drawMotion();this.emit();}
    else{
      const {target}=this.orbit;
      this.camera.position.sub(target).setLength(this.orbitDistance*100/zoom).add(target);
      this.orbit.update();
    }
  }
  zoom(step:-1|0|1){
    if(this.disabled)return;
    const z=this.state.zoom;
    this.setZoom(!step?100:this.state.mode==='walk'?Math.round(z)+10*step:z*1.15**step);
  }
  /** Look at a point from a distance, in the views from above. */
  aimAt(target:T.Vector3,offset:T.Vector3){
    this.orbit.target.copy(target);this.camera.position.copy(target).add(offset);
    this.orbitDistance=offset.length();
    Object.assign(this.state,{zoom:100,minZoom:100*this.orbitDistance/this.orbit.maxDistance,maxZoom:100*this.orbitDistance/this.orbit.minDistance});
    this.camera.lookAt(target);this.orbit.update();this.emit();this.drawSoon();
  }
  private applyView(){
    this.visibility();
    const {mode:m,level}=this.state,{site}=this.model,{house:h,plot}=site,aspect=Math.max(.4,this.camera.aspect);
    this.orbit.enabled=m!=='walk'&&!this.disabled;
    this.project();
    if(m==='walk')this.walkCam();
    else{
      const z=this.levelZ(level),top=this.model.levels.at(-1),high=top?top.plan.z+top.plan.floor.rise:3,above=this.stop?.kind==='above'&&this.state.stop===this.stop.id;
      const w=h.X-h.x,d=h.Y-h.y,wide=Math.max(w/aspect,d*.9);
      if(m==='house'&&above){
        const {pos,look:[x,y],high=Math.max(14,(plot.Y-h.Y)*1.7)}=this.stop!,aside=slanted(this.stop!);
        this.aimAt(new T.Vector3(x,aside?1.4:0,-y),new T.Vector3(aside?pos[0]-x:0,high,aside?y-pos[1]:1.2).multiplyScalar(Math.max(1,1.17/aspect)));
        return;
      }
      if(m==='house'){
        const size=Math.max(w,d,high*1.5)*Math.max(1,1.04/aspect);
        this.aimAt(new T.Vector3((h.x+h.X)/2,high*.42,-(h.y+h.Y)/2),new T.Vector3(.50,.42,-.76).multiplyScalar(size*2.35));
      }else this.aimAt(new T.Vector3((h.x+h.X)/2,z+.4,-(h.y+h.Y)/2),new T.Vector3(.42,.72,.56).multiplyScalar(Math.max(8,wide*1.72)));
    }
    this.emit();this.drawSoon();
  }
  private walkCam(dt=0){
    const {state:s,figure,pose,camera}=this;
    if(this.chasing!==!!figure){this.chasing=!!figure;this.project();}
    if(figure)this.embody(figure);else this.embodied=false;
    const shown=!!figure&&this.chase.place(camera,this.picker,figure.focus,s.yaw,this.pitch,s.personHeight,s.zoom,dt);
    if(!shown){
      // Lying down, his eyes are on the pillow and not above his hips.
      const bunk=s.lying?this.seatedAt?.perch.bunk:undefined,up=bunk?.47*s.personHeight/100:0,turn=bunk?.yaw??0;
      camera.position.set(pose.x+Math.sin(turn)*up,this.eye,-pose.y+Math.cos(turn)*up);camera.rotation.set(this.pitch,s.yaw,0,'YXZ');
    }
    this.visitor.visible=shown;
  }

  // ---- The person --------------------------------------------------------------------------

  /** Tell the visitor to wait if something that he has asked for takes more than a moment. */
  private async meanwhile<R>(work:Promise<R>):Promise<R>{
    let told=false;
    const timer=window.setTimeout(()=>{told=true;this.waits++;this.state.preparing=true;this.emit();},300);
    try{return await work;}
    finally{
      window.clearTimeout(timer);
      if(told&&!--this.waits&&this.alive){this.state.preparing=false;this.emit();}
    }
  }
  /** Bring the person in, the first time somebody wants to see him. */
  private invite(asked=false){
    this.coming??=this.meanwhile((async()=>{
      const {invitePerson}=await import('../kit/personFiles'),person=await invitePerson(this.model.p);
      if(!this.alive){person.dispose();return;}
      this.studio.addLive(person.group);
      await this.studio.compile([person.group]);
      this.person=person;
      if(this.alive&&this.state.thirdPerson)this.perspective(asked);
    })()).catch(e=>{
      this.coming=undefined;
      if(!this.alive)return;
      console.error('The person could not be loaded:',e);
      this.message('The person could not be loaded. Check your connection and try again.');
    });
  }
  /** See the person from behind, or see through his eyes. */
  changeView(){
    const s=this.state;
    if(this.disabled||s.mode!=='walk')return;
    // He could not come before. Ask him again.
    if(s.thirdPerson&&!this.person&&!this.coming){this.invite(true);return;}
    s.thirdPerson=!s.thirdPerson;
    this.perspective(true);this.emit();
    this.onView?.(s.thirdPerson);
  }
  /** The view has just changed between his eyes and the one from behind. `asked`: by the visitor, who waits to see it. */
  private perspective(asked=false){
    const s=this.state,at=this.seatedAt;
    this.embodied=false;this.swing=undefined;
    if(s.thirdPerson&&!this.person){this.invite(asked);return;}
    if(s.mode!=='walk')return;
    if(at){
      const yaw=s.lying?at.perch.bunk!.yaw:at.perch.yaw;
      if(s.thirdPerson)s.yaw=this.behind(yaw,at);
      else{s.yaw=yaw;this.pitch=s.lying?.10:-.04;}
    }else if(s.thirdPerson)this.makeRoom();
    this.walkCam();this.drawSoon();
    if(asked&&s.thirdPerson&&this.figure&&!this.visitor.visible)this.message('It is too narrow here to see him from behind. Walk on, and he comes into view.');
  }
  /** Most viewpoints are in a corner. Somebody who is to be seen from behind steps forward, until there is room for the camera. */
  private makeRoom(){
    const {pose:p,state:s}=this,cm=s.personHeight,tilt=T.MathUtils.clamp(this.pitch,-1.25,.62),step=.2,rooms=this.house.floors[p.level]?.rooms??[],here=roomAt({rooms},p.x,p.y);
    if(s.mode!=='walk'||Math.abs(p.h-this.levelZ(p.level))>.02)return;
    const room=(q:Pose)=>this.chase.room(this.camera,this.picker,new T.Vector3(q.x,q.h+.95*cm/100,-q.y),s.yaw,tilt,cm);
    let at=p,most=room(p);
    for(let d=step;d<2.5&&most<1.2*cm/100;d+=step){
      const q=this.walk.move(at,-Math.sin(s.yaw)*step,Math.cos(s.yaw)*step),clear=room(q);
      if(q.h!==p.h||Math.hypot(q.x-at.x,q.y-at.y)<.04||roomAt({rooms},q.x,q.y)!==here)break;
      at=q;
      if(clear>most+.04){most=clear;this.pose=q;}
    }
  }
  /** Put him where the visitor is, unless he is already there or on his way. */
  private embody(person:Person){
    if(this.embodied)return;
    const {pose,state:s,seatedAt:at}=this;
    this.embodied=true;this.chase.cut();
    person.appear(pose.x,pose.y,pose.h,s.yaw,s.personHeight);
    if(at){person.sit(at.perch);person.settle();if(s.lying){person.recline();person.settle();}}
    person.advance(0,0,undefined,this.walk.footing,pose.h);
  }
  /** Where the camera looks at somebody who sits or lies: from behind if there is room for it, otherwise from the side or the front. */
  private behind(yaw:number,{perch}:Offer){
    const {lying,personHeight:cm}=this.state,at=lying&&perch.bunk?perch.bunk:perch;
    const head=new T.Vector3(at.hip[0],at.top+(lying?.74:.72*cm/160),-at.hip[1]);
    this.pitch=lying?-.62:-.22;
    return this.chase.roomiest(this.camera,this.picker,head,[0,.45,-.45,2.45,-2.45,1.5,-1.5,Math.PI].map(a=>yaw+a),this.pitch,cm);
  }
  /** His shadow is drawn again while he moves in the sun, and once more when he has left it. */
  private castShade(now:number,moved:boolean){
    const {shade}=this,here=this.visitor.visible,{lit}=shade;
    if(here!==shade.here||here&&moved&&now-shade.at>110){shade.at=now;shade.lit=here&&this.sunlit();}
    if(here!==shade.here&&(lit||shade.lit)||shade.lit!==lit||moved&&shade.lit)this.studio.shadowsDue=true;
    shade.here=here;
  }
  private sunlit(){
    if(!this.person)return false;
    const {crown,group}=this.person,sun=this.studio.sunward,at=new T.Vector3();
    return [.05,.45,.8].some(t=>{
      at.copy(crown).lerp(group.position,t);
      // Window panes let the sun through.
      for(let n=0;n<4;n++){
        const hit=this.picker.cast(at,sun,this.camera,.12,60);
        if(!hit)return true;
        if(!((hit.object as T.Mesh).material as T.Material).transparent)return false;
        at.copy(hit.point).addScaledVector(sun,.02);
      }
      return false;
    });
  }
  /** Something in view lives: a person who has not come to rest, or a television. */
  private acting(now:number){
    if(this.disabled||document.hidden)return false;
    return this.stirs&&this.visitor.visible||!!this.tvs?.watched(now);
  }

  // ---- What is drawn -----------------------------------------------------------------------

  private visibility(){
    const {state:s,model}=this,{mode:m,level}=s,{site,levels,house}=model,ground=house.ground;
    this.studio.stage.invalidate();
    if(m!=='walk')this.visitor.visible=false;
    if(s.cabinet&&(m==='house'||s.cabinet.level!==level))this.resetCabinets(m!=='house');
    this.updateDoors();
    this.studio.background();
    levels.forEach((l,i)=>{
      const cut=m==='cutaway';
      l.group.visible=!cut||i===level||i===level-1;
      const below=cut&&i===level-1;
      // Of the floor below a section only its stairs are seen, rising into view.
      for(const part of l.group.children)part.visible=!below;
      l.flights.visible=!cut||below;l.lowFlights.visible=cut&&i===level;
      l.ceiling.visible=!cut;l.cut.visible=cut&&!below&&!this.wholeWalls;l.full.visible=!below&&(!cut||this.wholeWalls);
      l.furniture.visible=m==='house'?i>=ground:cut?i===level:i===level||Math.abs(this.pose.h-l.plan.z)<2.06||this.openTo(i,level);
    });
    this.slice();
    if(model.roofGroup)model.roofGroup.visible=m!=='cutaway';
    const here=m!=='cutaway'||level===ground;
    site.group.visible=here;site.plants.visible=m!=='cutaway';site.water.visible=here;
    site.street.visible=m==='walk';site.studio.visible=m==='house';
    site.photos.visible=m==='walk'||m==='house'&&this.stop?.kind!=='above';
    if(model.pergola){model.pergola.group.visible=here;model.pergola.open(m==='cutaway'||m==='house'&&this.stop?.kind==='above'&&!slanted(this.stop));}
    if(this.studio.scene.fog instanceof T.FogExp2)this.studio.scene.fog.density=m==='house'?.0022:.0065;
    this.picker.invalidate();
    this.studio.renderer.shadowMap.needsUpdate=true;
    this.refreshLighting();
  }
  /** Tall furniture is cut like the walls, unless somebody wants to open it. */
  private slice(){
    const {mode,level,cabinet}=this.state,on=mode==='cutaway'&&!this.wholeWalls&&!cabinet;
    this.model.levels.forEach((l,i)=>l.section(on&&i===level));
    this.tvs?.show();
  }
  /** Floors that see each other through an opening in the slab. */
  private openTo(i:number,level:number){
    const upper=this.house.floors[Math.max(i,level)];
    return this.state.mode==='walk'&&Math.abs(i-level)===1&&!!upper?.rooms.some(r=>r.use==='void');
  }
  private refreshLighting(){
    window.clearTimeout(this.refreshTimer);this.refreshTimer=undefined;
    this.studio.refresh(this.pose,this.seatHeight);
  }
  private deferRefresh(){
    // Show shadows at once, but capture reflections only after the slider settles.
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer=window.setTimeout(()=>{this.refreshLighting();this.drawSoon();},160);
  }
  private resize(){
    if(!this.studio.resize())return;
    this.project();this.drawMotion();
  }
  private updateDoors(){
    const moved=this.model.openDoors(this.state.mode==='walk',this.pose.level,this.pose.x,this.pose.y,this.handles.grips);
    if(moved.length){this.studio.stage.moved(...moved);this.studio.shadowsDue=true;}
    return moved.length>0;
  }

  // ---- Input -------------------------------------------------------------------------------

  private ignore(e:KeyboardEvent){return this.disabled||e.altKey||e.ctrlKey||e.metaKey||e.target instanceof HTMLElement&&!!e.target.closest(typing);}
  private bind(){
    const o={signal:this.events.signal},c=this.canvas,s=()=>this.state;
    c.addEventListener('pointerdown',e=>{
      if(this.hands?.down&&!this.disabled&&e.button===0&&this.hands.down(e)){
        e.stopImmediatePropagation();e.preventDefault();c.setPointerCapture(e.pointerId);this.orbit.enabled=false;
      }
    },{...o,capture:true});
    document.addEventListener('pointermove',e=>{if(this.hands?.move?.(e))e.stopImmediatePropagation();},{...o,capture:true});
    const drop=(e:PointerEvent)=>{if(this.hands?.up){this.hands.up(e);this.orbit.enabled=!this.disabled&&s().mode!=='walk';}};
    c.addEventListener('pointerup',drop,o);c.addEventListener('pointercancel',drop,o);
    this.bindMeasure(o);
    c.addEventListener('wheel',e=>{
      if(this.disabled||s().mode!=='walk'||e.ctrlKey||e.metaKey||e.altKey||!e.deltaY)return;
      e.preventDefault();
      const pixels=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?c.clientHeight:1);
      this.setZoom(s().zoom-T.MathUtils.clamp(pixels/10,-20,20));
    },{...o,passive:false});
    c.addEventListener('pointerdown',e=>{
      if(this.disabled||s().mode!=='walk'||document.pointerLockElement===c||e.button!==0||this.pointers.size>=2)return;
      c.focus({preventScroll:true});this.pointers.set(e.pointerId,[e.clientX,e.clientY]);c.setPointerCapture(e.pointerId);
    },o);
    const release=(e:PointerEvent)=>{this.pointers.delete(e.pointerId);};
    c.addEventListener('pointerup',release,o);c.addEventListener('pointercancel',release,o);c.addEventListener('lostpointercapture',release,o);
    document.addEventListener('pointermove',e=>{
      if(this.disabled||s().mode!=='walk')return;
      let dx=e.movementX,dy=e.movementY;
      if(document.pointerLockElement!==c){
        const last=this.pointers.get(e.pointerId);if(!last)return;
        this.pointers.set(e.pointerId,[e.clientX,e.clientY]);
        for(const [id,[x,y]] of this.pointers)if(id!==e.pointerId){
          const span=Math.max(8,Math.hypot(e.clientX-x,e.clientY-y));
          this.setZoom(s().zoom*span/Math.max(8,Math.hypot(last[0]-x,last[1]-y)));
          return;
        }
        dx=e.clientX-last[0];dy=e.clientY-last[1];
      }
      const [low,high]=this.figure?[-1.25,.62]:[-1.55,1.55];
      this.swing=undefined;
      s().yaw-=dx*.0034;this.pitch=T.MathUtils.clamp(this.pitch-dy*.0034,low,high);this.drawMotion();
    },o);
    document.addEventListener('pointerlockchange',()=>{s().locked=document.pointerLockElement===c;this.clearInput();this.emit();},o);
    document.addEventListener('pointerlockerror',()=>this.message('Free look is not available here. Drag the picture to look around.'),o);
    window.addEventListener('keydown',e=>{
      if(this.ignore(e))return;
      if(e.key==='-'||e.key==='+'||e.key==='='||e.key==='0'){
        e.preventDefault();this.zoom(e.key==='0'?0:e.key==='-'?-1:1);return;
      }
      if(s().mode!=='walk')return;
      const deed=e.repeat||this.hands?undefined:this.deedOf(e.code);
      if(deed){e.preventDefault();deed();return;}
      if(!keys.has(e.code)||e.target instanceof HTMLElement&&e.target.closest('button')&&e.code.startsWith('Arrow'))return;
      e.preventDefault();this.pressed.add(e.code);this.drawMotion();
    },o);
    window.addEventListener('keyup',e=>this.pressed.delete(e.code),o);
    window.addEventListener('blur',()=>this.clearInput(),o);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clearInput();else this.drawSoon();},o);
    c.addEventListener('webglcontextlost',e=>{e.preventDefault();this.pause(true);this.message('The graphics card stopped drawing. Reload the page to see the house in 3D again; your plan is safe.');},o);
  }
  /** What a key does here, apart from walking. */
  private deedOf(code:string):(()=>void)|undefined{
    const s=this.state;
    switch(code){
      case 'KeyV':return ()=>this.changeView();
      case 'KeyT':return ()=>this.switchTv();
      case 'KeyL':return s.canLie?()=>this.lieDown():undefined;
      case 'KeyE':return s.seated||s.canSit?()=>this.sitOrStand():s.door?()=>this.turnDoor():undefined;
    }
  }
  private clearInput(){this.pressed.clear();this.joy=[0,0];this.pulse=[0,0,0];this.pointers.clear();}
  pause(value:boolean){
    if(value){this.advanceCinema(Infinity);this.advanceCabinet(1);if(this.refreshTimer!==undefined)this.refreshLighting();}
    this.disabled=value;this.clearInput();this.orbit.enabled=!value&&this.state.mode!=='walk';this.presses.clear();this.markSoon();
    if(value&&document.pointerLockElement===this.canvas)document.exitPointerLock();
  }
  joystick(side:number,forward:number){if(!this.disabled){this.joy=[side,forward];this.drawMotion();}}
  async immerse(){
    if(this.state.mode!=='walk'||this.disabled)return;
    if(document.pointerLockElement===this.canvas){document.exitPointerLock();return;}
    this.canvas.focus();
    try{await this.canvas.requestPointerLock();}
    catch{this.message('Free look is not available here. Drag the picture to look around.');}
  }
  /** Remember where the visitor is and what he looks at. The answer brings him back, or beside whatever stands there by then. */
  bookmark(){
    const {seatedAt,pitch,stop,walkZoom,orbitDistance}=this,{mode,level,yaw,stop:id,spot,zoom,minZoom,maxZoom}=this.state;
    const [x,y]=seatedAt?.perch.path[0]??[this.pose.x,this.pose.y],pose={...this.pose,x,y},target=this.orbit.target.clone(),offset=this.camera.position.clone().sub(target);
    return ()=>{
      if(!this.model.levels[level])return;
      this.depart();this.clearInput();this.studio.finder.cut();
      this.pose=pose;this.pitch=pitch;this.stop=stop;this.walkZoom=walkZoom;this.eye=pose.h+this.seatHeight;
      Object.assign(this.state,{mode,level,yaw,stop:id,spot});
      if(!this.walk.clearAt(pose.x,pose.y,pose.h)||!this.walk.standing(pose.level,pose.x,pose.y)&&Math.abs(pose.h-this.levelZ(pose.level))<.02)this.stepAside();
      this.applyView();
      if(mode==='walk')return;
      this.aimAt(target,offset);
      this.orbitDistance=orbitDistance;Object.assign(this.state,{zoom,minZoom,maxZoom});this.emit();
    };
  }
  /** Give the pointer in the picture to an editor. Returns a function that takes it back. */
  take(hands:Hands){
    this.hands=hands;this.markSoon();
    if(this.state.thirdPerson)this.drawSoon();
    return ()=>{
      if(this.hands!==hands)return;
      this.hands=undefined;this.canvas.style.cursor='';
      if(this.wholeWalls){this.wholeWalls=false;this.visibility();}
      this.preview(undefined);this.markSoon();
    };
  }
  showWalls(whole:boolean){if(this.wholeWalls!==whole){this.wholeWalls=whole;this.visibility();this.drawSoon();}}
  redrawMarks(){this.markSoon();}
  /** The point of the plan under the pointer, on a level plane above a floor. */
  floorAt(clientX:number,clientY:number,height=0,level=this.state.level):Pt|null{
    const r=this.canvas.getBoundingClientRect();
    if(!r.width||!r.height)return null;
    this.camera.updateMatrixWorld();
    const origin=new T.Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    const dir=new T.Vector3((clientX-r.left)/r.width*2-1,1-(clientY-r.top)/r.height*2,.5).unproject(this.camera).sub(origin).normalize();
    const z=this.levelZ(level)+height;
    if(Math.abs(dir.y)<1e-5||(z-origin.y)/dir.y<=0)return null;
    const p=origin.addScaledVector(dir,(z-origin.y)/dir.y);
    return [p.x,-p.z];
  }
  pick(at:Pt){
    const w=this.canvas.clientWidth,h=this.canvas.clientHeight;
    if(!w||!h)return null;
    this.camera.updateMatrixWorld();
    const origin=new T.Vector3().setFromMatrixPosition(this.camera.matrixWorld);
    const dir=new T.Vector3(at[0]/w*2-1,1-at[1]/h*2,.5).unproject(this.camera).sub(origin).normalize();
    return this.picker.cast(origin,dir,this.camera,this.camera.near,400);
  }
  /** The piece of furniture under the pointer, by its id. */
  pieceAt(e:{clientX:number;clientY:number}):string|undefined{
    const r=this.canvas.getBoundingClientRect();
    let o:T.Object3D|null=this.pick([e.clientX-r.left,e.clientY-r.top])?.object??null;
    for(;o;o=o.parent)if(typeof o.userData.piece==='string')return o.userData.piece;
  }

  // ---- Cabinets, seats, cinema -------------------------------------------------------------

  private resetCabinets(on=!!this.state.cabinet){
    if(!on&&!this.state.cabinet)return;
    this.movingCabinet?.part.set(0);this.movingCabinet=undefined;
    for(const part of this.opened)part.set(0);
    this.opened.clear();
    this.state.cabinet=on?{level:this.state.level,label:'Tap a drawer or a cupboard door',blocked:false,opened:0}:null;
    this.slice();this.studio.stage.invalidate();this.picker.invalidate();
    this.studio.renderer.shadowMap.needsUpdate=true;this.studio.reality?.invalidate();
  }
  inspectCabinets(on:boolean){
    if(!on&&!this.state.cabinet)return;
    if(on&&this.state.mode==='house'){this.message('Use Walk or Cutaway to open cabinets.');return;}
    if(on){this.measure(false);if(!this.state.cabinet)this.picker.warm();}
    this.resetCabinets(on);this.emit();this.drawSoon();
  }
  private toggleCabinet(at:Pt){
    const part=cabinetAt(this.pick(at)?.object??null);
    if(!part){this.message('Tap a drawer front or a cupboard door. Drag to look around.');return;}
    // Finish the previous move before testing this part against its neighbours.
    this.advanceCabinet(1);
    const m=this.model.levels[this.state.level],extra=m?.cut.visible?[...m.full.children,...m.ceiling.children]:[];
    const closing=this.opened.has(part),to=closing?0:part.clearance(this.picker,extra);
    if(to>0)this.opened.add(part);else this.opened.delete(part);
    const door=part.motion.kind==='door',name=door?'Door':'Drawer',unit=door?'°':' cm',full=part.extent,blocked=!closing&&to<1;
    const reach=blocked?`${Math.floor(to*full*10)/10} of ${Math.round(full*10)/10}`:`${Math.round(full*10)/10}`;
    this.state.cabinet={level:this.state.level,label:closing?`${name} closed`:`${name} · ${blocked?'stops at':'opens'} ${reach}${unit}`,blocked,opened:this.opened.size};
    this.movingCabinet={part,from:part.amount,to,time:0};
    if(window.matchMedia('(prefers-reduced-motion: reduce)').matches)this.advanceCabinet(1);
    this.emit();this.drawSoon();
  }
  private advanceCabinet(dt:number){
    const move=this.movingCabinet;
    if(!move)return false;
    const t=move.time=Math.min(1,move.time+dt/.34);
    move.part.set(move.from+(move.to-move.from)*t*t*(3-2*t));
    this.dirty=this.studio.shadowsDue=true;this.studio.stage.moved(move.part.moving);
    if(t<1)return true;
    this.movingCabinet=undefined;this.studio.reality?.invalidate();
    return false;
  }
  /** Seats and televisions, wherever the furniture stands now. */
  private places(){
    const {levels,site,house}=this.model,{level,personHeight}=this.state,now=[...levels.flatMap(l=>[l,l.pieces,l.design]),site.plan,level,personHeight];
    if(now.length===this.placed.length&&now.every((v,i)=>v===this.placed[i]))return;
    this.placed=now;this.chairs.tidy();
    this.seats=seatsOn(levels[level],level===house.ground?site.plan.fittings:[]);
    this.screens=levels.flatMap((l,i)=>screensIn({furniture:l.furniture,level:i},this.model.p.television));
    this.tvs?.fit(this.screens);
    if(this.seatedAt)this.reseat(this.seatedAt);
  }
  private within():Offer|undefined{
    if(this.state.mode!=='walk'||this.seatedAt)return;
    const {figure}=this,near=(yaw:number)=>seatNear(this.seats,this.pose,yaw,this.state.personHeight,this.walk);
    return (figure&&this.embodied?near(figure.heading):undefined)??near(this.state.yaw);
  }
  private settleOn(o:Offer){
    this.seatedAt=o;
    const [x,y]=this.state.lying&&o.perch.bunk?o.perch.bunk.hip:o.perch.hip;
    this.pose={...this.pose,x,y,h:o.perch.floor};
    this.chairs.use(this.chairOf(o.seat),o.seat.yard?o.seat.unit.a:o.seat.turn,(o.perch.pull??0)/(o.seat.unit.scale??1));
    this.makeBed();
  }
  /** The cushion on his side of the bed is put away while he lies there. */
  private makeBed(){
    const at=this.state.lying?this.seatedAt?.seat:undefined;
    let found:T.Object3D|undefined;
    if(at)this.model.levels[at.level]?.furniture.children.find(o=>o.userData.piece===at.unit.id)?.traverse(o=>{if(o.userData.pillow===Math.sign(at.at[0]))found=o;});
    if(found===this.pillow)return;
    if(this.pillow)this.pillow.visible=true;
    if(found)found.visible=false;
    this.pillow=found;
    this.studio.stage.invalidate();this.picker.invalidate();this.studio.shadowsDue=true;
  }
  /** The part of the model that he draws out from the table. */
  private chairOf({level,unit,chair,yard}:Seat){
    if(chair===undefined)return;
    if(yard)return this.model.site.group.getObjectByName('Garden furniture')?.children[chair];
    let found:T.Object3D|undefined;
    this.model.levels[level]?.furniture.children.find(o=>o.userData.piece===unit.id)?.traverse(o=>{if(o.userData.chair===chair||o.userData.stool===chair)found=o;});
    return found;
  }
  /** The seat below him has moved or changed, or he has grown. */
  private reseat({seat,perch:{hip}}:Offer){
    const cm=this.state.personHeight,next=this.seats.find(s=>s.kind===seat.kind&&s.unit.id===seat.unit.id&&s.slot===seat.slot),perch=next&&perchFor(next,cm,this.walk);
    // Another garden has other furniture under the same numbers.
    if(!next||!perch||next.yard&&Math.hypot(perch.hip[0]-hip[0],perch.hip[1]-hip[1])>1.5){this.stand();return;}
    this.settleOn({seat:next,perch});
    if(this.embodied)this.person?.shift(perch,cm);
  }
  /** Get up at once, or let him do it in his own time. */
  private stand(slowly=false){
    const at=this.seatedAt,{figure}=this;
    if(!at)return;
    const [x,y]=at.perch.path[0];
    this.pose={...this.pose,x,y};this.seatedAt=null;this.swing=undefined;
    Object.assign(this.state,{seated:false,lying:false,stop:'free',spot:this.whereabouts()});
    this.makeBed();
    if(slowly&&figure&&this.embodied)figure.rise();
    else{this.eye=this.pose.h+this.seatHeight;this.embodied=false;}
  }
  private sit(o:Offer){
    const {perch}=o,{figure,state:s}=this;
    if(figure&&this.embodied)figure.sit(perch);
    this.settleOn(o);
    Object.assign(s,{seated:true,lying:false,stop:'free',spot:'Seated'});
    this.pitch=-.04;
    if(figure)this.swing=this.behind(perch.yaw,o);
    else{this.eye=this.pose.h+this.seatHeight;s.yaw=perch.yaw;}
  }
  sitOrStand(){
    if(this.disabled||this.state.mode!=='walk')return;
    if(this.seatedAt)this.stand(true);
    else{
      if(this.figure?.busy)return;
      const o=this.within();if(!o){this.message('Move closer and face the seat to sit down.');return;}
      this.sit(o);
    }
    this.clearInput();this.applyView();
  }
  /** Stretch out on the bed he sits on, or sit up again. */
  lieDown(){
    const {seatedAt:at,state:s,figure}=this,bunk=at?.perch.bunk;
    if(this.disabled||!at||!bunk||figure?.busy)return;
    s.lying=!s.lying;s.spot=s.lying?'Lying down':'Seated';this.settleOn(at);
    const yaw=s.lying?bunk.yaw:at.perch.yaw;
    if(figure){
      if(s.lying)figure.recline();else figure.raise();
      this.swing=this.behind(yaw,at);
    }else{s.yaw=yaw;this.pitch=s.lying?.10:-.04;}
    this.clearInput();this.applyView();
  }
  /** Sit down on the seat nearest to a point, and look at something. False if there is none. */
  sitAt(level:number,at:Pt,to:Pt,height=1.2){
    const o=seatAt(seatsOn(this.model.levels[level]),at,this.state.personHeight,this.walk),s=this.state;
    if(!o)return false;
    this.depart();
    this.pose={x:0,y:0,h:o.perch.floor,level};this.stop=undefined;Object.assign(s,{level,mode:'walk'});
    this.sit(o);
    const [x,y]=o.perch.hip,yaw=Math.atan2(x-to[0],to[1]-y);
    this.swing=undefined;
    if(this.figure)s.yaw=this.behind(yaw,o);
    else{s.yaw=yaw;this.pitch=Math.atan2(height-this.seatHeight,Math.hypot(to[0]-x,to[1]-y));}
    this.clearInput();this.studio.finder.cut();this.applyView();
    return true;
  }
  /** Turn the television in front of him on or off. */
  switchTv(){
    if(this.disabled||this.state.mode!=='walk'||this.tuning)return;
    const key=this.screenAhead();
    if(!key){this.message('Face a television to switch it on.');return;}
    this.tuning=true;
    this.film??=this.meanwhile((async()=>{
      const {Televisions}=await import('../kit/television'),tvs=this.studio.tvs=new Televisions();
      tvs.fit(this.screens);this.studio.scene.add(tvs.group);
      await this.studio.compile([tvs.group]);
      return tvs;
    })());
    void this.film.then(tvs=>{
      if(!this.alive)return;
      tvs.toggle(key);
      this.studio.roomLight.invalidate();this.refreshLighting();this.emit();this.drawSoon();
    }).catch(e=>{
      this.film=undefined;
      if(!this.alive)return;
      console.error('The television could not be turned on:',e);
      this.message('The television could not be turned on. Check your connection and try again.');
    }).finally(()=>{this.tuning=false;});
  }
  private screenAhead(){
    const {pose:p,state:s}=this,eye=new T.Vector3(p.x,p.h+Math.min(1.35,this.seatHeight),-p.y),to=new T.Vector3();
    const seen=this.screens.flatMap(t=>{
      if(t.level!==s.level)return [];
      const x=t.at.x-eye.x,z=t.at.z-eye.z,far=Math.hypot(x,z),facing=-(x*Math.sin(s.yaw)+z*Math.cos(s.yaw))/far;
      // From behind the glass, or with his back to it, he means another one.
      return far>7.5||x*Math.sin(t.yaw)+z*Math.cos(t.yaw)>-.1||!s.seated&&facing<.35?[]:[{t,score:far*(1.7-facing)}];
    }).sort((a,b)=>a.score-b.score);
    return seen.find(({t})=>{
      const far=to.subVectors(t.at,eye).length();
      return !this.picker.cast(eye,to.normalize(),this.camera,.05,far-.15);
    })?.t.key;
  }
  /** Hold the door in front of him open, or closed. */
  turnDoor(){
    if(this.disabled||this.state.mode!=='walk')return;
    const door=this.doorAhead();
    if(!door){this.message('Face a door to open or close it.');return;}
    if(!this.handles.turn(door,this.pose,this.walk)){this.message('Step clear of the threshold to close the door.');return;}
    this.updateDoors();this.emit();this.drawSoon();
  }
  private doorAhead(){
    const {pose:p,figure,state:s}=this,m=this.model.levels[p.level];
    if(s.mode!=='walk'||this.seatedAt||!m||Math.abs(p.h-m.plan.z)>.02)return;
    const eye=new T.Vector3(p.x,p.h+1.2,-p.y),to=new T.Vector3();
    const look=(yaw:number)=>doorsAhead(m.doors,p,yaw).find(({door,at:[x,y],far})=>{
      if(far<.3)return true;
      const hit=this.picker.cast(eye,to.set(x,eye.y,-y).sub(eye).normalize(),this.camera,.02,far-.14);
      // Its own leaf may stand open towards him.
      for(let o=hit?.object??null;o;o=o.parent)if(door.pivots.some(q=>q.mesh===o))return true;
      return !hit;
    })?.door;
    return (figure&&this.embodied?look(figure.heading):undefined)??look(s.yaw);
  }
  /** Move a projection screen: the one named by its piece, or the nearest one. */
  project3d(mode:Projection,id?:string){
    const cinema=this.cinema(id);
    if(!cinema){this.message('This house has no cinema screen yet. Add one in Furniture or in the plan editor.');return;}
    cinema.mode=mode;this.state.cinemaBusy=true;this.cinemaTime=performance.now();
    if(this.disabled||window.matchMedia('(prefers-reduced-motion: reduce)').matches)this.advanceCinema(Infinity);
    this.emit();this.drawSoon();
  }
  /** The projection screen of a piece, or the one nearest to the visitor. */
  cinema(id?:string){
    const {x,y,level}=this.pose;
    let best:Cinema|undefined,least=Infinity;
    for(const [i,m] of this.model.levels.entries())for(const [key,q] of m.cinemas){
      const far=Math.hypot(q.group.position.x-x,q.group.position.z+y)+(i===level?0:1e3);
      if(q.group.visible&&(id===undefined?far<least:key===id)){best=q;least=far;}
    }
    return best;
  }
  private advanceCinema(now:number){
    if(!this.state.cinemaBusy)return;
    const all=this.model.levels.flatMap(m=>[...m.cinemas.values()]);
    for(const q of all)if(!q.settled())q.advance(Math.max(0,now-this.cinemaTime)/1000);
    this.cinemaTime=now;
    this.picker.invalidate();this.studio.stage.invalidate();this.studio.shadowsDue=true;
    if(all.every(q=>q.settled())){
      this.state.cinemaBusy=false;
      this.studio.roomLight.invalidate();this.refreshLighting();this.emit();
    }
  }

  // ---- Measuring ---------------------------------------------------------------------------

  private bindMeasure(o:AddEventListenerOptions){
    const c=this.canvas,local=(e:PointerEvent):Pt=>{const r=c.getBoundingClientRect();return [e.clientX-r.left,e.clientY-r.top];};
    c.addEventListener('pointerdown',e=>{
      if(e.button!==0)return;
      for(const p of this.presses.values())p.moved=true;
      this.presses.set(e.pointerId,{x:e.clientX,y:e.clientY,moved:this.presses.size>0});
    },o);
    document.addEventListener('pointermove',e=>{
      const p=this.presses.get(e.pointerId);
      if(p&&Math.hypot(e.clientX-p.x,e.clientY-p.y)>6)p.moved=true;
      if(!this.state.measuring||this.disabled||document.pointerLockElement===c)return;
      if(e.target===c){this.cursor=local(e);this.markSoon();}
    },o);
    c.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&this.cursor){this.cursor=null;this.markSoon();}},o);
    const release=(e:PointerEvent)=>{
      const p=this.presses.get(e.pointerId);this.presses.delete(e.pointerId);
      if(e.type!=='pointerup'||!p||p.moved||this.presses.size||this.disabled||this.hands)return;
      const at:Pt=document.pointerLockElement===c?[c.clientWidth/2,c.clientHeight/2]:local(e);
      if(this.state.cabinet){this.toggleCabinet(at);return;}
      if(!this.state.measuring)return;
      this.cursor=at;this.placeTape();
    };
    c.addEventListener('pointerup',release,o);c.addEventListener('pointercancel',release,o);c.addEventListener('lostpointercapture',release,o);
    window.addEventListener('keydown',e=>{
      if(this.ignore(e)||e.repeat||this.hands)return;
      if(e.code==='KeyC'||e.code==='Escape'&&this.state.cabinet){e.preventDefault();this.inspectCabinets(!this.state.cabinet);return;}
      if(e.code==='KeyM'){e.preventDefault();this.measure(!this.state.measuring);return;}
      if(!this.state.measuring)return;
      if(e.code==='Escape'){e.preventDefault();if(this.anchor)this.anchor=null;else if(this.tapes.length)this.tapes=[];else{this.measure(false);return;}this.markSoon();}
      else if(e.code==='Backspace'||e.code==='Delete'){e.preventDefault();if(this.anchor)this.anchor=null;else this.tapes.pop();this.markSoon();}
    },o);
  }
  measure(on:boolean){
    if(this.state.measuring===on)return;
    if(on)this.inspectCabinets(false);
    this.state.measuring=on;this.anchor=null;this.aim=null;
    if(on){this.picker.warm();if(document.pointerLockElement!==this.canvas)this.cursor=null;}
    else this.tapes=[];
    if(this.state.thirdPerson)this.drawSoon();
    this.markSoon();this.emit();
  }
  clearTape(){this.tapes=[];this.anchor=null;this.markSoon();}
  showDimensions(on:boolean){
    if(this.state.dimensions===on)return;
    this.state.dimensions=on;if(on)this.picker.warm();
    this.markSoon();this.emit();
  }
  private placeTape(){
    this.target();
    const hit=this.aim;
    if(!hit){this.message('Point at a wall, the floor or a piece of furniture to measure.');return;}
    if(!this.anchor)this.anchor=hit.point.clone();
    else{
      if(hit.point.distanceTo(this.anchor)<.005)return;
      this.tapes.push({a:this.anchor,b:hit.point.clone()});
      if(this.tapes.length>24)this.tapes.shift();
      this.anchor=null;
    }
    this.markSoon();
  }
  /** Find the surface under the cursor, or in the middle of the picture during free look. */
  private target(){
    this.aim=null;
    const c=this.canvas,at:Pt|null=document.pointerLockElement===c?[c.clientWidth/2,c.clientHeight/2]:this.cursor;
    if(!this.state.measuring||this.disabled||!at)return;
    const hit=this.pick(at);if(!hit)return;
    let {point}=hit,corner=false,aligned=false,best=10;
    if(this.marks)for(const v of hit.corners){
      const s=this.marks.point(v);if(!s)continue;
      const d=Math.hypot(s[0]-at[0],s[1]-at[1]);if(d<best){best=d;point=v.clone();corner=true;}
    }
    if(this.anchor&&!corner){const square=align(this.anchor,point);if(square){point=square;aligned=true;}}
    this.aim={point,corner,aligned};
  }
  private annotate(){
    const m=this.marks,c=this.canvas,s=this.state;
    this.target();
    const live=this.anchor&&this.aim?this.aim.point:null,last=this.tapes.at(-1);
    s.anchored=!!this.anchor;s.aligned=!!(live&&this.aim?.aligned);s.tapes=this.tapes.length;
    s.tape=live?reading(this.anchor!,live):last&&s.measuring?reading(last.a,last.b):null;
    s.room=null;
    if(m){
      m.begin(this.camera,c.clientWidth,c.clientHeight);
      if(s.measuring&&!this.disabled){
        for(const t of this.tapes){m.line(t.a,t.b,'tape',metres(reading(t.a,t.b).total),{force:true});m.dot(t.a,'tapeEnd');m.dot(t.b,'tapeEnd');}
        if(this.anchor){
          m.dot(this.anchor,'tapeEnd');
          if(live){
            const r=reading(this.anchor,live);
            if(r.run>.02&&r.rise>.02){
              const knee=new T.Vector3(live.x,this.anchor.y,live.z);
              m.line(this.anchor,knee,'leg');m.line(knee,live,'leg');
            }
            m.line(this.anchor,live,this.aim!.aligned?'tape aligned':'tape live',metres(r.total),{force:true});
          }
        }
        if(this.aim)m.dot(this.aim.point,this.aim.corner?'aim corner':'aim',this.aim.corner?6.5:5);
      }
      if((s.measuring||s.cabinet)&&document.pointerLockElement===c)m.dot([c.clientWidth/2,c.clientHeight/2],'crosshair',9);
      if(this.hands?.marks)this.hands.marks(m);
      else if(s.dimensions)this.dimensionMarks(m);
      m.end();
    }
    this.publish();
  }
  private dimensionMarks(m:Annotator){
    const s=this.state,level=s.mode==='house'?this.house.ground:s.level,l=this.model.levels[level];
    if(!l)return;
    const {z}=l.plan,at=(x:number,y:number,h:number)=>new T.Vector3(x,z+h,-y),ticks={ticks:true,force:true,tagClass:'dimTag'},{pieces}=l;
    const outer=()=>{
      const {house:h}=this.model.site;
      m.line(at(h.x,h.y-.5,.03),at(h.X,h.y-.5,.03),'dim',metres(h.X-h.x),ticks);
      m.line(at(h.x-.5,h.y,.03),at(h.x-.5,h.Y,.03),'dim',metres(h.Y-h.y),ticks);
    };
    if(s.mode!=='walk'){
      outer();
      for(const r of l.plan.floor.rooms){
        const c=r.poly.reduce((q,[x,y]):Pt=>[q[0]+x/r.poly.length,q[1]+y/r.poly.length],[0,0] as Pt),span=roomSpan(r.poly,...c);
        if(span&&s.mode==='cutaway')m.tag(at(...c,.05),`${r.name} · ${(span.X-span.x).toFixed(2)} × ${(span.Y-span.y).toFixed(2)} m`,'itemTag');
      }
      if(s.mode==='cutaway')for(const t of furnitureTags(pieces))m.tag(at(t.item.x,t.item.y,t.height),t.text,'itemTag');
      return;
    }
    const {x,y,h}=this.pose,room=l.plan.floor.rooms.find(r=>inside(r.poly,x,y)),span=room&&roomSpan(room.poly,x,y);
    if(!span)return;
    const over=outdoor(room)?null:this.picker.cast(new T.Vector3(x,h+.02,-y),up,this.camera,1.9,9),ceiling=over?over.point.y-h:null;
    s.room={w:span.X-span.x,d:span.Y-span.y,h:ceiling};
    m.line(at(span.x,y,.015),at(span.X,y,.015),'dim',metres(s.room.w),ticks);
    m.line(at(x,span.y,.015),at(x,span.Y,.015),'dim',metres(s.room.d),ticks);
    if(ceiling){
      // Show the height in the corner most squarely ahead of the viewer.
      const fx=-Math.sin(s.yaw),fy=Math.cos(s.yaw),inset=.14;
      const [cx,cy]=([[span.x+inset,span.y+inset],[span.X-inset,span.y+inset],[span.x+inset,span.Y-inset],[span.X-inset,span.Y-inset]] as Pt[])
        .reduce((a,b)=>(b[0]-x)*fx+(b[1]-y)*fy>(a[0]-x)*fx+(a[1]-y)*fy?b:a);
      m.line(new T.Vector3(cx,h,-cy),new T.Vector3(cx,h+ceiling,-cy),'dim',`Ceiling ${metres(ceiling)}`,ticks);
    }
    for(const t of furnitureTags(pieces,room!.poly))m.tag(at(t.item.x,t.item.y,t.height),t.text,'itemTag');
  }
  /** Keep the page in step with the live tape without drawing it again on every movement. */
  private publish(){
    const s=this.state,r=s.room,t=s.tape;
    const sig=`${s.measuring}${s.dimensions}${s.anchored}${s.aligned}${s.tapes}|${t?`${t.total.toFixed(3)},${t.run.toFixed(3)},${t.rise.toFixed(3)}`:''}|${r?`${r.w.toFixed(2)},${r.d.toFixed(2)},${r.h?.toFixed(2)}`:''}`;
    if(sig===this.readout)return;
    const now=performance.now();
    if(now-this.publishedAt<70){
      if(!this.publishTimer)this.publishTimer=window.setTimeout(()=>{this.publishTimer=0;this.publish();},75);
      return;
    }
    this.readout=sig;this.publishedAt=now;this.emit();
  }

  // ---- Pictures ----------------------------------------------------------------------------

  private async switchQuality(quality:Quality){
    if(quality==='insane'&&!this.studio.renderer.extensions.has('EXT_color_buffer_float')){
      this.message('Insane Reality needs a newer graphics card or browser. The picture stays as it is.');
      return false;
    }
    this.studio.preparing=true;
    // The driver objects to losing a shader that it is still working on.
    await this.studio.underway;
    if(!this.alive)return false;
    this.state.quality=quality;this.studio.setReality(quality==='insane');
    this.visibility();
    this.ready=this.prepare();
    await this.ready;
    if(!this.alive)return false;
    this.emit();
    return true;
  }
  async quality(quality:Quality){
    const previous=this.state.quality;
    if(this.studio.preparing||quality===previous)return false;
    try{return await this.switchQuality(quality);}
    catch(e){
      if(this.alive)await this.switchQuality(previous);
      throw e;
    }
  }
  photoSet():PhotoSet{
    this.camera.updateMatrixWorld();
    const {state:s,studio}=this,night=s.light==='night',room=roomAt(this.house.floors[s.level],this.pose.x,this.pose.y);
    return {scene:studio.scene,camera:this.camera.clone(),sky:night?studio.night.sky:studio.sky,night,exposure:studio.renderer.toneMappingExposure,interior:s.mode==='walk'&&!!room&&!outdoor(room)};
  }
  snapshot(edge=1920){
    this.advanceCinema(Infinity);
    if(this.refreshTimer!==undefined)this.refreshLighting();
    const {width,height}=dimensions(this.camera.aspect,edge);
    try{return this.studio.still(width,height,this.visitor,()=>png(this.canvas));}
    // The canvas is empty at its own size until something is drawn on it again.
    finally{this.project();this.drawSoon();}
  }
  setBreeze(on:boolean){
    if(this.state.breeze===on)return;
    this.state.breeze=on;rememberBreeze(on);this.studio.wakeAir();
    this.emit();this.wake();
  }

  // ---- The loop ----------------------------------------------------------------------------

  private emit(){
    const {state:s,told}=this;
    this.places();
    const seat=this.within()?.seat,screen=s.mode==='walk'?this.screenAhead():undefined,door=seat?undefined:this.doorAhead();
    Object.assign(s,{x:this.pose.x,y:this.pose.y,canSit:seat?.kind??false,canLie:!!this.seatedAt?.perch.bunk,
      tv:screen?this.tvs?.isOn(screen)?'on':'off':false,door:door?this.handles.isOpen(door)?'open':'closed':false} satisfies Partial<State>);
    s.hasCinema=!!this.cinema();s.projection=this.cinema()?.mode??'up';
    s.roomId=this.house.floors[s.level]&&roomAt(this.house.floors[s.level],s.x,s.y)?.id||null;
    // A step changes only the place on the map. The controls around the view need not hear of it.
    if(told&&this.follow&&(Object.keys(s) as (keyof State)[]).every(k=>k==='x'||k==='y'||k==='yaw'||s[k]===told[k]))this.follow(s);
    else this.notify(this.told={...s});
  }
  private wake(){if(this.alive&&!this.raf)this.raf=requestAnimationFrame(this.tick);}
  /** The house looks different now: a wall, a finish, a light, what is visible. */
  private drawSoon(){this.studio.stage.invalidate();this.dirty=true;this.wake();}
  /** Only the camera has moved. */
  private drawMotion(){this.looking=true;this.wake();}
  private markSoon(){if(!this.alive)return;this.overlayDirty=true;this.wake();}
  /** The name of the room he is in. */
  private whereabouts(){
    const {x,y,h}=this.pose,{level}=this.state,floor=this.house.floors[level];
    return floor&&roomAt(floor,x,y)?.name||(level===this.house.ground&&Math.abs(h-this.levelZ())<.02?'Outside':'On the stairs');
  }
  /** Walk and turn by the keys and the pad. */
  private stroll(dt:number){
    const k=(s:string)=>this.pressed.has(s)?1:0,{pulse,state:s}=this;
    const forward=k('KeyW')+k('ArrowUp')-k('KeyS')-k('ArrowDown')+this.joy[1],side=k('KeyD')-k('KeyA')+this.joy[0];
    if(this.disabled)pulse.fill(0);
    const {figure}=this,run=!!(k('ShiftLeft')||k('ShiftRight'));
    if((forward||side)&&!figure?.busy)this.stand(true);
    // Pick up speed and come to rest within a tenth of a second.
    const pace=(figure?figure.pace(run):run?3.4:1.9)/Math.max(1,Math.hypot(forward,side)),ease=1-Math.exp(-dt*(figure?10:22));
    [side*pace,forward*pace,(k('ArrowLeft')-k('ArrowRight'))*1.72].forEach((want,i)=>{
      if(this.disabled)return;
      pulse[i]+=(want-pulse[i])*ease;
      if(!want&&Math.abs(pulse[i])<.02)pulse[i]=0;
    });
    const [across,ahead,turn]=pulse;
    if(turn)this.swing=undefined;
    if(this.swing!==undefined){
      const left=Math.atan2(Math.sin(this.swing-s.yaw),Math.cos(this.swing-s.yaw));
      s.yaw+=left*(1-Math.exp(-dt*2.6));
      if(Math.abs(left)<.01)this.swing=undefined;
    }
    s.yaw+=turn*dt;
    let travel=0,toward:number|undefined;
    if((across||ahead)&&!this.seatedAt&&!figure?.busy){
      const a=s.yaw,{x,y}=this.pose;
      if(figure&&Math.hypot(across,ahead)>.12){
        // He turns towards the way he goes, and only then walks at full pace.
        toward=a-Math.atan2(across,ahead);
        dt*=T.MathUtils.clamp(.2+.8*Math.cos(toward-figure.heading),.08,1);
      }
      this.pose=this.walk.move(this.pose,(-Math.sin(a)*ahead+Math.cos(a)*across)*dt,(Math.cos(a)*ahead+Math.sin(a)*across)*dt);
      travel=Math.hypot(this.pose.x-x,this.pose.y-y);
      this.updateDoors();
      if(this.pose.level!==s.level){s.level=this.pose.level;s.stop='free';s.spot='On the stairs';this.visibility();this.emit();}
      else{
        if(s.stop!=='free'){
          const stop=this.stopOf(s.stop);
          if(stop&&Math.hypot(this.pose.x-stop.pos[0],this.pose.y-stop.pos[1])>.85)s.stop='free';
        }
        if(s.stop==='free')s.spot=this.whereabouts();
        if(this.studio.strayed(this.pose.x,this.pose.y))this.refreshLighting();
      }
    }
    return {going:!!(across||ahead||turn||this.swing!==undefined),travel,toward};
  }
  private tick=(now:number)=>{
    const {studio,state:s}=this;
    this.raf=0;if(studio.preparing)return;
    const started=performance.now(),airing=!this.disabled&&studio.airing(now),acting=this.acting(now),busy=this.dirty||this.overlayDirty||this.looking||this.engaged;
    const settling=()=>!airing&&!acting&&studio.finder.calm<enough;
    // About thirty frames a second are enough for leaves and water when nothing else moves.
    if((airing||acting)&&!busy&&now-this.time<30){this.wake();return;}
    const interval=now-this.time,dt=interval>250?1/60:Math.min(.085,Math.max(.004,interval/1000));this.time=now;
    this.advanceCinema(now);
    let active=this.looking;this.looking=false;
    const swings=!!this.handles.grips.length&&this.handles.advance(still()?Infinity:dt,this.pose,this.walk),alive=this.advanceCabinet(dt)||s.cinemaBusy||swings;
    if(swings)this.updateDoors();
    // His chair goes back once he has got up from it.
    if(this.chairs.busy&&!this.seatedAt&&!(this.embodied&&this.person?.act==='up'))this.chairs.use();
    const slid=this.chairs.busy?this.chairs.advance(still()?Infinity:dt):[];
    if(slid.length){studio.stage.moved(...slid);studio.shadowsDue=true;active=true;}
    if(s.mode==='walk'){
      const {going,travel,toward}=this.stroll(dt);active||=going;
      const want=this.pose.h+this.seatHeight;this.eye+=(want-this.eye)*(1-Math.exp(-dt*17));
      if(Math.abs(want-this.eye)>.003)active=true;
      else this.eye=want;
      const {figure,pose}=this;
      this.stirs=false;
      if(figure){
        this.embody(figure);
        if(!this.seatedAt&&!figure.busy)figure.place(pose.x,pose.y,pose.h,s.personHeight);
        figure.gaze(s.yaw,this.pitch);
        if(active)figure.wake();
        this.stirs=figure.advance(dt,travel,toward,this.walk.footing,pose.h);
        active||=figure.moving;
      }
      this.walkCam(dt);
      this.castShade(now,!!figure?.moving);
    }
    if(active)this.lastMove=now;
    // A slow hand pauses between two movements of the mouse. Keep the same frame size until it rests.
    const moving=now-this.lastMove<160;
    active||=alive;
    if((busy||active)&&(now-this.announceTime>74||!active)){this.emit();this.announceTime=now;}
    const {pace}=studio,gpu=studio.watch.read(pace.share);
    if(gpu!==undefined&&!moving)pace.guess(gpu);
    if(this.engaged&&moving){
      const {ease}=pace;
      pace.frame(interval,gpu,this.worked);
      if(pace.ease!==ease)this.resize();
    }else if(moving)pace.rest();
    if(this.tvs?.playing)this.tvs.play(dt);
    const changed=this.dirty||alive||this.visitor.visible&&active;
    if(changed||active||airing||acting||settling()||studio.shadowsDue||studio.roomLight.pending){
      // Another light or finish starts a new picture. A chair on the move, or a slider, goes on from the one before.
      if(this.dirty){
        if(!moving&&this.time-this.lastChange>250)studio.finder.cut();
        this.lastChange=this.time;
      }
      studio.frame(dt,this.visitor,{moving,airing,changed,acting});
    }
    if(this.dirty||active||this.overlayDirty){this.overlayDirty=false;this.annotate();}
    this.dirty=false;this.engaged=active||moving;
    this.worked=performance.now()-started;
    // Asked again: the frame just drawn may have been the first of a new picture.
    if(this.engaged||settling()||studio.shadowsDue||studio.roomLight.pending||s.breeze&&!this.disabled&&studio.airing(now)||this.acting(now))this.wake();
  };
  /** Pieces of the floor in view, where the active layout has them. */
  get pieces():readonly Placed[]{return this.model.levels[this.state.level]?.pieces??[];}
  dispose(){
    this.alive=false;
    window.clearTimeout(this.refreshTimer);window.clearTimeout(this.publishTimer);window.clearTimeout(this.chore);
    cancelAnimationFrame(this.raf);this.events.abort();this.ro.disconnect();this.orbit.dispose();this.picker.dispose();
    this.person?.dispose();this.tvs?.dispose();this.studio.dispose();
  }
}
