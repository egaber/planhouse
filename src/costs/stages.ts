// Every stage depends only on stages above it.
// "raft+3" waits 3 calendar days after the raft ends; "floor~8" starts 8 working days after the floor starts.
export const phases={
  permit:'תכנון והיתר',site:'התארגנות וחפירה',cellar:'מרתף ויסודות',shell:'שלד',systems:'מערכות',envelope:'מעטפת',interior:'גמרים בפנים',yard:'חצר',handover:'בדיקות וכניסה',
} as const;
export type Phase=keyof typeof phases;
type Crew=readonly (readonly [string,number])[];
export interface Stage {phase:Phase;name:string;what:string;crew:Crew;after:readonly string[];min:number;tools?:string;check?:string;outdoor?:true;office?:true;fixed?:true}
const t=(phase:Phase,name:string,crew:Crew,after:string,min:number,what:string,o:Partial<Stage>={}):Stage=>
  ({phase,name,crew,after:after?after.split(' '):[],min,what,...o});
const out={outdoor:true} as const,office={office:true,fixed:true} as const;

/** Work on one storey: its walls and the slab above it. 0 is the ground floor, -1 the basement below it. */
type StoreyStage=`walls${number}`|`slab${number}`;
type FixedStage='design'|'engineering'|'permit'|'tender'|'ready'|'setup'|'clear'|'dig'|'base'|'lean'|'sealBase'|'under'|'raft'|'roof'|'blocks'|'shellDone'
  |'frames'|'plumbing'|'electric'|'hvac'|'roughDone'|'facade'|'plaster'|'windows'|'render'|'floor'|'gypsum'|'paint1'|'doors'|'fixtures'|'acUnits'|'paint2'
  |'utilities'|'fences'|'paving'|'garden'|'tests'|'form4'|'grid'|'clean'|'movein';
type PartStage='piles'|'cap'|'sealSide'|'backfill'|'poolShell'|'terraces'|'wetSeal'|'wetTiles'|'stairs'|'kitchen'|'wardrobes'|'rails'|'sanitary'|'poolFinish';
export type StageId=FixedStage|PartStage|StoreyStage;
/** What decides which stages a house needs: its storeys from the lowest up, and the work in its bill. */
export interface Build {
  gross:number;
  storeys:readonly {k:number;name:string;area:number;/** A slab closes it. */slab:boolean;safe:boolean;overhang:boolean;terrace:boolean;wells:boolean}[];
  /** Stands against the house next door. */
  attached:boolean;
  lines:readonly {key:string;stage:string}[];
}

/** All stages in order. The last value tells whether this house has the part they are for. */
function plan({gross,storeys,attached,lines}:Build):[StageId,Stage,boolean?][]{
  const has=(key:string)=>lines.some(l=>l.key===key),needs=(stage:StageId)=>lines.some(l=>l.stage===stage);
  const below=storeys.filter(s=>s.k<0),above=storeys.filter(s=>s.k>=0),basement=below.length>0,wells=below.some(s=>s.wells);
  const slabs=above.filter(s=>s.slab),first=slabs[0],last=slabs[slabs.length-1],top=above[above.length-1];
  const shoring=has('piles'),pitched=has('roofFrame'),stairs=has('stairs'),terraces=has('terraces'),safe=has('safe'),parking=has('parking');
  // The shortest times are those of a house of 640 m². A smaller one needs less, but drying and curing still take their time.
  const pace=(area:number,usual:number)=>Math.min(1,Math.max(.4,Math.sqrt(area/usual))),days=(min:number)=>Math.max(1,Math.ceil(min*pace(gross,640)));
  const storey=(s:Build['storeys'][number],i:number):[StageId,Stage][]=>{
    const {k}=s,under=storeys[i-1],over=storeys[i+1],from=under?`${under.slab?'slab':'walls'}${under.k}+3`:'raft+3',short=(min:number)=>Math.max(2,Math.ceil(min*pace(s.area,185)));
    const name=k<0&&below.length===1?'מרתף':s.name,site={...out,tools:'תבניות, מנוף, משאבה'};
    const walls=k<0?t('cellar',`קירות ${name}${s.wells?' וחצרות אנגליות':''}`,[['טפסנים',6],['ברזלנים',3]],from,short(10),
        `ברזל, תבניות משני הצדדים, שרוולים ויציקה בשתי מנות.${attached?' מול הבית השכן התבנית חד־צדדית.':''}`,{...site,check:'ברזל, שרוולים ועצר מים לפני סגירה'}):
      !s.slab?t('shell',`${name}: קירות מתחת לגג`,[['טפסנים',5],['ברזלנים',2]],from,short(5),'קירות בשיפוע, חגורה עליונה ועוגנים לקורות הגג.',{...site,check:'גובה הרכס לפי מודד'}):
      s.safe?t('shell',`${name}: קירות, עמודים וממ״ד`,[['טפסנים',6],['ברזלנים',3]],from,short(7),'קירות נושאים, עמודים, ארבעת קירות הממ״ד עם משקוף דלת ההדף והחלון.',{...site,check:'מפקח לפני יציקת הממ״ד'}):
      t('shell',`${name}: קירות ועמודים`,[['טפסנים',6],['ברזלנים',3]],from,short(5),`קירות נושאים${stairs?', עמודים ומדרגות':' ועמודים'}.`,site);
    if(!s.slab)return [[`walls${k}`,walls]];
    const parts=['קורות מעל הפתחים הגדולים',over?.overhang&&'החלק שבולט מעל הקומה שמתחת',over?.terrace&&'הנמכה במרפסות',(!over||over.terrace)&&'שיפועים וקולטנים','צנרת'].filter(Boolean).join(', ');
    const slab=k<0?t('cellar',`תקרת ${name}${stairs?' ומדרגות':''}`,[['טפסנים',6],['ברזלנים',4]],`walls${k}+2`,short(9),`תמיכות ותבנית, צנרת חשמל, ${stairs?'פתחי מדרגות, ':''}ברזל ויציקה.`,
        {...out,tools:'תמיכות, משאבה',check:'קונסטרוקטור וחשמלאי לפני יציקה'}):
      t('shell',`תקרת ${name}${over?.terrace?' ומרפסות':over&&stairs?' ומדרגות':''}`,[['טפסנים',7],['ברזלנים',4]],`walls${k}+2`,short(9),`${parts}, ברזל ויציקה.`,
        {...out,tools:'תמיכות, משאבה',check:'קונסטרוקטור לפני יציקה'});
    return [[`walls${k}`,walls],[`slab${k}`,slab]];
  };
  return [
    ['design',t('permit','תכנון אדריכלי ומפרט',[['אדריכל',1]],'',50,'תוכניות להיתר, תוכניות עבודה ובחירת מפרט. שינוי עכשיו עולה מעט, ובזמן הבנייה הוא יקר.',office)],
    ['engineering',t('permit','קונסטרוקציה, קרקע ויועצים',[['מהנדסים ויועצים',3]],'design~25',40,`קידוח ניסיון ודוח קרקע, ${shoring?'תוכנית דיפון, ':''}חישובים סטטיים, אינסטלציה, חשמל, מיזוג ובידוד.`,{...office,check:'דוח הקרקע קובע רפסודה או כלונסאות'})],
    ['permit',t('permit','הגשה וקבלת היתר בנייה',[['אדריכל רישוי',1]],'engineering~20',130,'מידע להיתר, בקרת תכן, אישורי פיקוד העורף, כיבוי, תאגיד המים ועצים, תשלום אגרות.',{...office,check:'היתר חתום לפני כל עבודה בשטח'})],
    ['tender',t('permit','מכרז קבלנים וחוזים',[['מפקח',1]],'engineering',30,'שליחת כתב הכמויות לקבלנים, השוואת הצעות באותו מפרט, חוזה ולוח תשלומים לפי שלבים.',office)],
    ['ready',t('permit','תנאים לתחילת עבודות',[['מפקח',1]],'permit tender',10,`מינוי אחראי לביצוע, חוזה עם מעבדה ועם אתר פסולת, ביטוח קבלני${has('neighbours')?', הודעה לעירייה ותיעוד בתי השכנים':' והודעה לעירייה'}.`,{...office,check:'ביטוח בתוקף ואישור תחילת עבודות'})],

    ['setup',t('site','הקמת אתר',[['פועלים',3],['חשמלאי',1]],'ready',days(4),'גדר, שער ושילוט, מכולה ושירותים, חשמל ומים זמניים, סימון גבולות ומפלס אפס.',{...out,tools:'משאית מנוף, בובקט',check:'מודד מסמן גבולות ומפלס'})],
    ['clear',t('site','ניקוי המגרש ועצים',[['מפעיל',1],['גוזם',1],['פועלים',2]],'setup',days(2),'כריתה או העתקה לפי ההיתר, הגנה על עצים שנשארים, ניתוק תשתיות והריסה אם יש מבנה.',{...out,tools:'מיני מחפר, משאית'})],
    ['piles',t('site','כלונסאות דיפון',[['צוות קידוח',3],['ברזלנים',2]],'clear',days(3),'קידוח לאורך הגבול הקרוב, הורדת כלוב ברזל ויציקה באותו יום. הקיר מחזיק את הקרקע של השכן.',{...out,tools:'מכונת קידוח, מנוף, מערבלים',check:'קונסטרוקטור בודק קוטר, עומק וכלוב'}),needs('piles')],
    ['cap',t('site','קורת ראש ובדיקות סוניות',[['טפסנים',2],['ברזלנים',2]],'piles+2',days(3),'חישוף ראשי הכלונסאות, קורה שמחברת ביניהם ובדיקה סונית לפני החפירה.',{...out,tools:'משאבת בטון',check:'כל הכלונסאות תקינים בבדיקה'}),needs('cap')],
    ['dig',basement?t('site','חפירת המרתף ופינוי עפר',[['מפעיל מחפר',1],['נהגי משאיות',3],['פועלים',1]],'cap+7',days(5),`חפירה בשלבים עד תחתית המצע.${attached?' ליד הבית השכן חופרים במקטעים קצרים.':''} העפר יוצא לאתר מורשה.`,
      {...out,tools:'מחפר 20–30 טון, 3–4 משאיות',check:'יועץ קרקע מאשר תחתית. מעל 1.20 מ׳ אסור בלי הגנה'}):
      t('site','חפירה ליסודות ופינוי עפר',[['מפעיל מחפר',1],['נהגי משאיות',3],['פועלים',1]],'cap+7',days(3),'חישוף השכבה העליונה וחפירה עד תחתית המצע. העפר יוצא לאתר מורשה.',{...out,tools:'מחפר, 2–3 משאיות',check:'יועץ קרקע מאשר תחתית'})],
    ['base',t('site',shoring?'יישור, התזת בטון ומצע':'יישור ומצע',[['מפעיל',1],['פועלים',4]],'dig',days(4),`יישור ידני, ${shoring?'התזת בטון בין הכלונסאות, ':''}מצע סוג א׳ בשכבות של 20 ס״מ והידוק.`,{...out,tools:shoring?'בובקט, מכבש, משאבת התזה':'בובקט, מכבש',check:'בדיקת צפיפות 98%'})],

    ['lean',t('cellar','בטון רזה והדברה',[['פועלים',4]],'base',1,'הדברת טרמיטים ומשטח בטון של 5 ס״מ. הוא נותן בסיס נקי לאיטום ולברזל.',{...out,tools:'מערבל ומשאבה'})],
    ['sealBase',t('cellar','איטום מתחת לרפסודה',[['אוטמים',3]],'lean+2',days(3),`פריימר, יריעות או ממברנה ושכבת הגנה.${basement?' משאירים קצה לחיבור לקירות.':''}`,{...out,tools:'מבערים',check:'מפקח איטום לפני הברזל'})],
    ['under',t('cellar','צנרת מתחת לרצפה והארקה',[['אינסטלטורים',2],['חשמלאי',1]],'sealBase',days(3),`ביוב, ${basement?'בור שאיבה, ':''}שרוולים והארקת יסוד. אחרי היציקה אין גישה אליהם.`,{...out,check:'בדיקת אטימות לצנרת וצילום'})],
    ['raft',t('cellar','רפסודה: ברזל, תבנית ויציקה',[['ברזלנים',5],['טפסנים',3]],'under',days(6),`שתי רשתות ברזל, קוצים לקירות${basement?', עצר מים':''} ויציקה רציפה ביום אחד. אשפרה שבוע.`,{...out,tools:'משאבת בום, מערבלים ברצף',check:'קונסטרוקטור בודק ברזל. דגימות מעבדה'})],
    ...storeys.flatMap((s,i)=>s.k<0?storey(s,i):[]),
    ['sealSide',t('cellar','איטום קירות וניקוז',[['אוטמים',3],['פועלים',1]],'walls-1+7',days(5),`ניקוי, רולקות, איטום, לוחות הגנה${wells?', צינור ניקוז ובורות חלחול':' וצינור ניקוז'}.`,{...out,check:'צילום וחתימה לפני שמכסים'}),needs('sealSide')],
    ['backfill',t('cellar','מילוי חוזר מהודק',[['מפעיל',1],['פועלים',2]],'sealSide slab-1+10',days(3),'מילוי בשכבות סביב הקירות. רק אחרי שתקרת המרתף מחזיקה את ראש הקירות.',{...out,tools:'בובקט, מהדק',check:'הידוק בכל שכבה'}),needs('backfill')],

    ...storeys.flatMap((s,i)=>s.k<0?[]:storey(s,i)),
    ['roof',pitched?t('shell','גג עץ ורעפים',[['נגרי גגות',4]],top?.slab?`slab${top.k}+5`:`walls${top?.k??0}+5`,days(10),'קורות, ציפוי עץ, בידוד, יריעה, רעפים, מרזבים וביטון בין הקורות.',{...out,tools:'מנוף, רתמות וקו חיים',check:'קונסטרוקטור בודק עיגון'}):
      t('shell','איטום ובידוד הגג השטוח',[['אוטמים',3],['פועלים',1]],last?`slab${last.k}+14`:'raft+14',days(8),'שיפועים אל הקולטנים, רולקות, איטום, בדיקת הצפה של 72 שעות ובידוד.',{...out,check:'הצפה 72 שעות לפני שמכסים'})],
    ['blocks',t('shell','קירות בלוקים ומחיצות',[['בנאים',4],['פועלים',2]],last?`slab${first.k}+16 slab${last.k}+5`:`walls${top?.k??0}+5`,days(10),'בנייה מהקרקע למעלה, אחרי פירוק התמיכות. חגורות, משקופים וחיבור לעמודים.',{tools:'מנוף להעלאת משטחים',check:'מידות פתחים לפני הזמנת אלומיניום'})],
    ['poolShell',t('shell','שלד בריכה וחדר מכונות',[['טפסנים',3],['ברזלנים',2]],'backfill roof',days(6),'חפירה, ברזל, אביזרים בתוך הבטון ויציקה. אחרי שהמנוף כבר לא עומד בחצר.',{...out,tools:'מיני מחפר, משאבה',check:'בדיקת מילוי מים לפני חיפוי'}),needs('poolShell')],
    ['shellDone',t('shell','קבלת השלד',[['מפקח',1]],'roof blocks',3,'בדיקת אנכיות, מפלסים ופתחים, דוחות מעבדה ותשלום אחרון לקבלן השלד.',{...office,check:'לא משחררים תשלום בלי דוחות מעבדה'})],

    ['frames',t('systems','מדידת אלומיניום ומשקופים עיוורים',[['מתקיני אלומיניום',2]],'blocks',days(3),'מדידה בשטח, הזמנה לייצור והתקנת מסגרות לטיח.',{check:'אישור מידות לפני ייצור'})],
    ['plumbing',t('systems','צנרת מים, ביוב וגז',[['אינסטלטורים',3]],'blocks',days(8),'מים בתוך שרוול, מכלים סמויים, דלוחין, קולטנים, ניקוז מזגנים וגז.',{check:'בדיקת לחץ וצילום כל קיר'})],
    ['electric',t('systems','צנרת וחיווט חשמל',[['חשמלאים',4]],'blocks',days(8),'קופסאות, צנרת, לוחות, מתח נמוך והכנות למצלמות ולתריסים.',{check:'סיור נקודות עם בעלי הבית לפני הטיח'})],
    ['hvac',t('systems','תשתית מיזוג וחימום',[['מתקיני מיזוג',3]],'plumbing~4',days(5),'צנרת גז, תעלות, ניקוזים ומקום למנועים.',{check:'בדיקת לחץ חנקן'})],
    ['roughDone',t('systems','בדיקת מערכות לפני סגירה',[['מפקח',1]],'plumbing electric hvac',2,'השוואה לתוכניות, תיקונים ותיעוד בתמונות.',{...office,check:'אחרי הטיח כל תוספת יקרה פי כמה'})],

    ['facade',t('envelope','פיגום, בידוד וטיח חוץ',[['טייחים',5],['פועלים',2]],'shellDone frames',days(10),'פיגום, איטום סביב פתחים, לוחות בידוד, הרבצה וטיח מיישר.',{...out,tools:'פיגום, משאבת טיח',check:'חוזק הדבקה של הבידוד'})],
    ['plaster',t('interior','טיח פנים',[['טייחים',7],['פועלים',1]],'roughDone',days(12),`רשתות בחיבורי בטון ובלוק, פינות, הרבצה וטיח מיישר.${safe?' בממ״ד טיח תקני בלבד.':''}`,{tools:'משאבת טיח',check:'מישוריות וזוויות בקירות המטבח'})],
    ['windows',t('envelope','התקנת חלונות, ויטרינות ותריסים',[['מתקיני אלומיניום',4]],'frames+45 plaster facade~8',days(6),'התקנה, איטום, זיגוג ותריסים. הזכוכיות הגדולות נכנסות במנוף.',{tools:'מנוף עם ונטוזה',check:'בדיקת המטרה לפתחים'})],
    ['render',t('envelope','שליכט, אבן ופירוק פיגום',[['טייחים',4],['סתתים',2]],'facade+14 windows',days(7),'גמר צבעוני, אבן, מרזבים ופירוק הפיגום.',{...out,tools:'פיגום'})],
    ['terraces',t('envelope',terraces?pitched&&has('flatRoof')?'איטום וריצוף מרפסות וגגות נמוכים':'איטום וריצוף מרפסות':'איטום גגות נמוכים',[['אוטמים',2],['רצפים',2]],'facade',days(8),
      `שיפועים, איטום, בדיקת הצפה של 72 שעות${terraces?', בידוד וריצוף':' ובידוד'}.`,{...out,check:terraces?'הצפה 72 שעות לפני ריצוף':'הצפה 72 שעות'}),needs('terraces')],

    ['wetSeal',t('interior','איטום חדרים רטובים',[['אוטמים',2]],'plaster+10',days(5),'רולקות, שתי שכבות איטום ובדיקת הצפה בכל חדר.',{check:'הצפה 72 שעות בכל חדר'}),needs('wetSeal')],
    ['floor',t('interior','מדה וריצוף פנים',[['רצפים',5],['פועלים',2]],'wetSeal+3',days(12),`חימום רצפתי אם נבחר, מדה, ריצוף${above.length>1?' מהקומה העליונה למטה':''} והגנה בלוחות גבס.`,{check:'גובה אחיד בין הריצוף, המדרגות והוויטרינות'})],
    ['wetTiles',t('interior','חיפוי חדרי רחצה',[['רצפים',4]],'floor~8',days(8),'חיפוי, נישות, תעלות ניקוז ושיפועים.',{check:'שיפוע לניקוז בכל מקלחת'}),needs('wetTiles')],
    ['gypsum',t('interior','תקרות וסינרים מגבס',[['גבסנים',4]],'windows floor~5',days(6),'הנמכות, סינרים לתעלות, פתחי שירות ותאורה סמויה.',{check:'גישה לשסתומים ולמסננים'})],
    ['stairs',t('interior',stairs?'חיפוי מדרגות ואדנים':'אדני חלונות',[['סתתים',3]],'floor',days(4),`מדידה, ייצור והנחה של ${stairs?'מדרגות ואדנים':'אדנים'}.`),needs('stairs')],
    ['paint1',t('interior','שפכטל ושכבות צבע ראשונות',[['צבעים',7]],'gypsum floor stairs',days(10),'שתי שכבות שפכטל, ליטוש, יסוד ושכבה ראשונה.')],
    ['kitchen',t('interior','מטבח, אי ומשטחים',[['נגרים',4],['מתקין שיש',1]],'floor+45 paint1',days(6),'מדידה אחרי הריצוף, ייצור של כ־45 יום, הרכבה, מדידת משטח והתקנה.',{check:'נקודות מים, חשמל וגז מול התוכנית'}),needs('kitchen')],
    ['doors',t('interior','דלתות פנים וכניסה',[['מתקיני דלתות',3]],'paint1',days(3),'משקופים, כנפיים, ידיות ודלת הכניסה.')],
    ['wardrobes',t('interior','ארונות קיר',[['נגרים',3]],'paint1',days(4),'הרכבה והתאמה לקיר ולתקרה.'),needs('wardrobes')],
    ['rails',t('interior',stairs?has('balconyRails')?'מעקות מדרגות ומרפסות':'מעקות מדרגות':'מעקות מרפסות',[['מסגרים',3]],'stairs paint1 terraces',days(4),'עיגון, זכוכית או מוטות ובדיקת יציבות.',{check:'גובה 105 ס״מ ומרווחים עד 10 ס״מ'}),needs('rails')],
    ['sanitary',t('interior','כלים סניטריים',[['אינסטלטורים',3]],'wetTiles paint1',days(4),'אסלות, ארונות, ברזים, מקלחונים וחיבור מטבח.'),needs('sanitary')],
    ['fixtures',t('interior','אביזרי חשמל ותאורה',[['חשמלאים',4]],'paint1',days(5),'מפסקים, שקעים, לוחות, גופים, מצלמות ואינטרקום.')],
    ['acUnits',t('interior','התקנה והפעלה של המיזוג',[['מתקיני מיזוג',3]],'paint1',days(4),'יחידות פנים וחוץ, גריל, ויסות והדרכה.')],
    ['paint2',t('interior','צבע סופי ותיקונים',[['צבעים',5]],'kitchen doors wardrobes rails sanitary fixtures acUnits',days(4),'תיקונים אחרי ההתקנות, שכבה אחרונה ואיטום סיליקון.')],

    ['utilities',t('yard','תשתיות בחצר',[['אינסטלטורים',2],['מפעיל',1],['פועלים',1]],'render backfill',days(5),'ביוב עד הרחוב, מים, ניקוז, חשמל, תקשורת ונישות.',{...out,tools:'מיני מחפר',check:'צילום קווים לפני כיסוי'})],
    ['fences',t('yard','חומות, גדרות ושערים',[['בנאים',3],['פועלים',2]],'utilities',days(6),'יסודות, חומת רחוב, גדרות, פשפשים ונישת אשפה.',out)],
    ['poolFinish',t('yard','גמר בריכה והפעלה',[['צוות בריכה',4]],'poolShell utilities',days(7),'איטום, פסיפס, אבן שפה, משאבה, מסנן ומילוי מים.',{...out,check:'גדר או כיסוי בטיחות לפני מילוי'}),needs('poolFinish')],
    ['paving',t('yard',parking?'חניות, שבילים ומשטחים':'שבילים ומשטחים',[['רצפים',5]],'fences',days(7),`מצע מהודק, אבני שפה${parking?', חניות':''} ומשטחי חוץ.`,{...out,tools:'בובקט, מהדק',check:'שיפוע מים מהבית החוצה'})],
    ['garden',t('yard','גינון, השקיה ותאורה',[['גננים',3]],'paving poolFinish',days(4),'אדמת גן, השקיה, שתילה, דשא ותאורה.',out)],

    ['tests',t('handover','בדיקות ואישורים',[['בודקים מוסמכים',2]],'paint2 paving',8,`חשמל, גז, לחץ מים, ${safe?'אטימות הממ״ד, ':''}צילום ביוב, חיטוי מים, כיבוי ומפת עדות.`,{...office,check:'כל הדוחות תקינים'})],
    ['form4',t('handover','ביקורת וקבלת טופס 4',[['אדריכל',1]],'tests',25,'הגשת התיק, ביקורת העירייה ותיקון הערות. מאפשר אכלוס וחיבור קבוע.',{...office,check:'אסור לגור בבית לפני האישור'})],
    ['grid',t('handover','חיבור קבוע לחשמל ולמים',[['חשמלאי',1]],'form4',8,'התקנת מונים, החלפת החיבור הזמני והפעלת כל המערכות.',{fixed:true})],
    ['clean',t('handover','ניקיון ותיקונים אחרונים',[['צוות ניקיון',6]],'garden form4~12',days(3),'ניקוי אבק וזכוכיות, רשימת תיקונים וסימון ליקויים לקבלנים.')],
    ['movein',t('handover','הובלה וכניסה לבית',[['מובילים',4]],'grid clean',2,'הובלה, הרכבת רהיטים והדרכה על המערכות. שומרים 10% מהתשלומים עד סוף התיקונים.',{fixed:true})],
  ];
}
export const rule=/^([\w-]+?)(?:([+~])(\d+))?$/;
export type Stages=ReadonlyMap<StageId,Stage>;
/** The stages this house goes through, in order. */
export function stagesOf(b:Build):Stages{
  const all=plan(b),every=new Map<string,Stage>(all.map(([id,s])=>[id,s])),stages=new Map<StageId,Stage>();
  // A stage that a house does without passes its own conditions on to those that wait for it.
  const real=(after:readonly string[]):string[]=>after.flatMap(r=>{const id=rule.exec(r)![1];return stages.has(id as StageId)?[r]:real(every.get(id)?.after??[]);});
  let last:StageId|undefined;
  for(const [id,s,on=true] of all)if(on){
    const after=[...new Set(real(s.after))];
    stages.set(id,{...s,after:after.length||!last?after:[last]});last=id;
  }
  return stages;
}
const known=new Set<string>(plan({gross:0,storeys:[],attached:false,lines:[]}).map(([id])=>id));
export const isStage=(id:string):id is StageId=>known.has(id)||/^(walls|slab)(0|-?[1-9]\d?)$/.test(id);

// Costs that run alongside the work instead of driving it.
export const spans={
  shellRun:['ניהול האתר בשלב השלד','setup','shellDone'],
  finishRun:['ניהול האתר בשלב הגמרים','frames','clean'],
  supervision:['פיקוח צמוד','setup','movein'],
  living:['עלויות עד הכניסה','setup','movein'],
} satisfies Record<string,readonly [string,FixedStage,FixedStage]>;
export type SpanId=keyof typeof spans;
export type WorkId=StageId|SpanId;
