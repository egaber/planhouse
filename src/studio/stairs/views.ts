import type { House,Pt } from '../../house/model';
import { clamp,dist,inside,mid,unit } from '../../house/geometry';
import type { Walk } from '../../house/nav';
import { walled,type LevelPlan } from '../../house/shell';
import { onTread,type Stair } from '../../house/stairs';
import type { Stop } from '../../house/views';

export type ViewKey='front'|'side'|'landing'|'above';
export interface StairView {key:ViewKey;name:string;stop:Stop}
const eye=1.5,names:Record<ViewKey,string>={front:'Front',side:'Side',landing:'Landing',above:'From above'};
interface Step {at:Pt;h:number;turn:boolean}
const add=(p:Pt,v:Pt,k:number):Pt=>[p[0]+v[0]*k,p[1]+v[1]*k];
const turned=(v:Pt,a:number):Pt=>[v[0]*Math.cos(a)-v[1]*Math.sin(a),v[0]*Math.sin(a)+v[1]*Math.cos(a)];
const angle=(from:Pt,to:Pt)=>Math.atan2(to[1]-from[1],to[0]-from[0]);
const between=(a:number,b:number)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));

/** Can one see from a point of the plan to another at eye level? The steps themselves are no obstacle. */
function open(walk:Walk,plan:LevelPlan,s:Stair|undefined,a:Pt,b:Pt){
  const l=dist(a,b);
  for(let t=.2;t<l-.04;t+=.09){
    const [x,y]=[a[0]+(b[0]-a[0])*t/l,a[1]+(b[1]-a[1])*t/l];
    if(s?.treads.some(q=>onTread(q,x,y)))continue;
    if(walled(plan,x,y,eye))return false;
    // Tall furniture. A rail beside the steps hides nothing.
    if(!s?.treads.some(q=>x>q.box.x-.4&&x<q.box.X+.4&&y>q.box.y-.4&&y<q.box.Y+.4)&&!walk.clearAt(x,y,plan.z+1.25))return false;
  }
  return true;
}
/** Metres to the first wall straight ahead. */
export function ahead(plan:LevelPlan,from:Pt,to:Pt,most=6){
  const v=unit(from,to);
  for(let t=.1;t<most;t+=.08)if(walled(plan,...add(from,v,t),eye))return t;
  return most;
}
/** Turn and tilt the head so that all these steps are in the picture. */
function framed(pos:Pt,steps:readonly Step[],up:number):Pick<Stop,'look'|'pitch'|'fov'>{
  const centre=steps.reduce((s,q)=>add(s,q.at,1/steps.length),[0,0] as Pt),middle=angle(pos,centre),turns=steps.map(q=>between(angle(pos,q.at),middle)),lo=Math.min(...turns),hi=Math.max(...turns);
  const tilts=steps.flatMap(q=>{const d=Math.max(.7,dist(pos,q.at));return [Math.atan2(q.h-up,d),Math.atan2(q.h+.6-up,d)];}),yaw=middle+(lo+hi)/2;
  return {look:[pos[0]+3*Math.cos(yaw),pos[1]+3*Math.sin(yaw)],pitch:clamp((Math.min(...tilts)+Math.max(...tilts))/2,-.75,.38),fov:clamp((hi-lo)*180/Math.PI+24,64,96)};
}

/** Good places to look at a flight from: before its foot, beside it, on its landing or at its head, and from the floor above. */
export function stairViews(h:House,walk:Walk,s:Stair,level:number,title:string):StairView[]{
  const low=walk.plans[level],high=walk.plans[level+1],out:StairView[]=[];
  if(!low||!high||!s.treads.length)return out;
  const steps=s.treads.map((t):Step=>({at:[t.poly.reduce((q,p)=>q+p[0],0)/t.poly.length,t.poly.reduce((q,p)=>q+p[1],0)/t.poly.length],h:t.h,turn:!!t.turn}));
  const foot=mid(...s.foot),head=mid(...s.head),start=unit(s.path[0],s.path[1]),end=unit(s.path.at(-2)!,s.path.at(-1)!),n=steps.length;
  const put=(key:ViewKey,at:number,pos:Pt,view:Pick<Stop,'look'|'pitch'|'fov'>,up?:number)=>out.push({key,name:names[key],stop:{id:`stairs:${s.id}:${key}`,name:title,level:at,pos,...view,kind:'room',...(up===undefined?{}:{h:up})}});
  const seen=(pos:Pt)=>steps.filter(q=>open(walk,low,s,pos,q.at));

  // Before the first step, in line with it if there is room.
  let front:{pos:Pt;score:number;seen:Step[]}|undefined;
  for(const a of [0,.22,-.22,.45,-.45,.7,-.7,.95,-.95])for(let d=.9;d<=3.4;d+=.25){
    const pos=add(foot,turned([-start[0],-start[1]],a),d);
    if(!walk.standing(level,...pos)||!open(walk,low,s,pos,add(foot,start,.12)))continue;
    const visible=seen(pos),score=visible.length/n*2-Math.abs(d-2.3)*.45-Math.abs(a)*.8;
    if(visible.length>1&&(!front||score>front.score))front={pos,score,seen:visible};
  }
  if(front)put('front',level,front.pos,framed(front.pos,front.seen,eye));

  // From the side that shows the most steps, across the way up.
  const centre=steps.reduce((q,p)=>add(q,p.at,1/n),[0,0] as Pt),long=Math.max(...steps.map(q=>dist(q.at,centre))),ideal=clamp(long*1.25+.6,1.8,4.2);
  let side:{pos:Pt;score:number;seen:Step[]}|undefined;
  for(let k=0;k<32;k++)for(let d=.9;d<=long+3.6;d+=.35){
    const a=k*Math.PI/16,pos:Pt=[centre[0]+d*Math.cos(a),centre[1]+d*Math.sin(a)],across=Math.abs(Math.cos(a)*start[1]-Math.sin(a)*start[0]);
    if(across<.5||!walk.standing(level,...pos)||front&&dist(front.pos,pos)<1.1)continue;
    const visible=seen(pos);
    if(visible.length<n*.35)continue;
    const near=Math.min(...visible.map(q=>dist(q.at,pos))),score=visible.length/n*2.4+across-Math.abs(d-ideal)*.35-Math.max(0,1.9-near)*1.1;
    if(!side||score>side.score)side={pos,score,seen:visible};
  }
  if(side)put('side',level,side.pos,framed(side.pos,side.seen,eye));

  // On the landing, back over the steps that lead to it and up those that go on.
  const rest=steps.filter(q=>q.turn),others=steps.filter(q=>!q.turn);
  let landing:{pos:Pt;h:number;score:number;seen:Step[];look:Pt}|undefined;
  if(rest.length&&others.length)for(const q of rest)for(const [i,j] of [[0,0],[.14,0],[-.14,0],[0,.14],[0,-.14],[.14,.14],[-.14,-.14],[.14,-.14],[-.14,.14]]){
    const pos:Pt=[q.at[0]+i*s.w,q.at[1]+j*s.w],tread=s.treads.find(t=>t.turn&&onTread(t,...pos));
    if(!tread||!walk.step({x:pos[0],y:pos[1],h:low.z+tread.h,level},...pos))continue;
    for(let k=0;k<24;k++){
      const yaw=k*Math.PI/12,look:Pt=[pos[0]+3*Math.cos(yaw),pos[1]+3*Math.sin(yaw)],visible=others.filter(o=>Math.abs(between(angle(pos,o.at),yaw))<.72&&open(walk,low,s,pos,o.at)),room=ahead(low,pos,look,3);
      const score=visible.length/others.length*2+room*.5;
      if(visible.length&&room>1&&(!landing||score>landing.score+1e-6))landing={pos,h:tread.h,score,seen:visible,look};
    }
  }
  if(landing){
    const up=landing.h+eye,view=framed(landing.pos,landing.seen,up);
    put('landing',level,landing.pos,{look:landing.look,pitch:clamp(view.pitch,-.42,.22),fov:88},landing.h);
  }else{
    // A flight without a landing: at its head, looking down.
    for(let d=.35;d<=1.5;d+=.12){
      const pos=add(head,end,d);
      if(!walk.standing(level+1,...pos))continue;
      const total=s.total+eye,down=steps.filter(q=>open(walk,high,s,pos,q.at));
      if(down.length){put('landing',level+1,pos,framed(pos,down,total));break;}
    }
  }

  // Over the rail of the well.
  let above:{pos:Pt;score:number;seen:Step[]}|undefined;
  const holes=s.holes.flat(),x=Math.min(...holes.map(p=>p[0])),X=Math.max(...holes.map(p=>p[0])),y=Math.min(...holes.map(p=>p[1])),Y=Math.max(...holes.map(p=>p[1])),last=out.find(v=>v.key==='landing')?.stop;
  for(let u=x-2.4;u<=X+2.4;u+=.3)for(let v=y-2.4;v<=Y+2.4;v+=.3){
    const pos:Pt=[u,v];
    if(!walk.standing(level+1,u,v)||last?.level===level+1&&dist(last.pos,pos)<.8)continue;
    const visible=steps.filter(q=>{
      const drop=s.total-q.h,over=drop<.05?q.at:add(pos,[q.at[0]-u,q.at[1]-v],eye/(eye+drop));
      return s.holes.some(p=>inside(p,...over))&&open(walk,high,undefined,pos,over);
    });
    if(visible.length<n*.2)continue;
    const near=Math.min(...visible.map(q=>dist(q.at,pos))),across=Math.abs(unit(pos,centre)[0]*start[1]-unit(pos,centre)[1]*start[0]),score=visible.length/n*3+across*.6-Math.abs(near-1)*.4;
    if(!above||score>above.score)above={pos,score,seen:visible};
  }
  if(above)put('above',level+1,above.pos,framed(above.pos,above.seen,s.total+eye));
  return out;
}
