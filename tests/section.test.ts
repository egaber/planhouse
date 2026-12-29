import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Group,Mesh,MeshBasicMaterial,Vector3 } from 'three';
import { Batch } from '../src/kit/batch';
import { discardSection,section } from '../src/kit/section';

const wood=new MeshBasicMaterial(),glass=new MeshBasicMaterial();
/** Volume inside closed bodies, and the highest point. */
function measure(g:Group){
  let volume=0,top=-Infinity;
  const a=new Vector3(),b=new Vector3(),c=new Vector3();
  g.updateMatrixWorld(true);
  g.traverse(o=>{
    if(!(o instanceof Mesh))return;
    const p=o.geometry.getAttribute('position'),index=o.geometry.index,n=index?index.count:p.count,at=(i:number,v:Vector3)=>v.fromBufferAttribute(p,index?index.getX(i):i).applyMatrix4(o.matrixWorld);
    for(let i=0;i<n;i+=3){at(i,a);at(i+1,b);at(i+2,c);volume+=a.dot(b.clone().cross(c))/6;top=Math.max(top,a.y,b.y,c.y);}
  });
  return {volume,top};
}
const near=(a:number,b:number,by=1e-3)=>assert.ok(Math.abs(a-b)<by,`${a} is not ${b}`);
function piece(build:(b:Batch)=>void){const b=new Batch();build(b);return b.finish('Piece');}

test('a tall box is cut and gets a lid, a low one stays as it is',()=>{
  const cut=section(piece(b=>{b.box(0,0,0,1,.6,2.4,wood);b.box(2,0,0,1,1,.8,wood);}),1);
  const {volume,top}=measure(cut);
  near(top,1);near(volume,1*.6*1+.8);
  discardSection(cut);
});
test('what stands on a worktop stays whole, and what hangs above the cut goes',()=>{
  const {volume,top}=measure(section(piece(b=>{b.box(0,0,0,2,.6,.92,wood);b.box(.5,0,.92,.3,.2,.3,wood);b.box(-.5,0,1.5,.8,.35,.7,wood);}),1));
  near(top,1.22);near(volume,2*.6*.92+.3*.2*.3);
});
test('a turned, moved or mirrored piece is cut at its own height, and each finish keeps its parts',()=>{
  for(const mirror of [1,-1]){
    const inner=piece(b=>{b.box(0,0,0,.04,.6,2,wood);b.box(1,0,0,.04,.6,2,wood);b.box(.5,.28,.1,.96,.02,1.8,glass);}),outer=new Group();
    inner.position.set(.3,0,-.2);inner.rotation.y=.7;inner.scale.set(mirror,1,1);outer.add(inner);outer.position.set(5,3,1);
    outer.updateMatrixWorld(true);
    const cut=section(outer,.99),{volume,top}=measure(cut),kinds=new Set<unknown>();
    cut.traverse(o=>{if(o instanceof Mesh)kinds.add(o.material);});
    near(top,.99);near(volume,2*.04*.6*.99+.96*.02*.89);
    assert.deepEqual(kinds,new Set([wood,glass]));
  }
});
test('nothing is left of a picture that hangs above the cut',()=>{
  assert.equal(section(piece(b=>b.box(0,0,1.3,1,.03,.7,wood)),1).children.length,0);
});
