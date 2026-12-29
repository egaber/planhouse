import * as T from 'three';
import { boundsOf,toWorld,wallQuad } from '../house/geometry';
import { wallBlocks,type Block } from '../house/nav';
import type { LevelPlan } from '../house/shell';
import { inTrap,type Trap } from '../house/regions';

// Quarter-metre cells in plan X, plan Y and elevation. The field describes the
// building envelope, not the furniture, and doesn't move with the camera.
const density=4,most=[136,136,72];
export interface Pane {level:number;bounds:T.Box3;normal:T.Vector3;area:number}
/** `roof` gives the height of a pitched roof over a point, for the rooms that reach up to it. */
export function daylight(plans:readonly LevelPlan[],ground:number,roof?:(x:number,y:number)=>number){
  const r=boundsOf(plans.flatMap(p=>p.walls.flatMap(w=>[w.wall.a,w.wall.b])));
  if(!Number.isFinite(r.x))Object.assign(r,{x:0,y:0,X:1,Y:1});
  const low=plans[0]?.z??0,top=plans.at(-1),high=(top?top.z+top.floor.rise:3)+(roof?3.5:1.2);
  const origin=new T.Vector3(r.x-3,r.y-3,low-.75);
  const [W,D,H]=[r.X-r.x+6,r.Y-r.y+6,high-origin.z].map((v,i)=>Math.min(most[i],Math.ceil(v*density))),slice=W*D;
  const scale=new T.Vector3(density/W,density/D,density/H),solid=new Uint8Array(slice*H);
  const cell=(z:number)=>Math.round((z-origin.z)*density);
  function fill(x:number,y:number,bottom:number,over:number){
    const z0=Math.max(0,cell(bottom)),z1=Math.min(H,Math.max(z0+1,cell(over)));
    for(let z=z0;z<z1;z++)solid[x+W*y+z*slice]=1;
  }
  function each(box:{x:number;y:number;X:number;Y:number},fn:(i:number,j:number,x:number,y:number)=>void){
    const x0=Math.max(0,Math.floor((box.x-origin.x)*density)),x1=Math.min(W-1,Math.ceil((box.X-origin.x)*density));
    const y0=Math.max(0,Math.floor((box.y-origin.y)*density)),y1=Math.min(D-1,Math.ceil((box.Y-origin.y)*density));
    for(let j=y0;j<=y1;j++)for(let i=x0;i<=x1;i++)fn(i,j,(i+.5)/density+origin.x,(j+.5)/density+origin.y);
  }
  const flat=(traps:readonly Trap<unknown>[],bottom:(x:number,y:number)=>number)=>{
    for(const t of traps)each({x:Math.min(t.x0,t.x1),y:t.y,X:Math.max(t.X0,t.X1),Y:t.Y},(i,j,x,y)=>{if(inTrap(t,x,y)){const z=bottom(x,y);fill(i,j,z,z+1/density);}});
  };
  const block=(b:Block,over?:(x:number,y:number)=>number)=>{
    const c=Math.abs(b.c),s=Math.abs(b.s),v=Math.max(b.v,.5/density),rx=c*b.u+s*v,ry=s*b.u+c*v;
    each({x:b.x-rx,y:b.y-ry,X:b.x+rx,Y:b.y+ry},(i,j,x,y)=>{
      const dx=x-b.x,dy=y-b.y;
      if(Math.abs(dx*b.c+dy*b.s)<=b.u+.01&&Math.abs(dy*b.c-dx*b.s)<=v)fill(i,j,b.low,over?over(x,y):b.high);
    });
  };
  const panes:Pane[]=[];
  for(const p of plans){
    const {clear}=p.floor,last=p===top;
    flat(p.ground,()=>p.z-1/density);
    if(!last||!roof)flat(p.lid,()=>p.z+clear);
    else flat(p.lid,(x,y)=>roof(x,y));
    for(const w of p.walls){
      if(w.wall.kind==='glass')continue;
      const full=(w.wall.h??clear)>=clear-.05;
      for(const b of wallBlocks(w.wall,p.z,clear,w.frame))if(b.v>.03)block(b,last&&roof&&full&&b.high>p.z+clear-.05?(x,y)=>roof(x,y):undefined);
      for(const o of w.wall.openings){
        const lo=w.frame.lo+o.at,[x,y]=toWorld(w.frame,lo+o.w/2,0);
        if(o.kind==='entrance'){block({x,y,c:w.frame.c,s:w.frame.s,u:o.w/2,v:.05,low:p.z,high:p.z+o.h});continue;}
        if(o.kind!=='window'&&o.kind!=='sliding'||o.glass&&o.glass!=='clear')continue;
        const q=boundsOf(wallQuad({...w.wall,t:.02},0,o.at,o.at+o.w)),h=p.z+o.sill;
        panes.push({level:p.index,bounds:new T.Box3(new T.Vector3(q.x,h,-q.Y),new T.Vector3(q.X,h+o.h,-q.y)),normal:new T.Vector3(-w.frame.s,0,-w.frame.c),area:o.w*o.h});
      }
    }
    // The earth around a basement.
    if(p.index<ground)for(const w of p.walls){
      const {left,right}=w;
      for(const [side,sign] of [[left,1],[right,-1]] as const)for(const s of side)if(!s.room){
        const [x,y]=toWorld(w.frame,(s.lo+s.hi)/2,sign*(w.wall.t/2+.25));
        block({x,y,c:w.frame.c,s:w.frame.s,u:(s.hi-s.lo)/2,v:.2,low:p.z,high:Math.min(0,p.z+p.floor.rise)});
      }
    }
  }
  // Sweep incoming sky visibility in eight azimuths. Interpolate between
  // neighbouring elevations to integrate a broad lobe instead of hard rays.
  const flow=new Float32Array(solid.length),data=new Uint8Array(solid.length);
  for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
    if(!dx&&!dy)continue;
    const rise=.46*Math.hypot(dx,dy),step=dx+W*dy;
    for(let z=H-1;z>=0;z--)for(let y=dy>0?D-1:0;y>=0&&y<D;y+=dy>0?-1:1){
      for(let x=dx>0?W-1:0;x>=0&&x<W;x+=dx>0?-1:1){
        const i=x+W*y+z*slice,k=i+step;
        const edge=z===H-1||x+dx<0||x+dx===W||y+dy<0||y+dy===D;
        flow[i]=solid[i]?0:edge?1:flow[k]*(1-rise)+flow[k+slice]*rise;
        data[i]+=Math.round(31*flow[i]);
      }
    }
  }
  // Diffuse the eight discrete directions within each room. Solid cells stop
  // neighbouring rooms from bleeding through a partition.
  for(let pass=0;pass<6;pass++){
    for(let z=1;z<H-1;z++)for(let y=1;y<D-1;y++){
      const row=z*slice+y*W;
      for(let i=row+1;i<row+W-1;i++){
        if(solid[i])continue;
        flow[i]=(2*data[i]+data[i-1]+data[i+1]+data[i-W]+data[i+W]+data[i-slice]+data[i+slice])/8;
      }
    }
    for(let z=1;z<H-1;z++)for(let y=1;y<D-1;y++){
      const row=z*slice+y*W;
      for(let i=row+1;i<row+W-1;i++)if(!solid[i])data[i]=Math.round(flow[i]);
    }
  }
  const sky=new T.Data3DTexture(data,W,D,H);
  sky.format=T.RedFormat;sky.minFilter=sky.magFilter=T.LinearFilter;sky.unpackAlignment=1;sky.needsUpdate=true;
  return {sky,panes,origin,scale};
}
export type SkyField=ReturnType<typeof daylight>;
