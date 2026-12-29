import { boundsOf,clamp,heartOf,inside,rect,type Rect } from '../house/geometry';
import type { House,Pt } from '../house/model';
import { fit,type Fitting,type Paving } from '../kit/yardPlans';
import { reachOf,stretches,type Grounds } from './arrive';
import { findSpot,type Aim,type Sheet } from './sheet';
import type { Door } from './survey';

const along=([u,v]:Pt):Pt=>[v,-u],dot=(a:Pt,b:Pt)=>a[0]*b[0]+a[1]*b[1];
const go=([x,y]:Pt,[u,v]:Pt,d:number):Pt=>[x+u*d,y+v*d];

/** An outer wall of the house with everything that opens in it. Lengths run to the right as seen from the house. */
interface Facade {at:Pt;out:Pt;lo:number;hi:number;doors:{door:Door;s:number}[]}
function facadesOf({F,built,solid}:Grounds,doors:readonly Door[]):Facade[]{
  const out:Facade[]=[];
  for(const door of doors){
    const t=along(door.out),s=(f:Facade)=>dot([door.at[0]-f.at[0],door.at[1]-f.at[1]],along(f.out));
    const same=out.find(f=>dot(f.out,door.out)>.995&&Math.abs(dot([door.at[0]-f.at[0],door.at[1]-f.at[1]],f.out))<.3&&s(f)>f.lo-.3&&s(f)<f.hi+.3);
    if(same){same.doors.push({door,s:s(same)});continue;}
    const wall=(u:number)=>{const p=go(door.at,t,u),a=F.at(...go(p,door.out,-.13)),b=F.at(...go(p,door.out,.24));return a>=0&&b>=0&&!!built[a]&&!solid[b];};
    let lo=-door.w/2,hi=door.w/2;
    while(lo>-60&&wall(lo-.1))lo-=.1;
    while(hi<60&&wall(hi+.1))hi+=.1;
    out.push({at:door.at,out:door.out,lo,hi,doors:[{door,s:0}]});
  }
  return out;
}
/** Open ground that one sees from the far end of the garden. */
export function yardOf({F,built,solid,survey}:Grounds,aim:Aim):Uint8Array{
  const m=F.mask(),near=aim.box(survey.house).Y-.6,upright=aim.side==='rear'||aim.side==='front',{nx,ny}=F,n=upright?nx:ny,l=upright?ny:nx;
  const cell=(a:number,b:number)=>{const far=aim.side==='rear'||aim.side==='right'?l-1-b:b;return upright?far*nx+a:a*nx+far;};
  for(let a=0;a<n;a++){
    let house=-1;
    for(let b=0;b<l;b++)if(built[cell(a,b)]){house=b;break;}
    for(let b=0;b<(house<0?l:house);b++){
      const k=cell(a,b);
      if(solid[k]||house<0&&aim.local([F.x(k%nx),F.y(Math.floor(k/nx))])[1]<near)continue;
      m[k]=1;
    }
  }
  return m;
}
/** How deep a terrace should be on this much ground. */
function terraceDepth(ground:number,pool:boolean){
  if(ground<1.9)return ground;
  if(ground<3)return ground-.65;
  const deep=ground<5?2.35+(ground-3)*.32:clamp(ground*.4,3,4.8);
  // A pool needs some five metres beyond it.
  return pool?Math.min(deep,Math.max(2.35,ground-5.1)):deep;
}

export interface Terrace {
  poly:Pt[];
  /** In the metres of the garden. */
  box:Rect;
  /** Built with the house. */
  own:boolean;
}
/** Paving along the house towards the garden, and strips before the other doors. */
export function layTerraces(sheet:Sheet,aim:Aim,yard:Uint8Array,kind:Paving,pool:boolean):Terrace[]{
  const {g,F}=sheet,{survey:s,solid}=g,sees=(p:Pt)=>{const k=F.at(...p);return k>=0&&!!yard[k];};
  const own=s.terraces.filter(r=>s.steps.some(e=>dot(e.out,aim.out)>-.3&&sees(go([(e.a[0]+e.b[0])/2,(e.a[1]+e.b[1])/2],e.out,.4))&&r.poly.some((a,i)=>onEdge(a,r.poly[(i+1)%r.poly.length],e.a))));
  const out:Terrace[]=own.map(r=>({poly:[...r.poly],box:aim.box(boundsOf(r.poly)),own:true}));
  const roomy=own.some(r=>heartOf(r.poly).room>1.25);
  const strip=(f:Facade,lo:number,hi:number,deep:number)=>{
    const t=along(f.out),p=(u:number,d:number)=>go(go(f.at,t,u),f.out,d),end=(u:number,to:1|-1)=>{
      // What would be left between the terrace and a wall is too narrow for anything else.
      const free=reachOf(F,solid,p(u,Math.min(deep/2,1)),[t[0]*to,t[1]*to],1.6);
      return free<1.35?u+to*(free+.06):u;
    };
    const a=end(lo,-1),b=end(hi,1);
    const poly=[p(a,0),p(b,0),p(b,deep),p(a,deep)];
    sheet.lay(kind,poly);
    // One walks along the house, not between the chairs.
    sheet.keep([p(a,0),p(b,0),p(b,Math.min(deep,.7)),p(a,Math.min(deep,.7))]);
    out.push({poly,box:aim.box(boundsOf(poly)),own:false});
  };
  // A grating may lie between the door and the garden.
  const doors=s.doors.filter(d=>d.kind!=='window'&&d.kind!=='garage'&&d!==s.welcome?.door&&[.4,1,1.7].some(q=>sees(go(d.at,d.out,q)))&&dot(d.out,aim.out)>-.3);
  let facing=0;
  for(const f of facadesOf(g,doors)){
    const front=dot(f.out,aim.out)>.6,width=f.hi-f.lo,middle=go(go(f.at,along(f.out),(f.lo+f.hi)/2),f.out,.05);
    const ground=Math.max(...f.doors.map(({s:u})=>reachOf(F,solid,go(go(f.at,along(f.out),u),f.out,.05),f.out,60)),Math.min(9,reachOf(F,solid,middle,f.out,60)));
    const deep=roomy?Math.min(1.5,ground):front?terraceDepth(ground,pool):Math.min(terraceDepth(ground,false),3);
    if(deep<.35)continue;
    // Doors that are not far apart share one terrace. Much glass gets one along the whole wall.
    const spans=f.doors.map(({door,s:u}):[number,number]=>[u-door.w/2-.9,u+door.w/2+.9]).sort((a,b)=>a[0]-b[0]),merged:[number,number][]=[];
    for(const [a,b] of spans){const last=merged.at(-1);if(last&&a<last[1]+2.6)last[1]=Math.max(last[1],b);else merged.push([a,b]);}
    const glass=f.doors.reduce((n,{door})=>n+door.w,0),whole=front&&!roomy&&(glass>width*.38||width<6.5);
    for(const [a,b] of whole?[[f.lo,f.hi] as [number,number]]:merged){
      const least=front&&!roomy?Math.min(5,width):0,grow=Math.max(0,least-(b-a))/2,shift=clamp(0,f.lo-(a-grow),f.hi-(b+grow));
      strip(f,Math.max(f.lo-.02,a-grow+shift),Math.min(f.hi+.02,b+grow+shift),deep);
    }
    if(front)facing+=width;
  }
  if(!facing&&!own.length){
    // No door leads to this side. A place to sit by the house is worth having all the same.
    const h=aim.box(s.house),v=h.Y+.02,spans=stretches(h.x,h.X,u=>sees(aim.pt(u,v+.6))&&sees(aim.pt(u,v+2)),2.4).sort((a,b)=>b[1]-b[0]-a[1]+a[0]);
    if(spans[0]){
      const [a,b]=spans[0],m=(a+b)/2,w=Math.min(b-a,5),at=aim.pt(m,v),ground=reachOf(F,solid,go(at,aim.out,.1),aim.out,60),deep=terraceDepth(ground,pool);
      if(deep>1.6)strip({at,out:aim.out,lo:-w/2,hi:w/2,doors:[]},-w/2,w/2,deep);
    }
  }
  return out;
}
const onEdge=(a:Pt,b:Pt,p:Pt)=>{const l=Math.hypot(b[0]-a[0],b[1]-a[1]),c=(b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0]);return l>0&&Math.abs(c)/l<.02;};

/** A group of furniture in its own metres, from its lower left corner. */
export interface Group {w:number;d:number;pieces:Fitting[]}
export function dining(seats:8|6|4,turned:boolean):Group{
  const long=seats===8?2.34:seats===6?1.80:1.24,deep=seats===4?.9:1,n=seats/2,w=long+.16,d=deep+1.42,chairs:Fitting[]=[];
  for(const s of [-1,1])for(let i=0;i<n;i++)chairs.push(fit('chair',w/2+(i-(n-1)/2)*.58,d/2+s*(deep/2+.16),.50,.54,.84,s<0?180:0));
  return turned?quarter({w,d,pieces:[fit('dining',w/2,d/2,long,deep,.76),...chairs]}):{w,d,pieces:[fit('dining',w/2,d/2,long,deep,.76),...chairs]};
}
/** Turned a quarter to the left. */
export const quarter=({w,d,pieces}:Group):Group=>({w:d,d:w,pieces:pieces.map(f=>({...f,x:d-f.y,y:f.x,a:f.a+90}))});
/** Seen in a mirror. */
export const mirror=({w,d,pieces}:Group):Group=>({w,d,pieces:pieces.map(f=>({...f,x:w-f.x,a:-f.a}))});
const lounges:Group[]=[
  {w:3.3,d:2.45,pieces:[fit('sofa',.44,1.22,2.39,.84,.76,90),fit('coffee',1.72,1.26,.75,1.24,.36),fit('armchair',2.80,.62,.80,.78,.74,-80),fit('armchair',2.80,1.84,.80,.78,.74,-100)]},
  {w:2.5,d:2.0,pieces:[fit('sofa',1.25,.44,2.39,.84,.76,180),fit('coffee',1.25,1.52,1.24,.75,.36)]},
  {w:2.3,d:.96,pieces:[fit('lounge',.44,.48,.72,.86,.78,170),fit('side',1.15,.42,.42,.42,.40),fit('lounge',1.86,.48,.72,.86,.78,190)]},
  {w:1.4,d:.5,pieces:[fit('bench',.7,.25,1.3,.42,.44,180)]},
];
const bar:Group={w:2.32,d:2.83,pieces:[fit('bar',1.48,1.425,.96,2.81,.93),...[.45,1.07,1.69,2.31].map(y=>fit('stool',1.94,y,.38,.38,.79,-90))]};

/** Tables, seats and a place to cook, as many as there is room for. The way from every door stays free. */
export function furnishTerrace(sheet:Sheet,aim:Aim,h:House,terraces:readonly Terrace[]){
  const {F}=sheet,laid=F.mask(),mine=terraces.filter(t=>!t.own);
  if(!mine.length)return;
  for(const t of mine)F.fill(laid,t.poly,1,true);
  const has=(k:'patioSeat'|'outdoorKitchen')=>h.floors[h.ground].pieces.some(p=>p.k===k&&terraces.some(t=>t.own&&inside(t.poly,p.x,p.y)));
  const all=mine.reduce((r,{box:b})=>rect(Math.min(r.x,b.x),Math.min(r.y,b.y),Math.max(r.X,b.X),Math.max(r.Y,b.Y)),mine[0].box);
  // The feet of a pergola stand along the edge of a deep terrace.
  const box=all.Y-all.y>2.6?rect(all.x,all.y,all.X,all.Y-.2):all;
  const kitchen=h.floors[h.ground].rooms.find(r=>r.use==='kitchen'),cook=kitchen?aim.local(heartOf(kitchen.poly).at)[0]:h.floors[h.ground].pieces.filter(p=>p.k==='kitchen'||p.k==='island').map(p=>aim.local([p.x,p.y])[0])[0]??box.x;
  const left=cook<(box.x+box.X)/2,width=box.X-box.x;
  const taken=()=>sheet.blocked(k=>!laid[k]||sheet.solid[k]||sheet.clear[k]||sheet.stood[k]);
  /** Near want across and deep along the terrace, but at most slack metres from there. */
  const put=(options:readonly Group[],want:number,deep=.5,slack=Infinity)=>{
    const now=taken();
    for(const q of options){
      const at=findSpot(F,aim,now,box,q.w,q.d,(u,v)=>Math.abs(u+q.w/2-want)+.8*Math.abs(v+q.d/2-(box.y+(box.Y-box.y)*deep)));
      if(!at||Math.min(Math.abs(at.x-want),Math.abs(at.X-want))>slack)continue;
      for(const f of q.pieces){const [x,y]=aim.pt(at.x+f.x,at.y+f.y);sheet.stand({...f,x,y,a:f.a+aim.deg});}
      return at;
    }
  };
  // The place to cook stands at the wall of the plot, at the end where the kitchen is.
  const end=left?box.x:box.X,wall=(u:number)=>{const k=F.at(...aim.pt(u,box.y+(box.Y-box.y)*.6));return k<0||!!sheet.solid[k];};
  let cooks:Rect|undefined;
  if(!has('outdoorKitchen')&&wall(end+(left?-.12:.12))){
    if(width>10.4&&box.Y-box.y>3.7)cooks=put([left?bar:{...bar,pieces:bar.pieces.map(f=>({...f,x:bar.w-f.x,y:bar.d-f.y,a:f.a+180}))}],end+(left?1.1:-1.1),.62);
    if(cooks&&(left?cooks.x-box.x:box.X-cooks.X)>.25){sheet.fittings.splice(-5);F.fill(sheet.stood,[aim.pt(cooks.x,cooks.y),aim.pt(cooks.X,cooks.y),aim.pt(cooks.X,cooks.Y),aim.pt(cooks.x,cooks.Y)],0);cooks=undefined;}
  }
  const seated=has('patioSeat'),room=width-(cooks?2.4:0),near=left?box.x+(cooks?2.4:0):box.X-(cooks?2.4:0),sign=left?1:-1;
  const table=put([...room>5.4||seated?[dining(8,true),dining(8,false)]:[],dining(6,false),dining(6,true),dining(4,false),dining(4,true)],near+sign*Math.min(room*.24+.5,2.2));
  if(!seated)put(lounges.flatMap((q,i)=>i?[q]:[left?q:mirror(q),quarter(q)]),table?near+sign*(room*.74):(box.x+box.X)/2,table?.5:.55);
  if(cooks||has('outdoorKitchen')||mine.reduce((s,{box:b})=>s+(b.X-b.x)*(b.Y-b.y),0)<20)return;
  // At an end of the terrace with its back to the garden, or at its edge, where one looks at the garden while cooking.
  const counter:Group={w:2.3,d:.74,pieces:[fit('counter',1.15,.37,2.3,.7,.91)]},side=quarter(counter),ends=left?[side]:[mirror(side)];
  if(!put(ends,left?box.x:box.X,.5,.4))put([counter],left?box.x:box.X,1);
}
