import type { Category } from '../kit/designLibrary';
import type { Floor,House,Opening,Piece,Pt,Room } from './model';
import { inside } from './geometry';
import { layoutOf } from './nav';
import { roomAt } from './rooms';
import { levelPlan,outdoor,outsideAt,sidesAt,type WallPlan } from './shell';

/**
 * A part of the house that can have a finish of its own: a floor, the kitchen of a room, an entrance
 * or a flight of stairs. `id` is the one the 3D model binds the finish to.
 */
export interface Place {id:string;name:string;level:number;room?:Room}
export type Places=Readonly<Record<Category,readonly Place[]>>;

/** The kitchen of a piece is named after its room, so that every kitchen can have its own fronts. */
export function kitchenScope(floor:Floor,i:Pick<Piece,'id'|'x'|'y'>){
  // A layout may move the piece, but not to another kitchen.
  const {x,y}=floor.pieces.find(p=>p.id===i.id)??i;
  return roomAt(floor,x,y)?.id??floor.id;
}
/** The finish that an opening belongs to. A doorless one has none. */
export function surfaceOf(w:WallPlan,o:Opening):'window'|'glazing'|'entry'|'doors'|undefined{
  switch(o.kind){
    case 'entrance':return 'entry';
    case 'opening':return;
    case 'door':case 'double':return outsideAt(w,o)?'glazing':'doors';
    case 'sliding':return 'glazing';
    default:return o.sill<.05?'glazing':'window';
  }
}
export const seats=['sofa','lounge','armchair'] as const satisfies readonly Piece['k'][];

const given=/^((?:Ground|First|Second|Third|Fourth|Fifth|Sixth) floor|Basement)$|^((?:Basement|Level) \d+)$/;
/** The name of a floor in the middle of a sentence. One that the owner has typed stays as it is. */
export function floorInText(name:string){
  const m=given.exec(name);
  return m?`${m[1]?'the ':''}${name.toLowerCase()}`:name;
}
/** Names that tell places apart: what they are, then the floor, then a number. */
function told(places:readonly (Place&{floor:string})[]):Place[]{
  const count=(names:readonly string[],n:string)=>names.filter(v=>v===n).length,first=places.map(p=>p.name);
  const longer=places.map(p=>count(first,p.name)>1?`${p.name} · ${p.floor}`:p.name),used=new Map<string,number>();
  return places.map(({floor:_,...p},i)=>{
    const name=longer[i];
    if(count(longer,name)<2)return {...p,name};
    const n=(used.get(name)??0)+1;
    used.set(name,n);
    return {...p,name:`${name} ${n}`};
  });
}

/** Which places a choice is for, in words: their names, or how many they are. */
export function listed(places:readonly Place[]){
  const names=places.map(p=>places.length>1?p.name.replace(/ · (.+)$/,' ($1)'):p.name);
  return names.length>3?`${names.length} places`:names.length>1?`${names.slice(0,-1).join(', ')} and ${names[names.length-1]}`:names[0]??'';
}

const known=new WeakMap<readonly Floor[],{ground:number;roof:unknown;layout:unknown;places:Places}>();
/** Where each finish of the catalogue can be seen in a house, the ground floor first. */
export function placesOf(h:House):Places{
  const layout=layoutOf(h),last=known.get(h.floors);
  if(last&&last.ground===h.ground&&last.roof===h.roof&&last.layout===layout)return last.places;
  const places=find(h);
  known.set(h.floors,{ground:h.ground,roof:h.roof,layout,places});
  return places;
}
function find(h:House):Places{
  const layout=layoutOf(h),order=h.floors.map((_,i)=>i).sort((a,b)=>(a<h.ground?1:0)-(b<h.ground?1:0)||Math.abs(a-h.ground)-Math.abs(b-h.ground));
  const floors=(test:(f:Floor,level:number,walls:readonly WallPlan[])=>boolean)=>order.filter(i=>test(h.floors[i],i,levelPlan(h,i).walls)).map((i):Place=>({id:h.floors[i].id,name:h.floors.length>1?h.floors[i].name:'Whole house',level:i}));
  const opens=(kind:ReturnType<typeof surfaceOf>)=>floors((_f,_i,walls)=>walls.some(w=>w.wall.openings.some(o=>surfaceOf(w,o)===kind)));
  const standing=(f:Floor,kinds:readonly Piece['k'][])=>f.pieces.filter(p=>kinds.includes(p.k)&&!layout[p.id]?.gone);
  const lived=floors(f=>f.rooms.some(r=>!outdoor(r))),open=h.roof.vaulted&&h.roof.kind!=='flat'?h.floors.length-1:-1;

  const kitchens=(kinds:readonly Piece['k'][])=>{
    const list=order.flatMap(level=>{
      const floor=h.floors[level],scopes=new Set(standing(floor,kinds).map(p=>kitchenScope(floor,p)));
      return [...scopes].map(id=>({id,level,floor:floor.name,room:floor.rooms.find(r=>r.id===id)}));
    });
    // A kitchen in an open living space is still "the kitchen", unless there are more of them.
    return told(list.map(k=>({...k,name:k.room?.use==='kitchen'?k.room.name:list.length>1&&k.room?`Kitchen · ${k.room.name}`:'Kitchen'})));
  };
  const entrances=order.flatMap(level=>levelPlan(h,level).walls.flatMap(w=>w.wall.openings.filter(o=>o.kind==='entrance').map(o=>{
    const {left,right}=sidesAt(w,o),out=outsideAt(w,o),room=[left,right].find(r=>!outdoor(r));
    // The street lies along the lower edge of the sheet.
    return {id:o.id,level,floor:h.floors[level].name,room,front:level===h.ground?1+o.w+(out?-w.frame.c*out*4:0):0};
  }))).sort((a,b)=>b.front-a.front);
  const entry=told(entrances.map((e,i)=>({id:e.id,level:e.level,floor:e.floor,room:e.room,name:i?`Entrance · ${e.room?.name??e.floor}`:'Front door'})));

  const flights=order.flatMap(level=>levelPlan(h,level).up.map(s=>{
    const floor=h.floors[level],{v}=s.treads[0]??{v:[0,0] as Pt},x=(s.foot[0][0]+s.foot[1][0])/2+v[0]*.1,y=(s.foot[0][1]+s.foot[1][1])/2+v[1]*.1;
    return {id:s.id,level,floor,room:floor.rooms.find(r=>inside(r.poly,x,y)),shared:levelPlan(h,level).up.length>1};
  }));
  const stairs=told(flights.map(s=>({id:s.id,level:s.level,room:s.room,floor:s.floor.name,name:`Stairs from ${floorInText(s.floor.name)}${s.shared&&s.room?` · ${s.room.name}`:''}`})));

  return {
    // Below the ground, only the walls around a light well are ever seen from outside.
    exterior:floors((_f,i,walls)=>walls.some(w=>w.wall.kind!=='garden'&&w.wall.kind!=='glass'&&[...w.left,...w.right].some(s=>i<h.ground?s.room&&outdoor(s.room):outdoor(s.room)))),
    wall:lived,floor:lived,
    // Under a vaulted roof one looks up at its timber, not at a ceiling.
    ceiling:lived.filter(p=>p.level!==open||open<h.ground),window:opens('window'),glazing:opens('glazing'),entry,doors:opens('doors'),
    kitchen:kitchens(['kitchen','island','fridge']),counter:kitchens(['kitchen','island']),stairs,
    seating:floors(f=>standing(f,seats).length>0),
  };
}

/** What a choice for the whole house is stored for: also the floors that have no such thing yet. */
export function targetsOf(h:House):Readonly<Record<Category,readonly string[]>>{
  const places=placesOf(h),all=h.floors.map(f=>f.id),ids=(list:readonly Place[])=>list.map(p=>p.id),kitchens=[...new Set([...ids(places.kitchen),...ids(places.counter)])];
  return {exterior:all,wall:all,floor:all,ceiling:all,window:all,glazing:all,doors:all,seating:all,entry:ids(places.entry),stairs:ids(places.stairs),kitchen:kitchens,counter:kitchens};
}
/** Every id that a finish could belong to. What was chosen for others can be forgotten. */
export const scopesOf=(h:House)=>new Set(h.floors.flatMap(f=>[f.id,...f.rooms.map(r=>r.id),...f.flights.map(s=>s.id),...f.walls.flatMap(w=>w.openings.map(o=>o.id))]));
