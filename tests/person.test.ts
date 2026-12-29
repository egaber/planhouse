import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Box3,BoxGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,Vector3,type BufferAttribute,type SkinnedMesh } from 'three';
import { sampleHouse } from '../src/app/sample';
import { Follow } from '../src/kit/follow';
import { Picker } from '../src/kit/measure';
import { Person,PersonData,type Perch } from '../src/kit/person';
import { fit } from '../src/kit/yardPlans';
import { Walk } from '../src/house/nav';
import { layAreas } from '../src/house/regions';
import type { Piece,Pt } from '../src/house/model';
import { perchFor,placeOfSeat,seatsOfFitting,seatsOfPiece } from '../src/tour/seats';

const file=readFileSync(new URL('../src/kit/assets/person.bin',import.meta.url)),data=new PersonData(file.buffer.slice(file.byteOffset,file.byteOffset+file.length) as ArrayBuffer);
const near=(a:number,b:number,eps=1e-3)=>assert.ok(Math.abs(a-b)<eps,`${a} is not ${b}`);
const flat=()=>0;
function somebody(cm:number,x=0,y=0,h=0,yaw=0){
  const p=new Person(data,{shadow:new MeshBasicMaterial()});p.appear(x,y,h,yaw,cm);p.advance(0,0,undefined,()=>h,h);
  return p;
}
function outline(p:Person){
  const box=new Box3();
  p.group.traverse(o=>{if((o as SkinnedMesh).isSkinnedMesh)box.union(new Box3().setFromBufferAttribute((o.userData.bake as ()=>{attributes:{position:never}})().attributes.position));});
  return box;
}
/** An empty floor. */
const open=()=>new Walk({...sampleHouse(),floors:[{...sampleHouse().floors[0],walls:[],rooms:[],pieces:[],flights:[]}]},{ground:layAreas([{poly:[[-5,-5],[5,-5],[5,5],[-5,5]] as Pt[],tag:1}]),blocks:[]});
const perch=(more:Partial<Perch>={}):Perch=>({hip:[0,0],yaw:0,top:.45,floor:0,lean:0,path:[[0,.7]],...more});

test('the chosen height is the height from the soles to the crown',()=>{
  for(const cm of [100,160,210]){
    const box=outline(somebody(cm,2,3,.68,1.1));
    near(box.min.y,.68,.012);near(box.max.y,.68+cm/100,.02);
  }
});
test('the foot that carries him stays where it is, and in the end he stands still',()=>{
  const p=somebody(172),dt=1/60,pace=p.pace(false);
  let y=0,slid=0,planted=0;
  for(let i=0;i<240;i++){
    y+=pace*dt;p.place(0,y,0,172);
    const before={L:p.joint('L_Toe0'),R:p.joint('R_Toe0')};
    p.advance(dt,pace*dt,0,flat,0);
    if(i<90)continue;
    const after={L:p.joint('L_Toe0'),R:p.joint('R_Toe0')},side=after.L.y<after.R.y?'L':'R';
    if(after[side].y>.03)continue;
    slid+=Math.abs(after[side].z-before[side].z);planted+=pace*dt;
  }
  assert.ok(planted>1&&slid/planted<.35,`The standing foot slides ${(100*slid/planted).toFixed(0)}% of the way`);
  let n=0;
  while(p.advance(.1,0,undefined,flat,0)&&n<400)n++;
  assert.ok(n>60&&n<300&&!p.moving,'He never comes to rest, and the picture is drawn forever');
});
test('on the stairs of a house each foot stands on its own tread',()=>{
  const walk=new Walk(sampleHouse(),{ground:[],blocks:[]}),{stair:s,z}=walk.climbs[0],t=s.treads[3],dt=1/60,x=(t.box.x+t.box.X)/2;
  let y=(t.box.y+t.box.Y)/2,h=z+t.h;
  near(walk.footing(x,y,h),h);
  const p=somebody(172,x,y,h,0);
  for(let i=0;i<70;i++){y+=.012;h=walk.footing(x,y,h);p.place(x,y,h,172);p.advance(dt,.012,0,walk.footing,h);}
  for(let i=0;i<120;i++)p.advance(dt,0,undefined,walk.footing,h);
  assert.ok(h>z+t.h+.3,'He did not climb');
  for(const side of ['L','R']){
    const foot=p.joint(`${side}_Foot`),over=foot.y-walk.footing(foot.x,-foot.z,h);
    assert.ok(over>.03&&over<.32,`The ${side} foot is ${over.toFixed(2)} m above its tread`);
  }
});
test('seated he rests on the cushion with his soles on the floor, and short legs hang',()=>{
  for(const [cm,top] of [[160,.45],[176,.42],[195,.48]]){
    const p=somebody(cm);p.sit(perch({top}));p.settle();
    for(let i=0;i<90;i++)p.advance(1/60,0,undefined,flat,0);
    assert.equal(p.act,'seated');
    const hip=p.joint('Pelvis').y-top,toes=['L_Toe0','R_Toe0'].map(n=>p.joint(n).y).sort((a,b)=>a-b);
    assert.ok(hip>.08&&hip<.22,`hip ${hip}`);
    // At ease he crosses his ankles: one sole is on the floor, the other foot rests on it.
    assert.ok(toes[0]>-.02&&toes[0]<.13&&toes[1]<.27,`${cm} cm: toes at ${toes}`);
  }
  const child=somebody(105);child.sit(perch());child.settle();child.advance(1/60,0,undefined,flat,0);
  assert.ok(child.joint('L_Foot').y>.12);
});
test('he sits down, lies down and gets up by himself, and ends on clear floor',()=>{
  const p=somebody(172,.2,1.1),seat=perch({top:.6,bunk:{hip:[.5,-.4],yaw:Math.PI/2,top:.6,pillow:.16,raise:0}}),acts=new Set<string>();
  const run=(until:string)=>{for(let i=0;i<900&&p.act!==until;i++){p.advance(1/60,0,undefined,flat,0);acts.add(p.act);assert.ok(Number.isFinite(p.crown.y));}assert.equal(p.act,until);};
  p.sit(seat);assert.ok(p.busy);run('seated');
  p.recline();run('lying');
  for(let i=0;i<60;i++)p.advance(1/60,0,undefined,flat,0);
  const box=outline(p);assert.ok(box.max.y<1&&box.max.x-box.min.x>1.5,'He should lie flat along the bed');
  p.rise();run('free');
  for(const act of ['going','down','lying down','sitting up','up','leaving'])assert.ok(acts.has(act),act);
  near(p.group.position.x,0,.02);near(p.group.position.z,-.7,.02);
});
test('on a sunbed his back follows the rest, whatever his height',()=>{
  const f=fit('sunbed',0,0,.68,1.94,.42),walk=open();
  for(const cm of [120,160,200]){
    const p=somebody(cm);p.sit(perchFor(seatsOfFitting(f,0,0)[0],cm,walk)!);p.settle();p.recline();p.settle();p.advance(1/60,0,undefined,flat,0);
    // The cushion rises from 32 cm behind the middle, 52 cm on the 62 cm to its head end.
    const above=(name:string)=>{const v=p.joint(name),y=-v.z;return v.y-(.335+Math.max(0,y-.32)*.52/.62);};
    for(const name of ['Spine1','Spine2','Neck','Head'])assert.ok(above(name)>.01&&above(name)<.34,`${cm} cm: ${name} is ${above(name).toFixed(2)} m above the cushion`);
  }
});
test('at a table neither his trunk nor his legs are in the table top',()=>{
  const walk=open(),parts=new Set(['Pelvis','Spine','Spine1','Spine2','L_Thigh','R_Thigh','L_Calf','R_Calf'].map(n=>data.bone(n)));
  const piece=(k:Piece['k'],w:number,d:number,more:Partial<Piece>={})=>seatsOfPiece({id:'t',k,x:0,y:0,w,d,a:0,style:0,...more},0,{})[0];
  for(const [name,s] of [['desk',piece('desk',1.3,.6)],['table',piece('dining',2,1,{style:1})],['round table',piece('dining',1.1,1.1,{seats:4})],['island',piece('island',2.2,.95,{style:1,fit:'oak'})],
    ['garden table',seatsOfFitting(fit('chair',0,0,.5,.54,.84),0,0)[0]],['bar',seatsOfFitting(fit('stool',0,0,.38,.38,.79),0,0)[0]]] as const)for(const cm of [120,160,200]){
    const p=somebody(cm);p.sit(perchFor(s,cm,walk)!);p.settle();for(let i=0;i<40;i++)p.advance(1/30,0,undefined,flat,0);
    const i=placeOfSeat(s),a=i.a*Math.PI/180,{height,edge}=s.table!;
    let deep=0;
    p.group.traverse(o=>{
      const m=o as SkinnedMesh;
      if(!m.isSkinnedMesh)return;
      const at=(o.userData.bake as ()=>{attributes:{position:BufferAttribute}})().attributes.position,{skinIndex,skinWeight}=m.geometry.attributes;
      for(let v=0;v<at.count;v++){
        const most=[0,1,2,3].reduce((q,k)=>skinWeight.getComponent(v,k)>skinWeight.getComponent(v,q)?k:q,0);
        if(parts.has(skinIndex.getComponent(v,most))&&at.getY(v)>height-.05&&at.getY(v)<height)deep=Math.max(deep,edge+(at.getX(v)-i.x)*Math.sin(a)-(-at.getZ(v)-i.y)*Math.cos(a));
      }
    });
    assert.ok(deep<.01,`At the ${name} somebody of ${cm} cm is ${(deep*100).toFixed(0)} cm inside the top`);
  }
});
test('the camera stays behind him, comes closer before a wall and gives up where there is no room',()=>{
  const scene=new Group(),camera=new PerspectiveCamera(65,1.6,.038,176),picker=new Picker(scene),head=new Vector3(4,5,-10),chase=new Follow();
  const look=(zoom=100)=>chase.place(camera,picker,head,Math.PI,-.05,160,zoom,1/60);
  assert.ok(look());assert.ok(camera.position.z<-12);
  const far=camera.position.z;chase.cut();assert.ok(look(200));assert.ok(camera.position.z>far+.8,'Zooming should bring the camera closer');
  const wall=new Mesh(new BoxGeometry(4,4,.1),new MeshBasicMaterial());scene.add(wall);
  wall.position.set(4,5,-11.3);scene.updateMatrixWorld(true);picker.invalidate();
  assert.ok(look());assert.ok(camera.position.z>-11.25&&camera.position.z<-10.6);
  assert.equal(chase.roomiest(camera,picker,head,[Math.PI,0],-.05,160),0);
  wall.position.z=-10.4;scene.updateMatrixWorld(true);
  assert.ok(!look());
});
test('beside a wall the camera changes to his other shoulder and comes back when there is room',()=>{
  const scene=new Group(),camera=new PerspectiveCamera(65,1.6,.038,176),picker=new Picker(scene),head=new Vector3(4,5,-10),chase=new Follow(),wall=new Mesh(new BoxGeometry(.1,4,8),new MeshBasicMaterial());
  const look=()=>chase.place(camera,picker,head,Math.PI,-.05,160,100,1/60),right=()=>(camera.position.x-head.x)*Math.cos(Math.PI);
  assert.ok(look());assert.ok(right()>.2);
  // It runs along the way he goes, a hand from his right shoulder.
  wall.position.set(4-.22,5,-12);scene.add(wall);scene.updateMatrixWorld(true);picker.invalidate();
  assert.ok(look());assert.ok(right()<.1&&camera.position.z<-11.5,`at ${right().toFixed(2)}, ${camera.position.z.toFixed(2)}`);
  scene.remove(wall);picker.invalidate();
  for(let i=0;i<120;i++)look();
  assert.ok(right()>.2);
});
