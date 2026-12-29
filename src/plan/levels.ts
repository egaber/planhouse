import { levelNames,newId,type Floor,type House,type Styles,type Wall } from '../house/model';
import { clamp,mm } from '../house/geometry';
import { refreshRooms } from '../house/rooms';
import { onFloor } from './floors';

export const heights={rise:[2.2,6],clear:[1.9,5.9]} as const;
const slab=.2;
/** The names that levels get by themselves. A name the owner typed is not one of them. */
const given=/^(Ground floor|Basement( \d+)?|(First|Second|Third|Fourth|Fifth|Sixth) floor|Level \d+)$/;

/** Ids, tags and default names in step with the place of every level in the house. */
export function number(h:House):House{
  const names=levelNames(h.ground,Math.max(0,h.floors.length-1-h.ground)),ids=new Map<string,string>();
  let changed=false;
  const floors=h.floors.map((f,i)=>{
    const {id,tag,name}=names[i],title=given.test(f.name)||!f.name.trim()?name:f.name;
    if(f.id===id&&f.tag===tag&&f.name===title)return f;
    if(f.id!==id)ids.set(f.id,id);
    changed=true;
    return {...f,id,tag,name:title};
  });
  if(!changed)return h;
  const {styles}=h.design;
  return {...h,floors,design:styles&&ids.size?{...h.design,styles:rekey(styles,ids)}:h.design};
}
function rekey(styles:Styles,ids:ReadonlyMap<string,string>):Styles{
  return Object.fromEntries(Object.entries(styles).map(([category,picks])=>[category,Object.keys(picks).some(k=>ids.has(k))
    ?Object.fromEntries(Object.entries(picks).map(([k,v])=>[ids.get(k)??k,v])):picks]));
}

const freshWall=(w:Wall):Wall=>({...w,id:newId('w'),openings:w.openings.map(o=>({...o,id:newId('o')}))});
/** Walls for another level: the front door stays on the ground, and a cellar has no windows. */
function wallsFrom(f:Floor,below:boolean):Wall[]{
  return f.walls.filter(w=>w.kind==='wall').map(w=>freshWall({...w,openings:w.openings.filter(o=>o.kind!=='entrance'&&!(below&&o.kind==='window'))}));
}
/** A new level on top or, with `below`, under the house. The first level of all is the ground floor. */
export function addLevel(h:House,{below=false,copy=false}:{below?:boolean;copy?:boolean}={}):{house:House;id:string}{
  const near=below?h.floors[0]:h.floors.at(-1),walls=near&&copy?wallsFrom(near,below):[];
  const floor:Floor={id:newId('level'),name:'',tag:'',rise:near?.rise??3.1,clear:near?.clear??2.8,walls,rooms:refreshRooms([],walls),pieces:[],flights:[]};
  const house=number({...h,floors:below?[floor,...h.floors]:[...h.floors,floor],ground:near?h.ground+(below?1:0):0});
  return {house,id:house.floors[below?0:house.floors.length-1].id};
}
export function deleteLevel(h:House,id:string):House{
  const i=h.floors.findIndex(f=>f.id===id);
  if(i<0||h.floors.length<2)return h;
  const gone=new Set(h.floors[i].pieces.map(p=>p.id)),strip=<T,>(book:Readonly<Record<string,T>>)=>Object.keys(book).some(k=>gone.has(k))?Object.fromEntries(Object.entries(book).filter(([k])=>!gone.has(k))):book;
  const floors=h.floors.filter(f=>f.id!==id),ground=clamp(h.ground-(i<h.ground?1:0),0,floors.length-1),{styles}=h.design;
  // Its finishes must not turn up on the level that takes over its name.
  const kept=styles&&Object.fromEntries(Object.entries(styles).map(([k,picks])=>[k,id in picks?Object.fromEntries(Object.entries(picks).filter(([q])=>q!==id)):picks]).filter(([,p])=>Object.keys(p).length));
  return number({...h,floors,ground,layouts:{...h.layouts,A:strip(h.layouts.A),B:strip(h.layouts.B)},design:kept?{...h.design,styles:kept}:h.design});
}
export const renameLevel=(h:House,id:string,name:string)=>number(onFloor(h,id,f=>f.name===name.trim()?f:{...f,name:name.trim().slice(0,40)}));
/** The ground floor is the one with the front door, at ±0.00. */
export const setGround=(h:House,id:string)=>{
  const ground=h.floors.findIndex(f=>f.id===id);
  return ground<0||ground===h.ground?h:number({...h,ground});
};
/** The clear height leaves room for a slab. When only the rise changes, the rooms become higher and not the slab thicker. */
export const setHeights=(h:House,id:string,{rise,clear}:{rise?:number;clear?:number})=>onFloor(h,id,f=>{
  let r=mm(clamp(rise??f.rise,...heights.rise)),c=mm(clamp(clear??f.clear+r-f.rise,...heights.clear));
  if(c>r-slab){if(clear!==undefined&&rise===undefined)r=mm(Math.min(heights.rise[1],c+slab));c=Math.min(c,mm(r-slab));}
  return r===f.rise&&c===f.clear?f:{...f,rise:r,clear:c};
});
