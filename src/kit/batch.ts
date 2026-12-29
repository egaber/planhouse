import * as T from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { frameOf } from '../house/geometry';
import { cornersIn,type Edge,type Trap } from '../house/regions';
import type { Rect,Pt } from './plan';

export type M=T.Material;
export type Point3=[number,number,number]; // x, plan y, height
export class Batch {
  private pieces=new Map<M,T.BufferGeometry[]>();
  private children:T.Group[]=[];
  private transform=new T.Matrix4();
  at(x:number,y:number,z:number,deg:number,fn:()=>void){
    const prev=this.transform;const offset=new T.Matrix4().makeRotationY(deg*Math.PI/180);offset.setPosition(x,z,-y);
    this.transform=prev.clone().multiply(offset);fn();this.transform=prev;
  }
  // Keep an articulated part in the current local frame instead of baking it into the batch.
  attach(child:T.Group){
    child.applyMatrix4(this.transform);
    this.children.push(child);
  }
  private push(geo:T.BufferGeometry,m:M,local:T.Matrix4){
    const g=geo.index?geo.toNonIndexed():geo;g.applyMatrix4(local).applyMatrix4(this.transform);
    const group=this.pieces.get(m);if(group)group.push(g);else this.pieces.set(m,[g]);if(geo!==g)geo.dispose();
  }
  surface(nu:number,nv:number,fn:(u:number,v:number)=>Point3,m:M,uw=1,vh=1,reverse=false,origin:Pt|((x:number,y:number,h:number)=>Pt)=[0,0]){
    const pos:number[]=[],uv:number[]=[],ix:number[]=[];
    for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
      const u=i/nu,v=j/nv,[x,y,h]=fn(u,v);pos.push(x,h,-y);
      if(typeof origin==='function')uv.push(...origin(x,y,h));else uv.push(origin[0]+u*uw,origin[1]+v*vh);
      if(i<nu&&j<nv){const a=j*(nu+1)+i,b=a+1,c=b+nu+1,d=a+nu+1;ix.push(...(reverse?[a,d,b,b,d,c]:[a,b,d,b,c,d]));}
    }
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();this.push(g,m,new T.Matrix4());
  }
  tube(points:Point3[],radius:number,m:M,closed=false,divisions=points.length*2){
    const c=new T.CatmullRomCurve3(points.map(([x,y,z])=>new T.Vector3(x,z,-y)),closed,'centripetal');
    this.push(new T.TubeGeometry(c,divisions,radius,6,closed),m,new T.Matrix4());
  }
  box(x:number,y:number,z:number,w:number,d:number,h:number,m:M,r=0,uvAt?:(x:number,y:number,z:number)=>Pt){
    if(w<.0001||d<.0001||h<.0001)return;
    const g=r>0?new RoundedBoxGeometry(w,h,d,1,Math.min(r,w*.47,d*.47,h*.47)):new T.BoxGeometry(w,h,d);
    const p=g.attributes.position,n=g.attributes.normal,uv=g.attributes.uv;
    for(let j=0;j<p.count;j++){
      const a=p.getX(j)+x,b=p.getY(j)+z+h/2,c=-p.getZ(j)+y;
      if(uvAt)uv.setXY(j,...uvAt(a,c,b));
      else if(Math.abs(n.getY(j))>.60)uv.setXY(j,a,c);
      else if(Math.abs(n.getX(j))>.65)uv.setXY(j,c,b);
      else uv.setXY(j,a,b);
    }
    this.push(g,m,new T.Matrix4().makeTranslation(x,z+h/2,-y));
  }
  block(r:Rect,b:number,h:number,m:M){this.box((r.x+r.X)/2,(r.y+r.Y)/2,b,r.X-r.x,r.Y-r.y,h,m);}
  treadPrism(vertices:Pt[],bottom:number,height:number,m:M,holes:readonly Pt[][]=[]){
    const line=(p:readonly Pt[])=>p.map(([x,y])=>new T.Vector2(x,y)),shape=new T.Shape(line(vertices));
    shape.holes=holes.map(p=>new T.Path(line(p)));
    const g=new T.ExtrudeGeometry(shape,{depth:height,bevelEnabled:false});g.rotateX(-Math.PI/2);
    this.push(g,m,new T.Matrix4().makeTranslation(0,bottom,0));
  }
  cyl(x:number,y:number,z:number,top:number,bottom:number,h:number,m:M,n=20,aspect=1){
    const g=new T.CylinderGeometry(top,bottom,h,n), mat=new T.Matrix4().makeScale(1,1,aspect);mat.setPosition(x,z+h/2,-y);this.push(g,m,mat);
  }
  ball(x:number,y:number,z:number,w:number,d:number,h:number,m:M,n=14){
    const g=new T.SphereGeometry(1,n,Math.max(4,Math.floor(n/2))),mat=new T.Matrix4().makeScale(w/2,h/2,d/2);
    mat.setPosition(x,z+h/2,-y);this.push(g,m,mat);
  }
  rod(x:number,y:number,z:number,X:number,Y:number,Z:number,r:number,m:M,r2=r,n=8){
    const a=new T.Vector3(x,z,-y),b=new T.Vector3(X,Z,-Y),v=b.clone().sub(a);if(v.length()<.001)return;
    const g=new T.CylinderGeometry(r2,r,v.length(),n);
    const mat=new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0,1,0),v.normalize()));mat.setPosition(a.lerp(b,.5));this.push(g,m,mat);
  }
  slope(x:number,y:number,z:number,X:number,Y:number,Z:number,w:number,h:number,m:M,bevel=0){
    const a=new T.Vector3(x,z,-y),b=new T.Vector3(X,Z,-Y),along=b.clone().sub(a);
    const side=new T.Vector3(0,1,0).cross(along).normalize(),up=along.clone().cross(side).normalize();
    const length=along.length(),mat=new T.Matrix4().makeBasis(side,up,along.normalize());mat.setPosition(a.lerp(b,.5));
    if(!bevel){this.push(new T.BoxGeometry(w,h,length),m,mat);return;}
    const g=new RoundedBoxGeometry(w,h,length,1,bevel);
    const {position:p,normal:n,uv}=g.attributes;
    // Keep the grain lengthwise on the eased faces of inclined timber stock.
    for(let i=0;i<p.count;i++)uv.setXY(i,x+y+(Math.abs(n.getX(i))>.65?p.getY(i):p.getX(i)),z+p.getZ(i));
    this.push(g,m,mat);
  }
  // Shared grid vertices avoid light leaking through T-junctions between coplanar slab boxes.
  plates(regions:{r:Rect;mat:M;bottom?:number}[],bottom:number,top:number,side:M,rim?:(x:number,y:number)=>M){
    const xs=[...new Set(regions.flatMap(s=>[s.r.x,s.r.X]))].sort((a,b)=>a-b);
    const ys=[...new Set(regions.flatMap(s=>[s.r.y,s.r.Y]))].sort((a,b)=>a-b);
    const grid=ys.slice(1).map((Y,j)=>xs.slice(1).map((X,i)=>{
      const x=(xs[i]+X)/2,y=(ys[j]+Y)/2;
      return regions.find(s=>x>=s.r.x&&x<=s.r.X&&y>=s.r.y&&y<=s.r.Y);
    }));
    type V=[number,number,number];
    const groups=new Map<M,{pos:number[];uv:number[]}>();
    const quad=(m:M,a:V,b:V,c:V,d:V,uv:'xy'|'xh'|'yh')=>{
      if(rim&&uv!=='xy')m=rim((a[0]+c[0])/2,(a[1]+c[1])/2);
      let g=groups.get(m);if(!g){g={pos:[],uv:[]};groups.set(m,g);}
      for(const [x,y,z] of [a,b,c,a,c,d]){g.pos.push(x,z,-y);g.uv.push(uv==='yh'?y:x,uv==='xy'?y:z);}
    };
    const underside=(i:number,j:number)=>grid[j]?.[i]?(grid[j][i]?.bottom??bottom):top;
    for(let j=0;j<grid.length;j++)for(let i=0;i<grid[j].length;i++){
      const cell=grid[j][i];if(!cell)continue;
      const x=xs[i],X=xs[i+1],y=ys[j],Y=ys[j+1];
      const z=cell.bottom??bottom;
      const A:V=[x,y,z],B:V=[X,y,z],C:V=[X,Y,z],D:V=[x,Y,z];
      quad(cell.mat,[x,y,top],[X,y,top],[X,Y,top],[x,Y,top],'xy');quad(side,A,D,C,B,'xy');
      // A stepped ceiling needs only the exposed part of the deeper panel's edge.
      const south=underside(i,j-1),north=underside(i,j+1),west=underside(i-1,j),east=underside(i+1,j);
      if(south>z)quad(side,A,B,[X,y,south],[x,y,south],'xh');
      if(north>z)quad(side,D,[x,Y,north],[X,Y,north],C,'xh');
      if(west>z)quad(side,A,[x,y,west],[x,Y,west],D,'yh');
      if(east>z)quad(side,B,C,[X,Y,east],[X,y,east],'yh');
    }
    for(const [m,g] of groups){const geom=new T.BufferGeometry();geom.setAttribute('position',new T.Float32BufferAttribute(g.pos,3));geom.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));geom.computeVertexNormals();this.push(geom,m,new T.Matrix4());}
  }
  /** Loose triangles, for shapes with very many of them: x, y and height of every corner, and the way it faces. */
  triangles(at:readonly number[],facing:readonly number[],uv:readonly number[],m:M){
    if(!at.length)return;
    const upright=(v:readonly number[])=>{
      const a=new Float32Array(v.length);
      for(let i=0;i<v.length;i+=3){a[i]=v[i];a[i+1]=v[i+2];a[i+2]=-v[i+1];}
      return new T.BufferAttribute(a,3);
    };
    const g=new T.BufferGeometry();
    g.setAttribute('position',upright(at));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setAttribute('normal',upright(facing));
    this.push(g,m,new T.Matrix4());
  }
  /** Flat polygons, anticlockwise as seen from their front, with UVs in metres. */
  private flat(faces:Map<M,{pos:number[];uv:number[]}>){
    for(const [m,g] of faces){
      const geom=new T.BufferGeometry();
      geom.setAttribute('position',new T.Float32BufferAttribute(g.pos,3));geom.setAttribute('uv',new T.Float32BufferAttribute(g.uv,2));
      geom.computeVertexNormals();this.push(geom,m,new T.Matrix4());
    }
  }
  /** A slab made of areas: finishes on top, one underside and rims along its outline. Shared corners leave no gaps. */
  slab<K>(areas:readonly Trap<K>[],bottom:number,top:number,{over,under,rim,edges}:{over?:(tag:K)=>M|undefined;under?:M;rim?:(e:Edge)=>M|undefined;edges?:readonly Edge[]}){
    const faces=new Map<M,{pos:number[];uv:number[]}>();
    const add=(m:M,points:readonly Point3[],uv:(p:Point3)=>Pt)=>{
      let g=faces.get(m);
      if(!g)faces.set(m,g={pos:[],uv:[]});
      for(let i=2;i<points.length;i++)for(const p of [points[0],points[i-1],points[i]]){g.pos.push(p[0],p[2],-p[1]);g.uv.push(...uv(p));}
    };
    for(const t of areas){
      const p=cornersIn(t,areas),m=over?.(t.tag);
      if(m)add(m,p.map(([x,y])=>[x,y,top]),([x,y])=>[x,y]);
      if(under)add(under,p.map(([x,y]):Point3=>[x,y,bottom]).reverse(),([x,y])=>[x,y]);
    }
    if(rim&&edges)for(const e of edges){
      const m=rim(e),f=frameOf(e);
      if(m)add(m,[[...e.a,bottom],[...e.b,bottom],[...e.b,top],[...e.a,top]],([x,y,z])=>[f.c*x+f.s*y,z]);
    }
    this.flat(faces);
  }
  /**
   * The faces of a block that show, each with its own finish. `ends` moves the four upright edges
   * along x where a wall meets others in a corner; `across` continues the measure on its short sides.
   */
  skins(r:Rect,bottom:number,top:number,s:{north?:M;south?:M;east?:M;west?:M;up?:M;down?:M},{ends=[r.x,r.X,r.x,r.X],across=0}:{ends?:readonly [southWest:number,southEast:number,northWest:number,northEast:number];across?:number}={}){
    if(r.X-r.x<.0001||r.Y-r.y<.0001||top-bottom<.0001)return;
    const faces=new Map<M,{pos:number[];uv:number[]}>(),[sw,se,nw,ne]=ends,{y,Y}=r;
    const face=(m:M|undefined,p:readonly Point3[],uv:(p:Point3)=>Pt)=>{
      if(!m)return;
      let g=faces.get(m);
      if(!g)faces.set(m,g={pos:[],uv:[]});
      for(const k of [0,1,2,0,2,3]){const q=p[k];g.pos.push(q[0],q[2],-q[1]);g.uv.push(...uv(q));}
    };
    const along=([a,,h]:Point3):Pt=>[a,h],side=([,b,h]:Point3):Pt=>[b+across,h],plan=([a,b]:Point3):Pt=>[a,b];
    face(s.south,[[sw,y,bottom],[se,y,bottom],[se,y,top],[sw,y,top]],along);
    face(s.north,[[ne,Y,bottom],[nw,Y,bottom],[nw,Y,top],[ne,Y,top]],along);
    face(s.east,[[se,y,bottom],[ne,Y,bottom],[ne,Y,top],[se,y,top]],side);
    face(s.west,[[nw,Y,bottom],[sw,y,bottom],[sw,y,top],[nw,Y,top]],side);
    face(s.up,[[sw,y,top],[se,y,top],[ne,Y,top],[nw,Y,top]],plan);
    face(s.down,[[nw,Y,bottom],[ne,Y,bottom],[se,y,bottom],[sw,y,bottom]],plan);
    this.flat(faces);
  }
  disc(x:number,y:number,z:number,w:number,d:number,m:M){
    const g=new T.PlaneGeometry(w,d);g.rotateX(-Math.PI/2);this.push(g,m,new T.Matrix4().makeTranslation(x,z,-y));
  }
  picture(x:number,y:number,z:number,w:number,h:number,m:M){
    this.push(new T.PlaneGeometry(w,h),m,new T.Matrix4().makeTranslation(x,z+h/2,-y));
  }
  turned(x:number,y:number,z:number,profile:number[][],m:M,n=24){
    this.push(new T.LatheGeometry(profile.map(([r,h])=>new T.Vector2(r,h)),n),m,new T.Matrix4().makeTranslation(x,z,-y));
  }
  leaf(x:number,y:number,z:number,angle:number,len:number,w:number,rise:number,m:M){
    const dx=Math.cos(angle),dy=Math.sin(angle);
    const vert=(u:number,v:number,h:number)=>[x+dx*u-dy*v,z+h,-(y+dy*u+dx*v)];
    const a=vert(0,0,0),b=vert(len*.51,w*.5,rise*.55+len*.12),c=vert(len,0,rise),d=vert(len*.51,-w*.5,rise*.55+len*.12);
    const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute([...a,...b,...c,...a,...c,...d,...c,...b,...a,...d,...c,...a],3));
    g.setAttribute('uv',new T.Float32BufferAttribute([0,0,.5,1,1,0,0,0,1,0,.5,1,1,0,.5,1,0,0,.5,1,1,0,0,0],2));g.computeVertexNormals();this.push(g,m,new T.Matrix4());
  }
  finish(name:string) {
    const group=new T.Group();group.name=name;
    for(const [m,gs] of this.pieces){
      const geo=mergeGeometries(gs,false);if(!geo)throw new Error(`Could not batch ${name}.`);
      geo.computeBoundingSphere();const mesh=new T.Mesh(geo,m);mesh.castShadow=!m.transparent;mesh.receiveShadow=!m.transparent;mesh.renderOrder=m.transparent?1:0;group.add(mesh);
      for(const g of gs)g.dispose();
    }
    for(const child of this.children)group.add(child);
    this.children=[];this.pieces.clear();return group;
  }
}
