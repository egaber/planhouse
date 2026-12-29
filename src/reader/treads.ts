/** A straight flight in the picture, found by the lines of its steps. Pixels. */
export interface Arm {
  along:'x'|'y';
  /** Its sides, measured across it. */
  lo:number;hi:number;
  /** The first and the last line of its steps, measured along it. */
  from:number;to:number;
  lines:number;
  /** How dark these lines are. What lies above the cut of a plan is drawn lighter. */
  depth:number;
}
export interface Zone {x0:number;y0:number;x1:number;y1:number;along:'x'|'y'}
const middle=(v:readonly number[])=>[...v].sort((a,b)=>a-b)[v.length>>1];

/** Look for the flight that is roughly in this place. */
export function armAt(ink:Uint8Array,w:number,h:number,z:Zone,ppm:number):Arm|undefined{
  const x=z.along==='x',u0=Math.round(x?z.x0:z.y0),u1=Math.round(x?z.x1:z.y1),v0=x?z.y0:z.x0,v1=x?z.y1:z.x1,longest=x?w:h,widest=x?h:w;
  const U0=Math.max(0,Math.round(u0-1.4*ppm)),U1=Math.min(longest,Math.round(u1+1.4*ppm)),V0=Math.max(0,Math.round(v0-.55*ppm)),V1=Math.min(widest,Math.round(v1+.55*ppm)),n=U1-U0,rows=V1-V0;
  if(n<.6*ppm||rows<.5*ppm)return;
  // Each line of pixels along the flight, without its own brightness: only what changes on the way.
  const fine=new Float32Array(rows*n),r=Math.max(4,Math.round(.15*ppm)),raw=new Float32Array(n);
  for(let j=0;j<rows;j++){
    for(let i=0;i<n;i++)raw[i]=x?ink[(V0+j)*w+U0+i]:ink[(U0+i)*w+V0+j];
    let sum=0,k=0;
    for(let i=0;i<Math.min(n,r);i++){sum+=raw[i];k++;}
    for(let i=0;i<n;i++){
      if(i+r<n){sum+=raw[i+r];k++;}
      if(i-r-1>=0){sum-=raw[i-r-1];k--;}
      fine[j*n+i]=(raw[Math.max(0,i-1)]+2*raw[i]+raw[Math.min(n-1,i+1)])/4-sum/k;
    }
  }
  const mean=(from:number,to:number)=>{
    const p=new Float32Array(n),a=Math.max(0,Math.round(from)),b=Math.min(rows,Math.max(a+1,Math.round(to)));
    for(let j=a;j<b;j++)for(let i=0;i<n;i++)p[i]+=fine[j*n+i]/(b-a);
    return p;
  };
  const mid=(v0+v1)/2-V0,half=(v1-v0)/4,first=mean(mid-half,mid+half),a=Math.max(0,u0-U0),b=Math.min(n,u1-U0);
  let power=0;
  for(let i=a;i<b;i++)power+=first[i]**2;
  if(power/(b-a)<3)return;
  // The same steps run from one side of the flight to the other.
  const same=Array.from({length:rows},(_,j)=>{let q=0;for(let i=a;i<b;i++)q+=fine[j*n+i]*first[i];return q/power;});
  let seed=Math.round(mid);
  for(let j=Math.max(0,Math.round(mid-half));j<Math.min(rows,mid+half);j++)if(same[j]>same[seed])seed=j;
  const reach=(d:1|-1)=>{let end=seed,miss=0;for(let j=seed;j>=0&&j<rows&&miss<4;j+=d)if(same[j]>.55){end=j;miss=0;}else miss++;return end;};
  const lo=reach(-1),hi=reach(1)+1;
  if(hi-lo<.55*ppm||hi-lo>1.85*ppm)return;
  const p=mean(lo+(hi-lo)*.1,hi-(hi-lo)*.1),near=Math.max(2,Math.round(.07*ppm)),dips:number[]=[];
  for(let i=1;i<n-1;i++){
    if(p[i]>-2)continue;
    let least=true;
    for(let k=Math.max(0,i-near);k<=Math.min(n-1,i+near);k++)if(p[k]<p[i]||p[k]===p[i]&&k<i)least=false;
    if(least)dips.push(i);
  }
  const inner=dips.filter(i=>i>=a-2&&i<=b+2);
  if(inner.length<3)return;
  const level=middle(inner.map(i=>-p[i])),lines=dips.filter(i=>-p[i]>level*.36),gaps=lines.slice(1).map((v,i)=>v-lines[i]).filter(g=>g>.17*ppm&&g<.42*ppm);
  if(gaps.length<2)return;
  const step=middle(gaps),fits=(g:number)=>g>step*.72&&g<step*1.32,centre=(a+b)/2;
  let best:number[]=[];
  for(let i=0;i<lines.length;){
    let j=i;
    while(j+1<lines.length&&fits(lines[j+1]-lines[j]))j++;
    const run=lines.slice(i,j+1),nearer=(q:readonly number[])=>q.length-Math.max(0,q[0]-centre,centre-q.at(-1)!)/step;
    if(!best.length||nearer(run)>nearer(best))best=run;
    i=j+1;
  }
  if(best.length<3)return;
  return {along:z.along,lo:V0+lo,hi:V0+hi,from:U0+best[0]+.5,to:U0+best.at(-1)!+.5,lines:best.length,depth:middle(best.map(i=>-p[i]))};
}
/** Two flights side by side whose steps lie in one line look like one. This is where the first ends and the second begins. */
export function between(ink:Uint8Array,w:number,h:number,{along,from,to}:Pick<Arm,'along'|'from'|'to'>,lo:number,hi:number):[number,number]{
  const x=along==='x',a=Math.round(from),n=Math.round(to)-a+1,wide=hi-lo,first=Math.round(lo+wide*.36),last=Math.round(hi-wide*.36),calm:number[]=[];
  for(let v=first;v<=last;v++){
    let sum=0,square=0;
    for(let i=0;i<n;i++){const X=x?a+i:v,Y=x?v:a+i,q=X<0||Y<0||X>=w||Y>=h?255:ink[Y*w+X];sum+=q;square+=q*q;}
    calm.push(square/n-(sum/n)**2);
  }
  const usual=middle(calm),middleAt=(calm.length-1)/2;
  let best=-1,most=0;
  calm.forEach((c,i)=>{const s=(1-c/(usual||1))*(1-Math.abs(i-middleAt)/calm.length*.6);if(c<usual*.45&&s>most){most=s;best=i;}});
  if(best<0)return [(lo+hi)/2,(lo+hi)/2];
  let i=best,j=best;
  while(i>0&&calm[i-1]<usual*.5)i--;
  while(j<calm.length-1&&calm[j+1]<usual*.5)j++;
  return [first+i,first+j+1];
}
/**
 * How much of the way from the middle of one flight to the middle of the other a line runs that ends there:
 * the line of travel turning round. It lies in the rows from `from` to `to`.
 */
export function crossing(ink:Uint8Array,w:number,h:number,along:'x'|'y',from:number,to:number,c1:number,c2:number,wide:number){
  const at=(u:number,v:number)=>{const X=Math.round(along==='x'?u:v),Y=Math.round(along==='x'?v:u);return X<0||Y<0||X>=w||Y>=h?255:ink[Y*w+X];};
  const line=(u:number,v:number)=>{for(let k=-1;k<=1;k++){const q=at(u+k,v);if(q<at(u+k-4,v)-14&&q<at(u+k+4,v)-14)return 1;}return 0;};
  const share=(u:number,a:number,b:number)=>{let hit=0,all=0;for(let v=a;v<=b;v++){hit+=line(u,v);all++;}return all?hit/all:0;};
  let best=0;
  for(let u=Math.min(from,to);u<=Math.max(from,to);u++)best=Math.max(best,share(u,c1+wide*.12,c2-wide*.12)-Math.max(share(u,c1-wide*.38,c1-wide*.12),share(u,c2+wide*.12,c2+wide*.38)));
  return best;
}
