/** Cities whose clocks stand for those around them: the zone, then the latitude and longitude of each. */
const table=`
Asia/Jerusalem 32.1 34.8 31.8 35.2 32.8 35 31.3 34.8 29.6 34.9 32.8 35.5 33 35.8 33.2 35.6 33 35.1 30.6 34.8 31 35.3
Asia/Amman 32 35.9 32.6 35.9 31.7 35.6 31.2 35.7 30.2 35.7
Asia/Beirut 33.9 35.5 33.3 35.2 34.4 35.8
Asia/Damascus 33.5 36.3 32.6 36.1 36.2 37.1 35.5 35.8
Africa/Cairo 30 31.2 31.2 29.9 31.1 33.8 27.9 34.3 29 34.6 25.7 32.6 24.1 32.9
Asia/Nicosia 35.2 33.4 34.7 33
Europe/Istanbul 41 29 39.9 32.9 38.4 27.1 36.9 30.7 37 35.3 41 39.7 38.5 43.4 37.9 40.2
Europe/Athens 38 23.7 40.6 22.9 35.3 25.1 39.6 19.9 36.4 28.2
Europe/Sofia 42.7 23.3 43.2 27.9
Europe/Bucharest 44.4 26.1 46.8 23.6 47.2 27.6 45.8 21.2
Europe/Chisinau 47 28.9
Europe/Kiev 50.5 30.5 49.8 24 46.5 30.7 50 36.2
Europe/Belgrade 44.8 20.5 42 21.4 45.8 16 46.1 14.5 43.9 18.4 43.5 16.4 41.3 19.8
Europe/Budapest 47.5 19 47.5 21.6
Europe/Vienna 48.2 16.4 47.3 11.4 47.1 15.4
Europe/Prague 50.1 14.4 49.2 16.6 48.7 21.3
Europe/Warsaw 52.2 21 50.1 19.9 54.4 18.6 53.1 23.2 51.2 22.6 53.4 14.6
Europe/Berlin 52.5 13.4 48.1 11.6 53.6 10 50.1 8.7 50.9 7 51.3 12.4
Europe/Zurich 47.4 8.5 46.2 6.1
Europe/Rome 41.9 12.5 45.5 9.2 40.9 14.3 38.1 13.4 41.1 16.9 39.2 9.1 45.4 12.3 35.9 14.5
Europe/Paris 48.9 2.4 43.3 5.4 45.8 4.8 44.8 -.6 48.1 -1.7 43.6 1.4 48.6 7.8 42 9
Europe/Brussels 50.8 4.4
Europe/Amsterdam 52.4 4.9
Europe/Madrid 40.4 -3.7 37.4 -6 42.2 -8.7 41.4 2.2 39.6 2.7 36.7 -4.4 43.4 -5.8 38.9 -7
Atlantic/Canary 28.1 -15.4
Europe/Lisbon 38.7 -9.1 41.1 -8.6 37 -7.9
Atlantic/Madeira 32.7 -16.9
Atlantic/Azores 37.7 -25.7
Europe/London 51.5 -.1 55.9 -3.2 54.6 -5.9 50.4 -4.1 53.5 -2.2
Europe/Dublin 53.3 -6.3 51.9 -8.5 53.3 -9
Atlantic/Reykjavik 64.1 -21.9 65.7 -18.1
Europe/Copenhagen 55.7 12.6 56.2 10.2
Europe/Oslo 59.9 10.8 60.4 5.3 69.6 19 63.4 10.4
Europe/Stockholm 59.3 18.1 57.7 12 55.6 13 63.8 20.3 65.6 22.2
Europe/Helsinki 60.2 24.9 65 25.5 61.5 23.8
Europe/Tallinn 59.4 24.8
Europe/Riga 57 24.1
Europe/Vilnius 54.7 25.3 55.7 21.1
Europe/Kaliningrad 54.7 20.5
Europe/Minsk 53.9 27.6 52.4 31
Europe/Moscow 55.8 37.6 59.9 30.3 47.2 39.7 43.6 39.7 56.3 44
Europe/Samara 53.2 50.2
Asia/Yekaterinburg 56.8 60.6
Asia/Omsk 55 73.4
Asia/Novosibirsk 55 82.9
Asia/Krasnoyarsk 56 92.9
Asia/Irkutsk 52.3 104.3
Asia/Yakutsk 62 129.7
Asia/Vladivostok 43.1 131.9 48.5 135.1
Asia/Tbilisi 41.7 44.8
Asia/Yerevan 40.2 44.5
Asia/Baku 40.4 49.9
Asia/Baghdad 33.3 44.4 36.2 44 30.5 47.8
Asia/Tehran 35.7 51.4 36.3 59.6 29.6 52.5 38.1 46.3
Asia/Riyadh 24.7 46.7 21.5 39.2 26.4 50.1 28.4 36.6 29.4 48 25.3 51.5 15.4 44.2
Asia/Dubai 25.2 55.3 24.5 54.4 23.6 58.4
Asia/Ashgabat 38 58.4
Asia/Tashkent 41.3 69.2 39.7 67 38.6 68.8
Asia/Almaty 43.2 76.9 51.2 71.4
Asia/Bishkek 42.9 74.6
Asia/Kabul 34.5 69.2 34.3 62.2
Asia/Karachi 24.9 67 31.5 74.3 33.7 73.1
Asia/Kolkata 28.6 77.2 19.1 72.9 22.6 88.4 13 77.6 13.1 80.3 17.4 78.5 23 72.6 31.6 74.9 26.1 91.7 8.5 76.9
Asia/Colombo 6.9 79.9
Indian/Maldives 4.2 73.5
Asia/Kathmandu 27.7 85.3
Asia/Dhaka 23.8 90.4 22.3 91.8
Asia/Yangon 16.8 96.2 22 96.1
Asia/Bangkok 13.8 100.5 18.8 99 7.9 98.4 18 102.6 11.6 104.9
Asia/Ho_Chi_Minh 10.8 106.7 21 105.8 16.1 108.2
Asia/Kuala_Lumpur 3.1 101.7 5.4 100.3 1.5 110.3 6 116.1
Asia/Singapore 1.4 103.8
Asia/Jakarta -6.2 106.8 -7.3 112.7 3.6 98.7
Asia/Makassar -8.7 115.2 -5.1 119.4
Asia/Jayapura -2.5 140.7
Asia/Manila 14.6 121 10.3 123.9 7.1 125.6
Asia/Shanghai 31.2 121.5 39.9 116.4 30.6 104.1 23.1 113.3 45.8 126.6 43.8 87.6 29.7 91.1 34.3 108.9
Asia/Hong_Kong 22.3 114.2
Asia/Taipei 25 121.5 22.6 120.3
Asia/Seoul 37.6 127 35.2 129.1 39 125.8
Asia/Tokyo 35.7 139.7 34.7 135.5 43.1 141.4 33.6 130.4 26.2 127.7
Asia/Ulaanbaatar 47.9 106.9
Australia/Perth -32 115.9 -20.3 118.6
Australia/Darwin -12.5 130.8 -23.7 133.9
Australia/Adelaide -34.9 138.6
Australia/Brisbane -27.5 153 -16.9 145.8 -23.4 150.5
Australia/Sydney -33.9 151.2 -37.8 145 -35.3 149.1 -28.8 153.4
Australia/Hobart -42.9 147.3
Pacific/Auckland -36.8 174.8 -41.3 174.8 -43.5 172.6
Pacific/Port_Moresby -9.4 147.2
Pacific/Guam 13.5 144.8
Pacific/Noumea -22.3 166.4
Pacific/Fiji -18.1 178.4
Pacific/Honolulu 21.3 -157.9
Pacific/Tahiti -17.5 -149.6
America/Anchorage 61.2 -149.9 64.8 -147.7 58.3 -134.4
America/Vancouver 49.3 -123.1 48.4 -123.4 49.9 -119.5
America/Los_Angeles 34.1 -118.2 37.8 -122.4 32.7 -117.2 36.2 -115.1 45.5 -122.7 47.6 -122.3 39.5 -119.8 47.7 -117.4
America/Phoenix 33.4 -112.1 32.2 -110.9 35.2 -111.7 29.1 -111
America/Denver 39.7 -105 40.8 -111.9 35.1 -106.7 43.6 -116.2 45.8 -108.5 31.8 -106.5
America/Edmonton 51 -114.1 53.5 -113.5
America/Regina 50.4 -104.6 52.1 -106.7
America/Winnipeg 49.9 -97.1
America/Chicago 41.9 -87.6 44.9 -93.3 38.6 -90.2 29.8 -95.4 32.8 -96.8 30 -90.1 36.2 -86.8 39.1 -94.6 35.5 -97.5 41.3 -96 46.9 -96.8 33.5 -86.8 30.4 -87.2 29.4 -98.5
America/New_York 40.7 -74 42.4 -71.1 38.9 -77 33.7 -84.4 25.8 -80.2 40.4 -80 35.2 -80.8 42.3 -83 39.1 -84.5 28.5 -81.4 39.8 -86.2 44.5 -73.2
America/Toronto 43.7 -79.4 45.4 -75.7 45.5 -73.6 46.8 -71.2 46.5 -81 48.4 -89.2
America/Halifax 44.6 -63.6 46.1 -64.8
America/St_Johns 47.6 -52.7
America/Tijuana 32.5 -117
America/Mazatlan 23.2 -106.4 22.9 -109.9
America/Mexico_City 19.4 -99.1 25.7 -100.3 20.7 -103.3 21 -89.6 16.9 -99.9
America/Cancun 21.2 -86.8 20.6 -87.1
America/Guatemala 14.6 -90.5 13.7 -89.2 14.1 -87.2 12.1 -86.3 9.9 -84.1
America/Panama 9 -79.5
America/Havana 23.1 -82.4
America/Nassau 25.1 -77.3
America/Jamaica 18 -76.8
America/Port-au-Prince 18.6 -72.3
America/Santo_Domingo 18.5 -69.9 18.5 -66.1 13.1 -59.6
Atlantic/Bermuda 32.3 -64.8
America/Caracas 10.5 -66.9
America/Guyana 6.8 -58.2
America/Bogota 4.7 -74.1 3.4 -76.5 10.4 -75.5 6.2 -75.6
America/Guayaquil -2.2 -79.9 -.2 -78.5
America/Lima -12 -77 -13.5 -72
America/La_Paz -16.5 -68.1 -17.8 -63.2
America/Manaus -3.1 -60
America/Santiago -33.4 -70.7 -36.8 -73 -23.7 -70.4
America/Asuncion -25.3 -57.6
America/Montevideo -34.9 -56.2
America/Argentina/Buenos_Aires -34.6 -58.4 -31.4 -64.2 -32.9 -68.8 -32.9 -60.7 -41.1 -71.3 -54.8 -68.3
America/Sao_Paulo -23.6 -46.6 -22.9 -43.2 -15.8 -47.9 -30 -51.2 -19.9 -43.9 -25.4 -49.3 -13 -38.5 -3.7 -38.5 -8.1 -34.9 -1.5 -48.5
Atlantic/Cape_Verde 14.9 -23.5
Africa/Casablanca 33.6 -7.6 31.6 -8 34 -5
Africa/Algiers 36.8 3.1 35.7 -.6 36.4 6.6
Africa/Tunis 36.8 10.2 34.7 10.8
Africa/Tripoli 32.9 13.2 32.1 20.1
Africa/Abidjan 5.3 -4 12.6 -8 14.7 -17.4 5.6 -.2
Africa/Lagos 6.5 3.4 9.1 7.4 12 8.5 4.1 9.7 .4 9.5 12.1 15 -4.3 15.3 -8.8 13.2
Africa/Khartoum 15.6 32.5
Africa/Nairobi -1.3 36.8 -6.8 39.3 .3 32.6 2 45.3 9 38.7 -18.9 47.5
Africa/Maputo -26 32.6 -17.8 31 -15.4 28.3 -14 33.8 -24.7 25.9 -11.7 27.5 -1.9 30.1
Africa/Windhoek -22.6 17.1
Africa/Johannesburg -26.2 28 -33.9 18.4 -29.9 31 -33.9 25.6
Indian/Mauritius -20.2 57.5 -21 55.5`;
const cities=table.trim().split('\n').flatMap(line=>{
  const [zone,...at]=line.split(' ');
  return Array.from({length:at.length/2},(_,i)=>({zone,latitude:Number(at[2*i]),longitude:Number(at[2*i+1])}));
});
const minute=60000,hour=60,clocks=new Map<string,Intl.DateTimeFormat>();
/** Minutes that the clocks of a zone are ahead of UTC at a moment. */
export function offsetAt(utc:number,zone:string){
  let f=clocks.get(zone);
  if(!f)clocks.set(zone,f=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}));
  const p=Object.fromEntries(f.formatToParts(utc).map(({type,value})=>[type,Number(value)]));
  return Math.round((Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute)-Math.floor(utc/minute)*minute)/minute);
}
/** Do two zones show the same time all through this year? */
function agree(a:string,b:string){
  const year=new Date().getUTCFullYear();
  return a===b||Array.from({length:24},(_,i)=>Date.UTC(year,i>>1,i%2?27:3,12)).every(at=>offsetAt(at,a)===offsetAt(at,b));
}
/** How a zone was found: from a city nearby, from this device, or from the longitude alone. */
export type ZoneSource='city'|'device'|'longitude';
/**
 * The clocks at a place. Near a border the zone of this device decides, if it is that of one of the two sides.
 * Far from every city, this device's zone counts if the sun could be at its highest there around noon.
 */
export function zoneAt(latitude:number,longitude:number,device=Intl.DateTimeFormat().resolvedOptions().timeZone):{zone:string;by:ZoneSource}{
  const km=(c:{latitude:number;longitude:number})=>111*Math.hypot(c.latitude-latitude,(((c.longitude-longitude+540)%360+360)%360-180)*Math.cos((c.latitude+latitude)*Math.PI/360));
  const near=cities.map(c=>({zone:c.zone,km:km(c)})).sort((a,b)=>a.km-b.km),[first]=near;
  if(first.km<1600){
    const around=new Set(near.filter(c=>c.km<first.km*1.3+15).map(c=>c.zone));
    return {zone:[...around].some(z=>agree(z,device))?device:first.zone,by:'city'};
  }
  const january=Date.UTC(new Date().getUTCFullYear(),0,3),winter=Math.min(offsetAt(january,device),offsetAt(january+182*864e5,device)),sea=Math.round(longitude/15);
  if(Math.abs(winter/hour-longitude/15)<2.2)return {zone:device,by:'device'};
  return {zone:sea?`Etc/GMT${sea>0?'-':'+'}${Math.abs(sea)}`:'Etc/UTC',by:'longitude'};
}
