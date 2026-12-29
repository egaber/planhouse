import { levelNames,type Design,type House } from '../house/model';
import { placesOf } from '../house/scopes';
import { selected,type Category } from '../kit/designLibrary';
import { stones } from '../kit/stoneCatalogue';

// ---------- Floors ----------
const letters='אבגדהוזחטי',given=new Set([...levelNames(1,9),...levelNames(9,0)].map(l=>l.name));
/** The storeys in Hebrew, from the lowest up. A name that the owner typed stays. */
export function floorNames({floors,ground}:Pick<House,'floors'|'ground'>):string[]{
  return floors.map(({name},i)=>{
    const k=i-ground;
    if(name.trim()&&!given.has(name))return name.trim();
    return k>0?k<=letters.length?`קומה ${letters[k-1]}׳`:`קומה ${k}`:k===0?'קומת קרקע':ground>1?`מרתף ${-k}`:'מרתף';
  });
}
/** "In" a floor. The Hebrew preposition is written as one word with the name. */
export const within=(name:string)=>/^[א-ת]/.test(name)?`ב${name}`:`ב־${name}`;

// ---------- Finishes picked in the studio ----------
const rails:Record<NonNullable<Design['railing']>,string>={mesh:'רשת מתכת',bars:'מוטות דקים',glass:'זכוכית',iron:'ברזל מעוטר',slats:'שלבי עץ'};
const terraceFloors:Record<NonNullable<Design['roofFloor']>,string|undefined>={silver:'אבן כסופה 120×120',travertine:'טרוורטין 120×60',basalt:'בזלת 60×60',teak:'דק טיק',original:undefined};
const worktops:Record<NonNullable<Design['worktop']>,string>={quartz:'קוורץ',marble:'שיש'};
const timber={aluminum:'אלומיניום',oak:'עץ אלון'} as const;

export interface Choices {
  /** Stone on the ground-floor facade. */
  stone?:string;
  /** Finish of a floor by its id. */
  floor:(id:string)=>string|undefined;
  exterior?:string;wall?:string;window?:string;glazing?:string;entry?:string;doors?:string;kitchen?:string;counter?:string;
  steps?:string;rail?:string;terrace?:string;pergola?:string;
}
const joined=(names:readonly (string|undefined)[])=>{
  const list=[...new Set(names.filter(v=>v!==undefined))];
  return list.length>2?`${list.slice(0,2).join(' / ')} ועוד ${list.length-2}`:list.join(' / ')||undefined;
};
export function choicesOf(house:House):Choices{
  const {design,ground}=house,{styles={},pergola}=design,places=placesOf(house),stone=design.stones?.F,up=(level:number)=>level>=ground;
  // Only what can be seen in the house. A finish may still be stored for a kitchen or a door that is gone.
  const picked=<K extends Category>(key:K,test=(_level:number)=>true)=>places[key].filter(p=>test(p.level)).map(p=>({id:p.id,choice:selected(styles,key,p.id)}));
  const names=(key:Category,test?:(level:number)=>boolean)=>joined(picked(key,test).map(p=>p.choice?.name)),floors=picked('floor'),flights=picked('stairs');
  return {
    stone:stone&&stones.find(s=>s.id===stone.stone)?.name,floor:id=>floors.find(p=>p.id===id)?.choice?.name,
    exterior:names('exterior',up),wall:names('wall',up),window:names('window'),glazing:names('glazing'),entry:names('entry'),doors:names('doors'),kitchen:names('kitchen'),
    counter:names('counter')??(design.worktop&&worktops[design.worktop]),steps:names('stairs')??(design.stairs==='steel'?'שלד פלדה':undefined),
    rail:joined((flights.length?flights.map(p=>p.choice?.rail??design.railing):[design.railing]).map(id=>id&&rails[id])),terrace:design.roofFloor&&terraceFloors[design.roofFloor],
    pergola:pergola&&joined([timber[pergola.frame??'aluminum'],timber[pergola.roof??'oak']]),
  };
}
