import { groundFloor,type Design,type House } from '../../house/model';
import { scopesOf } from '../../house/scopes';
import { choose,selected,type Category,type Styles } from '../../kit/designLibrary';

const filled=<T extends object>(v:T)=>Object.keys(v).length?v:undefined;

/** The choices of Styles without those for floors, rooms, doors and stairs that are no longer there. */
export function tidyStyles(h:House,book:Styles):Styles{
  const known=scopesOf(h),gone=(picks:object)=>Object.keys(picks).some(scope=>!known.has(scope));
  if(!Object.values(book).some(gone))return book;
  return Object.fromEntries(Object.entries(book).map(([key,picks])=>[key,gone(picks)?Object.fromEntries(Object.entries(picks).filter(([scope])=>known.has(scope))):picks]).filter(([,picks])=>Object.keys(picks).length));
}

/**
 * Some surfaces can be changed in more than one tool. The last word counts: a choice takes an earlier
 * one off the same surface. A change that says itself what becomes of `styles` or `stones` is left as it is.
 */
export function settle(h:House,change:Partial<Design>):Partial<Design>{
  const {design:d}=h,out:Partial<Design>={...change};
  if(!('styles' in change)&&d.styles){
    const before=tidyStyles(h,d.styles);
    let book=before;
    if('worktop' in change&&book.counter)book=choose(book,'counter',Object.keys(book.counter));
    if('chairs' in change&&book.seating){
      const {chairs='upholstered'}=change;
      book=choose(book,'seating',Object.keys(book.seating).filter(id=>(selected(book,'seating',id)?.chair??chairs)!==chairs));
    }
    if(book!==before)out.styles=filled(book);
  }
  if(!('stones' in change)&&d.stones){
    const stones={...d.stones},ground=groundFloor(h)?.id??'';
    if('tvWall' in change)delete stones.T;
    // Also where the finish below the stone is chosen once more.
    if(change.styles?.exterior?.[ground]&&change.styles.exterior!==d.styles?.exterior)delete stones.F;
    if(Object.keys(stones).length!==Object.keys(d.stones).length)out.stones=filled(stones);
  }
  return out;
}

/** A finish of the catalogue for some places of a house, as a change of its design. Without `id` they go back to the plan. */
export const restyle=(h:House,key:Category,scopes:readonly string[],id?:string):Partial<Design>=>
  settle(h,{styles:filled(tidyStyles(h,choose(h.design.styles??{},key,scopes,id)))});
