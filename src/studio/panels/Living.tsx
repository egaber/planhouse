import { useEffect,useMemo,useRef,useState,type ReactNode } from 'react';
import { ArrowDown,ArrowUp,Power,Sofa } from 'lucide-react';
import { asPlanned,movedFrom,trialOf } from '../../arrange/moves';
import { Choice,Missing,RoomMap,Trial,useAnswers,useSpot,Which,type Option } from '../../arrange/parts';
import { furnishRoom,roomsFor,spotsWith } from '../../arrange/places';
import { screenBack,screenIn,screenKey,screenKind,switchScreen,type ScreenKind } from '../../arrange/screen';
import { applySeating,arrangeSeats,coffeeGap,distanceRange,faceOf,gapNow,gapRange,glassOf,groupOf,membersOf,screenDistance,seatingSpace,seatsOf,shift,standsAs,turnChairs,withDistance,withGap,type ChairsFace,type Group,type Seating,type SeatingKind } from '../../arrange/seating';
import { arrive,seeAbove,seeFrom } from '../../arrange/look';
import type { Aim } from '../../arrange/sight';
import { apart,facing,frontOf,move,shownPieces,waysOf,type Place } from '../../arrange/space';
import { boundsOf } from '../../house/geometry';
import type { House,PieceKind,Pt,Room } from '../../house/model';
import type { Placed } from '../../house/nav';
import { selected } from '../../kit/designLibrary';
import { placedPoint } from '../../kit/plan';
import { pieceName } from '../../plan/catalog';
import { inkFor } from '../../plan/ink';
import { PieceMark,pieceTransform,type Shown } from '../../plan/PieceMark';
import { PanelFrame,Views } from '../controls';
import { settle } from '../finishes/settle';
import type { PanelProps } from './types';
import './living.css';

const brought:readonly PieceKind[]=['sofa','armchair','coffee','rug','media','lamp','plant'];
const noRoom='There is no room for this without blocking a door or a way through.',onlyPlan='A layout moves only what is there. Choose the original layout to bring in more seats.';
/** Small pictures of the arrangements: what is looked at is above, the seats are below. */
const pictures:Record<SeatingKind|'plan',ReactNode>={
  tv:<><path d="M11 3h14"/><path className="on" d="M9 15h18v6H9z"/><path d="M18 12V7m-2 2 2-2 2 2"/></>,
  window:<><path d="M6 21h24M6 23.4h24"/><path className="on" d="M9 13h18v6H9z"/><path d="M18 10V5m-2 2 2-2 2 2"/></>,
  garden:<><path d="M4 3h28M4 5.4h28"/><path className="on" d="M9 15h18v6H9z"/><path d="M18 12.5V8.4m-2 2 2-2 2 2"/></>,
  corner:<><path d="M8 3h14"/><path className="on" d="M7 15h17v6H7zM26 5h6v14h-6z"/></>,
  opposite:<><path className="on" d="M9 2.5h18v6H9zM9 15.5h18v6H9z"/><path d="M14 12h8"/></>,
  plan:<><path d="M7 3h22v18H7zM17 3v8M17 15v6"/><path className="on" d="M20 13h6v5h-6z"/></>,
};
const picture=(k:keyof typeof pictures)=><svg viewBox="0 0 36 24" aria-hidden="true">{pictures[k]}</svg>;
const listed=(names:readonly string[])=>names.length<2?names.join(''):`${names.slice(0,-1).join(', ')} and ${names.at(-1)}`;
/** Names of some furniture: a sofa and two armchairs. */
function named(pieces:readonly Shown[],one:'a'|'the'){
  const names=pieces.map(p=>pieceName(p).toLowerCase());
  return listed([...new Set(names)].map(n=>{const c=names.filter(q=>q===n).length;return c>1?`${['two','three','four'][c-2]??c} ${n}s`:`${one==='a'&&/^[aeiou]/.test(n)?'an':one} ${n}`;}));
}

/** The living corner to scale: where the seats stand, or where they would. */
function SeatMap({house,level,room,g,seats,trial}:{house:House;level:number;room:Room;g:Group;seats:readonly Shown[];trial:boolean}){
  const fixed=useMemo(()=>{const ids=new Set(membersOf(g).map(p=>p.id));return shownPieces(house,level).filter(p=>!ids.has(p.id));},[house.floors[level],house.layouts,g]),b=boundsOf(room.poly);
  const ink=useMemo(()=>{const i=inkFor('paper');return trial?{...i,line:i.accent,soft:`color-mix(in srgb,${i.accent} 55%,${i.floor})`}:i;},[trial]);
  const low=(p:Shown)=>p.k==='rug',sit=seats.filter(p=>p.k==='sofa'||p.k==='armchair'||p.k==='lounge'),{screen}=g;
  return <RoomMap className="seatMap" floor={house.floors[level]} pieces={fixed} frame={{x:b.x-.3,y:b.y-.3,X:b.X+.3,Y:b.Y+.3}} label={`Plan of ${room.name}${trial?', with the arrangement you are looking at':''}`}>
    {({px,on,plan})=>{
      const say=screen&&on(placedPoint(screen,0,-screen.d/2-9*px));
      return <>
        <g transform={plan} data-trial={trial}>
          {[...seats].sort((p,q)=>Number(low(q))-Number(low(p))).map((p,i)=><PieceMark key={p.id||i} piece={p} ink={ink}/>)}
          {sit.map((p,i)=><path key={i} className="faceMark" transform={`${pieceTransform(p)} translate(0 ${-p.d/2-5*px})`} d={`M${-4.5*px} 0L0 ${-4.5*px}L${4.5*px} 0`}/>)}
        </g>
        {screen&&say&&<text x={say[0]} y={say[1]} dy=".35em" fontSize={10*px} strokeWidth={3*px}>{screen.k==='cinema'?'Screen':'TV'}</text>}
      </>;
    }}
  </RoomMap>;
}

export default function LivingPanel(props:PanelProps){
  const {house,state,close,edit}=props,rooms=useMemo(()=>spotsWith(house,['sofa'],{level:state.level,room:state.roomId}),[house.floors,house.layouts,state.level,state.roomId]);
  const [spot,choose]=useSpot(rooms,state.roomId),g=useMemo(()=>spot&&groupOf(house,spot.level,spot.room),[house.floors,house.layouts,house.design.planned,spot?.level,spot?.room]);
  const empty=useMemo(()=>rooms.length?[]:roomsFor(house,'living','sofa',brought),[house.floors,rooms.length]);
  if(spot&&g)return <LivingTool key={spot.id} {...props} level={spot.level} room={spot.room} g={g}
    which={<Which label="Living room" list={rooms} value={spot.id} choose={choose}/>}/>;
  return <PanelFrame id="living" className="arrTool livingPanel" title="Living" close={close}>
    <Missing icon={<Sofa/>} title="There is no sofa in the house yet.">
      {empty.length?<><small>Bring in a sofa, armchairs, a table and a television. Doors and ways stay free, and you can move everything later.</small>
        {empty.map(({level,room},i)=><button key={room.id} className={i?'arrPlain':'primary'} onClick={()=>edit(h=>furnishRoom(h,level,room,'living',brought),`${room.name} furnished`)}><span dir="auto">Furnish {room.name}</span></button>)}</>
        :<small>No room has enough free floor for a sofa. Make room in Furniture, or draw a larger room in the plan editor.</small>}
    </Missing>
  </PanelFrame>;
}

function LivingTool({house,state,tour,design,edit,message,close,open,level,room,g,which}:PanelProps&{level:number;room:Room;g:Group;which:ReactNode}){
  const {active}=house.layouts,free=active==='original',floor=house.floors[level],{walk}=tour.model,{screen,main}=g,members=membersOf(g),key=room.id;
  const facts=[house.floors,house.layouts,house.design.planned,house.design.stools,g];
  const lab=useMemo(()=>{const s=seatingSpace(house,level,room,g);return {s,ways:waysOf(s),glass:glassOf(s),range:gapRange(s,g),reach:distanceRange(s,g)};},facts);
  const faced=faceOf(g),[wish,setWish]=useState<ChairsFace>(),face=wish??(faced==='none'&&g.away.some(p=>p.k==='armchair')?'tv':faced??'tv');
  const seating=useAnswers<SeatingKind,Seating|undefined>(['tv','window','garden','opposite','corner'],k=>arrangeSeats(lab.s,g,k,face,{free},lab.ways),[...facts,face]);
  const turning=useAnswers<ChairsFace,Pick<Seating,'seats'|'away'>|undefined>(['tv','sofa','split','none'],k=>turnChairs(lab.s,g,k,{free},lab.ways),facts);
  const screens=useAnswers<ScreenKind,House|undefined>(['tv','film','fire'],k=>switchScreen(house,level,room,k),facts);
  const [seen,setSeen]=useState<SeatingKind|'plan'>(),[turnSeen,setTurnSeen]=useState<ChairsFace>(),[hand,setHand]=useState<ReadonlyMap<string,Place>>();

  // ---- Where one sees it from
  const eye:Pt=screen?[screen.x,screen.y]:move([main.x,main.y],frontOf(main.a),3),middle=boundsOf(members.filter(p=>p.k!=='plant'&&p.k!=='lamp').map((p):Pt=>[p.x,p.y])),centre:Pt=[(middle.x+middle.X)/2,(middle.y+middle.Y)/2];
  const show=(id:string,name:string,aim:Omit<Aim,'id'|'name'>)=>{if(!seeFrom(tour,house,level,room,{id,name,...aim}))message('There is no free spot to see it from. Move some furniture out of the way first.');};
  const overview=()=>show('living',room.name,{at:centre,height:.55,far:Math.max(2.6,Math.min(4.6,Math.max(middle.X-middle.x,middle.Y-middle.y)+1.6)),also:[...seatsOf(g),...screen?[screen]:[]].map((p):Pt=>[p.x,p.y]),fov:88});
  const sit=()=>{if(!tour.sitAt(level,[main.x,main.y],eye,screen?.k==='cinema'?1.42:1.15))show('sofa','From the sofa',{at:eye,height:1.2,far:Math.hypot(eye[0]-main.x,eye[1]-main.y),from:facing(eye,[main.x,main.y]),fov:78});};
  const chairs=seatsOf(g).filter(p=>p.k==='armchair'||p.k==='lounge');
  const seeChairs=()=>{const [x,y]=[chairs.reduce((s,p)=>s+p.x,0)/chairs.length,chairs.reduce((s,p)=>s+p.y,0)/chairs.length];show('armchairs','Armchairs',{at:[x,y],height:.5,far:2.5,from:chairs[0].a,fov:70});};
  useEffect(()=>arrive(tour,state,level,[main.x,main.y],overview),[]);

  // ---- Seats
  const outside=level===house.ground?'garden':'window',kinds:readonly (readonly [SeatingKind,string])[]=[['tv','Facing the TV'],['window','By the window'],['garden',`Facing the ${outside}`],['corner','At an angle'],['opposite','Face to face']];
  const fitting=kinds.filter(([k])=>k==='tv'?screen:k==='window'?lab.glass.length:k==='garden'?lab.glass.some(q=>q.full):k!=='corner'||!g.second);
  const why=(k:SeatingKind)=>k==='tv'&&screen&&apart(main.a,facing([main.x,main.y],[screen.x,screen.y]))<12?'The sofa faces the television already.':!free&&(k==='opposite'||k==='corner')&&!g.second&&!g.extra?onlyPlan:noRoom;
  // Another screen or a distance set by hand does not make it another arrangement.
  const ids=members.map(p=>p.id),moved=movedFrom(house,level,key,ids),now=!moved?'plan':[.03,.4].flatMap(slack=>fitting.filter(([k])=>{const to=seating.known(k);return to&&standsAs(g,to,slack);}))[0]?.[0];
  const options:Option<SeatingKind|'plan'>[]=[...fitting.map(([k,text])=>({key:k,text,icon:picture(k),no:seating.has(k)&&!seating.known(k)?why(k):undefined})),{key:'plan' as const,text:'As planned',icon:picture('plan')}];
  function arrange(k:SeatingKind|'plan'){
    setSeen(undefined);setHand(undefined);
    if(k==='plan'){if(moved)edit(h=>asPlanned(h,level,key,ids),'Seats as planned');return;}
    const to=seating.ask(k),name=kinds.find(([q])=>q===k)![1];
    if(to)edit(h=>applySeating(h,level,room,g,to),`Seats: ${name.toLowerCase().replace('tv','TV')}`);else message(why(k));
  }
  const faces:Option<ChairsFace>[]=([...free?[['none','None']]:[],...screen?[['tv',screen.k==='cinema'?'Screen':'TV']]:[],['sofa','Sofa'],...screen&&(chairs.length>1||free&&!chairs.length)?[['split','Split']]:[]] as [ChairsFace,string][])
    .map(([k,text])=>({key:k,text,no:k!=='none'&&turning.has(k)&&!turning.known(k)?noRoom:undefined}));
  function turn(k:ChairsFace){
    setTurnSeen(undefined);
    const to=turning.ask(k);
    if(!to){message(noRoom);return;}
    setWish(k);edit(h=>applySeating(h,level,room,g,to),k==='none'?'No armchairs':`Armchairs face ${k==='split'?'both ways':`the ${k==='tv'?'TV':'sofa'}`}`);
  }
  const trial=seen==='plan'?undefined:seen?seating.known(seen):turnSeen?turning.known(turnSeen):undefined;
  const drawn:readonly Shown[]=trial?trial.seats.map((p,i)=>({...p,id:p.id??`new${i}`})):hand?members.map(p=>({...p,...hand.get(p.id)})):members;
  const distance=gapNow(g),far=screenDistance(g),{range,reach}=lab;
  const tryOut=(to:ReadonlyMap<string,Place>|undefined)=>{setHand(to);tour.preview(to&&trialOf(house,level,to));};
  const settleAt=(to:ReadonlyMap<string,Place>,note:string,gesture:string)=>{setHand(undefined);edit(h=>shift(h,level,room,to),note,gesture);};

  // ---- Television or cinema
  const kind=screen&&screenKind(screen),lower=useRef<string>(undefined),film=screen?.k==='cinema'?tour.cinema(screen.id):undefined,down=!!film&&film.mode!=='up',lit=film?.mode==='on';
  useEffect(()=>{
    // A new screen comes down once, to show itself.
    if(!lower.current||!tour.cinema(lower.current))return;
    tour.project3d('down',lower.current);lower.current=undefined;
  });
  const stand=(k:ScreenKind)=>screens.has(k)&&!screens.known(k)?'There is no free stretch of wall for it.':undefined;
  function choose(k:ScreenKind){
    const next=screens.ask(k);
    if(!next){message('There is no free stretch of wall for it.');return;}
    if(next===house)return;
    edit(h=>h===house?next:switchScreen(h,level,room,k)??h,k==='film'?'Projection screen':k==='fire'?'Television with fireplace':'Television');
    if(k==='film')lower.current=screenIn(next,level,room)?.id;
  }
  const book=house.design.styles??{},look=selected(book,'seating',floor.id)?.chair??house.design.chairs??'upholstered',away=free?g.away.filter(p=>p.k!=='rug'):[],came=[...g.added].flatMap(id=>members.filter(p=>p.id===id));
  const changed=moved||movedFrom(house,level,screenKey(room),screen?[screen.id]:[])||!!house.design.planned?.[screenKey(room)];
  return <PanelFrame id="living" className="arrTool livingPanel" title="Living" close={close} detail={<span dir="auto">{free?room.name:`${room.name} · Layout ${active}`}</span>}
    reset={{label:'Put the living room back as planned',disabled:!changed,run:()=>{setWish(undefined);edit(h=>screenBack(asPlanned(h,level,key,ids),level,room),'Living room as planned');}}}>
    {which}
    <SeatMap house={house} level={level} room={room} g={g} seats={drawn} trial={!!trial}/>
    <Choice tiles label="Seats" options={options} value={now} select={arrange} look={setSeen} say={message}/>
    <div className="arrRows">
      <Choice label="Armchairs face" options={faces} value={faced} select={turn} look={setTurnSeen} say={message}/>
      {chairs.length>0&&<Choice label="Armchair style" view={seeChairs} options={[{key:'upholstered',text:'Upholstered'},{key:'sling',text:'Oak sling'}]} value={look}
        select={v=>design(settle(house,{chairs:v}),`Armchairs: ${v==='sling'?'oak sling':'upholstered'}`)}/>}
      {distance!==undefined&&range&&range[1]>range[0]&&<Trial label="Sofa to table" value={distance} min={range[0]} max={range[1]} first={range[0]<=coffeeGap.usual&&range[1]>=coffeeGap.usual?coffeeGap.usual:undefined}
        preview={n=>tryOut(n===undefined?undefined:withGap(g,n))} commit={n=>settleAt(withGap(g,n),`Coffee table ${n} cm from the sofa`,'gap')}/>}
      {far!==undefined&&reach&&reach[1]-reach[0]>3&&<Trial label={screen!.k==='cinema'?'Sofa to screen':'Sofa to television'} value={far} min={reach[0]} max={reach[1]} preview={n=>tryOut(n===undefined?undefined:withDistance(g,n))} commit={n=>settleAt(withDistance(g,n),`Sofa ${n} cm from the ${screen!.k==='cinema'?'screen':'television'}`,'distance')}/>}
      <Choice label="Screen" view={screen?sit:undefined} options={[{key:'tv',text:'Television',no:stand('tv')},{key:'fire',text:'TV & fireplace',no:stand('fire')},{key:'film',text:'Cinema',no:stand('film')}]} value={kind} select={choose} say={message}/>
      {kind==='film'&&<div className="seg screenKeys" role="group" aria-label="Projection screen" aria-busy={state.cinemaBusy}>
        <button aria-pressed={down} onClick={()=>tour.project3d(down?'up':'down',screen!.id)}>{down?<ArrowUp/>:<ArrowDown/>}{down?'Raise screen':'Lower screen'}</button>
        <button aria-pressed={lit} onClick={()=>tour.project3d(lit?'down':'on',screen!.id)} title={down?undefined:'Lowers the screen as well'}><Power/>Projector {lit?'off':'on'}</button>
      </div>}
      {kind==='fire'&&<p className="stairNote">The stone and the height of the TV wall are in <button className="arrLink" onClick={()=>open('finishes')}>Finishes</button>.</p>}
    </div>
    <Views views={[{name:'Overview',show:overview},{name:'From sofa',title:'Sit down on the sofa',show:sit},...chairs.length?[{name:'Armchairs',show:seeChairs}]:[],{name:'Above',title:'Look down on the seats',show:()=>seeAbove(tour,level,[...members,...screen?[screen]:[]])}]}/>
    {(away.length>0||came.length>0)&&<p className="stairNote">{came.length>0&&`This arrangement brings in ${named(came,'a')}. `}{away.length>0&&`There is no room for ${named(away,'the')} now. `}“As planned” takes that back.</p>}
    {!free&&<p className="stairNote">You are changing layout {active}. The original stays as it is.</p>}
  </PanelFrame>;
}