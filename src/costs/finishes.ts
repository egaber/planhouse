import type { RoomUse } from '../house/model';
import { sum } from './areas';
import type { Pick,Project } from './bill';
import { n,whole,type Ledger,type Time } from './lines';
import type { Grades,Use } from './specs';
import { dry,netOf,roughUses,wet,type Gap } from './takeoff';

/** Rooms where people sleep or work, and which therefore get shutters. */
const quiet:readonly RoomUse[]=['bedroom','room','office'];
/** Rooms with an air conditioner of their own. */
const cooled:readonly RoomUse[]=['living','bedroom','room','office','gym','cinema','safe'];
const picked='הגימור נבחר במודל. המחיר הוא לפי רמת המפרט, לא הצעה למוצר הזה';
/** Sizes of a group of openings, such as "3×2.4 (2), 1.2×1.1". */
function sizes(gaps:readonly Gap[]){
  const found=new Map<string,number>();
  for(const g of gaps){const key=`${n(g.w,2)}×${n(g.h,2)}`;found.set(key,(found.get(key)??0)+1);}
  const list=[...found].map(([key,count])=>count>1?`${key} (${count})`:key);
  return `${gaps.length===1?'פתח אחד':`${gaps.length} פתחים`}, רוחב × גובה במטרים: ${list.slice(0,8).join(', ')}${list.length>8?' ועוד':''}`;
}

export function finishes({takeoff:t,amounts:a,factors:f,names,choices}:Project,b:Ledger,pick:Pick,grades:Grades,time:Time){
  const {levels,ground,grounds:yard,gross,fittings:fit}=t,above=a.storeys.slice(ground),below=a.storeys.slice(0,ground),home=above[0],basement=below.some(s=>s.level.gross>0);
  const count=fit.count,rooms=(test:(u:RoomUse)=>boolean,list=levels)=>sum(list,l=>l.floor.rooms.filter(r=>test(r.use)).length),chosen=(name?:string)=>name?{chosen:name,note:picked}:{};
  const wetRooms=rooms(wet)||Math.min(1,count('toilet','vanity','shower','bath')),wetFloor=sum(levels,l=>netOf(l,wet)),dryFloor=sum(above,s=>netOf(s.level,dry));
  const living=dryFloor+sum(above,s=>netOf(s.level,wet)),cellar=sum(below,s=>netOf(s.level,dry)),rough=sum(levels,l=>netOf(l,u=>roughUses.includes(u)));

  // ---------- Water ----------
  b.chapter='07';
  const kitchens=sum(fit.kitchens,v=>v),toilets=count('toilet'),vanities=count('vanity'),showers=count('shower'),tubs=count('bath'),taps=vanities+showers+tubs,washers=Math.max(1,count('washer'));
  b.add('cold','נקודות מים קרים','יח׳',toilets+taps+3*kitchens+washers+3,'plumbing','אסלות, כיורים, מקלחות, מטבח, כביסה וגינה',[['cold',1]]);
  b.add('hot','נקודות מים חמים','יח׳',taps+kitchens,'plumbing','כיורים, מקלחות ומטבח',[['hot',1]]);
  b.add('drains','נקודות ביוב ודלוחין','יח׳',toilets+taps+2*kitchens+washers+1,'plumbing','לפי הכלים במודל, ועוד כביסה',[['waste',1]]);
  const plumbed=levels.map((l,i)=>rooms(wet,[l])+fit.kitchens[i]),from=plumbed.findIndex(Boolean),stacks=Math.max(wetRooms||kitchens?1:0,...plumbed),height=sum(levels.slice(Math.max(0,from)),l=>l.rise)+1;
  b.add('stacks','קולטנים ואוורור','מ׳',stacks*height,'plumbing',`${stacks===1?'קולטן אחד':`${stacks} קולטנים`} × ${n(height)} מ׳, עד מעל הגג`,[['stack',1]]);
  b.add('manifolds','מחלקי מים','יח׳',Math.max(1,plumbed.filter(Boolean).length),'plumbing','אחד לכל קומה עם נקודות מים',[['manifold',1]],{extra:[{key:'pipeTest',n:1}]});
  b.add('gas','מערכת גז','בית',kitchens?1:0,'plumbing','כיריים ונקודת חוץ',[['gas',1]]);
  b.add('hotWater','מערכת מים חמים','בית',taps+kitchens?1:0,'sanitary','אחת לבית',pick('hotWater','set'),{spec:'hotWater'});
  b.add('wc','אסלות ומכלים סמויים','יח׳',toilets,'sanitary','לפי המודל',pick('sanitary','wc'),{spec:'sanitary'});
  b.add('vanity','ארונות רחצה, כיורים וברזים','יח׳',vanities,'sanitary','לפי המודל',pick('sanitary','van'),{spec:'sanitary'});
  b.add('bath','סוללות מקלחת וניקוז','יח׳',showers,'sanitary','לפי המודל',pick('sanitary','bath'),{spec:'sanitary'});
  b.add('screens','מקלחונים','יח׳',showers,'sanitary','לפי המודל',pick('sanitary','glass'),{spec:'sanitary'});
  b.add('tubs','אמבטיות','יח׳',tubs,'sanitary','לפי המודל',pick('sanitary','tub'),{spec:'sanitary'});

  // ---------- Openings ----------
  const gaps=levels.flatMap(l=>l.gaps.map(g=>({...g,k:l.k}))),size=(list:readonly Gap[])=>sum(list,g=>g.w*g.h);
  const panes=gaps.filter(g=>g.out&&['window','glazed','sliding'].includes(g.kind)&&!g.uses.includes('safe')),large=(g:Gap)=>g.sill<.1&&g.w>=1.8,tiny=(g:Gap)=>g.w*g.h<=1.05;
  const big=panes.filter(large),small=panes.filter(g=>!large(g)),shaded=panes.filter(g=>g.k>=0&&!tiny(g)),beds=shaded.filter(g=>g.k>0||g.uses.some(u=>quiet.includes(u))),lounge=shaded.filter(g=>!beds.includes(g)&&large(g));

  // ---------- Electricity ----------
  b.chapter='08';
  const wired=living+cellar*(grades.cellar==='low'?.35:.7)+sum(below,s=>netOf(s.level,wet))+rough*.35;
  const spots=whole(wired*(f.lightPoints+f.socketPoints)),pointHow=`${n(wired,0)} מ״ר × ${n(f.lightPoints+f.socketPoints,2)} נקודות`,share=(use:Use,k:number)=>use.map(([key,v])=>[key,v*k] as const);
  b.add('points','נקודות מאור ושקע: צנרת וחיווט','נק׳',spots,'electric',pointHow,share(pick('electric','point'),.65),{spec:'electric'});
  b.add('pointsEnd','נקודות מאור ושקע: אביזרים','נק׳',spots,'fixtures',pointHow,share(pick('electric','point'),.35),{spec:'electric'});
  const units=rooms(u=>cooled.includes(u),levels.slice(ground))||Math.ceil(living/25);
  b.add('power','נקודות כוח','נק׳',4*kitchens+washers+2+units+fit.lifts+(yard.pool?1:0)+(grades.shutters==='low'?0:beds.length),'electric','תנור, מדיח, כביסה, מזגנים, דוד ותריסים',[['powerPoint',1]]);
  b.add('data','נקודות תקשורת','נק׳',whole(wired*f.dataPoints),'electric',`${n(wired,0)} מ״ר × ${f.dataPoints}`,[['dataPoint',1]]);
  b.add('panels','לוח ראשי, קו הזנה והכנה לטעינת רכב','בית',1,'electric','תלת־פאזי',[['panel',1],['mainLine',1],['ev',1]]);
  b.add('smart','אינטרקום, אבטחה ובית חכם','בית',1,'fixtures','לפי רמת המפרט',pick('electric','low'),{spec:'electric'});
  const sunny=t.roof.pitched||sum(levels,l=>l.roof);
  b.add('solar','מערכת סולארית','קו״ט',sunny&&Math.min(15,Math.max(3,Math.round(sunny*.45/5))),'fixtures','כ־5 מ״ר לכל קו״ט, על קצת פחות ממחצית הגג',[['solar',1]],{optional:true});

  // ---------- Climate ----------
  b.chapter='15';
  b.add('airPipes','מיזוג: צנרת, תעלות וניקוז','מ״ר',living,'hvac','שטח הקומות שמעל הקרקע',share(pick('climate','air'),.4),{spec:'climate',extra:[{key:'acDrain',n:units}]});
  b.add('airUnits','מיזוג: יחידות והפעלה','מ״ר',living,'acUnits','שטח הקומות שמעל הקרקע',share(pick('climate','air'),.6),{spec:'climate'});
  b.add('fans','מפוחים לחדרים רטובים','יח׳',wetRooms,'hvac','חדרי רחצה, שירותים וכביסה',[['fan',1]]);
  b.add('heatWet','חימום רצפה בחדרי רחצה','מ״ר',wetFloor,'floor','שטח החדרים הרטובים',pick('climate','wet'),{spec:'climate'});
  b.add('heatDry','חימום תת־רצפתי בכל הבית','מ״ר',dryFloor,'floor','שטח הריצוף היבש',pick('climate','dry'),{spec:'climate',extra:pick('climate','pump').map(([key,k])=>({key,n:k}))});

  // ---------- Plaster and facades ----------
  b.chapter='09';
  const tiles=sum(a.storeys,s=>s.tiles),walls=sum(above,s=>s.plaster),ceilings=sum(above,s=>s.level.ceiling),front=sum(above,s=>s.facade),overhang=sum(levels,l=>l.overhang);
  b.add('plaster','טיח פנים על קירות','מ״ר',walls+tiles,'plaster','שני צדי הקירות פחות פתחים, כולל בסיס לחיפוי',[['plasterIn',1]]);
  b.add('ceilings','טיח תקרות','מ״ר',ceilings*.75,'plaster','תקרות הקומות שמעל הקרקע, ללא אזורי הגבס',[['plasterCeil',1]]);
  b.add('facade','חזיתות: טיח, בידוד וגמר','מ״ר',front,'facade',`היקף הקומות × הגובה מרצפה לרצפה, פחות פתחים${t.roof.gables?' ועוד הגמלונים':''}`,pick('facade','wall').slice(0,2),{spec:'facade',extra:[{key:'scaffold',n:front*1.25}],...chosen(choices.exterior)});
  b.add('render',overhang?'שליכט לחזיתות ולתקרות חוץ':'שליכט לחזיתות','מ״ר',front+overhang,'render',overhang?'כולל תחתית החלקים התלויים':'שטח החזיתות',pick('facade','wall').slice(2),{spec:'facade',extra:[{key:'plasterOut',n:overhang}]});
  // A stone chosen for the facade covers the whole ground floor instead of the share in the specification.
  if(choices.stone)b.add('stone','חיפוי אבן בקומת הקרקע','מ״ר',home?.facade??0,'render','חזית קומת הקרקע פחות פתחים, לפי הבחירה בפאנל האבן. מחיר ממוצע, לא הצעה לאבן הזאת',[['stone',1]],{chosen:choices.stone});
  else b.add('stone','חיפוי אבן בחזית','מ״ר',front*pick('facade','stone')[0][1],'render','אחוז מהחזית לפי המפרט',[['stone',1]],{spec:'facade'});
  b.add('wellRender','טיח וצבע בחצרות האנגליות','מ״ר',a.wellFace,'render','קירות החצרות',[['plasterOut',.7],['renderLow',1]]);

  // ---------- Sealing ----------
  b.chapter='05';
  const terraces=above.slice(1).map(s=>s.level),deck=sum(terraces,l=>l.net.terrace??0),roofs=sum(levels,l=>l.roof);
  b.add('wetSeal','איטום חדרים רטובים','מ״ר',wetFloor*2.3,'wetSeal','רצפה וקירות מקלחת, כ־2.3 משטח הרצפה',[['wetSeal',1]],{extra:[{key:'flood',n:wetRooms}]});
  b.add('terraces','מרפסות: איטום וריצוף','מ״ר',deck,'terraces','שטח המרפסות שמעל קומת הקרקע',pick('terraces','m2'),{spec:'terraces',extra:[{key:'flood',n:rooms(u=>u==='terrace',terraces)}],...chosen(choices.terrace)});
  b.add('flatRoof','גג שטוח: שיפועים, איטום ובידוד','מ״ר',roofs,t.roof.pitched?'terraces':'roof','הגג שאין מעליו קומה או מרפסת',pick('terraces','roof'),{spec:'terraces',extra:[{key:'flood',n:1}]});

  // ---------- Floors and tiles ----------
  b.chapter='10';
  const cut=1+f.tileWaste/100,tile=(u:Use)=>u.map(([k,v])=>[k,/^(tile(Low|Mid|High)|wallTile)/.test(k)?v*cut:v] as const);
  for(const {level:{k,floor},level} of above)b.add(`floor${k}`,`ריצוף, ${names[ground+k]}`,'מ״ר',netOf(level,dry),'floor',`שטח נטו, ${f.tileWaste}% פחת בחומר`,tile(pick('floor','m2')),{spec:'floor',...chosen(choices.floor(floor.id))});
  b.add('skirting','פנלים','מ׳',sum(above,s=>s.skirting),'floor','אורך הקירות ללא דלתות וחדרים רטובים',pick('floor','edge'),{spec:'floor'});
  b.add('wetFloor','ריצוף חדרים רטובים','מ״ר',wetFloor,'wetTiles','שטח נטו',tile(pick('wetTiles','floor')),{spec:'wetTiles',extra:[{key:'screed',n:wetFloor}]});
  b.add('wetWalls','חיפוי קירות בחדרים רטובים','מ״ר',tiles,'wetTiles',`קירות עד ${n(f.tileHeight)} מ׳, פחות פתחים`,tile(pick('wetTiles','wall')),{spec:'wetTiles'});
  b.add('treads','חיפוי מדרגות','יח׳',a.stairs.treads+whole(a.stairs.landing*2.2),'stairs',`${a.stairs.treads} שלחים${a.stairs.landing?' ומשטחי ביניים':''}`,pick('stairs','tread'),{spec:'stairs',...chosen(choices.steps)});
  b.add('sills','אדני חלונות','מ׳',sum(panes.filter(g=>g.sill>.1),g=>g.w+.1),'stairs','רוחב החלונות',[[grades.floor==='high'?'sillHigh':'sillLow',1]]);
  b.add('cellarFloor','גמר רצפת מרתף','מ״ר',cellar,'floor','שטח נטו',tile(pick('cellar','floor')),{spec:'cellar'});
  b.add('cellarWalls','גמר קירות מרתף','מ״ר',sum(below,s=>s.plaster),'paint1','שטח הקירות בפנים',pick('cellar','wall'),{spec:'cellar'});
  b.add('cellarAir','מיזוג המרתף','מ״ר',cellar,'acUnits','שטח נטו',pick('cellar','air'),{spec:'cellar'});
  b.add('cellarBath','חדר רחצה במרתף','יח׳',basement&&!rooms(u=>u==='bath',levels.slice(0,ground))?1:0,'sanitary','אין חדר רחצה במרתף בתוכנית. נכלל רק במפרט הגבוה',pick('cellar','bath'),{spec:'cellar'});
  b.add('roughFloor','רצפת חניה מקורה וחדרי מכונות','מ״ר',rough,'floor','שטח נטו',[['epoxy',1]]);

  // ---------- Ceilings and paint ----------
  b.chapter='22';
  b.add('gypsumWet','תקרות גבס בחדרים רטובים','מ״ר',wetFloor,'gypsum','שטח החדרים',pick('ceilings','wet'),{spec:'ceilings'});
  if(home&&!home.level.vaulted){
    b.add('gypsum','תקרות גבס בקומת הקרקע','מ״ר',netOf(home.level,dry),'gypsum','חלק מהשטח לפי המפרט',pick('ceilings','living'),{spec:'ceilings'});
    b.add('edges','סינרים ותאורה סמויה','מ׳',home.skirting,'gypsum','אורך קירות קומת הקרקע, לפי המפרט',pick('ceilings','edge'),{spec:'ceilings'});
  }
  b.chapter='11';
  b.add('paint','שפכטל וצבע','מ״ר',walls+ceilings,'paint1','קירות ותקרות, ללא חיפויים',share(pick('walls','wall'),.8),{spec:'walls',...chosen(choices.wall)});
  b.add('paintEnd','צבע סופי ותיקונים','מ״ר',walls+ceilings,'paint2','20% מהמחיר, אחרי ההתקנות',share(pick('walls','wall'),.2),{spec:'walls'});

  // ---------- Windows and doors ----------
  b.chapter='12';
  b.add('vitrines','ויטרינות','מ״ר',size(big),'windows',sizes(big),pick('windows','big'),{spec:'windows',...chosen(choices.glazing)});
  b.add('windows','חלונות ודלתות זכוכית','מ״ר',size(small),'windows',sizes(small),pick('windows','small'),{spec:'windows',...chosen(choices.window)});
  b.add('shutBeds','תריסים בחדרי השינה ובקומות העליונות','מ״ר',size(beds)*1.1,'windows','שטח הפתחים ועוד 10% לארגז',pick('shutters','bed'),{spec:'shutters'});
  b.add('shutLiving','תריסים לוויטרינות בקומת הקרקע','מ״ר',size(lounge)*1.1,'windows','רק במפרט הגבוה',pick('shutters','living'),{spec:'shutters'});
  b.add('nets','רשתות נגד יתושים','מ״ר',size(panes),'windows','חצי מכל פתח',pick('shutters','net'),{spec:'shutters'});
  const partitions=gaps.filter(g=>!g.out&&['window','glazed','sliding'].includes(g.kind));
  b.add('partitions','מחיצות ודלתות זכוכית בפנים הבית','מ״ר',size(partitions),'windows',sizes(partitions),[['belgian',1]]);
  b.add('safeAir','מערכת סינון ובדיקות לממ״ד','קומפ׳',rooms(u=>u==='safe'),'tests','אחרי טיח ואטימות',[['filter',1],['safeTest',1]]);

  b.chapter='06';
  const inner=gaps.filter(g=>!g.out&&(g.kind==='door'||g.kind==='double')&&!g.uses.includes('safe')),pairs=inner.filter(g=>g.kind==='double').length,entries=gaps.filter(g=>g.kind==='entrance').length;
  b.add('doors','דלתות פנים','יח׳',inner.length+pairs,'doors',`לפי המודל${pairs?`. דלת כפולה נספרת כשתי כנפיים (${pairs})`:''}${rooms(u=>u==='safe')?'. דלת הממ״ד בסעיף נפרד':''}`,pick('doors','inner'),{spec:'doors',...chosen(choices.doors)});
  b.add('hidden','תוספת לדלת סמויה','יח׳',inner.length?1:0,'doors','להפעיל אם דלת משתלבת בקיר, ולעדכן את המספר',[['hidden',1]],{optional:true});
  b.add('entries',entries===1?'דלת כניסה':'דלתות כניסה','יח׳',entries,'doors','לפי המודל',pick('doors','entry'),{spec:'doors',...chosen(choices.entry)});

  // ---------- Kitchen, wardrobes and rails ----------
  b.chapter='30';
  const runs=fit.width('kitchen'),isles=fit.width('island');
  b.add('kitchen','ארונות מטבח','מ׳',runs&&runs+fit.width('fridge'),'kitchen','אורך הארונות והמקרר במודל',pick('kitchen','run'),{spec:'kitchen',...chosen(choices.kitchen)});
  b.add('islands',count('island')>1?'איים':'אי','מ׳',isles,'kitchen','אורך האי במודל',pick('kitchen','isle'),{spec:'kitchen'});
  b.add('worktops','משטחי עבודה','מ׳',runs*.75+isles*1.6,'kitchen','75% מהארונות, אי לפי 1.6 מרוחב רגיל',pick('kitchen','top'),{spec:'kitchen',...chosen(choices.counter)});
  b.add('sinks','כיורי מטבח וברזים','יח׳',fit.sinks,'kitchen',fit.sinks>1?'לפי המודל':'אחד במטבח',pick('kitchen','sink'),{spec:'kitchen'});
  b.add('wardrobes','ארונות קיר','מ״ר',fit.width('closet','entryCloset')*f.closetHeight,'wardrobes',`אורך הארונות במודל × ${n(f.closetHeight)} מ׳`,pick('wardrobes','m2'),{spec:'wardrobes'});
  b.chapter='19';
  b.add('stairRails',t.stairs.flights.length?'מעקות מדרגות':'מעקות סביב פתחים ברצפה','מ׳',t.stairs.rail,'rails','אורך המהלכים ושולי הפתחים',pick('stairs','rail'),{spec:'stairs',...chosen(choices.rail)});
  b.add('balconyRails','מעקות מרפסות','מ׳',t.balustrade,'rails','מעקות הזכוכית במודל',pick('stairs','balcony'),{spec:'stairs'});
  b.chapter='34';
  b.add('fire','גלאי עשן, מטפה וגלגלון','בית',1,'fixtures','דרישת כיבוי אש לטופס 4',[['fireKit',1]]);

  // ---------- Yard ----------
  b.chapter='57';
  const sewer=yard.front+yard.house.d,glazed=sum(big.filter(g=>g.k===0),g=>g.w);
  b.add('sewer','קו ביוב ושוחות עד הרחוב','מ׳',sewer,'utilities','לעומק הבית ועד הרחוב',[['sewer',1]],{extra:[{key:'manhole',n:1+Math.ceil(sewer/13)}]});
  b.add('water','קווי מים לחצר','מ׳',yard.depth,'utilities','מהמונה לבית ולגינה',[['waterLine',1]]);
  b.add('yardDrain','ניקוז חצר','מ׳',yard.house.d+glazed,'utilities',glazed?'תעלות ליד הוויטרינות ולאורך הבית':'לאורך הבית',[['yardDrain',1]]);
  b.chapter='44';
  b.add('niches','נישות מונים','בית',1,'utilities','חשמל, מים, גז ותקשורת',[['niche',1]]);
  b.add('streetWall','חומה בחזית','מ׳',yard.streetWall,'fences','רוחב המגרש פחות השערים',[['streetWall',1]]);
  b.add('gardenWalls','חומות בחצר','מ׳',yard.walls,'fences','החומות שמצוירות בתוכנית',pick('yard','fence'),{spec:'yard'});
  b.add('fences','גדרות עם השכנים','מ׳',yard.fence,'fences',yard.walls?'שלושה צדי המגרש, פחות החומות המצוירות':'שלושה צדי המגרש',pick('yard','fence'),{spec:'yard',note:'אם כבר עומדת גדר, או שהשכנים משתתפים, להקטין את הכמות'});
  b.add('wallFix','תיקון חומה קיימת','מ׳',yard.depth,'fences','להפעיל אם עומדת חומה בצד אחד, ולהקטין את אורך הגדרות',[['wallFix',1]],{optional:true});
  b.add('gates','פשפש, אינטרקום ונישת אשפה','יח׳',1,'fences','כניסה אחת מהרחוב',[['gate',1]],{extra:[{key:'bins',n:1}]});
  b.chapter='40';
  b.add('parking',yard.spaces===1?'חניה ושביל כניסה':`${yard.spaces} חניות ושביל כניסה`,'מ״ר',yard.driveway,'paving','מקומות החניה והדרך אליהם, כמו בתכנית הגינה',pick('yard','park'),{spec:'yard'});
  b.add('paving','שבילים ומשטחי חוץ','מ״ר',yard.paving,'paving','המגרש פחות בית, צמחייה, דק, בריכה וחניות',pick('yard','pave'),{spec:'yard'});
  b.add('gardenDeck','דק עץ בגינה','מ״ר',yard.deck,'paving','לפי פריסת הגינה שנבחרה',[['deckTileHigh',1]]);
  const {pergola,pool}=yard;
  if(pergola)b.add('pergola','פרגולה','מ״ר',pergola.w*pergola.d,'paving',`${n(pergola.w,2)}×${n(pergola.d,2)} מ׳, לפי פאנל הפרגולה`,[['pergola',1]],chosen(choices.pergola));
  b.add('outKitchen','מטבח חוץ','קומפ׳',count('outdoorKitchen'),'paving','לפי המודל',[['outKitchen',1]]);
  b.chapter='41';
  b.add('garden','גינון, השקיה ותאורה','מ״ר',yard.green,'garden','שטח הדשא והערוגות, לפי פריסת הגינה',pick('garden','m2'),{spec:'garden'});
  if(pool){
    b.chapter='60';
    b.add('poolSkin','איטום וחיפוי בריכה','מ״ר',pool.w*pool.d+2*(pool.w+pool.d)*f.poolDepth,'poolFinish',`רצפה וקירות בעומק ממוצע ${n(f.poolDepth)} מ׳`,pick('pool','skin'),{spec:'pool'});
    b.add('poolKit','ציוד בריכה','קומפ׳',1,'poolFinish','משאבה, סינון ותאורה',pick('pool','kit'),{spec:'pool'});
    b.add('poolFence','גדר בטיחות לבריכה','מ׳',2*(pool.w+pool.d)+1,'poolFinish','היקף הבריכה',[['poolFence',1]]);
    b.add('poolCover','כיסוי חשמלי לבריכה','קומפ׳',1,'poolFinish','במקום גדר',[['poolCover',1]],{optional:true});
  }
  b.chapter='17';
  b.add('lift','מעלית ביתית','יח׳',fit.lifts,'fixtures','לפי המודל. דורשת פיר מראש בשלד',[['lift',1]]);

  // ---------- Site and moving in ----------
  b.chapter='00';
  b.add('campEnd','מכולה, שירותים, מים וחשמל בגמרים','חודש',time.finish,'finishRun','משך הגמרים בלוח הזמנים',[['container',.6],['toilet',1],['utilities',1]]);
  b.add('wasteEnd','פינוי פסולת בגמרים','מכולה',Math.ceil(gross*f.debris*.6/8),'finishRun',`${n(gross,0)} מ״ר × ${f.debris} מ״ק × 60%`,[['debris',1]]);
  b.chapter='90';
  b.add('movein','גופי תאורה ומוצרי חשמל','בית',1,'movein','סט אחד לבית',pick('movein','set'),{spec:'movein'});
  b.add('clean','ניקיון לפני כניסה','מ״ר',gross,'clean','כל השטח הבנוי',[['clean',1]]);
  b.add('move','הובלת דירה','בית',1,'movein','משפחה אחת',[['move',1]]);
  b.add('furnish','ריהוט, וילונות ואביזרים','מ״ר',living,'movein','1,000–1,500 ₪ למ״ר לפי מדריכי בנייה',[['furnish',1]],{optional:true});
  b.add('rent','שכר דירה בזמן הבנייה','חודש',time.all,'living','מתחילת העבודות עד הכניסה',[['rent',1]],{optional:true});
}
