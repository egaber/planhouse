import { ArrowLeft,ArrowRight,ChevronDown } from 'lucide-react';
import type { House } from '../house/model';
import { elevations } from '../house/model';
import type { Stop } from '../house/views';

export const datum=(h:House,i:number)=>{
  const z=elevations(h)[i]??0;
  return `${Math.abs(z)<.005?'±':z>0?'+':'−'}${Math.abs(z).toFixed(2)} m`;
};
/** Where the visitor is, large over the picture, and the way to everywhere else. */
export function Viewpoint({house,level,stop,spot,stops,visit}:{house:House;level:number;stop:string;spot:string;stops:readonly (readonly Stop[])[];visit:(id:string)=>void}){
  const here=stops[level]??[],index=here.findIndex(s=>s.id===stop),count=here.length,floor=house.floors[level];
  const previous=here[(index<1?count:index)-1],next=here[(index+1)%Math.max(1,count)],known=stops.some(l=>l.some(s=>s.id===stop));
  return <div className="locationTitle">
    <div>
      <label className="sr" htmlFor="viewpoint">Viewpoint</label>
      <div className="floorDatum">{floor?.name}<span>{datum(house,level)}</span></div>
      <div className="locationPicker">
        <span key={spot} aria-hidden="true" dir="auto">{spot}</span>
        <select id="viewpoint" value={known?stop:''} title={`Viewpoint: ${spot}`} onChange={e=>visit(e.target.value)}>
          {!known&&<option value="" disabled>{spot}</option>}
          {stops.map((list,i)=>list.length>0&&<optgroup key={house.floors[i]?.id??i} label={house.floors[i]?.name}>{list.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</optgroup>)}
        </select><ChevronDown/>
      </div>
    </div>
    {count>1&&previous&&next&&<div className="stepView">
      <button aria-label="Previous viewpoint" title={`Previous: ${previous.name}`} onClick={()=>visit(previous.id)}><ArrowLeft/></button>
      <button aria-label="Next viewpoint" title={`Next: ${next.name}`} onClick={()=>visit(next.id)}><ArrowRight/></button>
    </div>}
  </div>;
}