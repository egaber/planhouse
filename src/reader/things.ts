import type { CarSpot,Piece,PieceKind,Pt,Room } from '../house/model';
import { boundsOf,clamp,dist,inside,mm,unit } from '../house/geometry';
import { objectNames,type ObjectName } from './sight';

export type Draft=Omit<Piece,'id'>;
/** The things a drawing shows, asked for by a point on the plan in metres. */
export type Look=(x:number,y:number)=>ObjectName;
interface Side {a:Pt;b:Pt;u:Pt;/** Into the room. */n:Pt;l:number;/** Angle of a piece with its back to this wall. */angle:number}
const cell=.05;

export function sidesOf(poly:readonly Pt[]):Side[]{
  return poly.map((a,i)=>{
    const b=poly[(i+1)%poly.length],u=unit(a,b);
    // The outline runs anticlockwise, so the room is on the left.
    return {a,b,u,n:[-u[1],u[0]] as Pt,l:dist(a,b),angle:Math.round(Math.atan2(-u[1],-u[0])*18000/Math.PI)/100};
  });
}
const go=(p:Pt,u:Pt,k:number):Pt=>[p[0]+u[0]*k,p[1]+u[1]*k];

interface Blot {cells:Pt[];x:number;y:number;X:number;Y:number}
/** Patches of the same things inside a room. */
function patches(room:Room,look:Look,kinds:readonly ObjectName[],least:number):Blot[]{
  const b=boundsOf(room.poly),w=Math.ceil((b.X-b.x)/cell),h=Math.ceil((b.Y-b.y)/cell),on=new Uint8Array(w*h),out:Blot[]=[];
  for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const x=b.x+(i+.5)*cell,y=b.y+(j+.5)*cell;
    if(kinds.includes(look(x,y))&&inside(room.poly,x,y))on[j*w+i]=1;
  }
  for(let k=0;k<on.length;k++){
    if(on[k]!==1)continue;
    const list=[k];
    on[k]=2;
    for(let q=0;q<list.length;q++){
      const i=list[q]%w,j=(list[q]-i)/w;
      for(let dj=-1;dj<=1;dj++)for(let di=-1;di<=1;di++){const I=i+di,J=j+dj;if(I>=0&&J>=0&&I<w&&J<h&&on[J*w+I]===1){on[J*w+I]=2;list.push(J*w+I);}}
    }
    if(list.length*cell*cell<least)continue;
    const cells=list.map((q):Pt=>[b.x+(q%w+.5)*cell,b.y+(Math.floor(q/w)+.5)*cell]),xs=cells.map(p=>p[0]).sort((p,q)=>p-q),ys=cells.map(p=>p[1]).sort((p,q)=>p-q),cut=Math.floor(list.length*.02);
    out.push({cells,x:xs[cut]-cell/2,X:xs[list.length-1-cut]+cell/2,y:ys[cut]-cell/2,Y:ys[list.length-1-cut]+cell/2});
  }
  return out;
}
/** The wall a thing stands against: near, parallel, and long enough. `lie` prefers the long or the short side at the wall. */
function backOf(b:Pick<Blot,'x'|'y'|'X'|'Y'>,sides:readonly Side[],lie:'long'|'short'|'any'){
  const c:Pt=[(b.x+b.X)/2,(b.y+b.Y)/2],w=b.X-b.x,h=b.Y-b.y;
  let best:{side:Side;along:number;deep:number;gap:number;at:number}|undefined,least=Infinity;
  for(const s of sides){
    const along=Math.abs(s.u[0])*w+Math.abs(s.u[1])*h,deep=Math.abs(s.n[0])*w+Math.abs(s.n[1])*h,at=(c[0]-s.a[0])*s.u[0]+(c[1]-s.a[1])*s.u[1],gap=(c[0]-s.a[0])*s.n[0]+(c[1]-s.a[1])*s.n[1]-deep/2;
    if(gap<-.35||gap>.6||at<-.1||at>s.l+.1)continue;
    const wrong=lie==='long'&&along<deep*.95||lie==='short'&&along>deep*1.05?.5:0,score=Math.abs(gap)+wrong+(s.l<along*.6?.3:0);
    if(score<least){least=score;best={side:s,along,deep,gap,at};}
  }
  return best;
}
/** A piece with its back to a wall. */
function against(k:PieceKind,s:Side,at:number,w:number,d:number,style=0,more:Partial<Draft>={}):Draft{
  const t=clamp(at,Math.min(w/2,s.l/2),Math.max(s.l-w/2,s.l/2)),p=go(go(s.a,s.u,t),s.n,d/2+.01);
  return {k,x:mm(p[0]),y:mm(p[1]),w:mm(w),d:mm(d),a:s.angle,style,...more};
}
/** A piece that stands free, lined up with the drawing. */
const free=(k:PieceKind,b:Pick<Blot,'x'|'y'|'X'|'Y'>,style=0,more:Partial<Draft>={}):Draft=>{
  const w=b.X-b.x,h=b.Y-b.y,turn=h>w;
  return {k,x:mm((b.x+b.X)/2),y:mm((b.y+b.Y)/2),w:mm(turn?h:w),d:mm(turn?w:h),a:turn?90:0,style,...more};
};

/** Stretches along the walls that are taken by some kinds of things, to a depth of about sixty centimetres. */
function runs(sides:readonly Side[],look:Look,kinds:readonly ObjectName[],deep=.6,least=.55):{side:Side;from:number;to:number}[]{
  const out:{side:Side;from:number;to:number}[]=[];
  for(const s of sides){
    if(s.l<least)continue;
    const n=Math.ceil(s.l/cell),on=Array.from({length:n},(_,i)=>{
      let hit=0,all=0;
      for(let v=.08;v<deep*.92;v+=cell){all++;const p=go(go(s.a,s.u,(i+.5)*s.l/n),s.n,v);if(kinds.includes(look(...p)))hit++;}
      return hit>all*.5;
    });
    for(let i=0;i<n;i++){
      if(!on[i])continue;
      let j=i,gap=0;
      while(j+1<n&&(on[j+1]||gap<6)){gap=on[j+1]?0:gap+1;j++;}
      j-=gap;
      const from=i*s.l/n,to=(j+1)*s.l/n;
      if(to-from>=least)out.push({side:s,from:from<.14?0:from,to:to>s.l-.14?s.l:to});
      i=j+gap;
    }
  }
  // Where two runs meet in a corner, the longer one keeps it.
  out.sort((a,b)=>(b.to-b.from)-(a.to-a.from));
  const kept:typeof out=[];
  for(const r of out){
    for(const k of kept){
      if(k.side===r.side)continue;
      for(let guard=0;guard<40&&r.to-r.from>.3;guard++){
        const head=go(go(r.side.a,r.side.u,r.from+.03),r.side.n,deep/2),tail=go(go(r.side.a,r.side.u,r.to-.03),r.side.n,deep/2);
        const taken=(p:Pt)=>{const d:Pt=[p[0]-k.side.a[0],p[1]-k.side.a[1]],at=d[0]*k.side.u[0]+d[1]*k.side.u[1],off=d[0]*k.side.n[0]+d[1]*k.side.n[1];return at>k.from-.02&&at<k.to+.02&&off>-.05&&off<deep+.02;};
        if(taken(head))r.from+=.05;else if(taken(tail))r.to-=.05;else break;
      }
    }
    if(r.to-r.from>=least)kept.push(r);
  }
  return kept;
}

/** What may stand in a room. Anything else was misread. */
const wets:readonly PieceKind[]=['toilet','bath','shower','vanity','washer','closet'],any:readonly PieceKind[]=['sofa','armchair','coffee','dining','bed','desk','closet','entryCloset','kitchen','island','shower','bath','toilet','vanity','washer'];
const welcome:Readonly<Partial<Record<Room['use'],readonly PieceKind[]>>>={
  bath:wets,wc:['toilet','vanity','shower'],laundry:['washer','vanity','closet','toilet'],bedroom:['bed','closet','desk','armchair','sofa','shower','bath','toilet'],
  living:['sofa','armchair','coffee','dining','kitchen','island','desk','closet','entryCloset'],kitchen:['kitchen','island','dining','closet','washer'],dining:['dining','closet','sofa'],
  hall:['entryCloset','closet'],stairs:['closet'],office:['desk','closet','sofa','armchair','bed'],closet:['closet'],storage:['closet','washer'],garage:['closet'],lift:['lift'],terrace:[],well:[],void:[],tech:['washer','closet'],
};
export const thingsIn=(room:Room,look:Look)=>allIn(room,look).filter(d=>(welcome[room.use]??any).includes(d.k));
/** Furniture and fittings of one room, as far as the drawing shows them. */
function allIn(room:Room,look:Look):Draft[]{
  const sides=sidesOf(room.poly),out:Draft[]=[],wet=room.use==='bath'||room.use==='wc'||room.use==='laundry',cooks=!wet&&patches(room,look,['hob','fridge','counter','sink'],.5).length>0;
  for(const b of patches(room,look,['toilet'],.06)){
    const s=backOf(b,sides,'short')??backOf(b,sides,'any');
    if(s)out.push(against('toilet',s.side,s.at,.38,.62));
  }
  for(const b of patches(room,look,['bath'],.5)){
    const s=backOf(b,sides,'long'),w=clamp(Math.max(b.X-b.x,b.Y-b.y),1.3,2),d=clamp(Math.min(b.X-b.x,b.Y-b.y),.65,1);
    out.push(s?against('bath',s.side,s.at,w,d):free('bath',b));
  }
  for(const b of patches(room,look,['shower'],.35)){
    const s=backOf(b,sides,'any'),w=clamp(s?.along??b.X-b.x,.7,1.8),d=clamp(s?.deep??b.Y-b.y,.7,1.3);
    if(s)out.push(against('shower',s.side,s.at,w,d));
  }
  for(const b of patches(room,look,['washer'],.15)){
    const s=backOf(b,sides,'any');
    if(!s)continue;
    const n=Math.max(1,Math.min(3,Math.round(s.along/.62)));
    for(let i=0;i<n;i++)out.push(against('washer',s.side,s.at+(i-(n-1)/2)*.62,.6,.62));
  }
  if(wet||!cooks)for(const r of runs(sides,look,['basin','counter','sink'],.42,.38)){
    let basin=false;
    for(let t=r.from;t<r.to;t+=cell)if(['basin','sink'].includes(look(...go(go(r.side.a,r.side.u,t),r.side.n,.24))))basin=true;
    if(basin)out.push(against('vanity',r.side,(r.from+r.to)/2,clamp(r.to-r.from,.45,2.4),room.use==='wc'?.36:.48));
  }
  const cupboards=runs(sides,look,['closet'],.5,.5);
  if(cooks){
    const kinds:readonly ObjectName[]=['counter','sink','hob','fridge'],cooking=runs(sides,look,kinds,.6,.9);
    // A cupboard at the end of the counter that is as deep as wide holds the refrigerator.
    const cold=cooking.map(r=>{
      const c=cupboards.find(c=>c.side===r.side&&c.to-c.from<.98&&(Math.abs(c.to-r.from)<.22||Math.abs(c.from-r.to)<.22));
      if(!c)return;
      cupboards.splice(cupboards.indexOf(c),1);
      const at=(c.from+c.to)/2;
      r.from=Math.min(r.from,c.from);r.to=Math.max(r.to,c.to);
      return at;
    });
    for(const [i,r] of cooking.entries()){
      const w=r.to-r.from,parts:NonNullable<Piece['parts']>[number][]=[];
      for(const [name,k] of [['sink','sink'],['hob','hob'],['fridge','fridge']] as const){
        let sum=0,n=0;
        for(let t=r.from;t<r.to;t+=cell)for(let v=.1;v<.55;v+=cell)if(look(...go(go(r.side.a,r.side.u,t),r.side.n,v))===name){sum+=t;n++;}
        // Seen from the front, the counter runs against the direction of the wall.
        if(n*cell*cell>.05)parts.push({k,at:mm(clamp(r.to-sum/n,.34,w-.34))});
      }
      if(cold[i]!==undefined&&!parts.some(p=>p.k==='fridge'))parts.push({k:'fridge',at:mm(clamp(r.to-cold[i],.38,w-.38))});
      if(!parts.some(p=>p.k==='sink')&&cooking.length===1&&w>1.6)parts.push({k:'sink',at:mm(w*.35)});
      if(!parts.some(p=>p.k==='hob')&&cooking.length===1&&w>1.6)parts.push({k:'hob',at:mm(w*.72)});
      out.push(against('kitchen',r.side,(r.from+r.to)/2,w,.6,0,{fit:'run',parts:parts.sort((a,b)=>a.at-b.at)}));
    }
    for(const b of patches(room,look,kinds,.55)){
      const c:Pt=[(b.x+b.X)/2,(b.y+b.Y)/2],w=b.X-b.x,h=b.Y-b.y;
      if(b.cells.length*cell*cell<w*h*.7||Math.min(w,h)<.55||Math.min(w,h)>1.5||Math.max(w,h)<1.1)continue;
      // An island keeps its distance from every wall.
      if(sides.every(s=>{const off=(c[0]-s.a[0])*s.n[0]+(c[1]-s.a[1])*s.n[1]-(Math.abs(s.n[0])*w+Math.abs(s.n[1])*h)/2,at=(c[0]-s.a[0])*s.u[0]+(c[1]-s.a[1])*s.u[1];return at<0||at>s.l||off>.5;}))out.push(free('island',b,1,{fit:'oak'}));
    }
  }
  for(const r of cupboards){
    // What lies further out tells how deep the cupboard is.
    let deep=.5;
    const middle=(r.from+r.to)/2;
    while(deep<.75&&look(...go(go(r.side.a,r.side.u,middle),r.side.n,deep+.03))==='closet')deep+=.03;
    out.push(against(room.use==='hall'?'entryCloset':'closet',r.side,middle,Math.min(6,r.to-r.from),clamp(deep,.35,.7)));
  }
  for(const b of patches(room,look,['bed'],1.1)){
    const w=b.X-b.x,h=b.Y-b.y,s=backOf(b,sides,Math.max(w,h)>1.25*Math.min(w,h)?'short':'any');
    if(!s)continue;
    const wide=clamp(s.along,.8,2.1),long=clamp(s.deep,1.8,2.2);
    // Two single beds side by side.
    if(s.along>2.35&&s.along<4.6)for(const e of [-1,1])out.push(against('bed',s.side,s.at+e*(s.along/2-.5),.95,long,2));
    else out.push(against('bed',s.side,s.at,wide,long,wide>1.3?0:2));
  }
  for(const b of patches(room,look,['sofa'],.45)){
    const w=b.X-b.x,h=b.Y-b.y,long=Math.max(w,h),s=backOf(b,sides,'long');
    if(long<1.05){const t=s??undefined;out.push(t?against('armchair',t.side,t.at,.8,.8):free('armchair',{x:b.x,X:b.x+.8,y:b.y,Y:b.y+.8}));continue;}
    const size=clamp(long,1.5,3.6),deep=clamp(Math.min(w,h),.8,1.02);
    out.push(s?against('sofa',s.side,s.at,size,deep):{...free('sofa',b),w:mm(size),d:mm(deep)});
  }
  for(const b of patches(room,look,['table'],.18)){
    const w=b.X-b.x,h=b.Y-b.y,long=Math.max(w,h),short=Math.min(w,h),big=long>=1.15&&short>=.7||room.use==='dining'||room.use==='kitchen';
    if(big&&long>.7)out.push(free('dining',b,0,{seats:long>1.75?8:long>1.25?6:4}));
    else if(room.use==='living'||room.use==='cinema')out.push(free('coffee',b));
  }
  for(const b of patches(room,look,['desk'],.35)){
    const s=backOf(b,sides,'long');
    if(s)out.push(against('desk',s.side,s.at,clamp(s.along,.9,2.4),clamp(s.deep,.5,.85)));
  }
  for(const b of patches(room,look,['lift'],.6))out.push(free('lift',b));
  return out;
}
/** Is a thing drawn anywhere in the room, and how much of it? Square metres by name. */
export function seenIn(room:Room,look:Look):Partial<Record<ObjectName,number>>{
  const b=boundsOf(room.poly),out:Partial<Record<ObjectName,number>>={};
  for(let y=b.y+cell/2;y<b.Y;y+=cell)for(let x=b.x+cell/2;x<b.X;x+=cell){
    const k=look(x,y);
    if(k!=='none'&&inside(room.poly,x,y))out[k]=(out[k]??0)+cell*cell;
  }
  return out;
}
/** Cars standing in front of the house, on the plan in metres. */
export function carsIn(look:Look,b:{x:number;y:number;X:number;Y:number},outdoors:(x:number,y:number)=>boolean):Omit<CarSpot,'id'>[]{
  const yard:Room={id:'yard',name:'',use:'garage',poly:[[b.x,b.y],[b.X,b.y],[b.X,b.Y],[b.x,b.Y]]};
  return patches(yard,(x,y)=>outdoors(x,y)?look(x,y):'none',['car'],3.5).filter(p=>p.cells.length*cell*cell<16).map(p=>({model:'',x:mm((p.x+p.X)/2),y:mm((p.y+p.Y)/2),a:p.X-p.x>p.Y-p.y?90:0}));
}
export const objectAt=(map:Uint8Array,hw:number,hh:number)=>(px:number,py:number):ObjectName=>{
  const X=Math.floor(px/2),Y=Math.floor(py/2);
  return X<0||Y<0||X>=hw||Y>=hh?'none':objectNames[map[Y*hw+X]];
};
