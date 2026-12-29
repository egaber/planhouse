import type { Picture } from './sight';

/** Take a part of a picture at another scale, turned by a few degrees. */
export interface Warp {w:number;h:number;/** Pixels of the result per pixel of the original. */scale:number;/** Radians, anticlockwise on the sheet. */angle:number;/** The point of the original in the middle of the result. */cx:number;cy:number}
export const wholeOf=({w,h}:Pick<Picture,'w'|'h'>,scale:number,angle=0):Warp=>{
  const c=Math.abs(Math.cos(angle)),s=Math.abs(Math.sin(angle)),grow=Math.abs(angle)<.05?0:1;
  return {scale,angle,cx:w/2,cy:h/2,w:Math.max(32,Math.round((w*(grow?c:1)+h*s*grow)*scale)),h:Math.max(32,Math.round((h*(grow?c:1)+w*s*grow)*scale))};
};
/** From a place in the result to the original, and back. */
export function toSource(v:Warp,x:number,y:number):[number,number]{
  const c=Math.cos(v.angle),s=Math.sin(v.angle),dx=(x-v.w/2)/v.scale,dy=(y-v.h/2)/v.scale;
  return [v.cx+c*dx-s*dy,v.cy+s*dx+c*dy];
}
export function fromSource(v:Warp,x:number,y:number):[number,number]{
  const c=Math.cos(v.angle),s=Math.sin(v.angle),dx=x-v.cx,dy=y-v.cy;
  return [v.w/2+(c*dx+s*dy)*v.scale,v.h/2+(c*dy-s*dx)*v.scale];
}
export function warp({w,h,rgba}:Picture,v:Warp,paper:readonly [number,number,number]=[255,255,255]):Picture{
  const out=new Uint8ClampedArray(v.w*v.h*4),n=Math.max(1,Math.min(6,Math.ceil(1/v.scale-.05))),c=Math.cos(v.angle)/v.scale,s=Math.sin(v.angle)/v.scale,all=n*n;
  for(let y=0;y<v.h;y++)for(let x=0;x<v.w;x++){
    let r=0,g=0,b=0;
    for(let j=0;j<n;j++)for(let i=0;i<n;i++){
      // Several samples a pixel, so that thin lines survive when the picture shrinks.
      const u=x+(i+.5)/n-v.w/2,t=y+(j+.5)/n-v.h/2,X=v.cx+c*u-s*t-.5,Y=v.cy+s*u+c*t-.5,x0=Math.floor(X),y0=Math.floor(Y);
      if(x0<-1||y0<-1||x0>=w||y0>=h){r+=paper[0];g+=paper[1];b+=paper[2];continue;}
      const fx=X-x0,fy=Y-y0,xa=x0<0?0:x0,ya=(y0<0?0:y0)*w,xb=x0+1>=w?w-1:x0+1,yb=(y0+1>=h?h-1:y0+1)*w;
      const p=(ya+xa)*4,q=(ya+xb)*4,k=(yb+xa)*4,l=(yb+xb)*4,wp=(1-fx)*(1-fy),wq=fx*(1-fy),wk=(1-fx)*fy,wl=fx*fy;
      r+=rgba[p]*wp+rgba[q]*wq+rgba[k]*wk+rgba[l]*wl;g+=rgba[p+1]*wp+rgba[q+1]*wq+rgba[k+1]*wk+rgba[l+1]*wl;b+=rgba[p+2]*wp+rgba[q+2]*wq+rgba[k+2]*wk+rgba[l+2]*wl;
    }
    const o=(y*v.w+x)*4;
    out[o]=r/all;out[o+1]=g/all;out[o+2]=b/all;out[o+3]=255;
  }
  return {w:v.w,h:v.h,rgba:out};
}

/** Brightness from 0 to 255. Clear parts of a picture count as white paper. */
export function greyOf({w,h,rgba}:Picture):Uint8Array{
  const out=new Uint8Array(w*h);
  for(let i=0,j=0;i<out.length;i++,j+=4){const a=rgba[j+3]/255;out[i]=(rgba[j]*.299+rgba[j+1]*.587+rgba[j+2]*.114)*a+255*(1-a);}
  return out;
}
/** Light lines on a dark ground become dark lines on white paper, and the clear parts of a picture turn white. */
export function onPaper(p:Picture):Picture{
  const {w,h,rgba}=p,grey=greyOf(p),count=new Uint32Array(256),rim=new Uint32Array(256);
  let clear=false;
  for(let y=0;y<h;y++)for(let x=0;x<w;x++){
    const i=y*w+x;
    count[grey[i]]++;
    if(x<w*.03||y<h*.03||x>w*.97||y>h*.97)rim[grey[i]]++;
    if(rgba[i*4+3]<250)clear=true;
  }
  const dark=median(rim)<96&&median(count)<120;
  if(!dark&&!clear)return p;
  const out=new Uint8ClampedArray(rgba.length);
  for(let i=0;i<out.length;i+=4){
    const a=rgba[i+3]/255;
    for(let k=0;k<3;k++){const v=rgba[i+k]*a+255*(1-a);out[i+k]=dark?255-v:v;}
    out[i+3]=255;
  }
  return {w,h,rgba:out};
}
function median(count:Uint32Array){
  const all=count.reduce((s,v)=>s+v,0);
  let sum=0;
  for(let i=0;i<count.length;i++)if((sum+=count[i])*2>=all)return i;
  return 255;
}
/** A photograph of a print is darker towards its corners. Divide by the brightness of the paper around every place. */
export function evenLight(p:Picture):Picture{
  const {w,h}=p,grey=greyOf(p),cell=Math.max(24,Math.round(Math.max(w,h)/40)),W=Math.ceil(w/cell),H=Math.ceil(h/cell),paper=new Float32Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    const seen=new Uint32Array(256);let n=0;
    for(let y=j*cell;y<Math.min(h,(j+1)*cell);y+=2)for(let x=i*cell;x<Math.min(w,(i+1)*cell);x+=2){seen[grey[y*w+x]]++;n++;}
    let sum=0,v=255;
    while(v>0&&(sum+=seen[v])<n*.25)v--;
    paper[j*W+i]=v;
  }
  // Dark furniture and walls are not shadows: a cell takes the light of its brighter neighbours.
  const lit=new Float32Array(W*H);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++){
    let best=0;
    for(let b=-1;b<=1;b++)for(let a=-1;a<=1;a++)best=Math.max(best,paper[Math.max(0,Math.min(H-1,j+b))*W+Math.max(0,Math.min(W-1,i+a))]);
    lit[j*W+i]=best;
  }
  let lo=255,hi=0;
  for(const v of lit){lo=Math.min(lo,v);hi=Math.max(hi,v);}
  if(hi-lo<26||lo<40)return p;
  const out=new Uint8ClampedArray(p.rgba.length);
  for(let y=0;y<h;y++){
    const v=Math.max(0,Math.min(H-1,y/cell-.5)),j=Math.min(H-2<0?0:H-2,Math.floor(v)),f=H>1?v-j:0;
    for(let x=0;x<w;x++){
      const u=Math.max(0,Math.min(W-1,x/cell-.5)),i=Math.min(W-2<0?0:W-2,Math.floor(u)),e=W>1?u-i:0,q=j*W+i,r=H>1?W:0,s=W>1?1:0;
      const light=(lit[q]*(1-e)+lit[q+s]*e)*(1-f)+(lit[q+r]*(1-e)+lit[q+r+s]*e)*f,k=248/Math.max(40,light),o=(y*w+x)*4;
      out[o]=p.rgba[o]*k;out[o+1]=p.rgba[o+1]*k;out[o+2]=p.rgba[o+2]*k;out[o+3]=255;
    }
  }
  return {w,h,rgba:out};
}

/**
 * How far the walls lean from the edges of the picture, in radians between -45° and 45°. `walls` is
 * the map of the network: hatching and furniture run in all directions, walls do not.
 */
export function leanOf({w,h}:Pick<Picture,'w'|'h'>,walls:Uint8Array):number{
  const bins=360,score=new Float64Array(bins),xs:number[]=[],ys:number[]=[];
  for(let y=1;y<h-1;y+=2)for(let x=1;x<w-1;x+=2){
    const i=y*w+x;
    if(walls[i]>127){
      // Places on a grid would favour the angle of the grid itself.
      const r=Math.imul(i,2654435761)>>>0;
      xs.push(x-w/2+(r&1023)/512-1);ys.push(y-h/2+(r>>>12&1023)/512-1);
    }
    const gx=walls[i+1]-walls[i-1]+(walls[i+1-w]-walls[i-1-w]+walls[i+1+w]-walls[i-1+w])/2,gy=walls[i+w]-walls[i-w]+(walls[i+w-1]-walls[i-w-1]+walls[i+w+1]-walls[i-w+1])/2,m=gx*gx+gy*gy;
    if(m<6400)continue;
    // The direction of the edge, four times over so that all right angles are the same.
    const a=((Math.atan2(gy,gx)/(Math.PI/2))%1+1)%1;
    score[Math.min(bins-1,Math.floor(a*bins))]+=Math.sqrt(m);
  }
  if(xs.length<60)return 0;
  let peak=0,high=-1;
  for(let i=0;i<bins;i++){
    let s=0;
    for(let k=-4;k<=4;k++)s+=score[(i+k+bins)%bins]*(5-Math.abs(k));
    if(s>high){high=s;peak=i;}
  }
  const rough=((peak+.5)/bins>.5?(peak+.5)/bins-1:(peak+.5)/bins)*Math.PI/2,span=Math.ceil(Math.hypot(w,h)),rows=new Uint32Array(span),cols=new Uint32Array(span);
  // At the right angle the walls fall into few narrow columns and rows.
  const order=(a:number)=>{
    rows.fill(0);cols.fill(0);
    const c=Math.cos(a),s=Math.sin(a);
    for(let i=0;i<xs.length;i++){cols[Math.floor(xs[i]*c+ys[i]*s+span/2)]++;rows[Math.floor(ys[i]*c-xs[i]*s+span/2)]++;}
    let sum=0;
    for(let i=0;i<span;i++)sum+=cols[i]**2+rows[i]**2;
    return sum;
  };
  let best=0,most=order(0)*1.003;
  for(const middle of [0,rough])for(let k=-16;k<=16;k++){const a=middle+k*.0018,v=order(a);if(v>most){most=v;best=a;}}
  for(const step of [.0006,.0002])for(const k of [-2,-1,1,2]){const v=order(best+k*step);if(v>most){most=v;best+=k*step;}}
  return best;
}
