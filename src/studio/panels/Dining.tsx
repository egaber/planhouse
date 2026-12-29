import { useEffect,useMemo,useRef,useState,type ReactNode } from 'react';
import { ArrowDown,ArrowLeft,ArrowRight,ArrowUp,RotateCcw,RotateCw,Utensils } from 'lucide-react';
import { trialOf } from '../../arrange/moves';
import { arrive,seeAbove,seeFrom } from '../../arrange/look';
import { Advice,Choice,Missing,RoomMap,Span,useAnswers,useSpot,Which } from '../../arrange/parts';
import { furnishRoom,roomsFor,tablesOf } from '../../arrange/places';
import { outlineOf,shownPieces,touch,type Place } from '../../arrange/space';
import { laid,lampsOver,lieOf,putTable,resizeTable,round,seatsOf,slideTable,tableBack,tableGaps,tableHint,tableMoved,tableSpace,topFor,turned,turnOf,turnTable,withLamps,type Places } from '../../arrange/tables';
import { boundsOf,clamp } from '../../house/geometry';
import type { House,Pt,Room } from '../../house/model';
import type { Placed } from '../../house/nav';
import { PieceMark } from '../../plan/PieceMark';
import { PanelFrame,Views } from '../controls';
import { levelOf,spot as inView } from '../furniture/camera';
import { useModel,type Where } from '../furniture/useModel';
import type { PanelProps } from './types';
import './dining.css';

const noSpace='There is no room for it here, with space for the chairs.',cm=(m:number)=>Math.round(m*100),capital=(s:string)=>s[0].toUpperCase()+s.slice(1);
const pad=[[-1,0,'left',ArrowLeft],[0,1,'up',ArrowUp],[0,-1,'down',ArrowDown],[1,0,'right',ArrowRight]] as const;

export default function DiningPanel(props:PanelProps){
  const {house,state,edit,close}=props,tables=useMemo(()=>tablesOf(house,{level:state.level,room:state.roomId}),[house.floors,house.layouts,state.level,state.roomId]);
  const [spot,choose]=useSpot(tables,state.roomId),empty=useMemo(()=>tables.length?[]:roomsFor(house,'dining','dining',['dining']),[house.floors,tables.length]);
  if(spot)return <DiningTool key={spot.id} {...props} level={spot.level} room={spot.room} p={spot.pieces[0]} which={<Which label="Table" list={tables} value={spot.id} choose={choose}/>}/>;
  return <PanelFrame id="dining" className="arrTool diningPanel" title="Dining" close={close}>
    <Missing icon={<Utensils/>} title="There is no dining table in the house yet.">
      {empty.length?<><small>It goes where people can sit down on all sides and still walk past.</small>
        {empty.map(({level,room},i)=><button key={room.id} className={i?'arrPlain':'primary'} onClick={()=>edit(h=>furnishRoom(h,level,room,'dining',['dining']),`Dining table in ${room.name}`)}><span dir="auto">Put a table in {room.name}</span></button>)}</>
        :<small>No room has enough free floor for a table and its chairs. Make room in Furniture, or draw a larger room in the plan editor.</small>}
    </Missing>
  </PanelFrame>;
}

function DiningTool({house,state,tour,edit,message,close,level,room,p,which}:PanelProps&{level:number;room:Room;p:Placed;which:ReactNode}){
  const {active}=house.layouts,floor=house.floors[level],facts=[house.floors,house.layouts,house.design.stools,p.id];
  const s=useMemo(()=>tableSpace(house,level,room,p.id),facts),fixed=useMemo(()=>shownPieces(house,level).filter(q=>q.id!==p.id&&q.k!=='pendant'),facts);
  const [step,setStep]=useState<1|5|10>(5),[draft,setDraft]=useState<Place>(),[near,setNear]=useState(false),shown:Placed=draft?{...p,...draft}:p;
  const gaps=useMemo(()=>tableGaps(s,shown),[s,shown.x,shown.y,shown.a,p.w,p.d]),hint=useMemo(()=>tableHint(s,shown,gaps),[gaps]),ring=round(p),seats=seatsOf(p),lamps=lampsOver(house,level,p).length;

  // ---- Moving
  const last=useRef<{at:Pt;from:Place;to:Place}|null>(null);
  const put=(to:Place|undefined,note:string,gesture?:string)=>{
    if(!to){message(noSpace);return;}
    if(Math.abs(to.x-p.x)<.0005&&Math.abs(to.y-p.y)<.0005&&to.a===p.a){message('It cannot go further that way.');return;}
    edit(h=>putTable(h,level,p,to),note,gesture);
  };
  const nudge=(dx:number,dy:number,by:number)=>put(slideTable(s,p,[p.x+dx*by/100,p.y+dy*by/100]),'Dining table moved','nudge');
  const turn=(by:number)=>put(turnTable(s,p,p.a+by),'Dining table turned','turn');
  const grab=(at:Pt)=>{last.current={at,from:p,to:p};setDraft({x:p.x,y:p.y,a:p.a});};
  function drag(to:Pt){
    const q=last.current;
    if(!q)return;
    q.to=slideTable(s,{...p,...q.to},[q.from.x+to[0]-q.at[0],q.from.y+to[1]-q.at[1]]);
    setDraft({x:q.to.x,y:q.to.y,a:q.to.a});tour.preview(trialOf(house,level,withLamps(house,level,p,q.to)));
  }
  function drop(keep:boolean){
    const q=last.current;
    last.current=null;setDraft(undefined);
    if(!q)return;
    if(keep&&Math.hypot(q.to.x-p.x,q.to.y-p.y)>.001)edit(h=>putTable(h,level,p,{...q.to,a:p.a}),'Dining table moved');else tour.preview(undefined);
  }
  const live=state.level===level&&!state.measuring&&!state.cabinet;
  useModel<'table'>(tour,live,{
    under:e=>tour.pieceAt(e)===p.id?'table':undefined,
    seize(e){
      if(tour.pieceAt(e)!==p.id)return;
      // It slides on a plane at the height where it was taken.
      const r=tour.canvas.getBoundingClientRect(),point=tour.pick([e.clientX-r.left,e.clientY-r.top])?.point,h=clamp(point?point.y-levelOf(tour):0,0,Math.max(0,tour.studio.camera.position.y-levelOf(tour)-.7));
      return {what:'table',follow(x,y):Where|undefined{const at=tour.floorAt(x,y,h);return at?{at}:undefined;}};
    },
    grab(_,{at}){grab(at);return true;},drag:({at})=>drag(at),drop:cancel=>drop(!cancel),hover:q=>setNear(!!q),
    marks(m){
      if(!draft&&!near&&state.mode==='walk')return;
      for(const g of gaps)m.line(inView(tour,g.from,.04),inView(tour,g.to,.04),'dim',`${cm(g.distance)} cm`,{ticks:true,force:true,tagClass:'dimTag'});
    },
  });

  // ---- Table and chairs
  const tops=useAnswers<string,House|undefined>(['4','6','8',ring?'long':'round'],k=>{const n=(k==='long'?seats:k==='round'?Math.min(seats,6):+k) as Places;return resizeTable(house,level,s,p,topFor(n,k==='round'||ring&&k!=='long'));},[...facts,p.w,p.d]);
  function resize(k:string,note:string){
    const to=tops.ask(k);
    if(to)edit(()=>to,note);else message(noSpace);
  }
  const no=(k:string)=>tops.has(k)&&!tops.known(k)?noSpace:undefined,lie=lieOf(s,p),way=turnOf(s,p);

  // ---- Where one sees it from
  const see=()=>{if(!seeFrom(tour,house,level,room,{id:p.id,name:'Dining table',at:[p.x,p.y],height:.7,far:2.9,also:gaps.filter(g=>g.distance<2.5).map(g=>g.to),fov:82}))message('There is no free spot to see it from. Move some furniture out of the way first.');};
  useEffect(()=>arrive(tour,state,level,[p.x,p.y],see),[]);
  const b=boundsOf(room.poly),frame={x:Math.max(b.x-.3,p.x-4),y:Math.max(b.y-.3,p.y-4),X:Math.min(b.X+.3,p.x+4),Y:Math.min(b.Y+.3,p.y+4)};
  return <PanelFrame id="dining" className="arrTool diningPanel" title="Dining" close={close} detail={<span dir="auto">{active==='original'?room.name:`${room.name} · Layout ${active}`}</span>}
    reset={{label:'Put the table back as planned',disabled:!tableMoved(house,level,p),run:()=>edit(h=>tableBack(h,level,p),'Dining table as planned')}}>
    {which}
    <RoomMap className="tableMap" floor={floor} pieces={fixed} frame={frame} label={`Plan of ${room.name}. Drag the table, or move it with the arrow keys.`} arrow={(dx,dy,e)=>nudge(Math.round(dx),Math.round(dy),e.shiftKey?10:step)}
      grab={(at,reach)=>{if(!touch(outlineOf(p,.3),[[at[0]-reach,at[1]-reach],[at[0]+reach,at[1]-reach],[at[0]+reach,at[1]+reach],[at[0]-reach,at[1]+reach]]))return;grab(at);return {move:drag,end:drop};}}>
      {({px,on,plan})=><>
        <g transform={plan} className="handled" data-held={!!draft}><PieceMark piece={shown}/></g>
        {gaps.map(g=><Span key={g.side} a={on(g.from)} b={on(g.to)} px={px} text={`${cm(g.distance)}`} tight={g.seat&&g.distance<.745}/>)}
      </>}
    </RoomMap>
    <dl className="tableGaps" aria-label="Free space around the table">{gaps.map(g=><div key={g.side} data-tight={g.seat&&g.distance<.745}><dt>{capital(g.name)}</dt><dd>{cm(g.distance)} cm</dd></div>)}</dl>
    <Advice hint={hint} fine="Every chair can be pulled out."/>
    <div className="tableMoves">
      <div className="seg" role="group" aria-label="Step">{([1,5,10] as const).map(n=><button key={n} aria-pressed={step===n} onClick={()=>setStep(n)}>{n} cm</button>)}</div>
      <div className="tablePad" role="group" aria-label="Move the table">
        {pad.map(([dx,dy,name,Icon])=><button key={name} aria-label={`Move ${name} on the plan, ${step} cm`} title={`Move ${step} cm`} onClick={()=>nudge(dx,dy,step)}><Icon/></button>)}
        <button aria-label="Turn left" title="Turn by 15°" onClick={()=>turn(15)}><RotateCcw/></button><button aria-label="Turn right" title="Turn by 15°" onClick={()=>turn(-15)}><RotateCw/></button>
      </div>
    </div>
    <Choice label="Places" view={see} options={([4,6,8] as const).map(n=>({key:n,text:`${n}`,no:no(`${n}`)}))} value={seats} select={n=>resize(`${n}`,`Dining table for ${n}`)} say={message}/>
    <Choice label="Table" options={[{key:'long',text:'Long',no:ring?no('long'):undefined},{key:'round',text:'Round',no:ring?undefined:no('round')}]} value={ring?'round':'long'} select={k=>{if((k==='round')!==ring)resize(k,k==='round'?'Round dining table':'Long dining table');}} say={message}/>
    {ring?<Choice label="Chairs" options={[{key:'square',text:'Straight'},{key:'turned',text:'Diagonal'}]} value={way} select={k=>put(turnTable(s,p,turned(s,p,k)),k==='square'?'Chairs straight':'Chairs diagonal')}/>
      :<Choice label="Direction" options={[{key:'along',text:'Along the room'},{key:'across',text:'Across'}]} value={lie} select={k=>{if(k!==lie)put(turnTable(s,p,laid(s,k)),k==='along'?'Table along the room':'Table across the room');}}/>}
    <Views views={[{name:'Table',show:see},{name:'From above',show:()=>seeAbove(tour,level,[p,...fixed.filter(q=>Math.hypot(q.x-p.x,q.y-p.y)<2.6&&q.k!=='rug')])}]}/>
    <p className="stairNote">{live?'Drag the table in the picture or on the plan.':'Drag the table on the plan.'}{lamps>0&&` The ${lamps>1?'lamps above it move':'lamp above it moves'} along.`}{active!=='original'&&` You are changing layout ${active}.`}</p>
  </PanelFrame>;
}