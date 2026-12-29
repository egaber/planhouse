import { offsetAt,zoneAt,type ZoneSource } from './zones';

export type Light='day'|'late'|'night';
const rad=Math.PI/180,minuteMs=60000;
export interface Place {latitude:number;longitude:number;/** IANA name of its time zone. */zone:string;by?:ZoneSource}
/** `bearing`: degrees clockwise from north to the top of the sheet. */
export interface SunSettings {date:string;minute:number;bearing:number}
export const clock=(minute:number)=>`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`;

let known:{key:string;place:Place}|undefined;
/** The clocks at the house, wherever the visitor is. */
export function placeOf({latitude,longitude}:{latitude:number;longitude:number}):Place{
  const key=`${latitude},${longitude}`;
  if(known?.key!==key)known={key,place:{latitude,longitude,...zoneAt(latitude,longitude)}};
  return known.place;
}

// USNO approximate solar coordinates, days from J2000.0. Convert right ascension
// to the equation of time, wrapping across 0° before converting to minutes.
function coordinates(utc:number,longitude:number){
  const days=(utc-Date.UTC(2000,0,1,12))/86400000;
  const anomaly=(357.529+.98560028*days)*rad,mean=(280.459+.98564736*days)%360;
  const ecliptic=(mean+1.915*Math.sin(anomaly)+.020*Math.sin(2*anomaly))*rad;
  const tilt=(23.439-.00000036*days)*rad;
  const ascension=Math.atan2(Math.cos(tilt)*Math.sin(ecliptic),Math.cos(ecliptic))/rad;
  const equation=4*((mean-ascension+540)%360-180);
  return {declination:Math.asin(Math.sin(tilt)*Math.sin(ecliptic)),noon:720-4*longitude-equation};
}
function daylightTimes(day:number,{latitude,longitude,zone}:Place){
  const first=coordinates(day-longitude*240000+43200000,longitude).noon,offset=offsetAt(day+first*minuteMs,zone),lat=latitude*rad;
  // Some islands keep the date of the other side of the date line.
  const noon=first-1440*Math.floor((offset+first)/1440);
  function event(side:number){
    const at=coordinates(day+(noon+side*360)*minuteMs,longitude);
    // The apparent upper limb reaches a level horizon at about -0.833° centre elevation.
    const c=(Math.sin(-.833*rad)-Math.sin(lat)*Math.sin(at.declination))/(Math.cos(lat)*Math.cos(at.declination));
    const arc=Math.acos(Math.max(-1,Math.min(1,c)));
    return Math.max(0,Math.min(1439,Math.round(offset+at.noon+side*4*arc/rad)));
  }
  return {sunrise:event(-1),noon:Math.round(offset+noon),sunset:event(1)};
}

export function sunAt({date,minute,bearing}:SunSettings,place:Place){
  const day=Date.parse(`${date}T00:00:00Z`);
  if(!/^20\d{2}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(day)||new Date(day).toISOString().slice(0,10)!==date||
    !Number.isInteger(minute)||minute<0||minute>=1440||!Number.isFinite(bearing))return null;
  // Resolve wall time independently of the computer's zone. Prefer standard time in the
  // repeated autumn hour; the skipped spring hour does not exist.
  const local=day+minute*minuteMs,near=[offsetAt(local-86400000,place.zone),offsetAt(local+86400000,place.zone)].sort((a,b)=>a-b);
  const offset=near.find(o=>offsetAt(local-o*minuteMs,place.zone)===o);
  if(offset===undefined)return null;
  const {declination,noon}=coordinates(local-offset*minuteMs,place.longitude),lat=place.latitude*rad;
  const angle=(minute-offset-noon)*rad/4;
  const east=-Math.cos(declination)*Math.sin(angle);
  const north=Math.cos(lat)*Math.sin(declination)-Math.sin(lat)*Math.cos(declination)*Math.cos(angle);
  const up=Math.sin(lat)*Math.sin(declination)+Math.cos(lat)*Math.cos(declination)*Math.cos(angle);
  const azimuth=(Math.atan2(east,north)/rad+360)%360,elevation=Math.asin(up)/rad;
  // The top of the sheet is world -Z. This is the direction TO the sun, not the shadow.
  const a=(azimuth-bearing)*rad,horizontal=Math.hypot(east,north);
  const direction={x:horizontal*Math.sin(a),y:up,z:-horizontal*Math.cos(a)};
  const sky:Light=elevation<=0?'night':elevation<12?'late':'day';
  return {date,minute,bearing,offset,azimuth,elevation,direction,sky,...daylightTimes(day,place)};
}
export type SunPosition=NonNullable<ReturnType<typeof sunAt>>;
