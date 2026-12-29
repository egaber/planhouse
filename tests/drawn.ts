import type { Floor,Pt } from '../src/house/model';
import { boundsOf,inside,unit,wallQuad } from '../src/house/geometry';
import { stairOf } from '../src/house/stairs';
import { objectNames,type ObjectName,type Sight } from '../src/reader/sight';

/** What a perfect network would see of a floor: the drawing is `ppm` pixels to the metre, with two metres of paper around it. */
export function sightOf(f:Floor,ppm=56,things:readonly {k:ObjectName;poly:readonly Pt[]}[]=[]){
  const b=boundsOf(f.walls.flatMap(w=>wallQuad(w))),m=2,W=Math.ceil((b.X-b.x+2*m)*ppm/32)*32,H=Math.ceil((b.Y-b.y+2*m)*ppm/32)*32,hw=W/2,hh=H/2,half=()=>new Uint8Array(hw*hh),full=()=>new Uint8Array(W*H);
  const px=([x,y]:Pt):Pt=>[(x-b.x+m)*ppm,(b.Y+m-y)*ppm],s:Sight={w:W,h:H,wall:full(),window:full(),door:full(),hw,hh,swing:half(),stairs:half(),inside:half(),number:half(),word:half(),hinge:half(),tick:half(),object:half(),guess:ppm};
  const fill=(map:Uint8Array,w:number,k:number,poly:readonly Pt[],v=255)=>{
    const q=poly.map(px),r=boundsOf(q);
    for(let y=Math.max(0,Math.floor(r.y/k)-1);y<=r.Y/k+1;y++)for(let x=Math.max(0,Math.floor(r.x/k)-1);x<=r.X/k+1;x++)if(x<w&&(y*w+x)<map.length&&inside(q,(x+.5)*k,(y+.5)*k))map[y*w+x]=v;
  };
  const ink=full().fill(255),stroke=(a:Pt,c:Pt)=>{const p=px(a),q=px(c),n=Math.ceil(Math.hypot(q[0]-p[0],q[1]-p[1])*2);for(let i=0;i<=n;i++){const x=Math.round(p[0]+(q[0]-p[0])*i/n),y=Math.round(p[1]+(q[1]-p[1])*i/n);if(x>=0&&y>=0&&x<W&&y<H)ink[y*W+x]=0;}};
  for(const r of f.rooms)fill(s.inside,hw,2,r.poly);
  for(const w of f.walls){
    fill(s.wall,W,1,wallQuad(w));
    const u=unit(w.a,w.b);
    for(const o of w.openings){
      const q=wallQuad(w,0,o.at,o.at+o.w);
      fill(s.wall,W,1,q,0);fill(o.kind==='window'||o.kind==='sliding'?s.window:s.door,W,1,q);
      if(o.kind!=='door'&&o.kind!=='entrance')continue;
      const side=o.side??1,a=o.hinge==='b'?o.at+o.w:o.at,d=o.hinge==='b'?-1:1,n:Pt=[-u[1]*side,u[0]*side],h:Pt=[w.a[0]+u[0]*a+n[0]*w.t/2,w.a[1]+u[1]*a+n[1]*w.t/2];
      fill(s.swing,hw,2,[h,...Array.from({length:10},(_,i):Pt=>{const t=i/9*Math.PI/2;return [h[0]+(u[0]*d*Math.cos(t)+n[0]*Math.sin(t))*o.w,h[1]+(u[1]*d*Math.cos(t)+n[1]*Math.sin(t))*o.w];})]);
    }
  }
  for(const g of f.flights)for(const t of stairOf(g,f.rise).treads){fill(s.stairs,hw,2,t.poly);t.poly.forEach((p,i)=>stroke(p,t.poly[(i+1)%t.poly.length]));}
  for(const t of things)fill(s.object,hw,2,t.poly,objectNames.indexOf(t.k));
  return {sight:s,ink,px};
}
