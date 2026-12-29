import { writeFileSync } from 'node:fs';
import { basename } from 'node:path';
import { planSvg } from '../../src/plan/PlanDrawing';
import { houseOf,storeysOf } from '../../src/reader/assemble';
import { prepared,readPicture } from '../../src/reader/read';
import { networks,raw } from './networks';

/**
 * Read drawings and build one house of them: npx tsx tools/reader/try.ts <folder> <a.raw> [<b.raw> ...]
 * `raw.py` makes the .raw files. PAPER says how many pixels a metre of paper has, where that is known.
 */
const [out,...files]=process.argv.slice(2),{engine,scribe}=await networks(),plans=[];
for(const f of files){
  const t=performance.now(),readings=await readPicture(engine,scribe,prepared(raw(f)),process.env.PAPER?{paper:+process.env.PAPER}:{});
  console.log(basename(f),Math.round(performance.now()-t)+' ms');
  for(const q of readings)for(const p of q.plans){
    console.log(`  ${p.area.toFixed(0)} m², storey ${p.storey??'?'}, ${q.ppm.toFixed(1)} pixels a metre from ${q.from} (${q.agree}): ${p.floor.rooms.map(r=>r.name).join(', ')}. ${p.doubts.join(' ')}`);
    plans.push(p);
  }
}
const storeys=storeysOf(plans),house=houseOf(plans.map((plan,i)=>({plan,storey:storeys[i]})));
writeFileSync(`${out}/house.json`,JSON.stringify(house));
for(const f of house.floors){writeFileSync(`${out}/${f.id}.svg`,planSvg(f,1000));console.log(`${f.name}: ${f.rise} m high, ${f.walls.length} walls, ${f.rooms.length} rooms, ${f.flights.length} flights`);}
