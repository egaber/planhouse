import type { Object3D } from 'three';

interface Slide {node:Object3D;/** Where it belongs, and the way back from the table, in the metres of its parent. */x:number;z:number;dx:number;dz:number;at:number;to:number}
/** A chair that somebody uses stands further from its table than the others. It slides out as he sits down, and back when he has left. */
export class Chairs {
  private all:Slide[]=[];
  get busy(){return this.all.length>0;}
  /** Draw this chair out by so much, and let all others go back. `turn` is how it stands beside its table, in degrees. */
  use(node?:Object3D,turn=0,by=0){
    for(const s of this.all)s.to=0;
    if(!node||!by)return;
    const a=turn*Math.PI/180;
    let s=this.all.find(q=>q.node===node);
    if(!s)this.all.push(s={node,x:node.position.x,z:node.position.z,dx:-Math.sin(a),dz:-Math.cos(a),at:0,to:0});
    s.to=by;
  }
  /** One step in time. Returns the chairs that moved. */
  advance(dt:number):Object3D[]{
    const moved:Object3D[]=[];
    this.all=this.all.filter(s=>{
      if(s.at===s.to)return s.to>0;
      s.at+=(s.to-s.at)*(1-Math.exp(-dt*7));
      if(Math.abs(s.to-s.at)<.001)s.at=s.to;
      this.put(s);moved.push(s.node);
      return true;
    });
    return moved;
  }
  /** All of them stand where they belong. One that the owner has moved meanwhile stays there. */
  tidy(){
    for(const s of this.all)if(Math.hypot(s.node.position.x-s.x-s.dx*s.at,s.node.position.z-s.z-s.dz*s.at)<1e-6){s.at=0;this.put(s);}
    this.all=[];
  }
  private put({node,x,z,dx,dz,at}:Slide){node.position.x=x+dx*at;node.position.z=z+dz*at;}
}
