import type { RoomUse } from '../house/model';
import { spoken } from './lines';

/** What rooms are called on plans, by what they are for. `garden` and `pool` are not rooms of a house. */
export type Place=RoomUse|'garden'|'pool';
const names:Readonly<Partial<Record<Place,string>>>={
  living:'סלון|חדר מגורים|חלל מגורים|פינת משפחה|חדר משפחה|פינת ישיבה|אזור ציבורי|living|living room|lounge|great room|family room|sitting room|drawing room|wohnzimmer|wohnen|salon|sejour|sala|soggiorno|woonkamer|estar|sala de estar',
  kitchen:'מטבח|מטבחון|kitchen|kitchenette|kit|kuche|cuisine|cocina|cucina|keuken|cozinha',
  dining:'פינת אוכל|פ אוכל|חדר אוכל|dining|dining room|dining area|essen|esszimmer|comedor|salle a manger|pranzo|eetkamer',
  bedroom:'חדר שינה|ח שינה|חדר ילדים|ח ילדים|חדר ילד|ח ילד|ח שינה ילד|חדר הורים|ח הורים|יחידת הורים|סוויטת הורים|חדר אורחים|ח אורחים|חדר|bedroom|bedrm|bdrm|master bedroom|bed|guest room|kids room|primary suite|primary bedroom|master suite|schlafen|schlafzimmer|kinderzimmer|zimmer|chambre|dormitorio|camera|camera da letto|slaapkamer|quarto|habitacion|alcoba|recamara',
  bath:'חדר רחצה|ח רחצה|אמבטיה|חדר אמבטיה|ח אמבטיה|מקלחת|מקלחון|bath|bathroom|ensuite|en suite|m bath|master bath|shower|shower room|bad|badezimmer|salle de bain|salle de bains|sdb|salle d eau|bano|bagno|badkamer|banheiro',
  wc:'שירותים|שירותי אורחים|ש אורחים|שרותים|wc|w c|powder|powder room|toilet|guest wc|cloaks|gaste wc|aseo|toilette|toilettes|lavabo|half bath',
  laundry:'חדר כביסה|כביסה|ח כביסה|שירות|חדר שירות|laundry|utility|utility room|hwr|hauswirtschaft|buanderie|lavadero|lavanderia|bijkeuken',
  closet:'חדר ארונות|ח ארונות|ארונות|חדר הלבשה|closet|wic|w i c|walk in closet|wardrobe|cl|dressing|dressing room|ankleide|vestidor|cabina armadio',
  storage:'מחסן|אחסנה|מזווה|מזוה|ארון|storage|store|pantry|larder|abstellraum|abstellen|speis|cellier|despensa|deposito|berging|keller|kellerraum|ripostiglio|trastero',
  hall:'כניסה|מבואה|מבואת כניסה|מסדרון|פרוזדור|הול|לובי|מעבר|hall|hallway|entry|entrance|foyer|corridor|lobby|vestibule|landing|flur|diele|eingang|entree|degagement|couloir|pasillo|ingresso|recibidor|gang',
  office:'חדר עבודה|ח עבודה|משרד|פינת עבודה|office|study|den|library|buro|arbeiten|arbeitszimmer|bureau|estudio|studio|despacho',
  safe:'ממד|ממ ד|מ מ ד|מרחב מוגן|מקלט|safe room|shelter|panic room',
  garage:'מוסך|חניה|חנייה|חניה מקורה|garage|carport|car garage|2 car garage|garaje|cochera|autorimessa',
  terrace:'מרפסת|מרפסת שמש|מרפסת גג|מרפסת שירות|terrace|roof terrace|balcony|deck|porch|patio|loggia|terrasse|balkon|dachterrasse|terraza|terrazza|balcon|balcone|veranda',
  stairs:'חדר מדרגות|חלל מדרגות|מדרגות|stairs|staircase|stairwell|stair|treppe|treppenhaus|escalier|escalera|scala',
  tech:'חדר טכני|מערכות טכניות|חדר מכונות|פיר|חדר חשמל|mech|mechanical|boiler|plant room|shaft|technik|heizung|haustechnik|chaufferie|sala tecnica',
  well:'חצר אנגלית|חצר פנימית|light well|courtyard|lichthof|innenhof|cour anglaise|patio ingles',
  void:'חלל כפול|חלל עובר|חלל פתוח|void|open to below|double height|luftraum|vide|vide sur sejour|vacio|doble altura|vuoto',
  gym:'חדר כושר|חדר משחקים|gym|playroom|games room|fitness|hobbyraum|salle de jeux|sala de juegos|exercise room',
  cinema:'חדר קולנוע|media room|cinema|home theater|theater|heimkino',
  lift:'מעלית|פיר מעלית|lift|elevator|elev|aufzug|ascenseur|ascensor|ascensore',
  pool:'בריכה|בריכת שחיה|בריכת שחייה|בריכת נוי|pool|swimming pool|piscine|piscina|schwimmbad|zwembad',
  garden:'גינה|גינון|דשא|גן|garden|lawn|yard|back yard|front yard|garten|jardin|giardino|tuin',
};
const book=(Object.entries(names) as [Place,string][]).flatMap(([use,list])=>list.split('|').map(word=>({use,word})));
/** Letters only: no points, quotes, accents or capitals. */
const bare=(text:string)=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/["'׳״]/g,'').replace(/[^a-z0-9א-ת]+/g,' ').trim();

/** How many letters have to change to get from one word to the other. */
export function apart(a:string,b:string,most=99):number{
  if(Math.abs(a.length-b.length)>most)return most+1;
  let row=Array.from({length:b.length+1},(_,i)=>i);
  for(let i=1;i<=a.length;i++){
    const next=[i];
    let least=i;
    for(let j=1;j<=b.length;j++){next[j]=Math.min(row[j]+1,next[j-1]+1,row[j-1]+(a[i-1]===b[j-1]?0:1));least=Math.min(least,next[j]);}
    if(least>most)return most+1;
    row=next;
  }
  return row[b.length];
}
/** The use of a room by its label, forgiving a letter read wrongly here and there. */
export function placeOf(label:string):{use:Place;sure:number;word:string}|undefined{
  const text=bare(spoken(label)).replace(/\b\d+\b/g,' ').replace(/\s+/g,' ').trim();
  // The line of a double-height space, or of the floor above, names no room.
  if(text.length<2||/^(קו|קוי|line|outline|edge) /.test(text)||/^קו ?(חלל|קומה|קצה|גג|הקלה)/.test(text)||/^(פתח|מעקה|קורת|גדר|עמוד|שער) /.test(text))return;
  let best:{use:Place;sure:number;word:string}|undefined;
  const tight=text.replace(/ /g,'');
  for(const {use,word} of book){
    const w=word.replace(/ /g,''),most=w.length<4?0:w.length<7?1:Math.floor(w.length*.26);
    let sure=0;
    const d=apart(tight,w,most);
    if(d<=most)sure=1-d/Math.max(4,w.length)*1.4;
    else if(w.length>2&&` ${text} `.includes(` ${word} `))sure=.62+.3*w.length/tight.length;
    else if(w.length>4&&tight.includes(w))sure=.55+.3*w.length/tight.length;
    if(sure>(best?.sure??.42))best={use,sure,word};
  }
  return best;
}

const ordinals:readonly (readonly [RegExp,number])[]=[
  [/ממרתף|מרתף|basement|cellar|lower level|kellergeschoss|untergeschoss|\bug\b|\bkg\b|sous sol|sotano|seminterrato|kelder/,-1],
  [/קומת קרקע|קרקע|כניסה ראשית|ground floor|ground level|main level|main floor|erdgeschoss|\beg\b|rez de chaussee|\brdc\b|planta baja|piano terra|begane grond/,0],
  [/קומה ראשונה|קומה א\b|קומה א$|קומה 1|first floor|upper level|upper floor|level 1|obergeschoss|\b1 og\b|\bog\b|etage 1|1er etage|planta alta|primer piso|piano primo|eerste verdieping/,1],
  [/קומה שניה|קומה שנייה|קומה ב\b|קומה ב$|קומה 2|second floor|level 2|\b2 og\b|2eme etage|etage 2|segundo piso|piano secondo/,2],
  [/קומה שלישית|קומה ג\b|קומה ג$|קומה 3|third floor|level 3|\b3 og\b/,3],
  [/עליית גג|קומת גג|תכנית גג|attic|loft|penthouse|dachgeschoss|\bdg\b|combles|atico|sottotetto|zolder/,9],
];
/** Holes in the garden that bring light into a cellar. A courtyard is something else. */
export const isLightWell=(word:string)=>/^(חצר אנגלית|light well|lichthof|cour anglaise|patio ingles)$/.test(word);
/** The words at the foot or the head of a stair. */
export const wayOf=(text:string):'up'|'down'|undefined=>{const t=spoken(text).replace(/[^a-zא-ת]/gi,'').toLowerCase();return /^(up|auf|hoch|sube|sale|monte|עליה|עלייה|למעלה)$/.test(t)?'up':/^(dn|down|ab|baja|scende|ירידה|למטה)$/.test(t)?'down':undefined;};
/**
 * The first and the last number of the steps written in a line, counted one by one: 18 or 23 24 25 26. The strokes between
 * them are often read as digits too. `n` says how many there are.
 */
export function stepsOf(text:string):{from:number;to:number;n:number}|undefined{
  // A point between digits belongs to a length.
  if(/\d[.,]\d/.test(text))return;
  const t=text.replace(/\D/g,''),at=(i:number)=>i+2<=t.length?+t.slice(i,i+2):0;
  if(/^\s*\d{1,2}\s*$/.test(text)&&+t>0&&+t<46)return {from:+t,to:+t,n:1};
  let best:{from:number;to:number;n:number}|undefined;
  for(let i=0;i<t.length-3;i++)for(const way of [1,-1]){
    let to=at(i),n=1,j=i+2;
    if(to<1||to>45)continue;
    for(;;){const k=[j,j+1].find(q=>at(q)===to+way);if(k===undefined)break;to+=way;n++;j=k+2;}
    // Two numbers alone may be part of a larger one.
    if(n>1&&(n>2||t.length<6)&&n>(best?.n??0))best={from:at(i),to,n};
  }
  return best;
}
/** Which floor a title speaks of: −1 below the ground, 0 on it, 9 under the roof. */
export function storeyOf(label:string):number|undefined{
  const text=bare(spoken(label));
  // \b knows nothing of Hebrew letters.
  const padded=` ${text} `;
  for(const [r,n] of ordinals)if(r.test(text)||r.test(padded.replace(/ (?=[א-ת])/g,' ')))return n;
}
/** A mark such as +3.40, ±0.00 or −2.95=62.15: metres above the ground floor. */
export function levelOf(text:string):number|undefined{
  const m=/^([+\-±])(\d{1,2})[.,](\d{2})(?:=\d+[.,]\d+)?$/.exec(text.replace(/\s/g,''));
  if(!m)return;
  const v=+`${m[2]}.${m[3]}`;
  return v>16?undefined:m[1]==='-'?-v:v;
}
/** Clear height written beside a room, as H=280 or h=2.80. */
export function clearOf(text:string):number|undefined{
  const m=/^(?:h|ch|clg ?ht\.?)=?(\d{3}|\d[.,]\d{1,2})(?:cm|m)?$/.exec(text.replace(/\s/g,'').toLowerCase());
  if(!m)return;
  const v=m[1].length===3&&!/[.,]/.test(m[1])?+m[1]/100:+m[1].replace(',','.');
  return v>=2.1&&v<=6?v:undefined;
}
/** The scale of a drawing, as in 1:100. */
export function scaleNote(text:string):number|undefined{
  const m=/(?:^|[^\d.,])1\s*[:/]\s*(\d{2,3})(?!\d)/.exec(spoken(text)),n=m?+m[1]:0;
  return [20,25,33,50,75,100,125,150,200,250,500].includes(n)?n:undefined;
}
/** Floor area such as 14.3 m². */
export function areaOf(text:string):number|undefined{
  const m=/^(?:[as]=)?(\d{1,3}(?:[.,]\d{1,2})?)(?:m2|m²|sqm|qm|רמ|מר|ר"מ|מ"ר)$/.exec(text.replace(/\s/g,'').toLowerCase());
  const v=m?+m[1].replace(',','.'):0;
  return v>=.8&&v<400?v:undefined;
}
