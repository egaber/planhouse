import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { gunzipSync } from 'node:zlib';
import { Box3,Group,InstancedBufferGeometry,Matrix4,Mesh,Texture,Vector3,type BufferGeometry,type Material,type WebGLRenderer } from 'three';
import { sampleHouse } from '../src/app/sample';
import { gardenPlan } from '../src/garden/compose';
import { buildGarden } from '../src/garden/scene';
import type { GardenScans } from '../src/kit/assets';
import { Nursery,species,type Species } from '../src/kit/foliage';
import type { Litter } from '../src/kit/planting';
import { bakeHerbs,bakeLeaves,PlantLibrary,type CrownKind,type HerbKind } from '../src/kit/plants';
import { yardMaterials } from '../src/kit/yard';
import { testPalette } from './builtFloor';

const raw=gunzipSync(readFileSync(new URL('../src/kit/assets/plants.bin',import.meta.url)));
const plants=new PlantLibrary(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength) as ArrayBuffer);
const highest=(a:ArrayLike<number>)=>{let top=-Infinity;for(let i=0;i<a.length;i++)top=Math.max(top,a[i]);return top;};
const finite=(g:BufferGeometry)=>Object.values(g.attributes).every(a=>Array.from(a.array as ArrayLike<number>).every(Number.isFinite));
const bark={map:new Texture(),normalMap:new Texture()},barks={olive:bark,shade:bark,feather:bark,plain:bark};

test('the packed plants decode into complete, bounded meshes',()=>{
  const {atlas,crowns,herbs,size:[W,H]}=plants.head;
  for(const [name,boxes] of Object.entries(atlas))for(const [x,y,w,h] of boxes)assert.ok(x>=0&&y>=0&&x+w<=W&&y+h<=H,`${name} leaves the atlas`);
  for(const kind of Object.keys(crowns) as CrownKind[]){
    const g=plants.leaves(kind,'laurel'),wood=plants.wood(kind),n=plants.crown(kind).count;
    assert.equal(g.attributes.position.count,n*6,kind);assert.equal(g.index!.count,n*12,kind);
    for(const m of [g,wood]){
      assert.ok(finite(m),`${kind}: broken numbers`);
      assert.ok(highest(m.index!.array)<m.attributes.position.count,`${kind}: broken faces`);
    }
    const {min,max}=new Box3().setFromBufferAttribute(g.attributes.position as never);
    assert.ok(min.y>-.2&&max.y<6&&max.x-min.x<7&&max.y-min.y>.4,`${kind}: ${min.toArray()} ${max.toArray()}`);
  }
  for(const kind of Object.keys(herbs) as HerbKind[]){
    const g=plants.herb(kind);
    assert.ok(finite(g)&&highest(g.index!.array)<g.attributes.position.count,kind);
    assert.ok(g.userData.height>.05&&g.userData.height<1.4,`${kind} is ${g.userData.height} m tall`);
  }
});

test('leaves are flat, face somewhere and show their picture',()=>{
  const g=plants.leaves('feather','leaflet'),{normal,leafCrown,leafOffset,uv}=g.attributes,{size:[W,H],atlas}=plants.head,v=new Vector3();
  for(let i=0;i<normal.count;i+=97){
    assert.ok(Math.abs(v.fromBufferAttribute(normal,i).length()-1)<.02);
    assert.ok(Math.abs(v.fromBufferAttribute(leafCrown,i).length()-1)<.02);
    const size=v.fromBufferAttribute(leafOffset,i).length();
    assert.ok(size<1.2&&(i%6===1||size>.01),`corner ${i} is ${size} from the twig`);
    const x=uv.getX(i)*W,y=uv.getY(i)*H;
    assert.ok(atlas.leaflet.some(([a,b,w,h])=>x>=a-.1&&x<=a+w+.1&&y>=b-.1&&y<=b+h+.1),`${x}, ${y} is not on a leaflet`);
  }
});

test('every plant that a garden may ask for is in the library',()=>{
  const {crowns,atlas}=plants.head;
  for(const [id,s] of Object.entries(species) as [string,Species][]){
    assert.ok(crowns[s.crown],`${id} has no crown`);
    for(const picture of [s.leaf,...s.bloom?[s.bloom.picture]:[]])assert.ok(atlas[picture]?.length,`${id}: no picture of ${picture}`);
    if(s.bloom)assert.ok(crowns[s.crown].bloom,`${id} has no flowers`);
  }
  const photo=()=>new Texture(),scans:Pick<GardenScans,'ground'|'stone'>={ground:{grass:photo(),grassN:photo(),soil:photo(),soilN:photo()},stone:{face:photo(),reliefA:photo(),reliefB:photo(),teak:photo()}};
  const nursery=new Nursery(plants,new Texture(),barks),p=testPalette(),garden=buildGarden(gardenPlan(sampleHouse()),{p,m:yardMaterials(p,scans as GardenScans),nursery});
  assert.ok(garden.trees.length>3&&garden.beds.length>1,`${garden.trees.length} trees, ${garden.beds.length} beds`);
  // Another garden goes on using the same paint.
  const paints=new Set<Material>();
  for(const m of [...garden.trees.map(t=>t.leaves),...garden.beds] as Mesh<BufferGeometry,Material>[]){
    paints.add(m.material);
    m.material.addEventListener('dispose',()=>assert.fail('a garden that goes takes the paint of the others with it'));
  }
  assert.equal(paints.size,2);
  garden.dispose();
});

test('photographs receive real leaves at the place of the tree',()=>{
  const world=new Matrix4().makeRotationY(1.1).setPosition(7,0,-20),source=plants.leaves('olive','olivetwig'),g=bakeLeaves(source,.2,2,world);
  assert.equal(g.index!.count,Math.round(source.userData.leaves*.2)*12);
  assert.ok(finite(g));
  const middle=new Box3().setFromBufferAttribute(g.attributes.position as never).getCenter(new Vector3());
  assert.ok(Math.hypot(middle.x-7,middle.z+20)<1.2&&middle.y>1,middle.toArray().join());
  const bed=bakeHerbs(plants.herb('mondo'),Float32Array.from([1,0,-2,1,3,0,-4,.5]),Float32Array.from([1,0,0,1,0,1,0,1])),b=new Box3().setFromBufferAttribute(bed.attributes.position as never);
  assert.ok(finite(bed)&&b.min.x>.5&&b.max.x<3.5&&b.min.z<-3.8&&b.max.z>-2.5);
});

test('all plants share their materials, and each brings its own look to the draw call',()=>{
  const nursery=new Nursery(plants,new Texture(),barks);
  const olive=nursery.tree('olive',2,3,3,1.2,0),lemon=nursery.tree('citrus',5,3,3,1.2,1),willow=nursery.tree('willow',9,3,5,2.5,1),bed=nursery.bed('mondo',[{x:1,y:1,size:1,turn:0}]);
  assert.equal(olive.leaves.material,lemon.leaves.material);assert.equal(olive.leaves.customDepthMaterial,lemon.leaves.customDepthMaterial);
  assert.notEqual(olive.leaves.material,bed.material);
  /** What reaches the shader when this mesh is drawn. */
  const drawn=(m:typeof olive.leaves,camera={userData:{}},shadow=false)=>{
    const values=new Map<number,number[]>(),r={getContext:()=>({vertexAttrib4f:(at:number,...v:number[])=>values.set(at,v)})} as unknown as WebGLRenderer;
    if(shadow)m.onBeforeShadow(r,m as never,camera as never,camera as never,m.geometry,m.material,null as never);
    else m.onBeforeRender(r,null as never,camera as never,m.geometry,m.material,null as never);
    return {values,count:m.geometry.drawRange.count};
  };
  olive.detail(1,1);lemon.detail(30,1);willow.detail(60,1);
  const close=drawn(olive.leaves),far=drawn(lemon.leaves),blurred=drawn(olive.leaves,{userData:{coarse:true}}),shade=drawn(olive.leaves,undefined,true);
  assert.notDeepEqual(close.values.get(14),far.values.get(14),'silver olive leaves are not lemon leaves');
  assert.equal(close.count,olive.leaves.geometry.index!.count);assert.equal(close.values.get(13)![0],1);
  assert.ok(far.count<lemon.leaves.geometry.index!.count*.2&&far.values.get(13)![1]>1,'fewer and larger leaves from afar');
  assert.ok(drawn(willow.leaves).count>=willow.leaves.geometry.index!.count*.5,'the few long withies of a willow are not thinned as much');
  for(const few of [blurred,shade])assert.ok(few.count<close.count*.43&&few.count>close.count*.41,'mirrors and shadows need fewer leaves');
  assert.ok(drawn(bed).values.has(14)&&!drawn(bed).values.has(13));
  nursery.dispose();
});

test('fallen leaves of every kind lie in one mesh, each with its own colour',()=>{
  const nursery=new Nursery(plants,new Texture(),barks),spots=(n:number,x:number)=>Array.from({length:n},(_,i)=>({x:x+i*.3,y:i*.2,size:.8,turn:i,hue:.1,stretch:1,level:.01}));
  const heaps:Litter[]=[{picture:'laurel',length:.08,tint:[1.9,1.25,.55],spots:spots(9,2)},{picture:'leaflet',length:.055,tint:[2.2,1.7,.5],spots:spots(6,8)}];
  const m=nursery.litter(heaps),count=15,{position,herbAt,leafFace}=m.geometry.attributes;
  assert.ok(!(m.geometry instanceof InstancedBufferGeometry));
  assert.equal(position.count,count*6);assert.equal(m.geometry.index!.count,count*12);assert.ok(finite(m.geometry));
  assert.equal(highest(m.geometry.index!.array),position.count-1);
  const tints=new Set(Array.from({length:position.count},(_,i)=>[leafFace.getX(i),leafFace.getY(i),leafFace.getZ(i)].map(v=>v.toFixed(2)).join()));
  assert.deepEqual(tints,new Set(heaps.map(h=>h.tint.map(v=>v.toFixed(2)).join())));
  for(let i=0;i<position.count;i+=6)assert.ok(m.geometry.boundingBox!.containsPoint(new Vector3(herbAt.getX(i),herbAt.getY(i),herbAt.getZ(i))));
  const flat=(m.userData.bake as ()=>BufferGeometry)();
  assert.equal(flat.index!.count,count*12);assert.ok(finite(flat));
  nursery.dispose();
});

test('the pictures that the app draws itself wait until somebody looks at them',()=>{
  // Without a page there is nothing to draw on, so a finish that drew its picture at once would fail here.
  const p=testPalette(),lazy=Object.values(p).flatMap(m=>m&&typeof m==='object'&&'map' in m&&m.map instanceof Texture&&Object.getOwnPropertyDescriptor(m.map.source,'data')?.get?[m.map]:[]);
  assert.ok(new Set(lazy).size>15,`${new Set(lazy).size} pictures wait`);
  assert.throws(()=>p.marble.map!.image as unknown,/document/);
  const group=new Group();group.add(new Mesh(undefined,p.marble));
  assert.ok(p.marble.map!.version>0,'the renderer knows that there is something to load');
});
