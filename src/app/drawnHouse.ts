/**
 * The house on the first page, in metres; x runs right and y up the sheet. The drawing on paper and
 * the model above it are made from the same pieces, so one really turns into the other.
 */
export type P=readonly [number,number];
export type Ring=readonly P[];
export type Stuff='wall'|'sill'|'glass'|'frame'|'wood'|'linen'|'white'|'stone'|'dark'|'leaf'|'slab';
/** An upright piece between two heights. */
export interface Solid {ring:Ring;from:number;to:number;stuff:Stuff;/** Lines on its top. */marks?:readonly Ring[]}

/** Walls end here, so that one can look in. */
export const cut=1.2;
export const outline:Ring=[[0,0],[13.2,0],[13.2,9.4],[0,9.4]];
/** Farther to the right and nearer to the lower edge is nearer to the eye. */
const box=(x:number,y:number,X:number,Y:number):P[]=>[[x,y],[X,y],[X,Y],[x,Y]];
const arc=(x:number,y:number,r:number,from:number,to:number,steps=8):P[]=>
  Array.from({length:steps+1},(_,i)=>{const a=(from+(to-from)*i/steps)*Math.PI/180;return [x+r*Math.cos(a),y+r*Math.sin(a)];});
export const circle=(x:number,y:number,r:number,steps=28)=>arc(x,y,r,0,360,steps).slice(1);
const soft=(x:number,y:number,X:number,Y:number,r=.09):P[]=>
  [...arc(X-r,y+r,r,-90,0,4),...arc(X-r,Y-r,r,0,90,4),...arc(x+r,Y-r,r,90,180,4),...arc(x+r,y+r,r,180,270,4)];
const piece=(stuff:Stuff,ring:Ring,to:number,from=0,...marks:Ring[]):Solid=>({ring,from,to,stuff,marks});

/** A straight wall. An opening is [from, to, sill]; without a sill it is a door. */
function wall(x:number,y:number,X:number,Y:number,...openings:[number,number,number?][]):Solid[]{
  const along=X-x>Y-y,part=(a:number,b:number,lo=0,hi=1)=>along?box(a,y+(Y-y)*lo,b,y+(Y-y)*hi):box(x+(X-x)*lo,a,x+(X-x)*hi,b);
  const out:Solid[]=[];
  let at=along?x:y;
  for(const [a,b,sill] of openings){
    out.push(piece('wall',part(at,a),cut));
    if(sill!==undefined){
      out.push(piece('sill',part(a,b),sill),piece('glass',part(a+.05,b-.05,.42,.58),cut,sill));
      for(const jamb of [a,(a+b)/2-.025,b-.05])out.push(piece('frame',part(jamb,jamb+.05,.38,.62),cut,sill));
    }
    at=b;
  }
  return [...out,piece('wall',part(at,along?X:Y),cut)];
}
/** A chair whose back is on the side `back`. */
function chair(x:number,y:number,back:'n'|'s'|'e'|'w',stuff:Stuff='wood'):Solid[]{
  const r=.23,b=.05,backs={n:box(x-r,y+r-b,x+r,y+r),s:box(x-r,y-r,x+r,y-r+b),e:box(x+r-b,y-r,x+r,y+r),w:box(x-r,y-r,x-r+b,y+r)};
  const seat={n:box(x-r,y-r,x+r,y+r-b),s:box(x-r,y-r+b,x+r,y+r),e:box(x-r,y-r,x+r-b,y+r),w:box(x-r+b,y-r,x+r,y+r)};
  return [piece(stuff,seat[back],.45,.38),piece(stuff,backs[back],.82,.38)];
}
const line=(...p:P[]):Ring=>p,closed=(ring:Ring):Ring=>[...ring,ring[0]];

export const solids:Solid[]=[
  // Outside walls
  ...wall(0,0,.3,9.4,[4.75,5.45,.85],[7.1,8.5,.5]),
  ...wall(.3,9.1,13.2,9.4,[1.7,3.3,.5],[4.72,5.72],[8.7,11.1,.95]),
  ...wall(12.9,.3,13.2,9.1,[1.1,3.9,.35]),
  ...wall(.3,0,13.2,.3,[1.3,3.1,.5],[5,6.75,.04],[6.75,8.5,.04],[8.5,10.25,.04],[10.25,12,.04]),
  // Inside walls
  ...wall(4.3,.3,4.44,9.1,[3.25,4.05],[4.9,5.7],[6.42,7.22]),
  ...wall(.3,4.2,4.3,4.34),
  ...wall(.3,6.1,4.3,6.24),
  ...wall(6.86,5.1,7,9.1),
  // Doors, wide open
  piece('wood',box(3.5,4.01,4.3,4.05),cut),
  piece('wood',box(3.5,4.9,4.3,4.94),cut),
  piece('wood',box(3.5,7.18,4.3,7.22),cut),
  piece('dark',box(4.72,8.1,4.78,9.1),cut),
  // Large bedroom
  piece('wood',box(.32,1.2,.42,3.4),.95),
  piece('linen',soft(.42,1.4,2.5,3.2),.48,0,line([1.15,1.4],[1.15,3.2]),line([1.35,1.4],[1.35,3.2])),
  piece('white',soft(.52,1.52,.98,2.24),.6,.48),piece('white',soft(.52,2.36,.98,3.08),.6,.48),
  piece('wood',box(.32,.82,.76,1.26),.45),piece('wood',box(.32,3.34,.76,3.78),.45),
  piece('white',box(3.68,.36,4.28,2.9),cut,0,line([3.68,1.21],[4.28,1.21]),line([3.68,2.05],[4.28,2.05])),
  // Bathroom
  piece('white',soft(.32,4.38,1.1,6.06,.06),.56,0,closed(soft(.42,4.5,1,5.94,.24))),
  piece('white',soft(1.42,5.36,1.8,5.92,.17),.42),piece('white',box(1.38,5.9,1.84,6.08),.8),
  piece('wood',box(2.02,5.6,3.34,6.08),.84,0,closed(circle(2.36,5.83,.17)),closed(circle(3,5.83,.17))),
  // Second bedroom
  piece('linen',soft(.34,6.95,1.3,8.98),.46,0,line([.34,8.2],[1.3,8.2])),
  piece('white',soft(.46,8.42,1.18,8.86),.57,.46),
  piece('wood',box(1.75,8.5,3.35,9.08),.74),...chair(2.5,8.1,'s','linen'),
  piece('white',box(1.5,6.26,3.3,6.84),cut,0,line([2.1,6.26],[2.1,6.84]),line([2.7,6.26],[2.7,6.84])),
  // Hall and stairs
  piece('wood',box(4.46,7.5,4.78,7.95),.8),
  ...Array.from({length:9},(_,i)=>piece('stone',box(5.82,5.6+i*.28,6.86,5.88+i*.28),(i+1)*cut/9)),
  // Kitchen
  piece('white',box(7.02,6.7,7.64,9.08),cut,0,line([7.02,7.5],[7.64,7.5]),line([7.02,8.3],[7.64,8.3])),
  piece('white',box(7.64,8.46,12.88,9.08),.92,0,
    closed(soft(9.45,8.58,10.25,8.94,.05)),line([9.85,8.58],[9.85,8.94]),...[[11.55,8.67],[11.85,8.67],[11.55,8.89],[11.85,8.89]].map(([x,y])=>closed(circle(x,y,.09,12)))),
  piece('wood',box(8.7,6.2,11.4,7),.88),piece('white',box(8.62,6,11.48,7.06),.94,.88),
  ...[9.3,10.05,10.8].map(x=>piece('wood',circle(x,5.76,.19,16),.66,.6)),
  ...[9.3,10.05,10.8].map(x=>piece('dark',circle(x,5.76,.035,8),.6)),
  // Living room
  piece('wood',box(4.46,.7,4.86,3),.38),
  piece('dark',box(4.46,1.05,4.52,2.65),1.12,.5),
  piece('linen',soft(7.45,.75,8.35,3.55),.42,0,line([7.45,1.7],[8.1,1.7]),line([7.45,2.62],[8.1,2.62])),
  piece('linen',soft(8.05,.75,8.4,3.55),.78,.3),
  piece('linen',soft(7.35,3.4,8.4,3.68),.6),
  piece('linen',soft(6.65,.62,8.4,.92),.6),piece('linen',soft(6.65,.88,7.5,1.7),.42),
  piece('wood',circle(6.15,2.4,.46),.34,.28),piece('dark',circle(6.15,2.4,.08,10),.28),
  piece('stone',circle(5.75,1.75,.28,20),.46,.4),piece('dark',circle(5.75,1.75,.05,8),.4),
  piece('linen',soft(5.65,3.6,6.45,4.35,.2),.4),piece('linen',soft(5.65,4.1,6.45,4.4,.12),.74,.3),
  // Dining table
  piece('wood',soft(9.8,1.75,12,2.75,.1),.76,.71),
  piece('dark',box(10.15,2.1,10.25,2.4),.71),piece('dark',box(11.55,2.1,11.65,2.4),.71),
  ...[10.25,10.9,11.55].flatMap(x=>[...chair(x,2.95,'n'),...chair(x,1.55,'s')]),
  // Plants
  piece('stone',circle(12.45,4.75,.2,16),.42),piece('leaf',circle(12.45,4.75,.42),1.3,.42),
  piece('stone',circle(4.8,4.65,.17,16),.38),piece('leaf',circle(4.8,4.65,.34),1.1,.38),
];

/** Floors by finish. What comes later lies on top. */
export const floors:readonly {stuff:'oak'|'tile'|'rug';ring:Ring}[]=[
  {stuff:'oak',ring:box(0,0,13.2,9.4)},
  {stuff:'tile',ring:box(.3,4.34,4.3,6.1)},
  {stuff:'tile',ring:box(7,5.1,12.9,9.1)},
  {stuff:'rug',ring:box(5.25,.62,7.75,3.45)},
  {stuff:'rug',ring:box(1.2,.95,3.1,3.65)},
];
const joints=(x:number,y:number,X:number,Y:number,dx:number,dy:number):Ring[]=>[
  ...dx?Array.from({length:Math.ceil((X-x)/dx)-1},(_,i)=>line([x+(i+1)*dx,y],[x+(i+1)*dx,Y])):[],
  ...dy?Array.from({length:Math.ceil((Y-y)/dy)-1},(_,i)=>line([x,y+(i+1)*dy],[X,y+(i+1)*dy])):[],
];
export const boards:readonly Ring[]=[...joints(.3,.3,12.9,5.1,0,.24),...joints(.3,6.24,4.3,9.1,0,.24),...joints(4.44,5.1,6.86,9.1,0,.24)];
export const tiles:readonly Ring[]=[...joints(.3,4.34,4.3,6.1,.6,.6),...joints(7,5.1,12.9,9.1,.8,.8)];
/** The way each door leaf takes. */
export const swings:readonly Ring[]=[arc(4.3,4.05,.8,180,270),arc(4.3,4.9,.8,90,180),arc(4.3,7.22,.8,180,270),arc(4.72,9.1,1,270,360)];

/** What is only on the paper: garden, measures and names. */
export const deck=box(4.4,-2.7,13.2,-.02),pool=soft(5.4,-5,12.2,-3.3,.12);
export const deckBoards=joints(4.4,-2.7,13.2,0,0,.3).slice(0,-1);
export const garden:readonly Ring[]=[
  ...[5.2,6.35].flatMap(x=>[soft(x,-2.35,x+.72,-.55,.08),line([x,-1.1],[x+.72,-1.1])]),
  circle(11.4,-1.35,.62),...[45,135,225,315].map(a=>{const [x,y]=arc(11.4,-1.35,.95,a,a,1)[0];return circle(x,y,.22,14);}),
];
export const ripples:readonly Ring[]=[line([6,-3.75],[7.3,-3.75]),line([7.9,-4.2],[9.6,-4.2]),line([10,-3.7],[11.4,-3.7]),line([6.4,-4.6],[7.6,-4.6]),line([10.3,-4.6],[11.6,-4.6])];
export const trees:readonly [number,number,number][]=[[1.5,-1.7,1.05],[3.1,-3.6,1.3],[.2,-4.3,.8],[14.4,1.2,.75]];
export const names:readonly [number,number,string,string][]=[
  [2.2,3.78,'BEDROOM','15.6 m²'],[2.3,4.98,'BATH','7.0 m²'],[2.5,7.5,'BEDROOM','11.4 m²'],[5.15,6.4,'HALL',''],
  [9.9,7.8,'KITCHEN','23.6 m²'],[9.6,4.25,'LIVING','40.6 m²'],[8.9,-1.5,'TERRACE',''],[8.8,-4.25,'POOL',''],
];
/** Chains of measures: where each runs, and the points it measures between. */
export const chains:readonly {at:number;along:'x'|'y';stops:readonly number[]}[]=[
  {at:10.35,along:'x',stops:[0,4.37,6.93,13.2]},{at:11.05,along:'x',stops:[0,13.2]},
  {at:-1.05,along:'y',stops:[0,4.27,6.17,9.4]},{at:-1.75,along:'y',stops:[0,9.4]},
];
export const sheet=box(-2.9,-6.3,15.7,12);

const masonry=solids.filter(s=>s.stuff==='wall'||s.stuff==='sill');
/** The stretches of an upright edge where the walls really turn, and not just two pieces of one wall meet. */
export function turns([x,y]:P,to:number):[number,number][]{
  const levels=[...new Set([0,...masonry.map(w=>w.to)])].filter(z=>z<=to).sort((a,b)=>a-b),e=.01;
  return levels.slice(1).map((z,i):[number,number]=>[levels[i],z]).filter(([a,b])=>{
    const full=[[e,e],[-e,e],[-e,-e],[e,-e]].map(([u,v])=>masonry.some(({ring:[p,,q],to})=>to>(a+b)/2&&x+u>p[0]&&x+u<q[0]&&y+v>p[1]&&y+v<q[1]));
    return full.filter(Boolean).length%2||full[0]===full[2];
  });
}

/** Pieces from the farthest to the nearest, for an eye beyond the lower right corner. */
export function fromAfar(all:readonly Solid[]):Solid[]{
  const flat=all.map(s=>{const xs=s.ring.map(p=>p[0]),ys=s.ring.map(p=>p[1]);return {s,x:Math.min(...xs),X:Math.max(...xs),y:Math.min(...ys),Y:Math.max(...ys)};}),e=1e-6;
  type Flat=typeof flat[number];
  const behind=(a:Flat,b:Flat)=>a.X<=b.x+e||a.y>=b.Y-e||a.s.to<=b.s.from+e;
  const waits=flat.map(b=>flat.filter(a=>a!==b&&behind(a,b)&&!behind(b,a))),done=new Set<Flat>(),out:Solid[]=[];
  const put=(f:Flat)=>{
    if(done.has(f))return;
    done.add(f);
    waits[flat.indexOf(f)].forEach(put);
    out.push(f.s);
  };
  flat.forEach(put);
  return out;
}
