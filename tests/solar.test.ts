import assert from 'node:assert/strict';
import test from 'node:test';
import { defaultSite,type Pt } from '../src/house/model';
import { areaOf,inside } from '../src/house/geometry';
import { clock,placeOf,sunAt,type Place } from '../src/kit/solar';
import { offsetAt,zoneAt } from '../src/kit/zones';
import { clocksAt,dayName,elsewhere,filmOf,pathOf,positionOf,seasonsAt,shadowOf,sunAfter,utcName } from '../src/studio/solar/day';
import { dice,span } from './entryHouses';

const near=(a:number,b:number,eps:number,what='')=>assert.ok(Math.abs(a-b)<=eps,`${what} ${a} is not ${b}`);
const minutes=(t:string)=>Number(t.slice(0,2))*60+Number(t.slice(3));
const at=(latitude:number,longitude:number,zone:string):Place=>({latitude,longitude,zone});
const telAviv=at(32.08,34.78,'Asia/Jerusalem');

test('sunrise and sunset agree with published tables',()=>{
  for(const [place,date,rise,set] of [
    [telAviv,'2026-06-21','05:35','19:50'],[telAviv,'2026-12-21','06:37','16:40'],[at(51.51,-.13,'Europe/London'),'2026-06-21','04:43','21:21'],
    [at(40.71,-74.01,'America/New_York'),'2026-12-21','07:17','16:32'],[at(-33.87,151.21,'Australia/Sydney'),'2026-12-21','05:41','20:05'],[at(35.68,139.69,'Asia/Tokyo'),'2026-03-20','05:45','17:53'],
  ] as const){
    const sun=sunAt({date,minute:720,bearing:0},place)!;
    near(sun.sunrise,minutes(rise),3,`${place.zone} sunrise ${clock(sun.sunrise)}`);near(sun.sunset,minutes(set),3,`${place.zone} sunset ${clock(sun.sunset)}`);
    near(sunAt({date,minute:sun.sunrise,bearing:0},place)!.elevation,-.833,.4);near(sunAt({date,minute:sun.sunset,bearing:0},place)!.elevation,-.833,.4);
    const noon=sunAt({date,minute:sun.noon,bearing:0},place)!;
    near(noon.azimuth,place.latitude<0?noon.azimuth>180?360:0:180,1.5,'noon');
  }
  near(sunAt({date:'2026-06-21',minute:minutes('12:43'),bearing:0},telAviv)!.elevation,81.4,.3);
  near(sunAt({date:'2026-12-21',minute:minutes('11:39'),bearing:0},telAviv)!.elevation,34.5,.3);
});
test('the hour that Israel skips in March does not exist, and the slider leaps over it',()=>{
  const day=(minute:number)=>sunAt({date:'2026-03-27',minute,bearing:0},telAviv);
  assert.equal(day(119)!.offset,120);assert.equal(day(120),null);assert.equal(day(179),null);assert.equal(day(180)!.offset,180);
  const now={date:'2026-03-27',minute:110,bearing:0};
  assert.equal(sunAfter(now,{minute:130},telAviv),null);
  assert.equal(sunAfter(now,{minute:130},telAviv,true)!.minute,180);
  assert.equal(sunAfter({...now,minute:200},{minute:170},telAviv,true)!.minute,119);
  // In October the hour comes twice; either way it can be chosen.
  assert.equal(sunAt({date:'2026-10-25',minute:90,bearing:0},telAviv)!.offset,120);
  assert.equal(sunAt({date:'2026-02-30',minute:600,bearing:0},telAviv),null);
});
test('the direction to the sun follows the compass and the way the plan lies',()=>{
  for(let k=0;k<200;k++){
    const r=dice(k+3),place=at(span(r,-60,60),span(r,-180,180),'Etc/UTC'),bearing=span(r,0,359,1),date=`20${10+Math.floor(r()*80)}-0${1+Math.floor(r()*9)}-1${Math.floor(r()*9)}`,minute=Math.floor(r()*1440);
    const sun=sunAt({date,minute,bearing},place)!,{x,y,z}=sun.direction;
    near(Math.hypot(x,y,z),1,1e-9);near(Math.asin(y)*180/Math.PI,sun.elevation,1e-6);
    near((Math.atan2(x,-z)*180/Math.PI+bearing-sun.azimuth+1080+180)%360,180,1e-6,'on the sheet');
    assert.ok(sun.sky===(sun.elevation<=0?'night':sun.elevation<12?'late':'day'));
  }
});
test('a place has the clock of the cities around it, whatever this device says',()=>{
  assert.equal(placeOf(defaultSite).zone,zoneAt(defaultSite.latitude,defaultSite.longitude).zone);
  for(const [latitude,longitude,zone] of [
    [32.18,34.87,'Asia/Jerusalem'],[29.56,34.95,'Asia/Jerusalem'],[33.27,35.77,'Asia/Jerusalem'],[31.95,35.93,'Asia/Amman'],[33.89,35.5,'Asia/Beirut'],[40.71,-74.01,'America/New_York'],[34.05,-118.24,'America/Los_Angeles'],[33.45,-112.07,'America/Phoenix'],
    [51.51,-.13,'Europe/London'],[48.86,2.35,'Europe/Paris'],[37.39,-5.98,'Europe/Madrid'],[-33.87,151.21,'Australia/Sydney'],[-28.02,153.4,'Australia/Brisbane'],[28.61,77.21,'Asia/Kolkata'],[35.68,139.65,'Asia/Tokyo'],[-23.55,-46.63,'America/Sao_Paulo'],
  ] as const)assert.deepEqual(zoneAt(latitude,longitude,'Pacific/Honolulu'),{zone,by:'city'},`${latitude},${longitude}`);
  // On this side of the date line and on the other, the same island.
  assert.equal(zoneAt(-17,-179.9,'Asia/Tokyo').zone,'Pacific/Fiji');
});
test('near a border this device decides, and far from any city it helps',()=>{
  // Between Strasbourg and Karlsruhe both sides have the same clock; the device names it.
  assert.equal(zoneAt(48.6,7.8,'Europe/Berlin').zone,'Europe/Berlin');
  // Half way between Lisbon and Badajoz the clocks differ.
  assert.equal(zoneAt(38.8,-7.9,'Europe/Lisbon').zone,'Europe/Lisbon');
  assert.equal(zoneAt(38.8,-7.9,'Europe/Madrid').zone,'Europe/Madrid');
  assert.deepEqual(zoneAt(-7.9,-14.4,'Atlantic/St_Helena'),{zone:'Atlantic/St_Helena',by:'device'});
  assert.deepEqual(zoneAt(-7.9,-14.4,'Asia/Jerusalem'),{zone:'Etc/GMT+1',by:'longitude'});
  assert.equal(offsetAt(Date.UTC(2026,5,1),'Etc/GMT+1'),-60);
});
test('every zone in the list exists, and noon comes at a sensible hour everywhere',()=>{
  const r=dice(77);
  for(let k=0;k<500;k++){
    const latitude=span(r,-55,66,.1),longitude=span(r,-180,180,.1),place={latitude,longitude,...zoneAt(latitude,longitude,'Asia/Jerusalem')},sun=sunAt({date:'2026-01-15',minute:720,bearing:0},place)!;
    assert.ok(sun.noon>9.4*60&&sun.noon<16*60,`${latitude},${longitude}: ${place.zone} noon at ${clock(sun.noon)}`);
  }
});
test('the seasons are turned round in the south',()=>{
  assert.deepEqual(seasonsAt(32)[1],['Summer','06-21']);assert.deepEqual(seasonsAt(-33)[1],['Summer','12-21']);
  for(const latitude of [48,-48]){
    const long=(day:string)=>{const s=sunAt({date:`2026-${day}`,minute:720,bearing:0},at(latitude,0,'Etc/UTC'))!;return s.sunset-s.sunrise;},[,summer,,winter]=seasonsAt(latitude);
    assert.ok(long(summer[1])>long(winter[1])+400);
  }
});
test('the path of the sun leads from east to west, over the south in the north and the other way round',()=>{
  const path=pathOf('2026-03-20',telAviv),south=pathOf('2026-03-20',at(-33.87,151.21,'Australia/Sydney'));
  near(path[0],89,2);near(path.at(-1)!,271,2);assert.ok(path.every((a,i)=>!i||a>path[i-1])&&path.some(a=>Math.abs(a-180)<8));
  near(south[0],89,2);near(south.at(-1)!,271,2);assert.ok(south.some(a=>a<8||a>352));
  assert.deepEqual(filmOf({minute:600,sunrise:330,sunset:1190}),[600,1186]);assert.deepEqual(filmOf({minute:100,sunrise:330,sunset:1190}),[334,1186]);assert.deepEqual(filmOf({minute:1186,sunrise:330,sunset:1190}),[334,1186]);
});
test('a shadow lies away from the sun and is as long as the sun is low',()=>{
  const box:Pt[]=[[0,0],[10,0],[10,6],[0,6]],covered=(areas:Pt[][],x:number,y:number)=>areas.some(p=>inside(p,x,y));
  // In the south at 45 degrees, on a plan with north at the top.
  const south=shadowOf(box,5,{elevation:45,azimuth:180,bearing:0});
  assert.ok(covered(south,5,10.9)&&!covered(south,5,11.1)&&!covered(south,5,-.1)&&covered(south,5,3));
  // With east at the top, the shadow of a sun in the south falls to the left.
  const turned=shadowOf(box,5,{elevation:45,azimuth:180,bearing:90});
  assert.ok(covered(turned,-4.9,3)&&!covered(turned,-5.1,3)&&!covered(turned,10.1,3));
  assert.deepEqual(shadowOf(box,5,{elevation:-1,azimuth:180,bearing:0}),[]);
  // Every part runs the same way round, so that the areas can be painted as one.
  const signed=(p:Pt[])=>p.reduce((s,[x,y],i)=>{const [u,v]=p[(i+1)%p.length];return s+x*v-u*y;},0);
  for(let k=0;k<50;k++){const r=dice(k+9);assert.ok(shadowOf(box,5,{elevation:span(r,2,80),azimuth:span(r,0,360),bearing:0}).every(p=>signed(p)>-1e-9));}
  near(areaOf(south[0]),60,1e-9);
});
test('clocks, offsets and places are named in plain words',()=>{
  assert.equal(utcName(180),'UTC+3');assert.equal(utcName(-240),'UTC\u22124');assert.equal(utcName(330),'UTC+5:30');assert.equal(utcName(0),'UTC+0');
  assert.deepEqual(clocksAt(telAviv,'2026-07-01'),{name:'Israel Time',summer:true});assert.equal(clocksAt(telAviv,'2026-01-01').summer,false);
  assert.equal(clocksAt(at(-33.9,151.2,'Australia/Sydney'),'2026-01-01').summer,true);assert.equal(clocksAt(at(33.45,-112.07,'America/Phoenix'),'2026-07-01').summer,false);
  assert.equal(clocksAt({...at(0,-14,'Etc/GMT+1'),by:'longitude'},'2026-07-01').name,'Time by the sun');
  assert.equal(elsewhere(telAviv,'2026-07-01','Europe/Berlin'),true);assert.equal(elsewhere(telAviv,'2026-07-01','Asia/Jerusalem'),false);
  assert.equal(positionOf({latitude:-33.8688,longitude:151.2093}),'33.87° S, 151.21° E');assert.equal(dayName('2026-06-21'),'21 June');
});
