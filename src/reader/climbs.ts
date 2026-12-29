import type { Spot } from './bars';
import type { Sight } from './sight';
import { armAt,between,crossing,type Arm,type Zone } from './treads';

/** A flight of stairs in the picture, along its middle. Which end is lower is not known here. */
export interface Climb {path:Spot[];w:number;/** 1 if the path starts with the flight that is drawn darker, −1 if it ends with it. */way:number;winders:boolean;/** Pixels it covers. */area:number;sure:number;box:[number,number,number,number]}

interface Blot {cells:number[];x0:number;y0:number;x1:number;y1:number}
function blots(map:Uint8Array,hw:number,hh:number,least:number):Blot[]{
  const seen=new Uint8Array(map.length),out:Blot[]=[];
  for(let i=0;i<map.length;i++){
    if(seen[i]||map[i]<128)continue;
    const cells=[i];
    let x0=hw,y0=hh,x1=0,y1=0;
    seen[i]=1;
    for(let k=0;k<cells.length;k++){
      const j=cells[k],x=j%hw,y=(j-x)/hw;
      if(x<x0)x0=x;if(x>x1)x1=x;if(y<y0)y0=y;if(y>y1)y1=y;
      for(const q of [x+1<hw?j+1:-1,x?j-1:-1,j+hw<map.length?j+hw:-1,j-hw])if(q>=0&&!seen[q]&&map[q]>=128){seen[q]=1;cells.push(q);}
    }
    if(cells.length>=least)out.push({cells,x0,y0,x1:x1+1,y1:y1+1});
  }
  return out;
}

/** Direction of the lines in a small window: 0 for none, else 1 across the page, 2 along it, 3 askew. */
function grain(ink:Uint8Array,w:number,h:number,x:number,y:number,r:number):0|1|2|3{
  let xx=0,yy=0,xy=0,n=0;
  for(let j=Math.max(1,Math.floor(y-r));j<Math.min(h-1,y+r);j++)for(let i=Math.max(1,Math.floor(x-r));i<Math.min(w-1,x+r);i++){
    const k=j*w+i,gx=ink[k+1]-ink[k-1],gy=ink[k+w]-ink[k-w];
    xx+=gx*gx;yy+=gy*gy;xy+=gx*gy;n++;
  }
  if(!n||(xx+yy)/n<60)return 0;
  const strength=Math.hypot(xx-yy,2*xy)/(xx+yy),angle=Math.atan2(2*xy,xx-yy)/2;
  // The line of travel and the edges of the flight run across the steps, so these need not win by much.
  if(strength<.16)return 3;
  // The brightness changes across a line, so lines along the page change it sideways.
  return Math.abs(angle)<.36?2:Math.abs(angle)>1.21?1:3;
}

interface Shape {kind:'straight'|'l'|'u'|'spiral';/** Middle of the flight in shares of the box. */path:Spot[];w:number;arms:{x0:number;y0:number;x1:number;y1:number;along:'x'|'y'|'turn'}[]}
/** Everything that a stair filling a box of this size could be, for one width of the flight. */
function shapes(W:number,H:number,w:number):Shape[]{
  const out:Shape[]=[];
  if(Math.abs(w-W)<w*.3&&H>w*1.15)out.push({kind:'straight',w:W,path:[[W/2,0],[W/2,H]],arms:[{x0:0,y0:0,x1:W,y1:H,along:'y'}]});
  if(Math.abs(w-H)<w*.3&&W>w*1.15)out.push({kind:'straight',w:H,path:[[0,H/2],[W,H/2]],arms:[{x0:0,y0:0,x1:W,y1:H,along:'x'}]});
  if(W>w*1.25&&H>w*1.25)for(const right of [false,true])for(const low of [false,true]){
    // One arm along the left or right side, the other along the top or bottom.
    const x=right?W-w:0,y=low?H-w:0,far=low?0:H,side=right?0:W;
    out.push({kind:'l',w,path:[[x+w/2,far],[x+w/2,y+w/2],[side,y+w/2]],arms:[{x0:x,y0:low?0:w,x1:x+w,y1:low?H-w:H,along:'y'},{x0:right?0:w,y0:y,x1:right?W-w:W,y1:y+w,along:'x'},{x0:x,y0:y,x1:x+w,y1:y+w,along:'turn'}]});
  }
  if(W>w*1.7&&H>w*1.25)for(const low of [false,true])out.push({kind:'u',w,path:low?[[w/2,0],[w/2,H-w/2],[W-w/2,H-w/2],[W-w/2,0]]:[[w/2,H],[w/2,w/2],[W-w/2,w/2],[W-w/2,H]],
    arms:[{x0:0,y0:low?0:w,x1:w,y1:low?H-w:H,along:'y'},{x0:W-w,y0:low?0:w,x1:W,y1:low?H-w:H,along:'y'},{x0:0,y0:low?H-w:0,x1:W,y1:low?H:w,along:'turn'}]});
  if(H>w*1.7&&W>w*1.25)for(const right of [false,true])out.push({kind:'u',w,path:right?[[0,w/2],[W-w/2,w/2],[W-w/2,H-w/2],[0,H-w/2]]:[[W,w/2],[w/2,w/2],[w/2,H-w/2],[W,H-w/2]],
    arms:[{x0:right?0:w,y0:0,x1:right?W-w:W,y1:w,along:'x'},{x0:right?0:w,y0:H-w,x1:right?W-w:W,y1:H,along:'x'},{x0:right?W-w:0,y0:0,x1:right?W:w,y1:H,along:'turn'}]});
  return out;
}

/**
 * How much a part of the drawing looks like steps, one behind the other: from 0 to 1. The sides of a flight and the line
 * of travel run along it and make no difference to the brightness on the way up.
 */
function stepped(ink:Uint8Array,w:number,h:number,[x0,y0,x1,y1]:readonly number[],along:'x'|'y',ppm:number):number|undefined{
  const u0=Math.max(0,Math.round(along==='x'?x0:y0)),u1=Math.min(along==='x'?w:h,Math.round(along==='x'?x1:y1)),deep=along==='x'?y1-y0:x1-x0,v0=Math.max(0,Math.round((along==='x'?y0:x0)+deep*.14)),v1=Math.min(along==='x'?h:w,Math.round((along==='x'?y1:x1)-deep*.14)),n=u1-u0;
  if(n<.72*ppm||v1-v0<4)return;
  const raw=new Float32Array(n),fine=new Float32Array(n);
  for(let i=0;i<n;i++){let sum=0;for(let v=v0;v<v1;v++)sum+=along==='x'?ink[v*w+u0+i]:ink[(u0+i)*w+v];raw[i]=sum/(v1-v0);}
  const r=Math.max(4,Math.round(.15*ppm));
  for(let i=0;i<n;i++){
    let sum=0,k=0;
    for(let j=Math.max(0,i-r);j<=Math.min(n-1,i+r);j++){sum+=raw[j];k++;}
    fine[i]=(raw[Math.max(0,i-1)]+2*raw[i]+raw[Math.min(n-1,i+1)])/4-sum/k;
  }
  // Piece by piece, so that a part without steps counts.
  const size=Math.min(n,Math.round(.95*ppm)),parts=Math.max(1,Math.round((n-size)/(size*.5))+1),power=(a:number)=>{let q=0;for(let i=a;i<a+size;i++)q+=fine[i]**2;return q/size;},from=Array.from({length:parts},(_,k)=>Math.round(parts>1?k*(n-size)/(parts-1):0)),loud=Math.max(3,Math.max(...from.map(power))*.12);
  return from.reduce((sum,a)=>{
    if(power(a)<loud)return sum;
    let best=0;
    for(let lag=Math.round(.19*ppm);lag<=Math.ceil(.37*ppm)&&lag<size*.6;lag++){
      let ab=0,aa=0,bb=0;
      for(let i=a;i+lag<a+size;i++){ab+=fine[i]*fine[i+lag];aa+=fine[i]**2;bb+=fine[i+lag]**2;}
      best=Math.max(best,ab/Math.sqrt(aa*bb||1));
    }
    return sum+best;
  },0)/parts;
}
/** The same shape with its flights exactly where the lines of their steps are. Everything in pixels of the drawing. */
function settled(shape:Shape,at:(p:Spot)=>Spot,ink:Uint8Array,w:number,h:number,ppm:number,covered:(x0:number,y0:number,x1:number,y1:number)=>number,askew:(x0:number,y0:number,x1:number,y1:number)=>number):{path:Spot[];w:number;way:number}|undefined{
  const zones=shape.arms.filter(a=>a.along!=='turn').map((a):Zone=>{const [x0,y0]=at([a.x0,a.y0]),[x1,y1]=at([a.x1,a.y1]);return {x0,y0,x1,y1,along:a.along as 'x'|'y'};}),arms=zones.map(z=>armAt(ink,w,h,z,ppm)),mid=(a:Arm)=>(a.lo+a.hi)/2;
  if(!arms.some(a=>a))return;
  /** The first steps are often drawn like a fan. Then the flight begins where the network sees its end. */
  const begin=(a:Arm,end:'from'|'to')=>{
    const side=end==='from'?-1:1;
    let u=a[end],k=0;
    for(let far=u+side*.3*ppm;k<5;k++,far+=side*.3*ppm){
      const box:[number,number,number,number]=a.along==='x'?[Math.min(u,far),a.lo,Math.max(u,far),a.hi]:[a.lo,Math.min(u,far),a.hi,Math.max(u,far)];
      if(covered(...box)<.5||askew(...box)<.15)break;
      u=far;
    }
    return k>1?u:a[end];
  };
  if(shape.kind==='straight'){
    const a=arms[0]!,c=mid(a),upright=a.along==='y';
    return {path:upright?[[c,begin(a,'from')],[c,begin(a,'to')]]:[[begin(a,'from'),c],[begin(a,'to'),c]],w:a.hi-a.lo,way:0};
  }
  // Where the steps of one flight were not found, it is as wide as the other one.
  const known=arms.find(a=>a)!;
  let wide=arms.filter(a=>a).reduce((n,a)=>n+a!.hi-a!.lo,0)/arms.filter(a=>a).length;
  const [p,q]=arms.map((a,i):Arm=>a??(()=>{const z=zones[i],x=z.along==='x',c=x?(z.y0+z.y1)/2:(z.x0+z.x1)/2;return {along:z.along,lo:c-wide/2,hi:c+wide/2,from:x?z.x0:z.y0,to:x?z.x1:z.y1,lines:0,depth:known.depth};})());
  const way=arms.every(a=>a)?p.depth>q.depth*1.4?1:q.depth>p.depth*1.4?-1:0:0,spot=(along:'x'|'y',u:number,v:number):Spot=>along==='x'?[u,v]:[v,u];
  if(shape.kind==='u'){
    const [l,g]=mid(p)<mid(q)?[p,q]:[q,p];
    if(l.hi>g.lo+1&&g.hi-l.lo>1.3*ppm){const [a,b]=between(ink,w,h,{along:l.along,from:Math.max(l.from,g.from),to:Math.min(l.to,g.to)},l.lo,g.hi);l.hi=a;g.lo=b;wide=(l.hi-l.lo+g.hi-g.lo)/2;}
    if(Math.abs(mid(p)-mid(q))<wide*.8)return;
    const low=Math.min(p.from,q.from),high=Math.max(p.to,q.to),c1=Math.min(mid(p),mid(q)),c2=Math.max(mid(p),mid(q)),{along}=p,was=at(shape.path[1])[along==='x'?0:1]>(low+high)/2?1:-1;
    const chance=(side:1|-1)=>{
      const edge=side>0?high:low,far=edge+side*wide,box=along==='x'?[Math.min(edge,far),c1-wide/2,Math.max(edge,far),c2+wide/2]:[c1-wide/2,Math.min(edge,far),c2+wide/2,Math.max(edge,far)];
      return covered(box[0],box[1],box[2],box[3])+1.2*crossing(ink,w,h,along,edge+side*wide*.2,edge+side*wide*1.2,c1,c2,wide)+(side===was?.25:0);
    };
    const side=chance(1)>chance(-1)?1:-1,turn=(side>0?high:low)+side*wide/2,end=(a:Arm)=>begin(a,side>0?'from':'to');
    return {path:[spot(along,end(p),mid(p)),spot(along,turn,mid(p)),spot(along,turn,mid(q)),spot(along,end(q),mid(q))],w:wide,way};
  }
  if(shape.kind!=='l')return;
  const upright=p.along==='y'?p:q,flat=p.along==='y'?q:p,corner:Spot=[mid(upright),mid(flat)],away=(a:Arm,c:number)=>begin(a,Math.abs(a.from-c)>Math.abs(a.to-c)?'from':'to'),ends=[[mid(upright),away(upright,corner[1])],[away(flat,corner[0]),mid(flat)]] as Spot[];
  return {path:p===upright?[ends[0],corner,ends[1]]:[ends[1],corner,ends[0]],w:wide,way};
}
/** The stairs of a drawing. `ink` is its brightness at full size. */
export function climbs(s:Sight,ink:Uint8Array,ppm:number):Climb[]{
  const {hw,hh}=s,m=ppm/2,out:Climb[]=[];
  for(const b of blots(s.stairs,hw,hh,1.1*m*m)){
    const W=b.x1-b.x0,H=b.y1-b.y0,mask=new Uint8Array(W*H);
    for(const i of b.cells)mask[(Math.floor(i/hw)-b.y0)*W+i%hw-b.x0]=1;
    if(Math.max(W,H)<1.2*m||Math.min(W,H)<.55*m)continue;
    const place=(p:Spot):Spot=>[(b.x0+p[0])*2,(b.y0+p[1])*2],box:Climb['box']=[b.x0*2,b.y0*2,b.x1*2,b.y1*2],share=b.cells.length/(W*H);
    // A spiral is as wide as it is deep, and its corners are empty.
    const empty=[[.06,.06],[.94,.06],[.06,.94],[.94,.94]].filter(([x,y])=>!mask[Math.floor(y*H)*W+Math.floor(x*W)]).length;
    if(empty===4&&share<.84&&Math.abs(W/H-1)<.18){
      const R=(W+H)/4,r=R*.62,path=Array.from({length:13},(_,k):Spot=>{const a=k/12*Math.PI*1.7+Math.PI/2;return place([W/2+Math.cos(a)*r,H/2+Math.sin(a)*r]);});
      out.push({path,w:R*2*.68,way:0,winders:true,area:b.cells.length*4,sure:.7,box});
      continue;
    }
    const step=Math.max(3,.22*m),cols=Math.max(1,Math.round(W/step)),rows=Math.max(1,Math.round(H/step)),kinds=new Uint8Array(cols*rows);
    for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=(i+.5)*W/cols,y=(j+.5)*H/rows;
      kinds[j*cols+i]=mask[Math.floor(y)*W+Math.floor(x)]?1+grain(ink,s.w,s.h,(b.x0+x)*2,(b.y0+y)*2,.30*ppm):0;
    }
    let best:{shape:Shape;score:number}|undefined;
    for(let w=.7*m;w<=Math.min(1.7*m,Math.max(W,H));w+=.05*m)for(const shape of shapes(W,H,w)){
      let good=0,all=0;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const x=(i+.5)*W/cols,y=(j+.5)*H/rows,k=kinds[j*cols+i],arm=shape.arms.find(a=>x>=a.x0&&x<=a.x1&&y>=a.y0&&y<=a.y1);
        if(!k&&!arm)continue;
        all++;
        // The well between two flights is often part of the drawing. There are no steps in it.
        good+=k&&arm?arm.along==='turn'?.95:1:arm?-.2:shape.kind==='u'?k===1?.8:.2:.05;
      }
      let steps=0,seen=0;
      for(const a of shape.arms){
        if(a.along==='turn'){
          // Steps that go straight through a turn belong to an arm.
          const way=shape.arms[0].along as 'x'|'y',r=stepped(ink,s.w,s.h,[b.x0+a.x0,b.y0+a.y0,b.x0+a.x1,b.y0+a.y1].map(v=>v*2),way,ppm),size=(a.x1-a.x0)*(a.y1-a.y0)*.4;
          if(r!==undefined){steps+=(1-r)*size;seen+=size;}
          continue;
        }
        const r=stepped(ink,s.w,s.h,[b.x0+a.x0,b.y0+a.y0,b.x0+a.x1,b.y0+a.y1].map(v=>v*2),a.along,ppm),size=(a.x1-a.x0)*(a.y1-a.y0);
        if(r!==undefined){steps+=r*size;seen+=size;}
      }
      // Where the lines leave a choice, two flights lie close together, and most of the stair is not its turn.
      const wide=w/m,gap=shape.kind==='u'?Math.max(0,(shape.path[0][0]===shape.path[1][0]?W:H)/m-2*wide-.12):0,turn=shape.arms.reduce((n,a)=>n+(a.along==='turn'?(a.x1-a.x0)*(a.y1-a.y0):0),0)/(W*H);
      const fair=(wide<.8?.94:wide>1.35?.93:1)*(1-.06*Math.min(1,gap))*(1-.5*Math.max(0,turn-.42)),score=(good/all*.55+(seen?steps/seen:.3)*.45)*fair*(shape.kind==='straight'?1.02:1);
      if(!best||score>best.score)best={shape,score};
    }
    if(!best||best.score<.35)continue;
    const written=(x:number,y:number)=>[-4,0,4].some(dy=>[-6,0,6].some(dx=>{const X=Math.floor(x+dx),Y=Math.floor(y+dy);return X>=0&&Y>=0&&X<hw&&Y<hh&&Math.max(s.word[Y*hw+X],s.number[Y*hw+X])>90;}));
    const {shape}=best,turns=shape.arms.filter(a=>a.along==='turn');
    const exact=settled(shape,place,ink,s.w,s.h,ppm,(x0,y0,x1,y1)=>{
      let hit=0,all=0;
      for(let y=y0/2;y<y1/2;y+=2)for(let x=x0/2;x<x1/2;x+=2){all++;const X=Math.floor(x),Y=Math.floor(y);if(X>=0&&Y>=0&&X<hw&&Y<hh&&s.stairs[Y*hw+X]>=128)hit++;}
      return all?hit/all:0;
    },(x0,y0,x1,y1)=>{
      let hit=0,all=0;
      for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
        const x=(b.x0+(i+.5)*W/cols)*2,y=(b.y0+(j+.5)*H/rows)*2;
        if(x<x0||x>x1||y<y0||y>y1||!kinds[j*cols+i])continue;
        all++;if(kinds[j*cols+i]===4&&!written(x/2,y/2))hit++;
      }
      return all?hit/all:0;
    });
    // Steps that turn have lines in the corner; a landing is empty.
    let slant=0,cells=0;
    for(const a of turns)for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
      const x=(i+.5)*W/cols,y=(j+.5)*H/rows;
      if(x<a.x0||x>a.x1||y<a.y0||y>a.y1||!kinds[j*cols+i])continue;
      cells++;if(kinds[j*cols+i]>1)slant++;
    }
    out.push({path:shape.path.map(place),w:shape.w*2,way:0,...exact,winders:cells>0&&slant>cells*.55,area:b.cells.length*4,sure:best.score,box});
  }
  return out.sort((a,b)=>b.area-a.area);
}
