import type { CostSettings } from '../costs/settings';

/**
 * A house as its owner's document. Metres; x runs right and y up the sheet. The 3D model, the
 * editors and the cost estimate all read this one description, and every change is a new one.
 */
export type Pt=[number,number];
export type GlassStyle='clear'|'frosted'|'reeded';

export type OpeningKind='window'|'door'|'double'|'sliding'|'entrance'|'opening';
export interface Opening {
  id:string;
  kind:OpeningKind;
  /** Metres from the wall's start `a` to the nearer jamb. */
  at:number;
  w:number;
  h:number;
  /** Bottom of the opening above the finished floor. A window with sill 0 is fixed glass down to the floor. */
  sill:number;
  /** Jamb that carries the hinges. */
  hinge?:'a'|'b';
  /** Side the leaf opens to: 1 is left of the direction a→b. */
  side?:1|-1;
  glass?:GlassStyle;
  /** Only for entrances: the leaf chosen in Entry. */
  leaf?:Leaf;
}
export type DoorStyle='paneled'|'rustic'|'modern'|'glazed';
export interface Leaf {style:DoorStyle;color:string;/** Width of a bolted half leaf in centimetres, or 0. */half:number}

/** `glass` is a balustrade, `garden` a wall outside the house. */
export type WallKind='wall'|'glass'|'parapet'|'garden';
export interface Wall {
  id:string;
  a:Pt;
  b:Pt;
  /** Thickness. The axis a–b runs in the middle. */
  t:number;
  /** Height above the finished floor. Left out: up to the ceiling. */
  h?:number;
  kind:WallKind;
  openings:readonly Opening[];
}

export const roomUses={
  living:'Living room',kitchen:'Kitchen',dining:'Dining room',bedroom:'Bedroom',bath:'Bathroom',wc:'Guest WC',hall:'Hall',
  office:'Office',laundry:'Laundry',closet:'Walk-in closet',storage:'Storage',safe:'Safe room',gym:'Gym',cinema:'Cinema',
  garage:'Garage',tech:'Plant room',stairs:'Stair hall',lift:'Lift',room:'Room',
  terrace:'Terrace',well:'Light well',void:'Open to below',
} as const;
export type RoomUse=keyof typeof roomUses;
/** Under the open sky. */
export const outdoorUses:readonly RoomUse[]=['terrace','well'];
export const wetUses:readonly RoomUse[]=['bath','wc','laundry'];
export interface Room {
  id:string;
  name:string;
  use:RoomUse;
  /** Clear floor between the faces of its walls, anticlockwise. */
  poly:readonly Pt[];
}

export type PieceKind='sofa'|'lounge'|'armchair'|'coffee'|'hamper'|'bed'|'nightstand'|'desk'|'closet'|'entryCloset'|'dining'|'rug'|'media'|'wallTv'
  |'vanity'|'shower'|'bath'|'toilet'|'plant'|'art'|'shelf'|'lamp'|'washer'|'lift'|'cinema'
  |'shoeBench'|'patioSeat'|'patioTable'|'outdoorKitchen'|'kitchen'|'island'|'fridge'|'gypsum'|'downlight'|'pendant'|'speaker'|'outlet';
export interface Piece {
  id:string;
  k:PieceKind;
  /** Centre, size across and front to back, and degrees anticlockwise. At 0° the back faces up the sheet. */
  x:number;
  y:number;
  w:number;
  d:number;
  a:number;
  style:number;
  /** Which kind of kitchen run, island or fridge. */
  fit?:'run'|'appliance-wall'|'sink-niche'|'window-run'|'return'|'oak'|'pine'|'tower'|'recess';
  /** What stands where in a kitchen run, in metres from its left end as seen from the front. */
  parts?:readonly {k:'sink'|'hob'|'fridge'|'oven'|'pantry'|'coffee';at:number}[];
  /** Centimetres: drop of a ceiling panel or pendant, or height of an outlet. */
  mount?:number;
  /** Seats at a dining table. */
  seats?:4|6|8;
  /** Stools at an island. Left out: as many as fit. */
  stools?:number;
  /** Put into the house in the furniture editor, where it can also be taken out for good. */
  added?:true;
}
/** What Layout A or B changes about a piece: centimetres along x and y, degrees, scale in percent. */
export interface PieceEdit {dx:number;dy:number;turn:number;scale:number;gone?:true}
export type LayoutId='original'|'A'|'B';
export interface Layouts {active:LayoutId;A:Readonly<Record<string,PieceEdit>>;B:Readonly<Record<string,PieceEdit>>}

/** Stairs from this floor to the one above, along the middle of the flight. */
export interface Flight {
  id:string;
  path:readonly Pt[];
  w:number;
  /** Turn on steps instead of a flat landing. */
  winders?:boolean;
  /** Side of the open rail; 0 for a flight between two walls. */
  rail:1|-1|0;
}

/** Where the drawing lies under the floor: metres = origin + pixels · scale, with y turned over. */
export interface SheetRef {blob:string;width:number;height:number;scale:number;x:number;y:number;/** Turned about its upper left corner, in degrees anticlockwise. */a?:number}
export interface Floor {
  id:string;
  name:string;
  /** Short tag on the level switch: B1, G, 01. */
  tag:string;
  /** Finished floor to finished floor. */
  rise:number;
  /** Clear height below the bare ceiling. */
  clear:number;
  walls:readonly Wall[];
  rooms:readonly Room[];
  pieces:readonly Piece[];
  flights:readonly Flight[];
  sheet?:SheetRef;
}

export type RoofKind='flat'|'gable'|'hip';
export interface Roof {kind:RoofKind;/** Percent. */pitch:number;/** Overhang in metres. */eaves:number;ridge:'x'|'y'|'auto';/** Show the rafters instead of a flat ceiling. */vaulted:boolean}

export type YardLayout='plan'|'lane'|'terrace'|'east'|'compact'|'lawn';
export interface CarSpot {id:string;model:string;x:number;y:number;a:number}
export interface Site {
  /** Clear ground around the outline of the ground floor. */
  front:number;
  rear:number;
  left:number;
  right:number;
  yard:YardLayout;
  street:boolean;
  cars:readonly CarSpot[];
  address:string;
  latitude:number;
  longitude:number;
  /** Degrees clockwise from north to the top of the sheet. */
  bearing:number;
}

export interface House {
  version:1;
  /** From the lowest level up. */
  floors:readonly Floor[];
  /** Index of the ground floor. */
  ground:number;
  roof:Roof;
  site:Site;
  layouts:Layouts;
  design:Design;
  /** The owner's own quantities, prices and dates in Costs. */
  costs?:CostSettings;
}

/** Finishes and settings chosen in the studio. Everything is optional: left out means as delivered. */
export interface Design {
  styles?:Styles;
  stones?:Readonly<Partial<Record<StoneWall,StonePick>>>;
  rail?:string;
  stairs?:'original'|'steel';
  railing?:'mesh'|'bars'|'glass'|'iron'|'slats';
  /** Type and railing of single flights by their ids, where they differ from the rest of the house. */
  flights?:Readonly<Record<string,Pick<Design,'stairs'|'railing'>>>;
  stairWall?:'plaster'|'concrete';
  chairs?:'upholstered'|'sling';
  tvWall?:'original'|'stone'|'concrete';
  tvHeight?:number;
  roofFloor?:'silver'|'travertine'|'basalt'|'teak'|'original';
  islandEnd?:'waterfall'|'oak'|'fluted';
  islandFront?:'oak'|'glass';
  worktop?:'quartz'|'marble';
  /** How far the stools of an island are pulled out, in centimetres, by the island's id. */
  stools?:Readonly<Record<string,readonly number[]>>;
  /** Furniture as it stood before Living or Dining moved it, by the id of the room or the table: the way back to the plan. */
  planned?:Readonly<Record<string,Planned>>;
  entryDepth?:30|35|40|45|50|55|60;
  entryStorage?:'all'|'bench'|'bench-plus';
  entryBench?:'door'|'after';
  personHeight?:number;
  thirdPerson?:boolean;
  glazingDrop?:number;
  ceiling?:'none'|'ground';
  gypsumDrop?:number;
  gypsumGap?:number;
  perimeterLed?:boolean;
  curtains?:boolean;
  pergola?:Partial<PergolaChoice>;
  light?:'day'|'late'|'night';
  sun?:{date:string;minute:number};
  /** Uploaded photographs shown along a boundary of the plot. */
  photos?:Readonly<Partial<Record<'left'|'right'|'rear',string>>>;
}
/** `added` lists the ids of what the new arrangement has brought along, `away` of what it has no room for. */
export interface Planned {pieces:readonly Piece[];added:readonly string[];away:readonly string[]}
/** Category → floor, entrance, kitchen or flight → catalogue id. */
export type Styles=Readonly<Record<string,Readonly<Record<string,string>>>>;
/** The ground-floor facade and the walls behind the televisions. */
export type StoneWall='F'|'T';
export interface StonePick {stone:string;finish:string;laying:string}
export interface PergolaChoice {
  on:boolean;
  type:'slats'|'louvers'|'fabric';
  align:'west'|'center'|'east';
  frame:'aluminum'|'oak';
  roof:'aluminum'|'oak';
  frameColor:string;
  roofColor:string;
  /** Centimetres. */
  width:number;
  depth:number;
  height:number;
  gap:number;
  angle:number;
  extension:number;
}

export const defaultRoof:Roof={kind:'flat',pitch:40,eaves:.38,ridge:'auto',vaulted:false};
export const defaultSite:Site={front:6,rear:11.7,left:3.2,right:3.2,yard:'plan',street:true,cars:[],address:'',latitude:32.0853,longitude:34.7818,bearing:0};
export const defaultLayouts:Layouts={active:'original',A:{},B:{}};
export const emptyHouse=():House=>({version:1,floors:[],ground:0,roof:defaultRoof,site:defaultSite,layouts:defaultLayouts,design:{}});

export const groundFloor=(h:House)=>h.floors[h.ground];
export const floorIndex=(h:House,id:string)=>h.floors.findIndex(f=>f.id===id);
/** Finished level of every floor. The ground floor is ±0.00. */
export function elevations(h:House):number[]{
  const out:number[]=[];
  h.floors.forEach((_,i)=>out.push(i?out[i-1]+h.floors[i-1].rise:0));
  const zero=out[h.ground]??0;
  return out.map(z=>Math.round((z-zero)*1000)/1000);
}
const ordinals=['First','Second','Third','Fourth','Fifth','Sixth'];
/** Ids, tags and names of the levels of a house, from the lowest up. */
export function levelNames(below:number,above:number){
  return [
    ...Array.from({length:below},(_,i)=>({id:`B${below-i}`,tag:`B${below-i}`,name:below===1?'Basement':`Basement ${below-i}`})),
    {id:'G',tag:'G',name:'Ground floor'},
    ...Array.from({length:above},(_,i)=>({id:String(i+1),tag:String(i+1).padStart(2,'0'),name:i<ordinals.length?`${ordinals[i]} floor`:`Level ${i+1}`})),
  ];
}

let counter=0;
/** Short ids that stay unique within a document, also after it is saved and opened again. */
export function newId(prefix:string){
  counter++;
  return `${prefix}${Date.now().toString(36).slice(-6)}${counter.toString(36)}`;
}
