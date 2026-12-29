import { BufferAttribute,BufferGeometry,Group,Matrix3,Matrix4,Mesh,ShapeUtils,Vector2,type Object3D } from 'three';

/** How far things that stand on a table may reach above the section before they are cut as well. */
const spare=.34;
interface Made {values:Record<string,number[]>;sizes:Record<string,number>}

/** What belongs together in a mesh made of many bodies: a number for every triangle, by the corners that they share. */
function bodies(at:ArrayLike<number>,corner:(i:number)=>number,triangles:number){
  const parent:number[]=[],byPlace=new Map<number,number>(),first=new Int32Array(triangles);
  const find=(i:number)=>{while(parent[i]!==i)i=parent[i]=parent[parent[i]];return i;};
  // A tenth of a millimetre in a box of thirteen metres to each side fits a whole number of 53 bits.
  const place=(i:number)=>{const q=(k:number)=>Math.round(at[i*3+k]*1e4)+65536;return q(0)+q(1)*131072+q(2)*17179869184;};
  for(let t=0;t<triangles;t++)for(let k=0;k<3;k++){
    const key=place(corner(t*3+k));
    let id=byPlace.get(key);
    if(id===undefined){id=parent.length;parent.push(id);byPlace.set(key,id);}
    if(k){const a=find(first[t]),b=find(id);if(a!==b)parent[b]=a;}else first[t]=id;
  }
  return first.map(find);
}
/** Closed lines from pieces of one, each running from `a` to `b`. */
function rings(parts:readonly (readonly [Vector2,Vector2])[]):Vector2[][]{
  const key=(p:Vector2)=>`${Math.round(p.x*5e3)},${Math.round(p.y*5e3)}`,from=new Map<string,number[]>(),used=new Set<number>(),out:Vector2[][]=[];
  parts.forEach(([a,b],i)=>{if(key(a)!==key(b)){const k=key(a);from.set(k,[...from.get(k)??[],i]);}});
  for(const [i,[a,b]] of parts.entries()){
    if(used.has(i)||key(a)===key(b))continue;
    const line=[a],start=key(a);
    used.add(i);
    let end=b;
    while(key(end)!==start){
      const next=from.get(key(end))?.find(j=>!used.has(j));
      if(next===undefined)break;
      used.add(next);line.push(end);end=parts[next][1];
    }
    if(key(end)===start&&line.length>2)out.push(line);
  }
  return out;
}

/** A mesh cut at a height, in the metres of `root`. What is cut through gets a lid of the same material. Undefined if nothing is left. */
function lowered(mesh:Mesh,root:Matrix4,height:number,lids:boolean):Mesh|undefined{
  const g=mesh.geometry as BufferGeometry,m=new Matrix4().multiplyMatrices(root,mesh.matrixWorld),n=new Matrix3().getNormalMatrix(m),index=g.index,pos=g.getAttribute('position'),triangles=(index?index.count:pos.count)/3;
  const at=new Float32Array(pos.count*3),e=m.elements;
  for(let i=0;i<pos.count;i++){const x=pos.getX(i),y=pos.getY(i),z=pos.getZ(i);for(let k=0;k<3;k++)at[i*3+k]=e[k]*x+e[4+k]*y+e[8+k]*z+e[12+k];}
  const corner=(i:number)=>index?index.getX(i):i,body=bodies(at,corner,triangles),span=new Map<number,[number,number]>();
  for(let t=0;t<triangles;t++){
    const s=span.get(body[t])??[Infinity,-Infinity];
    for(let k=0;k<3;k++){const y=at[corner(t*3+k)*3+1];if(y<s[0])s[0]=y;if(y>s[1])s[1]=y;}
    span.set(body[t],s);
  }
  /** Whole, gone, or cut through. */
  const fate=(id:number)=>{
    const [lo,hi]=span.get(id)!;
    if(hi<=height+.004||hi<=height+spare&&lo>=height-.3&&lo<height)return 'whole';
    return lo>=height-.004||(height-lo)<Math.min(.34,(hi-lo)*.34)?'gone':'cut';
  };
  const fates=new Map([...span.keys()].map(id=>[id,fate(id)] as const));
  if([...fates.values()].every(f=>f==='whole'))return share(mesh,m);
  const names=Object.keys(g.attributes),made:Made={values:Object.fromEntries(names.map(k=>[k,[]])),sizes:Object.fromEntries(names.map(k=>[k,g.getAttribute(k).itemSize]))};
  const cuts=new Map<number,[Vector2,Vector2][]>();
  type Corner=Record<string,number[]>;
  const read=(i:number):Corner=>Object.fromEntries(names.map(k=>{
    const a=g.getAttribute(k),v=Array.from({length:a.itemSize},(_,j)=>a.getComponent(i,j));
    if(k==='position')return [k,[at[i*3],at[i*3+1],at[i*3+2]]];
    if(k!=='normal')return [k,v];
    const [x,y,z]=v,f=n.elements,q=[f[0]*x+f[3]*y+f[6]*z,f[1]*x+f[4]*y+f[7]*z,f[2]*x+f[5]*y+f[8]*z],l=Math.hypot(...q)||1;
    return [k,q.map(c=>c/l)];
  }));
  const mix=(a:Corner,b:Corner,t:number):Corner=>Object.fromEntries(names.map(k=>[k,a[k].map((v,j)=>v+(b[k][j]-v)*t)])),put=(c:Corner)=>{for(const k of names)made.values[k].push(...c[k]);};
  // A mirrored piece has its triangles the other way round.
  const turned=m.determinant()<0;
  for(let t=0;t<triangles;t++){
    const f=fates.get(body[t])!;
    if(f==='gone')continue;
    const c=(turned?[0,2,1]:[0,1,2]).map(k=>read(corner(t*3+k)));
    if(f==='whole'||c.every(q=>q.position[1]<=height)){c.forEach(put);continue;}
    if(c.every(q=>q.position[1]>=height))continue;
    const kept:Corner[]=[],edge:Corner[]=[];
    for(let k=0;k<3;k++){
      const a=c[k],b=c[(k+1)%3],u=a.position[1]-height,v=b.position[1]-height;
      if(u<=0)kept.push(a);
      if(u<0&&v>0||u>0&&v<0){const q=mix(a,b,u/(u-v));q.position[1]=height;kept.push(q);edge.push(q);}
      else if(u===0)edge.push(a);
    }
    for(let k=2;k<kept.length;k++){put(kept[0]);put(kept[k-1]);put(kept[k]);}
    if(edge.length===2&&lids){
      // The way out of the part below comes before the way back in.
      const [p,q]=c.findIndex(v=>v.position[1]>height)===0?[edge[1],edge[0]]:edge,list=cuts.get(body[t])??[],flat=(s:Corner)=>new Vector2(s.position[0],s.position[2]);
      list.push([flat(p),flat(q)]);cuts.set(body[t],list);
    }
  }
  for(const parts of cuts.values()){
    const list=rings(parts),outer=list.filter(r=>!list.some(o=>o!==r&&within(o,r[0])));
    for(const ring of outer){
      const holes=list.filter(r=>r!==ring&&within(ring,r[0]));
      for(const face of ShapeUtils.triangulateShape(ring,holes)){
        const all=[...ring,...holes.flat()],[a,b,c]=face.map(i=>all[i]),up=(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x)<0;
        for(const p of up?[a,b,c]:[a,c,b])for(const k of names)made.values[k].push(...k==='position'?[p.x,height,p.y]:k==='normal'?[0,1,0]:k==='uv'?[p.x,p.y]:k==='color'?Array(made.sizes[k]).fill(1):Array(made.sizes[k]).fill(0));
      }
    }
  }
  if(!made.values.position.length)return;
  const out=new BufferGeometry();
  for(const k of names)out.setAttribute(k,new BufferAttribute(new Float32Array(made.values[k]),made.sizes[k]));
  return like(mesh,new Mesh(out,mesh.material));
}
function like(from:Mesh,copy:Mesh){
  Object.assign(copy,{castShadow:from.castShadow,receiveShadow:from.receiveShadow,renderOrder:from.renderOrder,name:from.name});
  copy.layers.mask=from.layers.mask;
  return copy;
}
/** The same geometry once more. It belongs to the mesh it was taken from. */
function share(mesh:Mesh,m:Matrix4){
  const copy=new Mesh(mesh.geometry,mesh.material);
  copy.matrixAutoUpdate=false;copy.matrix.copy(m);copy.userData.shared=true;
  return like(mesh,copy);
}
function within(ring:readonly Vector2[],p:Vector2){
  let odd=false;
  for(let i=0,j=ring.length-1;i<ring.length;j=i++){const a=ring[i],b=ring[j];if(a.y>p.y!==b.y>p.y&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)odd=!odd;}
  return odd;
}

/**
 * A piece of furniture as a section through the house shows it: what is above the cut is gone, and what is cut through
 * has a flat top. Things that stand on a worktop stay whole. `height` is measured in the metres of the piece.
 */
export function section(piece:Object3D,height:number,lids=true):Group{
  piece.updateWorldMatrix(true,true);
  const out=new Group(),root=piece.matrixWorld.clone().invert();
  out.name='Section';
  const walk=(o:Object3D)=>{
    if(!o.visible||o.userData.suspended||o.name==='Section')return;
    if(o instanceof Mesh&&!('isInstancedMesh' in o)&&!Array.isArray(o.material)){const low=lowered(o,root,height,lids);if(low)out.add(low);}
    o.children.forEach(walk);
  };
  piece.children.forEach(walk);
  return out;
}
export function discardSection(s:Object3D){s.traverse(o=>{if(o instanceof Mesh&&!o.userData.shared)o.geometry.dispose();});}
