import { Box3,MathUtils,Vector3,type Mesh,type PerspectiveCamera } from 'three';
import type { Picker } from './measure';

const edge=.13;
/** Places for the camera when it is tight behind his right shoulder: the shoulder it looks over, and how much higher it goes, in radians. */
const others:readonly (readonly [side:number,lift:number])[]=[[0,0],[-1,0],[0,.35],[0,.7]];
const across=new Vector3(),sight=new Vector3(),from=new Vector3(),start=new Vector3(),up=new Vector3(),reached=new Box3();

/**
 * The camera behind his shoulder. It turns freely around him, so that he can also be seen from
 * the front, and comes closer where a wall, a ceiling or a cupboard is in the way.
 */
export class Follow {
  private pivot=new Vector3();
  private length=0;
  private begun=false;
  private shown=false;
  /** Where it is now, and where it glides to. */
  private side=1;
  private lift=0;
  private to:readonly [number,number]=[1,0];
  /** What is around him, collected anew when he has gone some way, when the house changes, and now and then for a door that swings. */
  private near={at:new Vector3(Infinity),wide:0,version:-1,age:0,meshes:[] as Mesh[]};
  /** Do not glide from the last place to the next. */
  cut(){this.begun=false;this.side=1;this.lift=0;this.to=[1,0];}
  /** Free length behind this point, in this direction. */
  private free(camera:PerspectiveCamera,picker:Picker,origin:Vector3,back:Vector3,reach:number,among?:Mesh[]){
    up.crossVectors(back,across).normalize();
    let clear=reach;
    for(const [x,y] of [[0,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
      start.copy(origin).addScaledVector(across,x*.07).addScaledVector(up,y*.07);
      const hit=picker.cast(start,back,camera,0,reach+edge,among);
      if(hit)clear=Math.min(clear,start.distanceTo(hit.point)-edge);
    }
    return clear;
  }
  private aim(yaw:number,tilt:number){
    across.set(Math.cos(yaw),0,-Math.sin(yaw));
    return sight.set(Math.sin(yaw)*Math.cos(tilt),-Math.sin(tilt),Math.cos(yaw)*Math.cos(tilt));
  }
  /** Free length behind somebody who looks this way, up to what a good view of him needs. */
  room(camera:PerspectiveCamera,picker:Picker,head:Vector3,yaw:number,tilt:number,cm:number){
    return this.free(camera,picker,from.copy(head),this.aim(yaw,tilt).clone(),cm/100*1.35);
  }
  /** The first of these directions that leaves enough room to see him in the space around him. */
  roomiest(camera:PerspectiveCamera,picker:Picker,head:Vector3,yaws:number[],tilt:number,cm:number){
    let best=yaws[0],most=-1;
    for(const yaw of yaws){
      const clear=this.room(camera,picker,head,yaw,tilt,cm);
      if(clear>=cm/100*1.32)return yaw;
      if(clear>most){most=clear;best=yaw;}
    }
    return best;
  }
  /** Returns false if there is no room for a camera outside his head. */
  place(camera:PerspectiveCamera,picker:Picker,head:Vector3,yaw:number,pitch:number,cm:number,zoom:number,dt:number){
    const height=cm/100,level=MathUtils.clamp(pitch,-1.25,.62);
    if(!this.begun||this.pivot.distanceTo(head)>1.6){this.pivot.copy(head);this.length=0;}
    // His head bobs with every step. The camera does not.
    const glide=1-Math.exp(-dt*16),rise=1-Math.exp(-dt*7);
    this.pivot.set(MathUtils.lerp(this.pivot.x,head.x,glide),MathUtils.lerp(this.pivot.y,head.y,rise),MathUtils.lerp(this.pivot.z,head.z,glide));
    const reach=height*MathUtils.clamp(1.52*100/zoom,.62,3.1),aside=.25*height*Math.min(1,camera.aspect)*Math.min(1,reach/(1.3*height));
    from.copy(this.pivot);from.y+=.03*height;
    const least=(this.shown?.34:.46)*height,back=new Vector3(),wide=Math.hypot(reach,aside)+edge+.1;
    // The rays of a frame all start here. Going through the whole house for each of them would take longer than all the rest.
    const {near}=this,spare=.4;
    if(near.version!==picker.version||near.wide<wide||++near.age>20||near.at.distanceTo(from)>spare){
      near.meshes=picker.around(reached.setFromCenterAndSize(near.at.copy(from),up.setScalar(2*(wide+spare))));
      near.wide=wide;near.version=picker.version;near.age=0;
    }
    const among=near.meshes;
    /** Free length on the way there, straight from his head to the camera, so that no corner of a wall can come between them. */
    const look=(side:number,lift:number)=>{
      back.copy(this.aim(yaw,Math.max(-1.25,level-lift))).multiplyScalar(reach).addScaledVector(across,aside*side);
      const boom=back.length();
      return this.free(camera,picker,from,back.divideScalar(boom),boom,among);
    };
    const usual=this.to[0]===1;
    // Back to the usual place only where there is plenty of room, or it would go to and fro.
    if(!usual&&look(1,0)>.85*height)this.to=[1,0];
    this.side=MathUtils.lerp(this.side,this.to[0],1-Math.exp(-dt*6));this.lift=MathUtils.lerp(this.lift,this.to[1],1-Math.exp(-dt*6));
    let clear=look(this.side,this.lift);
    if(clear<=least+.04){
      const best=others.map(o=>({o,clear:look(...o)})).reduce((a,b)=>b.clear>a.clear+.1?b:a);
      // Rather another place at once than his own eyes for a moment.
      if(best.clear>least+.04){this.to=best.o;[this.side,this.lift]=best.o;}
      clear=look(this.side,this.lift);
    }
    const tilt=Math.max(-1.25,level-this.lift);
    // In at once, out slowly: a door frame passes without a jolt.
    this.length=!this.begun||clear<this.length?clear:this.length+(clear-this.length)*(1-Math.exp(-dt*4.5));
    this.begun=true;
    this.shown=this.length>(this.shown?.34:.46)*height;
    if(!this.shown)return false;
    camera.position.copy(from).addScaledVector(back,this.length);
    camera.rotation.set(tilt,yaw,0,'YXZ');
    return true;
  }
}
