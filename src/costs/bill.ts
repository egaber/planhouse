import type { House } from '../house/model';
import { parapetHeight } from '../house/roof';
import { measure,type Amounts,type Concrete } from './amounts';
import { sum } from './areas';
import type { Factors } from './assumptions';
import { choicesOf,floorNames,within,type Choices } from './choices';
import { finishes } from './finishes';
import { Ledger,n,type Line,type Mix,type Part,type Time } from './lines';
import { slot,type Grades,type SpecId } from './specs';
import type { StageId } from './stages';
import { takeoff,type Takeoff } from './takeoff';

/** Everything a bill is made from, apart from the specification. */
export interface Project {takeoff:Takeoff;amounts:Amounts;factors:Factors;names:readonly string[];choices:Choices}
export function projectOf(house:House,factors:Factors):Project{
  const t=takeoff(house);
  return {takeoff:t,amounts:measure(t,factors),factors,names:floorNames(house),choices:choicesOf(house)};
}
export interface Bill {lines:Line[];mixes:Mix[];pours:number;trucks:number;soilTrips:number;haul:number}
export type Pick=(id:SpecId,name:string)=>ReturnType<typeof slot>;

export function bill(p:Project,grades:Grades,time:Time):Bill{
  const b=new Ledger(p.factors),pick:Pick=(id,name)=>slot(id,grades[id],name);
  if(!p.takeoff.gross)return {lines:[],mixes:[],pours:0,trucks:0,soilTrips:0,haul:0};
  const ground=shell(p,b,pick,time);
  b.section='finish';
  finishes(p,b,pick,grades,time);
  b.section='soft';
  fees(p,b,time);
  return {lines:b.lines,mixes:b.mixes,pours:b.pours,...ground};
}

const face=(c:Concrete):Part[]=>{const n=c.form+1.5*c.oneSided;return [{key:'formWall',n},{key:'formWallWork',n}];};
const forms=(kind:'formBeam'|'formSlab',n:number):Part[]=>[{key:kind,n},{key:`${kind}Work`,n}];
const wideBeam=.22;
function shell({takeoff:t,amounts:a,factors:f,names}:Project,b:Ledger,pick:Pick,time:Time){
  const {levels,ground,grounds:yard,gross}=t,drawn=levels.filter(l=>l.gross>0),below=drawn.filter(l=>l.k<0),above=drawn.filter(l=>l.k>=0),basement=below.length>0,several=below.length>1;
  const party=levels.some(l=>l.runs.some(r=>r.party)),storeys=drawn.length,waste=1+f.concreteWaste/100,base=a.raft.area+a.plinth.area,name=(k:number)=>names[ground+k];
  const {shoring}=a;

  b.chapter='00';
  b.add('fence','גדר אתר, שער ושילוט','מ׳',yard.width+2*yard.front,'setup',`חזית המגרש, ${n(yard.width)} מ׳, ושתי פאות עד קו הבית`,[['siteFence',1]],{extra:[{key:'siteGate',n:1}]});
  b.add('tempPower','חשמל ומים זמניים','קומפ׳',1,'setup','חיבור אחד לאתר',[['tempPower',1]]);
  b.add('survey','מודד: סימון, מפלסים ובדיקת שלד','ביקור',3+storeys+(shoring?1:0),'shellRun',`גבולות, ${shoring?'דיפון, ':''}רפסודה, ${storeys===1?'קומה אחת':`${storeys} קומות`} וגג`,[['surveyor',1]]);
  b.add('neighbours','תיעוד בתי השכנים לפני החפירה','קומפ׳',basement||party?1:0,'setup',party?`הבית צמוד לבית השכן${basement?', והחפירה יורדת לידו':''}`:'החפירה עמוקה וקרובה לבתים שמסביב',[['neighbours',1]]);
  b.add('camp','מכולה, שירותים, מים וחשמל','חודש',time.shell,'shellRun','משך השלד בלוח הזמנים',[['container',1],['toilet',1],['utilities',1]]);
  b.add('foreman','מנהל עבודה בשלד','חודש',time.shell,'shellRun','משך השלד בלוח הזמנים',[['foreman',1]]);
  b.add('safety','בטיחות: ממונה, מעקות ומיגון פתחים','חודש',time.shell,'shellRun','משך השלד בלוח הזמנים',[['safety',1]]);
  b.add('hoist','מנוף או מניטו להרמות','יום',Math.ceil(gross/25),'shellRun',`יום לכל 25 מ״ר מתוך ${n(gross,0)} מ״ר`,[['hoist',1]]);
  b.add('crane','עגורן קבוע במקום מנוף יומי','חודש',Math.max(1,time.shell-2),'shellRun','מההקמה עד הגג',[['crane',1]],{optional:true,note:'אם מפעילים, כדאי לכבות את שורת המנוף'});
  b.add('guard','מצלמות ומוקד לילה','חודש',time.all,'supervision','כל תקופת הבנייה',[['guard',1]],{optional:true});
  b.add('wasteShell','פינוי פסולת בשלד','מכולה',Math.ceil(gross*f.debris*.4/8),'shellRun',`${n(gross,0)} מ״ר × ${f.debris} מ״ק × 40%, מכולה של 8 מ״ק`,[['debris',1]]);

  b.chapter='24';
  b.add('clear','ניקוי צמחייה ויישור המגרש','מ״ר',yard.area,'clear','שטח המגרש',[['clear',1]]);
  b.add('trees','כריתה או העתקה של עצים','יח׳',yard.trees,'clear','הערכה, עץ לכל 175 מ״ר מגרש. לפי סקר עצים',[['tree',1]]);
  b.add('demolish','הריסת מבנה קיים','מ״ר',150,'clear','להפעיל אם עומד מבנה במגרש, ולעדכן את השטח',[['demolish',1]],{optional:true,extra:[{key:'cutoff',n:1}]});

  b.chapter='01';
  const haul=Math.max(0,a.dig-a.backfill)*f.swell,soilTrips=Math.ceil(haul/f.soilTruck),{pool}=yard,poolDig=pool?pool.w*pool.d*(f.poolDepth+.45)*1.6+14:0;
  b.add('dig',basement?'חפירת מרתף':'חפירה ליסודות','מ״ק',a.dig,'dig',basement?
    `${n(a.pit)} מ״ר × ${n(a.depth,2)} מ׳ עומק${several?', פחות מזה מחוץ למרתף התחתון':''}, ועוד ${f.slope}% לרמפה ולשיפועים${a.plinth.area?`. בלי מרתף: ${n(a.plinth.area)} מ״ר בחפירה רדודה`:''}`:
    `${n(a.pit)} מ״ר × ${n(a.depth,2)} מ׳ עומק`,[['dig',1]]);
  b.add('haul','הובלת עפר והטמנה','מ״ק',haul,'dig',a.backfill?`(${n(a.dig,0)} חפירה − ${n(a.backfill,0)} למילוי) × ${f.swell} תפיחה, ${f.soilTruck} מ״ק במשאית`:`${n(a.dig,0)} חפירה × ${f.swell} תפיחה, ${f.soilTruck} מ״ק במשאית`,
    [['soilDump',1]],{extra:[{key:'soilTrip',n:soilTrips}]});
  b.add('underpin','חפירה במקטעים ליד הבית השכן','מ׳',a.neighbour,'dig','אורך המרתף בצד הצמוד לשכן',[['underpin',1]],{note:'תוכנית הביסוס של השכן קובעת אם צריך חיזוק'});
  b.add('trim','חפירה עדינה ויישור תחתית','מ״ר',base,'base','שטח הרפסודה',[['digFine',1]]);
  b.add('subbase','מצע סוג א׳ מהודק','מ״ק',base*f.subbase*1.15,'base',`${n(base)} מ״ר × ${f.subbase} מ׳ × 1.15`,[['base',1],['compact',1]],{extra:[{key:'soilTest',n:2}]});
  b.add('backfill','מילוי חוזר סביב המרתף','מ״ק',a.backfill,'backfill','נפח החפירה פחות נפח המרתף',[['fill',1]],{extra:[{key:'soilTest',n:3}]});
  b.add('termite','הדברת טרמיטים','מ״ר',base,'lean','שטח הרפסודה',[['termite',1]]);
  b.add('poolDig','חפירת בריכה וחדר מכונות','מ״ק',poolDig,'poolShell','נפח הבריכה, הקירות ומרווח עבודה',[['dig',1.6],['soilDump',f.swell]],{extra:[{key:'soilTrip',n:Math.ceil(poolDig*f.swell/f.soilTruck)}]});

  b.chapter='23';
  const piles=Math.ceil(shoring/f.pileEvery),pileArea=Math.PI*.25**2,pileVolume=piles*f.pileLength*pileArea,pileTrips=Math.ceil(pileVolume*1.12/f.mixer);
  b.add('rig','הגעת מכונת קידוח','קומפ׳',shoring?1:0,'piles','הבאה, הצבה ופינוי',[['rig',1]]);
  b.add('piles','כלונסאות דיפון בקוטר 50 ס״מ','מ׳',piles*f.pileLength,'piles',`${n(shoring)} מ׳ ÷ ${f.pileEvery} מ׳ = ${piles} כלונסאות × ${f.pileLength} מ׳`,[['drill50',1],['c30',pileArea*1.12]],
    {extra:[{key:'mixer',n:pileTrips},{key:'sonic',n:piles}],note:'ליד הגבול אין מקום לשיפוע חפירה. קונסטרוקטור ויועץ קרקע קובעים קוטר, עומק ומרווח'});
  if(piles){
    b.mixes.push({key:'piles',title:'כלונסאות דיפון',volume:pileVolume,kg:f.kgPile,steel:pileVolume*f.kgPile/1000,trips:pileTrips});
    b.reinforce('piles','כלובי ברזל לכלונסאות',pileVolume*f.kgPile/1000);
  }
  b.cast('cap','קורת ראש לכלונסאות',shoring*.30,'cap','אורך הדיפון × 50×60 ס״מ',1,f.kgPile,'קורת ראש',forms('formBeam',shoring*1.2));
  b.add('gunite','התזת בטון ויישור הדיפון','מ״ר',shoring*a.depth,'base','אורך הדיפון × עומק החפירה',[['gunite',1]]);
  b.add('bentonite','תוספת בנטוניט','מ׳',piles*f.pileLength,'piles','אם הקידוח קורס בחול או במים',[['bentonite',1]],{optional:true});
  const footings=Math.ceil(base/f.footings),footArea=Math.PI*.3**2;
  b.add('footings','כלונסאות ביסוס בקוטר 60 ס״מ','מ׳',footings*f.footingLength,shoring?'piles':'dig',`${footings} כלונסאות × ${f.footingLength} מ׳, אם דוח הקרקע לא מאפשר רפסודה`,
    [['drill60',1],['c30',footArea*1.12],['mixer',footArea*1.12/f.mixer],['rebar',footArea*.065],['bend',footArea*.065],['tie',footArea*.065]],
    {optional:true,extra:[{key:'sonic',n:footings},{key:'rig',n:shoring?0:1}],note:'אפשר אז להקטין את עובי הרפסודה בהנחות'});

  b.chapter='02';
  const leanTrips=Math.ceil(base*f.lean*waste/f.mixer),cellar='קירות מרתף וחצרות אנגליות',edgeOf=(list:typeof levels)=>sum(list,l=>l.baseEdge);
  b.add('lean','בטון רזה','מ״ק',base*f.lean,'lean',`${n(base)} מ״ר × ${f.lean} מ׳`,[['lean',waste],['pour',1]],{extra:[{key:'mixer',n:leanTrips},{key:'pump',n:1}]});
  b.cast('raft','רפסודה',a.raft.volume,'raft',`${n(a.raft.area)} מ״ר × ${f.raft} מ׳`,1,f.kgRaft,'רפסודה',[{key:'formEdge',n:edgeOf(below)}],
    {extra:[{key:'seal',n:a.raft.volume}],note:t.grounds.wells?'כולל חצרות אנגליות. יציקה רציפה אחת':'יציקה רציפה אחת'});
  // The part of the ground floor beside a basement is cast on the backfill, together with the slab next to it.
  b.cast('plinth',basement?'רפסודה בקומת הקרקע, מחוץ למרתף':'רפסודה',a.plinth.volume,basement?'slab-1':'raft',`${n(a.plinth.area)} מ״ר × ${f.groundRaft} מ׳`,1,f.kgRaft,basement?'תקרת מרתף':'רפסודה',
    [{key:'formEdge',n:edgeOf(above)}]);
  const wallNote='אורך × עובי × גובה מהמודל, פחות פתחים',stairs=t.stairs.flights,flightsAt=stairs.some(s=>s.level===ground)?0:(stairs[0]?.level??0)-ground;
  for(const s of a.storeys){
    const {level:{k,slab,slabEdge},height}=s,walls:StageId=`walls${k}`,own=several&&k<0?`, ${name(k)}`:'',tall=`גובה ${n(height,2)} מ׳`,floor=k<0?cellar:name(k);
    if(k<0){
      b.cast(`bwalls${k}`,`קירות מרתף חיצוניים${own}`,s.shell.volume,walls,`${wallNote}. ${tall}`,1,f.kgBasement,floor,face(s.shell),{extra:[{key:'seal',n:s.shell.volume}]});
      b.cast(`binner${k}`,`קירות מרתף פנימיים${own}`,s.bearing.volume,walls,wallNote,0,f.kgWall,floor,face(s.bearing));
      b.cast(`wells${k}`,`קירות חצרות אנגליות${own}`,s.wells.volume,walls,k===-1?'עד 20 ס״מ מעל פני הקרקע':wallNote,1,f.kgBasement,floor,face(s.wells),{extra:[{key:'seal',n:s.wells.volume}]});
    }else{
      const posts=s.blockRun?Math.ceil(s.blockRun/f.columnEvery)+4:0;
      b.cast(`walls${k}`,`קירות בטון ${within(name(k))}`,s.bearing.volume,walls,`קירות פנים בעובי 17.5 ס״מ ומעלה. ${wallNote}. ${tall}`,1,f.kgWall,floor,face(s.bearing));
      b.cast(`posts${k}`,`עמודים ${within(name(k))}`,posts*f.column*height,walls,`${posts} עמודים, אחד לכל ${f.columnEvery} מ׳ קיר בלוקים ובפינות`,s.bearing.volume?0:1,f.kgColumn,floor,forms('formBeam',posts*1.4*height));
    }
    if(!slab)continue;
    const stage:StageId=`slab${k}`,beams=(k<0?0:s.blockRun)+slab*f.spans,roof=`תקרת ${name(k)}`,group=roof+(k===flightsAt&&stairs.length?' ומדרגות':'');
    b.cast(`slab${k}`,`${roof}, ${n(f.slab*100,0)} ס״מ`,slab*f.slab,stage,`${n(slab)} מ״ר${stairs.length?' אחרי פתחי מדרגות':''} × ${f.slab} מ׳`,1,f.kgSlab,group,forms('formSlab',slab+slabEdge*(f.slab+.05)));
    b.cast(`beams${k}`,`קורות ב${roof}`,beams*wideBeam*f.beam,stage,`${n(beams)} מ׳ × 22×${n(f.beam*100,0)} ס״מ מתחת לתקרה`,0,f.kgBeam,group,forms('formBeam',beams*(2*f.beam+wideBeam)));
  }
  const belts=sum(a.storeys,s=>s.blockRun);
  b.cast('belts','חגורות ומשקופים בקירות בלוקים',belts*f.belt,'blocks',`${n(belts)} מ׳ × ${n(f.belt*1e4,0)} סמ״ר`,1,f.kgBelt,'חגורות',forms('formBeam',belts*.4));
  b.cast('stairs','מדרגות בטון',a.stairs.volume,`slab${flightsAt}`,`${stairs.length===1?'מהלך אחד':`${stairs.length} מהלכים`}, ${a.stairs.risers} רומים ברוחב ${n((stairs[0]?.w??0)*100,0)} ס״מ`,0,f.kgStair,`תקרת ${name(flightsAt)} ומדרגות`,[{key:'formStairWork',n:a.stairs.form}]);
  if(pool){
    const ring=2*(pool.w+pool.d)+1,volume=(pool.w+.5)*(pool.d+.5)*.25+ring*(f.poolDepth+.15)*.25+7,boards=ring*f.poolDepth*1.5+30;
    b.cast('pool','בריכה וחדר מכונות',volume,'poolShell',`${n(pool.w)}×${n(pool.d)} מ׳, רצפה וקירות 25 ס״מ, ועוד 7 מ״ק לחדר מכונות`,2,f.kgPool,'בריכה',[{key:'formWall',n:boards},{key:'formWallWork',n:boards}],{extra:[{key:'seal',n:volume}]});
  }

  b.chapter='59';
  const safe=levels.map(l=>l.floor.rooms.filter(r=>r.use==='safe').length),rooms=sum(safe,v=>v),safeArea=sum(levels,l=>l.net.safe??0),first=Math.max(0,safe.findIndex(Boolean));
  const safeWalls:Concrete={volume:sum(a.storeys,s=>s.safe.volume),form:sum(a.storeys,s=>s.safe.form),oneSided:sum(a.storeys,s=>s.safe.oneSided)},safeStage:StageId=`walls${levels[first].k}`;
  if(rooms){
    b.cast('safe','קירות ותוספת תקרה לממ״ד',safeWalls.volume+safeArea*f.safeSlab,safeStage,`${rooms>1?`${rooms} חדרים, `:''}${n(safeArea)} מ״ר נטו, קירות בטון של 20 ס״מ לפחות מכל הצדדים`,1,f.kgSafe,names[first],face(safeWalls));
    b.add('safeFit','דלת הדף, חלון ושרוולים','קומפ׳',rooms,safeStage,rooms>1?`${rooms} ממ״דים`:'ממ״ד אחד',[['blastDoor',1],['safeWindow',1],['safeSleeve',1]]);
  }else b.add('safeRoom','ממ״ד: תוספת להפיכת חדר קיים','קומפ׳',1,'walls0','לא מסומן ממ״ד בתוכנית',[['safeSecond',1]],{optional:true,note:'בבית חדש נדרש בדרך כלל מרחב מוגן. לברר עם האדריכל'});

  b.chapter='02';
  b.bars();

  b.chapter='05';
  b.add('sealBase','איטום מתחת לרפסודה','מ״ר',base,'sealBase','שטח הרפסודה',pick('seal','base'),{spec:'seal'});
  b.add('sealSide','איטום קירות מול הקרקע','מ״ר',a.soilFace,'sealSide','היקף המרתף × הגובה עד תחתית הרפסודה',pick('seal','side'),{spec:'seal'});
  b.add('waterStop','עצר מים בין הרפסודה לקירות','מ׳',edgeOf(below)*1.15,'raft','היקף המרתף ועוד 15% לתפרים',[['waterStop',1]]);
  b.add('drain','ניקוז היקפי','מ׳',Math.max(0,edgeOf(below)-a.neighbour),'sealSide',a.neighbour?'היקף המרתף, ללא הצד הצמוד לשכן':'היקף המרתף',[['drain',1]]);
  b.add('soakaway','בורות חלחול לחצרות האנגליות','יח׳',yard.wellCount,'sealSide','בור לכל חצר',[['soakaway',1]]);
  b.add('sump','בור שאיבה והתראת הצפה','יח׳',basement?1:0,'under','עם שתי משאבות',[['sump',1]]);
  b.add('buried','איטום תקרת מרתף מתחת לחצר','מ״ר',t.buried,'backfill','המרתף גדול מקומת הקרקע',pick('terraces','m2').slice(0,1));
  const roofs=sum(levels,l=>l.roof),up=sum(above,l=>l.rise),pipes=Math.max(2,Math.ceil(roofs/60));
  b.add('roofDrain','צינורות ניקוז לגג השטוח','מ׳',roofs?pipes*up:0,t.roof.pitched?'terraces':'roof',`${pipes} ירידות × ${n(up)} מ׳, אחת לכל 60 מ״ר גג`,[['gutter',1]]);

  b.chapter='04';
  for(const s of a.storeys){
    const {k}=s.level,load=(1+f.blockWaste/100)*2/85,parts=(name:string)=>pick('blocks',name).map(([key,v])=>[key,v*(1+f.blockWaste/100)] as const);
    b.add(`block${k}`,`קירות חוץ מבלוקים, ${name(k)}`,'מ״ר',s.block,'blocks','שטח קירות החוץ פחות פתחים',[...parts('outer'),['blockWork',1],['blockTrip',load]],{spec:'blocks'});
    b.add(`part${k}`,`מחיצות, ${name(k)}`,'מ״ר',s.partition,'blocks','שטח מחיצות פחות פתחים',[...parts('inner'),['partWork',1],['blockTrip',load/2]],{spec:'blocks'});
  }
  const rim=sum(levels,l=>l.parapet),heightOf=(top:boolean)=>top?parapetHeight:.30,rimArea=levels.reduce((k,l,i)=>k+l.parapet*heightOf(i===levels.length-1),0),high=rim?rimArea/rim:0;
  b.add('parapet','מעקה בלוקים בשפת הגג השטוח','מ׳',rim,'blocks',`היקף הגגות השטוחים, גובה ${n(high*100,0)} ס״מ`,[...pick('blocks','outer').map(([key,v])=>[key,v*high] as const),['blockWork',high],['plasterOut',2*high+.2],['renderLow',2*high+.2]],{spec:'blocks'});

  b.chapter='20';
  const {pitched,eave,pitch}=t.roof,falls=Math.max(2,Math.ceil(eave/12))*up;
  b.add('roofFrame','קורות וציפוי עץ','מ״ר',pitched,'roof',`שטח משופע ב־${n(pitch,0)}%, כולל בליטות`,[['roofFrame',1]]);
  b.add('roofCover','רעפים, יריעה ובידוד','מ״ר',pitched,'roof','שטח משופע',pick('roof','cover'),{spec:'roof'});
  b.add('gutter','מרזבים וצינורות הורדה','מ׳',pitched?eave+falls:0,'roof',`${n(eave)} מ׳ קווי גג ועוד ${n(falls)} מ׳ ירידות`,pick('roof','gutter'),{spec:'roof'});
  b.add('roofInfill','ביטון בין קורות הגג','מ׳',eave,'roof','אורך הקירות שנושאים את הקורות',[['roofInfill',1]]);

  b.chapter='19';
  b.add('grates','סבכות לחצרות האנגליות','מ״ר',yard.wells,'backfill','שטח החצרות',[['grate',1]]);
  b.chapter='07';
  b.add('underPipes','ביוב ושרוולים מתחת לרפסודה','בית',1,'under','לפני הברזל',[['underPipes',1]]);
  b.chapter='08';
  b.add('earthing','הארקת יסוד','בית',1,'under','מחוברת לברזל הרפסודה',[['earthing',1]]);
  const slabs=levels.filter(l=>l.slab),pipesAt=slabs.find(l=>l.k>=0)??slabs[0];
  if(pipesAt)b.add('slabPipes','צנרת חשמל בתקרות','מ״ר',sum(slabs,l=>l.slab),`slab${pipesAt.k}`,slabs.length>1?`שטח ${slabs.length} תקרות`:'שטח התקרה',[['slabPipes',1]]);
  b.chapter='00';
  b.add('lab','מעבדה: דגימות בטון ולחיצה','יציקה',b.pours,'shellRun','מספר ימי היציקה',[['labTest',1]]);
  return {haul,soilTrips,trucks:sum(b.mixes,m=>m.trips)+leanTrips};
}

function fees({takeoff:t}:Project,b:Ledger,time:Time){
  const {gross}=t,above=sum(t.levels.slice(t.ground),l=>l.gross);
  b.chapter='95';
  b.add('architect','אדריכל','מ״ר',above,'design','שטח מעל הקרקע',[['architect',1]]);
  b.add('interior','עיצוב פנים','מ״ר',above,'design','שטח מעל הקרקע',[['interior',1]],{optional:true});
  b.add('engineer','קונסטרוקטור','מ״ר',gross,'engineering','כל השטח הבנוי',[['engineer',1]]);
  b.add('soil','יועץ קרקע ומפה טופוגרפית','קומפ׳',1,'engineering','לפני תכנון הביסוס',[['soilReport',1],['permitSurvey',1]]);
  b.add('consultants','יועצי מערכות ובטיחות','קומפ׳',1,'engineering','תוכניות לכל תחום',[['consultants',1]]);
  b.add('lawyer','עורך דין','קומפ׳',1,'tender','חוזי קבלנים',[['lawyer',1]]);
  b.chapter='96';
  b.add('permit','אגרת בנייה','מ״ר',gross,'permit','כל השטח הבנוי. התעריף לשנת 2026',[['permit',1]]);
  b.add('waterFee','דמי הקמה למים ולביוב','מ״ר',gross,'permit','תעריף ארצי לצפיפות נמוכה',[['waterFee',1]]);
  b.add('levy','היטלי פיתוח עירוניים','מ״ר',gross,'permit','הערכה. ייתכן זיכוי על בנייה קודמת',[['levy',1]],{note:'הסכום האמיתי מופיע בדף ההיטלים של העירייה'});
  b.add('betterment','היטל השבחה','קומפ׳',1,'permit','לפי שומה, אם התוכנית השביחה את המגרש',[['betterment',1]],{optional:true});
  b.add('grid','חיבורי חשמל, מים, גז ותקשורת','בית',1,'grid','חיבור קבוע לבית',[['gridFee',1],['services',1]]);
  b.chapter='97';
  b.add('supervise','ניהול ופיקוח','חודש',time.all,'supervision','מתחילת העבודות עד הכניסה',[['supervise',1]]);
  b.add('visits','ביקורי מתכננים באתר','ביקור',b.pours+2,'supervision','כל יציקה, איטום ומסירה',[['visits',1]]);
  b.add('responsible','אחראי לביצוע ולביקורת','קומפ׳',1,'ready','מינוי חובה לפני תחילת העבודות',[['responsible',1]]);
  b.add('form4','מפת עדות, בודקים ותיק טופס 4','קומפ׳',1,'form4','תיק אחד לבית',[['asMade',1],['form4',1]],{extra:[{key:'pipesFilm',n:1},{key:'powerTest',n:1}]});
}
