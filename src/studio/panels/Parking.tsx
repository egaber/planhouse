import { useEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent } from 'react';
import { ArrowDown,ArrowLeft,ArrowRight,ArrowUp,ArrowUpRight,Car,Plus,RotateCcw,RotateCw,SquareParking,Trash2,Undo2 } from 'lucide-react';
import { bayOf,bayRect,type Bay } from '../../garden/arrive';
import { baysOf,carFits,carModels,carOf,clearances,doorRoom,freeBay,moveCar,settle,tidyCars,withCar,type CarSide } from '../../garden/cars';
import { gardenPlan,type GardenPlan } from '../../garden/compose';
import type { StopId } from '../../garden/stops';
import { boundsOf } from '../../house/geometry';
import { newId,type CarSpot,type House,type Pt } from '../../house/model';
import { PanelFrame } from '../controls';
import type { PanelProps } from './types';
import './toolSheet.css';
import './garden.css';
import './parking.css';

const directions=[['ArrowUp','up the plan',ArrowUp,0,1],['ArrowLeft','left',ArrowLeft,-1,0],['ArrowRight','right',ArrowRight,1,0],['ArrowDown','towards the street',ArrowDown,0,-1]] as const;
const views=[['parking-above','Above','Parking from above'],['parking-near','Street','Parking from the street'],['front-door','Front door','Front door']] as const satisfies readonly (readonly [StopId,string,string])[];
const sides:readonly [CarSide,string][]=[['front','Front'],['back','Back'],['left','Left'],['right','Right']],cm=(v:number)=>Math.round(v*100);
const turned=(a:number)=>{const t=((a+180)%360+360)%360-180;return t===-180?180:Math.round(t*10)/10;};
const roomFor=(side:CarSide,gap:number)=>side==='left'||side==='right'?doorRoom(gap):gap>=.3?'easy':'tight';
const beside=(side:'left'|'right',room?:string)=>room==='easy'?`Easy to get in on the ${side}.`:room==='tight'?`Just enough room to get in on the ${side}.`:`No room to open the doors on the ${side}.`;
const trace=(p:readonly Pt[])=>`M${p.map(q=>q.join(' ')).join('L')}Z`;

export default function ParkingPanel({house,state,tour,edit,visit,message,close,open}:PanelProps){
  const {cars}=house.site,bays=baysOf(house),[picked,setPicked]=useState<string>(),[step,setStep]=useState(5),[gone,setGone]=useState<CarSpot[]>([]),[draft,setDraft]=useState<House>();
  const shown=draft??house,car=shown.site.cars.find(c=>c.id===picked)??shown.site.cars[0],gaps=useMemo(()=>car&&clearances(shown,car),[shown,car]),stuck=useMemo(()=>new Set(shown.site.cars.filter(c=>!carFits(shown,c)).map(c=>c.id)),[shown.site,shown.floors]);
  const change=(next:House,note:string,gesture?:string)=>edit(h=>JSON.stringify(h.site.cars)===JSON.stringify(next.site.cars)?h:{...h,site:{...h.site,cars:next.site.cars}},note,gesture);
  const stops=new Set(tour.model.site.stops.map(s=>s.id)),plan=useMemo(()=>gardenPlan(house),[house.floors,house.site,house.design.pergola]);

  useEffect(()=>{if(stops.has('parking-above')&&!state.stop.startsWith('parking-'))visit('parking-above');},[]);

  /** Another car, of a model that is not there yet. */
  function park(bay:Bay|undefined){
    if(!bay){message('There is no free place left in front of the house. Move or remove a car first.');return;}
    const model=carModels.find(m=>!cars.some(c=>c.model===m.id))??carModels[cars.length%carModels.length],spot:CarSpot={id:newId('c'),model:model.id,x:bay.x,y:bay.y,a:bay.a};
    change({...house,site:{...house.site,cars:[...cars,settle(house,spot,.4)??spot]}},`Car: ${model.name}`);setPicked(spot.id);
  }
  function remove(){
    if(!car)return;
    setGone([...gone,car]);change({...house,site:{...house.site,cars:cars.filter(c=>c.id!==car.id)}},`Car removed: ${carOf(car.model).name}`);
  }
  function restore(){
    const last=gone.at(-1);
    if(!last)return;
    const spot=settle(house,last,6);
    if(!spot){message('There is no room for it any more. Move another car first.');return;}
    setGone(gone.slice(0,-1));change({...house,site:{...house.site,cars:[...cars.filter(c=>c.id!==spot.id),spot]}},`Car back: ${carOf(spot.model).name}`);setPicked(spot.id);
  }
  /** Another angle or model needs another outline. It moves aside a little if it has to. */
  function put(next:Partial<CarSpot>,note:string,gesture?:string){
    if(!car)return;
    const spot=settle(house,{...car,...next},1.2);
    if(spot)change(withCar(house,spot),note,gesture);else message('There is not enough room for that here. Move the car first.');
  }
  function nudge(dx:number,dy:number,by=step){
    if(!car)return;
    const next=moveCar(house,car.id,car.x+dx*by/100,car.y+dy*by/100);
    if(next===house)message('Something is in the way on that side.');else change(next,'Car moved','car-nudge');
  }
  const turn=(by:number)=>car&&put({a:turned(car.a+by)},'Car turned','car-turn');
  function key(e:KeyboardEvent){
    if(e.altKey||e.ctrlKey||e.metaKey||!car)return;
    const d=directions.find(v=>v[0]===e.key);
    if(!d&&e.key!=='Delete'&&e.key!=='r'&&e.key!=='R')return;
    e.preventDefault();e.stopPropagation();
    if(d)nudge(d[3],d[4],e.shiftKey?10:step);else if(e.key==='Delete')remove();else turn(e.shiftKey?-15:15);
  }

  if(!cars.length&&!bays.length)return <PanelFrame id="parking" className="toolSheet parkingTool" title="Parking" close={close}>
    <div className="toolEmpty"><Car/><p>There is no room for a car in front of the house yet.</p><small>A place takes 2.5 × 5 m, or 2.4 × 5.7 m along the street. Give the street side more open ground.</small>
      <button className="primary" onClick={()=>open('garden')}>Set the size of the plot</button></div>
  </PanelFrame>;
  const m=car&&carOf(car.model),left=gaps&&doorRoom(gaps.left.gap),right=gaps&&doorRoom(gaps.right.gap);
  return <PanelFrame id="parking" className="toolSheet parkingTool" title="Parking" close={close} detail={`${cars.length===1?'1 car':`${cars.length} cars`} · ${bays.length===1?'1 place':`${bays.length} places`} of ${bays[0]?`${bays[0].w.toFixed(2)} × ${bays[0].l.toFixed(2)} m`:'your own'}`}>
    <div className="stairViews outsideViews" role="group" aria-label="Parking views">
      {views.filter(([id])=>stops.has(id)).map(([id,label,title])=><button key={id} title={title} aria-pressed={state.stop===id} onClick={()=>visit(id)}>{label}<ArrowUpRight/></button>)}
    </div>
    <ParkMap house={shown} plan={plan} active={car?.id} stuck={stuck} step={step} onKey={key} pick={setPicked} drag={next=>{setDraft(next);tour.park(next.site.cars);}} drop={keep=>{
      const next=draft;
      setDraft(undefined);
      if(keep&&next&&next!==house)change(next,'Car moved');else tour.park();
    }} fill={i=>park(bays[i])}/>
    <div className="parkList" role="group" aria-label="Choose a car">
      {cars.map(c=>{const at=bayOf(bays,c);return <button key={c.id} aria-pressed={c.id===car?.id} onClick={()=>setPicked(c.id)}><span>{at<0?'Free place':`Place ${at+1}`}{stuck.has(c.id)?' · no room':''}</span>{carOf(c.model).name}</button>;})}
      <button className="parkAdd" onClick={()=>park(freeBay(house))}><Plus/>Add a car</button>
    </div>
    {car&&m&&gaps&&<>
      <div className="parkModel">
        <select aria-label="Car model" value={m.id} onChange={e=>put({model:e.currentTarget.value},`Car: ${carOf(e.currentTarget.value).name}`)}>
          {!carModels.some(q=>q.id===m.id)&&<option value={m.id}>{m.name}</option>}
          {carModels.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}
        </select>
        <button onClick={remove}><Trash2/>Remove</button>
      </div>
      <p className="parkSize"><b>{m.d.toFixed(2)} × {m.w.toFixed(2)} × {m.h.toFixed(2)} m</b><span>Length × width × height, without the mirrors</span></p>
      <div className="parkMoves">
        <div className="nudge" role="group" aria-label="Move the car">
          {directions.map(([name,label,Icon,dx,dy])=><button key={name} aria-label={`Move ${label}, ${step} cm`} title={`Move ${label}`} onClick={()=>nudge(dx,dy)}><Icon/></button>)}
        </div>
        <div>
          <div className="seg stepChoice" role="group" aria-label="Step">{[1,5,10,50].map(n=><button key={n} aria-pressed={step===n} onClick={()=>setStep(n)}>{n} cm</button>)}</div>
          <div className="parkTurn" role="group" aria-label="Turn the car">
            <button aria-label="Turn left by 15°" title="Turn by 15°" onClick={()=>turn(15)}><RotateCcw/>15°</button>
            <button aria-label="Turn right by 15°" title="Turn by 15°" onClick={()=>turn(-15)}><RotateCw/>15°</button>
            <button title="Face the other way" onClick={()=>turn(180)}>180°</button>
          </div>
        </div>
      </div>
      <dl className="parkFacts" aria-label="Free space around the car">{sides.map(([side,name])=><div key={side} data-room={roomFor(side,gaps[side].gap)}><dt>{name}</dt><dd>{gaps[side].gap>=9?'Free':`${cm(gaps[side].gap)} cm`}</dd></div>)}</dl>
      <p className="stairNote" role="status">{stuck.has(car.id)?'The car does not fit here. Drag it to a free place.':left==='easy'&&right==='easy'?'Doors open easily on both sides.':left==='blocked'&&right==='blocked'?'The doors cannot open: 50 cm is the least one needs to get out.'
        :`${beside('left',left)} ${beside('right',right)}`}</p>
    </>}
    <div className="parkActions">
      {gone.length>0&&<button onClick={restore}><Undo2/>Put back {carOf(gone.at(-1)!.model).name}</button>}
      <button disabled={!cars.length||!bays.length} title="Every car in the middle of its place" onClick={()=>change(tidyCars(house),'Cars in their places')}><SquareParking/>Into the places</button>
    </div>
    <p className="stairNote">Drag a car on the plan, or use the arrows. Paving and the gate follow it when it leaves the marked places.</p>
  </PanelFrame>;
}

/** The ground before the house with its cars. The plan is drawn with the street at the bottom. */
function ParkMap({house,plan,active,stuck,step,onKey,pick,drag,drop,fill}:{
  house:House;/** The ground as it is, without the car on the move. */plan:GardenPlan;active?:string;stuck:ReadonlySet<string>;step:number;onKey(e:KeyboardEvent):void;pick(id:string):void;drag(h:House):void;drop(keep:boolean):void;fill(bay:number):void;
}){
  const plane=useRef<SVGGElement>(null),held=useRef<{id:number;car:string;from:House;x:number;y:number;moved:boolean}|null>(null),bays=baysOf(house),{cars}=house.site;
  const {survey:s}=plan,{plot}=s;
  // The frame stays still while a car is on the move.
  const frame=useMemo(()=>{
    const {plot:p,house:h}=s,b=boundsOf([[p.x,p.y-1.3],[p.X,Math.min(p.Y,Math.max(h.y+1.2,p.y+5.6))],...bays.map(bayRect).flatMap((r):Pt[]=>[[r.x,r.y],[r.X,r.Y+.4]]),...cars.map((c):Pt=>[c.x,c.y+3])]);
    return {...b,Y:Math.min(b.Y,p.Y)};
  },[s]);
  const px=Math.max(frame.X-frame.x,(frame.Y-frame.y)*1.1)/330,car=cars.find(c=>c.id===active),gaps=car&&clearances(house,car);
  const point=(e:PointerEvent)=>{const m=plane.current?.getScreenCTM();return m&&new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());};
  function down(e:PointerEvent<SVGSVGElement>){
    if(e.button!==0||!e.isPrimary||!(e.target instanceof Element))return;
    const p=point(e),id=e.target.closest('[data-car]')?.getAttribute('data-car'),c=cars.find(q=>q.id===id);
    e.currentTarget.focus({preventScroll:true});
    if(!p||!c)return;
    pick(c.id);e.currentTarget.setPointerCapture(e.pointerId);
    held.current={id:e.pointerId,car:c.id,from:house,x:p.x-c.x,y:p.y-c.y,moved:false};
  }
  function move(e:PointerEvent<SVGSVGElement>){
    const q=held.current,p=q&&e.pointerId===q.id?point(e):undefined;
    if(!q||!p)return;
    const next=moveCar(house,q.car,p.x-q.x,p.y-q.y);
    if(next!==house){q.moved=true;drag(next);}
  }
  const end=(keep:boolean)=>{const q=held.current;held.current=null;if(q?.moved)drop(keep);};
  return <svg className="parkMap" viewBox={`${frame.x-.3} ${-frame.Y-.2} ${frame.X-frame.x+.6} ${frame.Y-frame.y+.4}`} tabIndex={0} role="application"
    aria-label={`Plan of the parking. Drag a car, or move the chosen one with the arrow keys by ${step} cm, with Shift by 10 cm. R turns it, Delete removes it.`}
    onKeyDown={onKey} onPointerDown={down} onPointerMove={move} onPointerUp={()=>end(true)} onPointerCancel={()=>end(false)}>
    <g ref={plane} transform="scale(1 -1)">
      <rect className="parkGround" x={plot.x} y={plot.y} width={plot.X-plot.x} height={plot.Y-plot.y}/>
      <path className="parkPaved" d={plan.paving.map(p=>trace(p.shape)).join('')}/>
      <path className="parkHouse" d={s.built.map(trace).join('')}/>
      <path className="parkWall" d={[...s.walls,...s.fences,...plan.walls.map(({r}):Pt[]=>[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]])].map(trace).join('')}/>
      {s.doors.filter(d=>d.kind==='entrance'||d.kind==='garage').map(d=><path key={d.id} className="parkDoor" strokeWidth={5*px} d={`M${d.at[0]-d.out[1]*d.w/2} ${d.at[1]+d.out[0]*d.w/2}L${d.at[0]+d.out[1]*d.w/2} ${d.at[1]-d.out[0]*d.w/2}`}/>)}
      {bays.map((b,i)=>{
        const r=bayRect(b),free=!cars.some(c=>bayOf(bays,c)===i);
        return <g key={i} onClick={free?()=>fill(i):undefined}>
          <rect className={free?'parkBay free':'parkBay'} strokeWidth={1.2*px} x={r.x} y={r.y} width={r.X-r.x} height={r.Y-r.y}><title>{`Place ${i+1} · ${b.w.toFixed(2)} × ${b.l.toFixed(2)} m${free?' · put a car here':''}`}</title></rect>
          {free&&<path className="parkPlus" strokeWidth={1.8*px} d={`M${b.x-7*px} ${b.y}h${14*px}M${b.x} ${b.y-7*px}v${14*px}`}/>}
        </g>;
      })}
      {cars.map(c=>{
        const {w,d,name,shape}=carOf(c.model);
        return <g key={c.id} className="parkCar" data-car={c.id} data-active={c.id===active} data-stuck={stuck.has(c.id)} transform={`translate(${c.x} ${c.y}) rotate(${c.a}) translate(${-w/2} ${-d/2})`}>
          <title>{name}</title><rect width={w} height={d} rx=".32" strokeWidth={1.3*px}/>
          <g transform={`scale(${w} ${d})`}>
            <path d="M.08 .77 Q.5 .85 .92 .77 L.81 .63 H.19Z M.08 .17 Q.5 .11 .92 .17 L.81 .27 H.19Z M.06 .25 L.14 .31 V.6 L.06 .71Z M.94 .25 L.86 .31 V.6 L.94 .71Z"/>
            {shape==='coupe'&&<path d="M.2 .29H.8V.61H.2Z"/>}<path d="M.24 .89 L.5 .95 .76 .89 .5 .91Z"/>
          </g>
        </g>;
      })}
      {car&&gaps&&sides.map(([side])=>{
        const {gap}=gaps[side],{w,d}=carOf(car.model),a=car.a*Math.PI/180,[u,v]:Pt=side==='front'?[0,1]:side==='back'?[0,-1]:side==='left'?[-1,0]:[1,0],dir:Pt=[Math.cos(a)*u-Math.sin(a)*v,Math.sin(a)*u+Math.cos(a)*v],from=Math.abs(u)*w/2+Math.abs(v)*d/2;
        if(gap<.06||gap>6)return null;
        const [x,y]=[car.x+dir[0]*from,car.y+dir[1]*from],[X,Y]=[x+dir[0]*gap,y+dir[1]*gap],text=`${cm(gap)}`,wide=(text.length*6+6)*px;
        return <g key={side} className="parkGap" data-room={roomFor(side,gap)}>
          <path strokeWidth={1.8*px} d={`M${x} ${y}L${X} ${Y}`}/>
          <g transform={`translate(${(x+X)/2} ${(y+Y)/2}) scale(1 -1)`}><rect x={-wide/2} y={-6.5*px} width={wide} height={13*px} rx={4*px}/><text y={3.7*px} fontSize={10.5*px}>{text}</text></g>
        </g>;
      })}
    </g>
    <text x={(plot.x+plot.X)/2} y={-plot.y+.95} fontSize={11*px}>Street</text>
  </svg>;
}
