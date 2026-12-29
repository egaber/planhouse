import type { House,Pt } from '../../house/model';
import { sunAt,type Place,type SunPosition,type SunSettings } from '../../kit/solar';
import { offsetAt } from '../../kit/zones';

/** The first days of the seasons, which are the other way round south of the equator. */
export function seasonsAt(latitude:number):readonly (readonly [name:string,day:string])[]{
  const [march,june,september,december]=['03-20','06-21','09-22','12-21'];
  return latitude<0?[['Spring',september],['Summer',december],['Autumn',march],['Winter',june]]:[['Spring',march],['Summer',june],['Autumn',september],['Winter',december]];
}
/** The sun after a change. In the night when the clocks go forward, the slider leaps over the hour that does not exist. */
export function sunAfter(now:SunSettings,change:Partial<SunSettings>,place:Place,sliding=false):SunPosition|null{
  const next={...now,...change},sun=sunAt(next,place);
  if(sun||!sliding||change.minute===undefined)return sun;
  const step=change.minute<now.minute?-1:1;
  for(let minute=change.minute+step;minute>=0&&minute<1440;minute+=step){
    const other=sunAt({...next,minute},place);
    if(other)return other;
  }
  return null;
}
/** Directions of the sun from sunrise to sunset, in degrees from north. */
export function pathOf(date:string,place:Place):number[]{
  const noon=sunAt({date,minute:720,bearing:0},place);
  if(!noon||noon.sunset<=noon.sunrise)return [];
  const steps=Math.max(8,Math.round((noon.sunset-noon.sunrise)/12)),path:number[]=[];
  for(let i=0;i<=steps;i++){
    const sun=sunAt({date,minute:Math.round(noon.sunrise+(noon.sunset-noon.sunrise)*i/steps),bearing:0},place);
    if(sun)path.push(sun.azimuth);
  }
  return path;
}
/** Where a film of the day begins and ends: in daylight, from here on if the day is not over yet. */
export function filmOf({minute,sunrise,sunset}:Pick<SunPosition,'minute'|'sunrise'|'sunset'>):[number,number]{
  const first=Math.min(1439,sunrise+4),end=Math.max(first,sunset-4);
  return [minute<first||minute>end-15?first:minute,end];
}
/** The shadow that an outline of a height throws on the ground, as areas that overlap. Heights and lengths in metres. */
export function shadowOf(outline:readonly Pt[],height:number,{elevation,azimuth,bearing}:Pick<SunPosition,'elevation'|'azimuth'|'bearing'>,longest=200):Pt[][]{
  if(elevation<=0||outline.length<3)return [];
  const l=Math.min(longest,height/Math.tan(elevation*Math.PI/180)),a=(azimuth-bearing+180)*Math.PI/180,by:Pt=[l*Math.sin(a),l*Math.cos(a)],to=([x,y]:Pt):Pt=>[x+by[0],y+by[1]];
  return [outline.map(to),...outline.map((p,i)=>{
    const q=outline[(i+1)%outline.length],quad=[p,q,to(q),to(p)];
    // All of them the same way round, or they would cancel each other out.
    return (q[0]-p[0])*by[1]-(q[1]-p[1])*by[0]>0?quad:quad.reverse();
  }),[...outline]];
}

// ---- Words ---------------------------------------------------------------------------------

export const utcName=(offset:number)=>{const h=Math.floor(Math.abs(offset)/60),m=Math.abs(offset)%60;return `UTC${offset<0?'\u2212':'+'}${h}${m?`:${String(m).padStart(2,'0')}`:''}`;};
/** The clocks at a place on a day, such as “Israel Time”. */
export function clocksAt({zone,by}:Place,date:string):{name:string;summer:boolean}{
  const noon=Date.parse(`${date}T12:00:00Z`),year=Number(date.slice(0,4)),usual=Math.min(offsetAt(Date.UTC(year,0,3),zone),offsetAt(Date.UTC(year,6,3),zone));
  const name=by==='longitude'?'Time by the sun':new Intl.DateTimeFormat('en',{timeZone:zone,timeZoneName:'longGeneric'}).formatToParts(noon).find(p=>p.type==='timeZoneName')?.value??zone;
  return {name,summer:offsetAt(noon,zone)>usual};
}
/** Does the clock at the house differ from that of this device on a day? */
export const elsewhere=({zone}:Place,date:string,device=Intl.DateTimeFormat().resolvedOptions().timeZone)=>{const noon=Date.parse(`${date}T12:00:00Z`);return offsetAt(noon,zone)!==offsetAt(noon,device);};
export const positionOf=({latitude,longitude}:Pick<House['site'],'latitude'|'longitude'>)=>`${Math.abs(latitude).toFixed(2)}° ${latitude<0?'S':'N'}, ${Math.abs(longitude).toFixed(2)}° ${longitude<0?'W':'E'}`;
const days=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'long',timeZone:'UTC'});
export const dayName=(date:string)=>days.format(Date.parse(`${date}T12:00:00Z`));
