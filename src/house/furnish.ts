import { newId,type Floor,type Opening,type Piece,type PieceKind,type Pt,type Room } from './model';
import { areaOf,boundsOf,dist,heartOf,inside,toSegment,unit } from './geometry';
import { wallPlans,type WallPlan } from './shell';
import { Ways } from './ways';
import { settle,type RunPlace } from '../kit/kitchenFit';

/** An opening in the wall beside an edge, in lengths along that edge. */
export interface Gap {lo:number;hi:number;o:Opening;wall:WallPlan}
/** A side of a room, with the wall on its right. Lengths run from `a`. */
export interface Edge {a:Pt;b:Pt;l:number;/** Into the room. */n:Pt;u:Pt;angle:number;doors:[number,number][];glass:[number,number][];windows:[number,number][];gaps:Gap[]}
interface Box {x:number;y:number;c:number;s:number;u:number;v:number}
type Draft=Omit<Piece,'id'>;
/** A name written in a drawing: where it stands, and what the space around it is for. */
export interface Mark {at:Pt;use:Room['use']}
const box=(x:number,y:number,deg:number,w:number,d:number):Box=>({x,y,c:Math.cos(deg*Math.PI/180),s:Math.sin(deg*Math.PI/180),u:w/2,v:d/2});
const pointsOf=(b:Box):Pt[]=>[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>[b.x+b.c*b.u*i-b.s*b.v*j,b.y+b.s*b.u*i+b.c*b.v*j]);
/** Two boxes at any angle, by their separating axes. */
export function overlap(a:Box,b:Box,gap=0){
  const dx=b.x-a.x,dy=b.y-a.y;
  for(const [p,q] of [[a,b],[b,a]]){
    const c=Math.abs(p.c*q.c+p.s*q.s),s=Math.abs(p.c*q.s-p.s*q.c);
    if(Math.abs(dx*p.c+dy*p.s)>=p.u+q.u*c+q.v*s+gap-1e-6||Math.abs(dy*p.c-dx*p.s)>=p.v+q.u*s+q.v*c+gap-1e-6)return false;
  }
  return true;
}

export function edgesOf(room:Pick<Room,'poly'>,walls:readonly WallPlan[]):Edge[]{
  const p=room.poly;
  return p.map((a,i):Edge=>{
    const b=p[(i+1)%p.length],u=unit(a,b),l=dist(a,b),n:Pt=[-u[1],u[0]],e:Edge={a,b,l,n,u,angle:Math.atan2(n[0],-n[1])*180/Math.PI,doors:[],glass:[],windows:[],gaps:[]};
    for(const w of walls){
      if(Math.abs(w.frame.c*u[1]-w.frame.s*u[0])>.02)continue;
      for(const o of w.wall.openings){
        const ends=[o.at,o.at+o.w].map((t):Pt=>[w.wall.a[0]+w.frame.c*t,w.wall.a[1]+w.frame.s*t]);
        const off=(ends[0][0]-a[0])*n[0]+(ends[0][1]-a[1])*n[1];
        if(off>.02||off<-w.wall.t-.12)continue;
        const at=ends.map(q=>(q[0]-a[0])*u[0]+(q[1]-a[1])*u[1]).sort((x,y)=>x-y);
        if(at[1]<.05||at[0]>l-.05)continue;
        const span:[number,number]=[Math.max(0,at[0]),Math.min(l,at[1])];
        (o.kind!=='window'?e.doors:o.sill<.5?e.glass:e.windows).push(span);
        e.gaps.push({lo:span[0],hi:span[1],o,wall:w});
      }
    }
    return e;
  }).filter(e=>e.l>.25);
}

interface Spot {e:Edge;t:number;at:Pt;score:number}
const at=(e:Edge,t:number,v:number):Pt=>[e.a[0]+e.u[0]*t+e.n[0]*v,e.a[1]+e.u[1]*t+e.n[1]*v];
/** Places furniture in one room without blocking its doors. */
class RoomPlan {
  readonly edges:Edge[];
  readonly out:Draft[]=[];
  readonly area:number;
  private busy:Box[]=[];
  /** Those of them that are nothing but free floor. */
  private kept=new Set<Box>();
  /** Kept free for walking, but rugs may lie there. */
  private ways:Box[]=[];
  private grid?:Ways;
  constructor(readonly room:Room,walls:readonly WallPlan[],fixed:readonly Piece[],readonly clear:number,flights:readonly {path:readonly Pt[];w:number}[]){
    this.edges=edgesOf(room,walls);this.area=areaOf(room.poly);
    for(const i of fixed)if(!flat.has(i.k))this.busy.push(box(i.x,i.y,i.a,i.w,i.d));
    for(const e of this.edges){
      for(const [a,b] of e.doors)this.ways.push(this.zone(e,a,b,Math.min(1,b-a>1.6?.75:.95)));
      for(const [a,b] of e.glass)this.ways.push(this.zone(e,a,b,.35));
    }
    for(const f of flights)for(let i=1;i<f.path.length;i++){
      const [a,b]=[f.path[i-1],f.path[i]],l=dist(a,b);
      this.busy.push(box((a[0]+b[0])/2,(a[1]+b[1])/2,Math.atan2(b[1]-a[1],b[0]-a[0])*180/Math.PI,l+f.w*.9,f.w));
    }
  }
  private zone(e:Edge,a:number,b:number,depth:number){
    const m=(a+b)/2;
    return box(e.a[0]+e.u[0]*m+e.n[0]*depth/2,e.a[1]+e.u[1]*m+e.n[1]*depth/2,Math.atan2(e.u[1],e.u[0])*180/Math.PI,b-a,depth);
  }
  free(b:Box,gap=.02,ways=true){
    return pointsOf(b).every(q=>inside(this.room.poly,b.x+(q[0]-b.x)*.985,b.y+(q[1]-b.y)*.985))&&!this.busy.some(q=>overlap(q,b,gap))&&!(ways&&this.ways.some(q=>overlap(q,b)));
  }
  put(k:PieceKind,x:number,y:number,w:number,d:number,a:number,style=0,more:Partial<Draft>={},solid=true){
    this.out.push({k,x:r2(x),y:r2(y),w:r2(w),d:r2(d),a:Math.round(a*10)/10,style,...more});
    if(solid)this.busy.push(box(x,y,a,w,d));
  }
  /** Take back what was put last. */
  take(){this.out.pop();this.busy.pop();}
  /** Keep a place in front of or around something free. */
  reserve(x:number,y:number,w:number,d:number,a:number){const b=box(x,y,a,w,d);this.busy.push(b);this.kept.add(b);}
  /** A rug lies on the floor, not up a wall: smaller, if it has to be. */
  rug(x:number,y:number,w:number,d:number,a:number){
    for(const k of [1,.9,.8,.7,.6])if(pointsOf(box(x,y,a,w*k,d*k)).every(q=>inside(this.room.poly,...q))){this.put('rug',x,y,w*k,d*k,a,0,{},false);return;}
  }
  /** Where a piece with its back to a wall would stand. */
  at(e:Edge,t:number,d:number,gap=.01):Pt{return at(e,t,d/2+gap);}
  /**
   * The best place along the walls. `front` is the room needed before the piece; `score` prefers
   * some walls and places over others.
   */
  against(w:number,d:number,front:number,score:(e:Edge,t:number,q:Pt)=>number,options?:{glass?:boolean;windows?:boolean}):Spot|undefined{
    let best:Spot|undefined;
    for(const p of this.spots(w,d,front,score,options))if(!best||p.score>best.score)best=p;
    return best;
  }
  spots(w:number,d:number,front:number,score:(e:Edge,t:number,q:Pt)=>number,{glass=true,windows=true}={}):Spot[]{
    const out:Spot[]=[];
    for(const e of this.edges){
      if(e.l<w-.005)continue;
      const n=Math.max(1,Math.round((e.l-w)/.1));
      for(let i=0;i<=n;i++){
        const t=w/2+(e.l-w)*(n?i/n:.5),a=t-w/2,b=t+w/2,hit=(s:[number,number][])=>s.some(([p,q])=>q>a+.02&&p<b-.02);
        if(glass&&hit(e.glass)||windows&&hit(e.windows)||hit(e.doors))continue;
        const at=this.at(e,t,d);
        if(!this.free(box(...at,e.angle,w-.01,d-.01)))continue;
        if(front&&!this.free(box(...this.at(e,t,front,d+.02),e.angle,Math.max(.4,w*.8),front-.03),0,false))continue;
        const s=score(e,t,at);
        if(Number.isFinite(s))out.push({e,t,at,score:s});
      }
    }
    return out;
  }
  /** Does a doorway open into this place? */
  crossed(b:Box){return this.ways.some(q=>overlap(q,b));}
  /** Can one still get from door to door, with some more things in the room? */
  opens(more:readonly Box[]){
    this.grid??=new Ways(this.room.poly,[],this.edges.flatMap(e=>e.doors.map(([a,b])=>[at(e,(a+b)/2,.45)])));
    return this.grid.open([...this.busy.filter(b=>!this.kept.has(b)),...more].map(pointsOf));
  }
  get open(){return this.opens([]);}
  place(k:PieceKind,w:number,d:number,front:number,score:(e:Edge,t:number,q:Pt)=>number,style=0,options?:{glass?:boolean;windows?:boolean},more?:Partial<Draft>){
    const p=this.against(w,d,front,score,options);
    if(p)this.put(k,...p.at,w,d,p.e.angle,style,more);
    return p;
  }
  get doorPoints(){return this.edges.flatMap(e=>e.doors.map(([a,b]):Pt=>[e.a[0]+e.u[0]*(a+b)/2,e.a[1]+e.u[1]*(a+b)/2]));}
  get lightPoints(){return this.edges.flatMap(e=>[...e.glass,...e.windows].map(([a,b]):Pt=>[e.a[0]+e.u[0]*(a+b)/2,e.a[1]+e.u[1]*(a+b)/2]));}
  /** How near the closest of some points is. */
  static near(q:Pt,points:readonly Pt[]){return points.length?Math.min(...points.map(p=>dist(p,q))):0;}
}
const flat=new Set<PieceKind>(['rug','art','gypsum','downlight','pendant','speaker','outlet']);
const r2=(v:number)=>Math.round(v*100)/100;
const corner=(e:Edge,t:number,w:number)=>Math.min(t-w/2,e.l-t-w/2)<.12?1:0;
const middle=(e:Edge,t:number)=>1-Math.abs(t-e.l/2)/Math.max(.5,e.l/2);
const local=(at:Pt,deg:number,x:number,y:number):Pt=>{const a=deg*Math.PI/180;return [at[0]+Math.cos(a)*x-Math.sin(a)*y,at[1]+Math.sin(a)*x+Math.cos(a)*y];};

function bedroom(r:RoomPlan,has:(k:PieceKind)=>boolean,style:number,own:(q:Pt)=>number,dressing?:Pt){
  const main=r.area>12.5,widths=main?[1.8,1.6]:r.area>9?[1.6,1.4,.9]:[1.2,.9];
  if(!has('bed'))for(const w of widths){
    const side=w>1.3?.5:0,b=r.against(w+2*side,2.12,w>1.3?.55:.3,(e,t,q)=>middle(e,t)*2+Math.min(3,RoomPlan.near(q,r.doorPoints))*.6+e.l*.05+own(q),{windows:w>1.3})
      ??r.against(w,2.08,.3,(e,t,q)=>corner(e,t,w)+Math.min(3,RoomPlan.near(q,r.doorPoints))*.5+own(q),{windows:false,glass:true});
    if(!b)continue;
    const wide=b.e.l>=w+2*side&&side>0,at=b.at;
    if(r.area>10)r.rug(...local(at,b.e.angle,0,-.62),w+.9,1.7,b.e.angle);
    r.put('bed',...at,w,2.10,b.e.angle,main&&w>1.5?2:style%2);
    if(wide)for(const s of [-1,1]){
      const q=local(at,b.e.angle,s*(w/2+.27),.80);
      if(r.free(box(...q,b.e.angle,.44,.40)))r.put('nightstand',...q,.44,.42,b.e.angle,s>0?1:0);
    }
    break;
  }
  let dressed=0;
  if(dressing&&!has('closet'))for(let k=0;k<3;k++)for(const w of [2.4,1.8,1.2])if(r.place('closet',w,.6,.7,(e,t,q)=>dist(q,dressing)>2.4?-Infinity:corner(e,t,w)+e.l*.1,0)){dressed++;break;}
  if(!has('closet')&&!dressed)for(const w of main?[2.7,2.2,1.65,1.1]:[2.2,1.65,1.1,.8])
    if(r.place('closet',w,.6,.6,(e,t,q)=>corner(e,t,w)*1.5-RoomPlan.near(q,r.doorPoints)*.3,main?0:1))break;
  if(!has('desk')&&(r.area>13||!main&&r.area>8.5))r.place('desk',main?1.1:1.2,.6,.75,(_e,_t,q)=>-RoomPlan.near(q,r.lightPoints),0,{windows:false,glass:true});
  if(r.area>14)r.place('plant',.48,.48,0,(e,t,q)=>corner(e,t,.48)*2-RoomPlan.near(q,r.lightPoints)*.5,2);
}
function bath(r:RoomPlan,has:(k:PieceKind)=>boolean){
  const away=(q:Pt)=>Math.min(3,RoomPlan.near(q,r.doorPoints));
  if(!has('shower')&&!has('bath')){
    const tub=r.area>5.2&&r.place('bath',1.7,.75,.5,(e,t,q)=>corner(e,t,1.7)+away(q)*.6,0,{windows:false});
    if(!tub||r.area>7)r.place('shower',.95,.95,.45,(e,t,q)=>corner(e,t,.95)*3+away(q)*.5)??r.place('shower',.8,.8,.3,(e,t,q)=>corner(e,t,.8)*3+away(q)*.5);
  }
  if(!has('vanity'))for(const w of r.area>6?[1.4,1.1,.8]:[.9,.7,.5])if(r.place('vanity',w,w<.6?.38:.5,.6,(e,t,q)=>-away(q)*.4+middle(e,t),0))break;
  if(!has('toilet'))r.place('toilet',.38,.66,.45,(e,t)=>corner(e,t,.38)*-.2+(t>.42&&e.l-t>.42?1:0),0,{windows:false});
}
/** The seats of a living room, facing a television. `screen` is one that is there already. */
/** Seats that look at a television. `pass` skips so many of the best places, to leave them for a table. */
function living(r:RoomPlan,has:(k:PieceKind)=>boolean,zone:(q:Pt)=>number,screen?:Piece,pass=0,drawn?:Piece){
  if(drawn){
    // The seats are in the drawing, but hardly ever what they look at.
    const [fx,fy]=local([0,0],drawn.a,0,-1);
    if(!screen)for(const w of [2.4,1.9,1.5]){
      const p=r.against(w,.34,0,(e,t,q)=>{
        const ahead=(q[0]-drawn.x)*fx+(q[1]-drawn.y)*fy,aside=Math.abs((q[0]-drawn.x)*fy-(q[1]-drawn.y)*fx);
        return ahead<1.9||ahead>5.6||aside>.9||e.n[0]*fx+e.n[1]*fy>-.9?-Infinity:-aside-Math.abs(ahead-3)*.3;
      });
      if(p){r.put('media',...p.at,w,.34,p.e.angle,w>2.3&&r.clear>2.5?1:0);if(r.open)break;r.take();}
    }
    if(!has('rug'))r.rug(...local([drawn.x,drawn.y],drawn.a,0,-1.05),Math.min(3.4,drawn.w+.7),2,drawn.a);
    if(!has('coffee')){const q=local([drawn.x,drawn.y],drawn.a,0,-(drawn.d/2+.42+.36));if(r.free(box(...q,drawn.a,1.1,.72))){r.put('coffee',...q,1.1,.72,drawn.a);if(!r.open)r.take();}}
    return;
  }
  if(has('sofa'))return;
  const found:{at:Pt;face:number;w:number;d:number;seat:Pt;sofa:number;depth:number;score:number}[]=[];
  const look=(from:Pt,face:number,w:number,d:number,score:number)=>{
    for(const depth of [3.5,3.2,2.9,2.6,2.35,2.1]){
      const seat=local(from,face,0,-depth),sofa=[2.64,2.2,1.9,1.6].find(q=>r.free(box(...seat,face+180,q,.96)));
      if(!sofa)continue;
      // People should not come in between the sofa and the television.
      const crossed=r.crossed(box(...local(from,face,0,-depth/2),face,sofa*.8,depth-.9));
      // Behind it there is a wall or a way, but no useless gap.
      const back=[.12,.3,.5,.7].findIndex(v=>!r.free(box(...local(seat,face,0,-.47-v/2),face,sofa*.8,v),0,false)),s=score+sofa*.9+w*.4-Math.abs(depth-2.9)*.5+(back===0?.3:back>0?-.6:0)-(crossed?2:0);
      found.push({at:from,face,w,d,seat,sofa,depth,score:s});
    }
  };
  if(screen)look([screen.x,screen.y],screen.a,screen.w,screen.d,0);
  else for(const w of [2.9,2.4,1.9,1.5])for(const p of r.spots(w,.34,1.9,(e,t,q)=>zone(q)*2+middle(e,t)*.6+e.l*.04).sort((a,b)=>b.score-a.score).slice(0,40))look(p.at,p.e.angle,w,.34,p.score);
  found.sort((a,b)=>b.score-a.score);
  // The best one that leaves a way from door to door. Of several side by side one is enough to try.
  const tried:Pt[]=[],best=found.find(q=>{
    if(tried.length>9||tried.some(p=>dist(p,q.seat)<.5))return false;
    tried.push(q.seat);
    return r.opens([...screen?[]:[box(...q.at,q.face,q.w,q.d)],box(...q.seat,q.face+180,q.sofa,.94),box(...local(q.seat,q.face,0,1.25),q.face,1.1,.72)])&&pass--<1;
  })??found[0];
  if(!best){
    // No room to look at a television: the seats have their back to a wall.
    for(const w of [2.4,2.1,1.8,1.6]){
      const p=r.against(w,.94,1,(e,t,q)=>zone(q)*2+middle(e,t),{windows:false});
      if(!p)continue;
      const c=local(p.at,p.e.angle,0,-1.2);
      r.put('sofa',...p.at,w,.94,p.e.angle);
      if(r.free(box(...c,p.e.angle,1.05,.62)))r.put('coffee',...c,1.05,.62,p.e.angle);
      break;
    }
    return;
  }
  const {at:spot,face,w:wide,d:deep,seat,sofa:w,depth}=best;
  if(!screen)r.put('media',...spot,wide,deep,face,wide>2.3&&r.clear>2.5?1:0);
  r.rug(...local(spot,face,0,-depth*.56),Math.min(3.4,w+.7),Math.min(2.5,depth*.72),face);
  r.put('sofa',...seat,w,.94,face+180);
  const table=local(seat,face,0,.47+.42+.36);
  if(r.free(box(...table,face,1.1,.72)))r.put('coffee',...table,1.1,.72,face,0);
  for(const s of [-1,1]){
    const q=local(spot,face,s*(w/2+.32),-depth*.52);
    if(r.free(box(...q,face+s*90,.8,.8),.06)){
      r.put('armchair',...q,.80,.80,face+(s>0?-90:90)+s*8,s>0?0:1);
      if(!r.open)r.take();
    }
    const lamp=local(seat,face,s*(w/2+.32),.12);
    if(s>0&&r.free(box(...lamp,0,.36,.36))){r.put('lamp',...lamp,.36,.36,0,1);if(!r.open)r.take();}
  }
  r.place('plant',.62,.62,0,(e,t,q)=>corner(e,t,.62)*2+zone(q)-RoomPlan.near(q,r.lightPoints)*.3,2);
}
function dining(r:RoomPlan,has:(k:PieceKind)=>boolean,zone:(q:Pt)=>number){
  if(has('dining'))return;
  const b=boundsOf(r.room.poly);
  let best:{x:number;y:number;a:number;w:number;d:number;score:number}|undefined;
  const turns=[...new Set(r.edges.filter(e=>e.l>1.5).map(e=>Math.round(((e.angle%90)+90)%90*10)/10))].flatMap(a=>[a,a+90]);
  for(const [w,d] of [[2.1,.95],[1.7,.9],[1.2,1.2],[.95,.95]]){
    // The largest one that finds a place.
    for(const a of w===d?turns.slice(0,1):turns)for(let x=b.x+.6;x<b.X-.5;x+=.2)for(let y=b.y+.6;y<b.Y-.5;y+=.2){
      // People sit on all sides, and push their chairs back.
      if(!r.free(box(x,y,a,w+1.52,d+1.52),0))continue;
      const s=zone([x,y])*2-RoomPlan.near([x,y],r.lightPoints)*.18;
      if(!best||s>best.score)best={x,y,a,w,d,score:s};
    }
    if(best)break;
  }
  if(best){r.put('dining',best.x,best.y,best.w,best.d,best.a,0);r.reserve(best.x,best.y,best.w+1.1,best.d+1.2,best.a);}
}/** What stands where along a counter with these windows above it, seen from its front. `right` puts the tall units at the right end. */
function counter(w:number,windows:readonly (readonly [number,number])[],right:boolean):readonly RunPlace[]{
  const dark=(at:number)=>!windows.some(([a,b])=>b>at-.4&&a<at+.4),flip=dark(.4)===dark(w-.4)?right:dark(w-.4),side=(v:number)=>flip?w-v:v;
  let last:readonly RunPlace[]=[{k:'sink',at:w/2}];
  for(const tall of [...w>=3.4?[[['fridge',.4],['oven',1.11]] as const]:[],...w>=2?[[['fridge',.4]] as const]:[],[]]){
    const from=tall.length*.75,room=w-from,light=windows.map(([a,b])=>(a+b)/2).find(v=>v>.3&&v<w-.3&&(flip?w-v:v)>from+.3),sink=light??side(from+room*.32),cook=side(from+room*(light===undefined||side(light)<from+room/2?.8:.2));
    const parts:RunPlace[]=[...tall.map(([k,v])=>({k,at:side(v)})),{k:'sink',at:sink},...room>=1.2?[{k:'hob' as const,at:cook}]:[]],best=settle(parts,w,windows);
    if(!best)continue;
    last=best;
    // An oven that would push the sink away from its window is better left out.
    if(best.every((q,i)=>Math.abs(q.at-parts[i].at)<.4))return best;
  }
  return last;
}
function kitchen(r:RoomPlan,has:(k:PieceKind)=>boolean,most:number,island:boolean,zone:(q:Pt)=>number){
  if(has('kitchen'))return;
  const sizes=[5,4.6,4.2,3.8,3.4,3,2.6,2.2,1.8,1.5].filter(w=>w<=most);
  for(const w of sizes){
    const p=r.against(w,.6,.95,(e,t,q)=>zone(q)*1.5+corner(e,t,w)*.8+(e.windows.length?.3:0),{windows:false});
    if(!p)continue;
    r.put('kitchen',...p.at,w,.6,p.e.angle,0,{fit:'run',parts:counter(w,p.e.windows.map(([a,b])=>[w-(b-p.t+w/2),w-(a-p.t+w/2)] as const),p.t-w/2<p.e.l-p.t-w/2)});
    r.reserve(...local(p.at,p.e.angle,0,-.75),w,.9,p.e.angle);
    if(island&&!has('island')&&w>=3){
      const long=Math.min(2.8,w-.7);
      // Stools stand on the side away from the counter, and there is a way around every side.
      const find=()=>{for(const l of [long,2.4,2.1,1.8,1.5])if(l<=long)for(const shift of [0,.3,-.3,.6,-.6]){
        const q=local(p.at,p.e.angle,shift,-(.3+1.05+.46));
        if(r.free(box(...local(q,p.e.angle,0,-.25),p.e.angle,l+1.8,1.42),0))return {q,l};
      }};
      const found=find();
      if(found){r.put('island',...found.q,found.l,.92,p.e.angle,1,{fit:'oak'});r.reserve(...local(found.q,p.e.angle,0,-.35),found.l+.2,1.6,p.e.angle);}
    }
    return p.at;
  }
}
function hall(r:RoomPlan,has:(k:PieceKind)=>boolean,entrance:Pt|undefined){
  if(entrance&&!has('entryCloset')&&!has('closet'))for(const w of [2.6,2.2,1.8,1.4]){
    const p=r.place('entryCloset',w,.45,.85,(e,t,q)=>dist(q,entrance)>3.6?-Infinity:-dist(q,entrance)+corner(e,t,w)*.3);
    if(!p)continue;
    // The bench stands at the end by the door.
    if((entrance[0]-p.at[0])*p.e.u[0]+(entrance[1]-p.at[1])*p.e.u[1]<0)r.out.at(-1)!.style=1;
    return;
  }
  if(entrance&&!has('shoeBench'))r.place('shoeBench',1.2,.32,.8,(_e,_t,q)=>dist(q,entrance)>4?-Infinity:-dist(q,entrance));
  if(r.area>7)r.place('plant',.45,.45,0,(e,t)=>corner(e,t,.45),2);
}
/** Ways to divide an open space: how long the counter is, whether there is an island, and whether the table comes before the seats or after them, in their best place or in the next one. */
type Division=readonly [run:number,island:boolean,seats:'last'|0|1|2];
function divisions(area:number):Division[]{
  const large=([[4.6,true],[3.8,true]] as const).flatMap(([w,i])=>[[w,i,'last'],[w,i,0]] as const),small=[area>28?4.2:3.4,area>28?3.4:2.8,2.6,2.2].flatMap(w=>[[w,false,0],[w,false,'last'],[w,false,1]] as const);
  return area>34?[...large,...small]:small;
}
const values:Partial<Record<PieceKind,(i:Draft)=>number>>={
  sofa:i=>4+i.w*1.5,media:()=>2.5,coffee:()=>.6,armchair:()=>.5,dining:i=>i.w>2?5.2:i.w>1.6?4.8:i.w>1?4.2:3.4,kitchen:i=>Math.min(3.2,i.w)*2+i.w*.2+(i.parts?.some(p=>p.k==='hob')?2:0)+(i.parts?.some(p=>p.k==='fridge')?2:0),island:()=>1.6,entryCloset:()=>1,
};
/** How well a room is furnished. Nothing makes up for a door that cannot be reached. */
const worth=(r:RoomPlan)=>r.out.reduce((s,i)=>s+(values[i.k]?.(i)??0),0)-(r.open?0:8);
/**
 * Furnish the rooms of a floor. Fittings that the drawing shows stay as they are, and the well of stairs from below
 * stays open. With `only` a living room does not keep room for a kitchen or a table that nobody has asked for.
 */
export function furnishFloor(floor:Floor,below?:Pick<Floor,'flights'>,only?:readonly PieceKind[],marks:readonly Mark[]=[]):Piece[]{
  const wants=(k:PieceKind)=>!only||only.includes(k),walls=wallPlans(floor),{pieces:known}=floor,added:Draft[]=[],uses=new Set(floor.rooms.map(r=>r.use));
  const entrance=walls.flatMap(w=>w.wall.openings.filter(o=>o.kind==='entrance').map((o):Pt=>[w.wall.a[0]+w.frame.c*(o.at+o.w/2),w.wall.a[1]+w.frame.s*(o.at+o.w/2)]))[0];
  const flights=[...floor.flights,...below?.flights??[]];
  let beds=0;
  for(const room of floor.rooms){
    const here=known.filter(i=>inside(room.poly,i.x,i.y)),fresh=()=>new RoomPlan(room,walls,here,floor.clear,flights),heart=heartOf(room.poly);
    let r=fresh();
    const has=(k:PieceKind)=>here.some(i=>i.k===k),none=()=>0;
    // In a space with several names, things stand where theirs is written.
    const told=(use:Room['use'])=>marks.find(m=>m.use===use&&inside(room.poly,...m.at))?.at,pull=(use:Room['use'],k=.5)=>{const p=told(use);return p?(q:Pt)=>-Math.min(9,dist(q,p))*k:none;};
    const door=entrance&&RoomPlan.near(entrance,r.doorPoints)<.4?entrance:undefined;
    switch(room.use){
      case 'bedroom':bedroom(r,has,beds++,pull('bedroom',.35),told('closet'));break;
      case 'safe':if(!uses.has('bedroom')||r.area>8)bedroom(r,has,beds++,none);break;
      case 'bath':bath(r,has);break;
      case 'wc':
        if(!has('toilet'))r.place('toilet',.38,.62,.4,(_e,_t,q)=>Math.min(2,RoomPlan.near(q,r.doorPoints)),0,{windows:false});
        if(!has('vanity'))r.place('vanity',.45,.32,.45,(_e,_t,q)=>-RoomPlan.near(q,r.doorPoints)*.2);
        break;
      case 'living':{
        const all=!uses.has('kitchen')&&wants('kitchen'),table=!uses.has('dining')&&wants('dining')&&(r.area>24||all),stove=here.find(i=>i.k==='kitchen'),screen=here.find(i=>i.k==='media'||i.k==='cinema'||i.k==='wallTv');
        const toKitchen=pull('kitchen'),toTable=pull('dining'),toSeats=pull('living',.35);
        let best=-Infinity;
        for(const [run,island,seats] of all&&!stove?divisions(r.area):(table?['last',0,1,2] as const:[0] as const).map((s):Division=>[0,false,s])){
          // One open space: the kitchen away from the best light, the seats near it, the table between.
          const q=fresh(),light=q.lightPoints,cook=stove?[stove.x,stove.y] as Pt:all?kitchen(q,has,run,island,p=>-(door?dist(p,door)*.05:0)+RoomPlan.near(p,light)*.12+toKitchen(p)):undefined;
          const far=cook?(p:Pt)=>Math.min(6,dist(p,cook))*.35:none,eat=()=>{if(table)dining(q,has,told('dining')?toTable:cook?p=>-Math.abs(dist(p,cook)-3.4)*.5:none);};
          if(seats==='last')eat();
          living(q,has,cook||table?p=>far(p)-RoomPlan.near(p,light)*.1+toSeats(p):toSeats,screen,seats==='last'?0:seats,here.find(i=>i.k==='sofa'));
          if(seats!=='last')eat();
          if(door&&q.area>16&&wants('entryCloset'))hall(q,has,door);
          const score=worth(q);
          if(score>best){best=score;r=q;}
          if(q.open&&(has('sofa')||q.out.some(i=>i.k==='sofa'&&i.w>2)&&(!!screen||q.out.some(i=>i.k==='media')))&&(!table||has('dining')||q.out.some(i=>i.k==='dining'&&i.w>1.6)))break;
        }
        break;
      }      case 'kitchen':{
        const at=kitchen(r,has,5,true,told('dining')?pull('kitchen'):none);
        if(!uses.has('dining')&&!uses.has('living')||r.area>14)dining(r,has,told('dining')?pull('dining'):at?q=>dist(q,at)*.2:none);
        break;
      }
      case 'dining':dining(r,has,q=>-dist(q,heart.at));r.place('shelf',1.6,.42,.7,(e,t)=>middle(e,t));break;
      case 'office':
        if(!has('desk'))r.place('desk',r.area>9?1.6:1.3,.7,.8,(_e,_t,q)=>-RoomPlan.near(q,r.lightPoints),0,{windows:false});
        r.place('shelf',r.area>9?1.6:1.1,.4,.6,(e,t)=>middle(e,t));
        if(r.area>10)r.place('armchair',.8,.8,.5,(e,t)=>corner(e,t,.8));
        break;
      case 'hall':case 'stairs':hall(r,has,door);break;
      case 'laundry':
        if(!has('washer'))for(let k=0;k<2;k++)r.place('washer',.6,.62,.55,(e,t,q)=>corner(e,t,.6)+(k&&r.out[0]?-dist(q,[r.out[0].x,r.out[0].y])*2:0),0,{windows:false});
        r.place('closet',1.1,.6,.6,(e,t)=>corner(e,t,1.1));
        break;
      case 'closet':for(let k=0;k<3;k++)for(const w of [2.4,1.8,1.2])if(r.place('closet',w,.55,.6,(e,t)=>corner(e,t,w)+e.l*.1,0))break;break;
      case 'storage':case 'tech':for(const w of [1.6,1.1])if(r.place('shelf',w,.42,.6,(e,t)=>middle(e,t)))break;break;
      case 'cinema':{
        const p=r.place('cinema',Math.min(3.2,Math.sqrt(r.area)*.62),.2,2,(e,t)=>middle(e,t)*2+e.l*.1);
        if(p)for(const depth of [3.4,3,2.6]){
          const q=local(p.at,p.e.angle,0,-depth);
          if(!r.free(box(...q,p.e.angle+180,2.5,.95)))continue;
          r.put('rug',...local(p.at,p.e.angle,0,-depth+.6),3,2.1,p.e.angle,0,{},false);
          r.put('sofa',...q,2.5,.95,p.e.angle+180,3);break;
        }
        break;
      }
      case 'gym':r.place('plant',.6,.6,0,(e,t)=>corner(e,t,.6),2);break;
      case 'terrace':{
        const p=r.area>7&&r.against(1.9,.8,1.1,(e,t,q)=>middle(e,t)-RoomPlan.near(q,r.doorPoints)*.1,{windows:false});
        if(p){
          r.put('patioSeat',...p.at,1.9,.8,p.e.angle);
          const q=local(p.at,p.e.angle,0,-.98);
          if(r.free(box(...q,p.e.angle,.82,.46)))r.put('patioTable',...q,.82,.46,p.e.angle);
        }else if(r.area>3)r.place('patioSeat',.8,.75,.5,(e,t)=>corner(e,t,.8));
        break;
      }
    }
    added.push(...r.out);
  }
  return [...known,...added.map(d=>({id:newId('p'),...d}))];
}
/** Distance of a point to the nearest wall of a room: used to judge a place found by hand. */
export const wallGap=(room:Room,q:Pt)=>Math.min(...room.poly.map((a,i)=>toSegment(q,a,room.poly[(i+1)%room.poly.length]).distance));
