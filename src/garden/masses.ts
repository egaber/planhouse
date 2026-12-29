import { BufferGeometry,Float32BufferAttribute,Group,Mesh,type Material } from 'three';
import type { Pt } from '../house/model';

/**
 * Plain boxes and flat faces for the houses along the street. There are thousands of them, so they
 * go straight into the buffers instead of becoming a geometry each. Metres of the sheet, height up.
 */
export type Spot=[x:number,y:number,h:number];
export class Masses {
  private bins=new Map<Material,{pos:number[];nor:number[];uv:number[]}>();
  private c=1;
  private s=0;
  private x=0;
  private y=0;
  /** Draw in a house's own metres. */
  at(x:number,y:number,deg:number,draw:()=>void){
    const {c,s,x:X,y:Y}=this,a=deg*Math.PI/180;
    this.x=X+c*x-s*y;this.y=Y+s*x+c*y;this.c=c*Math.cos(a)-s*Math.sin(a);this.s=s*Math.cos(a)+c*Math.sin(a);
    draw();
    Object.assign(this,{c,s,x:X,y:Y});
  }
  place(x:number,y:number):Pt{return [this.x+this.c*x-this.s*y,this.y+this.s*x+this.c*y];}
  /** A flat face with three or four corners, anticlockwise from its front. */
  face(m:Material,p:readonly Spot[],[nx,ny,nh]:Spot,uv:(q:Spot)=>Pt){
    let bin=this.bins.get(m);
    if(!bin)this.bins.set(m,bin={pos:[],nor:[],uv:[]});
    const {c,s,x,y}=this,{pos,nor,uv:map}=bin;
    for(let i=2;i<p.length;i++)for(const q of [p[0],p[i-1],p[i]]){
      pos.push(x+c*q[0]-s*q[1],q[2],-(y+s*q[0]+c*q[1]));nor.push(c*nx-s*ny,nh,-(s*nx+c*ny));map.push(...uv(q));
    }
  }
  /** x, y: middle; b: bottom. Its underside is left out unless it can be seen. `level` measures all sides on the plan, for light that falls from above. */
  box(x:number,y:number,b:number,w:number,d:number,h:number,m:Material,under=b>2,level=false){
    const l=x-w/2,r=x+w/2,f=y-d/2,k=y+d/2,t=b+h,top=([u,v]:Spot):Pt=>[u,v],front=level?top:([u,,v]:Spot):Pt=>[u,v],side=level?top:([,u,v]:Spot):Pt=>[u,v];
    this.face(m,[[l,f,b],[r,f,b],[r,f,t],[l,f,t]],[0,-1,0],front);this.face(m,[[r,k,b],[l,k,b],[l,k,t],[r,k,t]],[0,1,0],front);
    this.face(m,[[r,f,b],[r,k,b],[r,k,t],[r,f,t]],[1,0,0],side);this.face(m,[[l,k,b],[l,f,b],[l,f,t],[l,k,t]],[-1,0,0],side);
    this.face(m,[[l,f,t],[r,f,t],[r,k,t],[l,k,t]],[0,0,1],top);
    if(under)this.face(m,[[l,k,b],[r,k,b],[r,f,b],[l,f,b]],[0,0,-1],top);
  }
  /** A roof with four slopes, or with two and gables of another finish. */
  roof(w:number,d:number,b:number,rise:number,m:Material,gable?:Material){
    const long=w>=d,x=w/2,y=d/2,i=gable?0:Math.min(x,y),t=b+rise,A:Spot=long?[-x+i,0,t]:[0,-y+i,t],B:Spot=long?[x-i,0,t]:[0,y-i,t];
    const slope=(p:Spot[])=>{
      const [a,q,r]=p,u=[q[0]-a[0],q[1]-a[1],q[2]-a[2]],v=[r[0]-a[0],r[1]-a[1],r[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
      const along=Math.abs(n[0])>Math.abs(n[1])?1:0;
      this.face(m,p,[n[0]/l,n[1]/l,n[2]/l],s=>[s[along],Math.hypot(s[1-along]-a[1-along],s[2]-b)]);
    };
    const c:Spot[]=[[-x,-y,b],[x,-y,b],[x,y,b],[-x,y,b]];
    if(long){slope([c[0],c[1],B,A]);slope([c[2],c[3],A,B]);}else{slope([c[1],c[2],B,A]);slope([c[3],c[0],A,B]);}
    const ends:[Spot[],Spot][]=long?[[[c[1],c[2],B],[1,0,0]],[[c[3],c[0],A],[-1,0,0]]]:[[[c[0],c[1],A],[0,-1,0]],[[c[2],c[3],B],[0,1,0]]];
    for(const [p,n] of ends)if(gable)this.face(gable,p,n,q=>[long?q[1]:q[0],q[2]]);else slope(p);
  }
  finish(name:string){
    const group=new Group();
    group.name=name;
    for(const [m,{pos,nor,uv}] of this.bins){
      const g=new BufferGeometry();
      g.setAttribute('position',new Float32BufferAttribute(pos,3));g.setAttribute('normal',new Float32BufferAttribute(nor,3));g.setAttribute('uv',new Float32BufferAttribute(uv,2));
      g.computeBoundingSphere();
      const mesh=new Mesh(g,m);
      mesh.castShadow=mesh.receiveShadow=true;group.add(mesh);
    }
    this.bins.clear();
    return group;
  }
}