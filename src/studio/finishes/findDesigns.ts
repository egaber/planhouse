import { families,patterns,stainless,type Category,type DesignChoice,type Pattern } from '../../kit/designLibrary';
import { studios,type Look } from '../../kit/styleLooks';

/** A few words under the name of a design. */
export function describe(c:DesignChoice){
  if('division' in c)return `${Math.round(c.bar*1000)} mm`;
  if('profile' in c)return c.profile;
  if('style' in c)return c.style;
  if('rail' in c)return `${c.construction==='steel'?'Open':'Folded'} · ${c.rail}`;
  if('chair' in c)return c.sofa??c.chair;
  return patterns[c.sample.pattern];
}
export const partOf=(look:Look,key:Category,id:string)=>look.picks[key]===id||key==='exterior'&&look.upper===id;

const materialTerms:Partial<Record<Pattern,string>>={
  lime:'טיח סיד',stucco:'טיח שליכט',cast:'בטון חשוף',form:'בטון חשוף תבניות עץ',
  sand:'אבן',blocks:'אבן',tooled:'אבן מסותתת',split:'אבן מבוקעת',rubble:'אבן פראית',ledge:'אבן לקט',
  vein:'אבן טרוורטין',marble:'אבן שיש',gabion:'אבן רשת גביון',green:'קיר ירוק צמחייה',expanded:'רשת אלומיניום',
  veneer:'עץ פורניר',boards:'לוחות עץ',battens:'סרגלי עץ',mixed:'סרגלי עץ',batten:'לוחות עץ',lap:'עץ',louvre:'רפפות עץ',
  plank:'פרקט עץ',diagonal:'פרקט עץ',herring:'פרקט עץ פישבון',chevron:'פרקט עץ שברון',basket:'פרקט עץ',versailles:'פרקט עץ ורסאי',
  terrazzo:'טרצו',checker:'שחמט',tiles:'אריחי פורצלן',zellige:'אריחי קרמיקה',framed:'קרניזים',strata:'אדמה נגוחה',
  spandrel:'זכוכית',glassblock:'לבני זכוכית',brushed:'מתכת',weave:'פשתן',boucle:'בוקלה',hide:'עור',padded:'עור מרופד',leaves:'טפט',
};
const sourceTerms:Partial<Record<DesignChoice['source'],string>>={
  cork:'שעם',corkboard:'שעם',brick:'בריקים לבנים',cane:'ראטן רטאן קש',display:'זכוכית',metal:'מתכת',ceramic:'קרמיקה',
};
const nameTerms:Record<string,string>={
  oak:'עץ אלון',walnut:'עץ אגוז',ash:'עץ מילה',cedar:'עץ ארז',pine:'עץ אורן',concrete:'בטון',basalt:'בזלת',
  aluminium:'אלומיניום',bronze:'ברונזה',brass:'פליז',iron:'ברזל',steel:'פלדה',quartz:'קוורץ',jerusalem:'ירושלמית',
};
function keywords(c:DesignChoice){
  const terms=[c.name,describe(c),families[c.family],patterns[c.sample.pattern],materialTerms[c.sample.pattern],sourceTerms[c.source]];
  for(const word of c.name.toLowerCase().split(/\W+/))if(nameTerms[word])terms.push(nameTerms[word]);
  if('island' in c)terms.push(patterns[c.island.pattern],materialTerms[c.island.pattern]);
  if(c.sample===stainless||'island' in c&&c.island===stainless)terms.push('stainless נירוסטה');
  if('rail' in c)terms.push('מעקה '+({mesh:'רשת',bars:'מוטות',iron:'ברזל',glass:'זכוכית',slats:'סרגלי עץ'})[c.rail]);
  if('division' in c)terms.push('זכוכית',c.division==='french'?'בלגי צרפתי':'');
  if('style' in c&&c.style==='glazed')terms.push('זכוכית');
  if('profile' in c&&c.source==='glassdoor')terms.push(c.profile==='reeded'?'זכוכית סבתא מחורצת':'זכוכית חלבית');
  if(c.id==='concrete'||c.id==='micro')terms.push('בטון');
  return terms;
}
/** The designs that fit a search in English or Hebrew, by material, colour, style or designer. */
export function findDesigns(choices:readonly DesignChoice[],key:Category,{search='',family='',studio=''}:{search?:string;family?:string;studio?:string}):readonly DesignChoice[]{
  const words=search.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);
  return choices.filter(c=>{
    if(family&&family!==c.family)return false;
    if(!studio&&!words.length)return true;
    const names=studios.filter(s=>s.looks.some(l=>partOf(l,key,c.id)));
    if(studio&&!names.some(s=>s.account===studio))return false;
    const text=[...keywords(c),...names.flatMap(s=>[s.name,s.hebrew,s.account])].join(' ').toLocaleLowerCase();
    return words.every(word=>text.includes(word));
  });
}
