import type { Piece,PieceKind } from '../house/model';

/** Things to put into a house, with the sizes they usually have. */
export type Look=Omit<Piece,'id'|'x'|'y'|'a'>;
export interface Product {
  id:string;
  group:Group;
  name:string;
  piece:Look;
}
export const groups=['Living','Dining','Kitchen','Bedroom','Bathroom','Utility','Work','Hall & storage','Decor','Garden','Ceiling & power'] as const;
export type Group=typeof groups[number];

type Range=readonly [number,number];
interface Kind {name:string;w:Range;d:Range;/** Its back belongs against a wall. */wall?:true}
/** Names and limits by kind, in metres. */
export const kinds:Readonly<Record<PieceKind,Kind>>={
  sofa:{name:'Sofa',w:[1.2,4.2],d:[.7,1.4],wall:true},lounge:{name:'Lounge chair',w:[.6,1.1],d:[.6,1.2]},armchair:{name:'Armchair',w:[.6,1.3],d:[.6,1.3]},
  coffee:{name:'Coffee table',w:[.35,1.8],d:[.35,1.4]},hamper:{name:'Basket',w:[.25,.8],d:[.25,.8]},
  bed:{name:'Bed',w:[.7,2.2],d:[1.4,2.4],wall:true},nightstand:{name:'Nightstand',w:[.3,.9],d:[.3,.6],wall:true},
  desk:{name:'Desk & chair',w:[.8,2.6],d:[.5,1],wall:true},closet:{name:'Wardrobe',w:[.5,6],d:[.35,.75],wall:true},entryCloset:{name:'Entry storage & bench',w:[1.5,5],d:[.3,.7],wall:true},
  dining:{name:'Dining table',w:[.8,3.6],d:[.7,1.6]},rug:{name:'Rug',w:[.6,6],d:[.6,5]},media:{name:'TV unit',w:[.9,4.5],d:[.25,.7],wall:true},wallTv:{name:'Wall TV',w:[.6,2.4],d:[.04,.15],wall:true},
  vanity:{name:'Washbasin',w:[.4,2.4],d:[.35,.65],wall:true},shower:{name:'Shower',w:[.7,2.4],d:[.7,2],wall:true},bath:{name:'Bathtub',w:[1.3,2.1],d:[.65,1.2],wall:true},toilet:{name:'Toilet',w:[.34,.5],d:[.45,.75],wall:true},
  plant:{name:'Plant',w:[.2,1.4],d:[.2,1.4]},art:{name:'Picture',w:[.3,2.4],d:[.02,.08],wall:true},shelf:{name:'Shelves',w:[.4,4],d:[.2,.6],wall:true},lamp:{name:'Floor lamp',w:[.15,.7],d:[.15,.7]},
  washer:{name:'Washing machine',w:[.55,.75],d:[.5,.75],wall:true},lift:{name:'Lift',w:[.9,2.2],d:[.9,2.2]},cinema:{name:'Projection screen',w:[1.4,4.5],d:[.12,.3],wall:true},
  shoeBench:{name:'Shoe bench',w:[.8,2],d:[.25,.5],wall:true},patioSeat:{name:'Garden seat',w:[.65,2.6],d:[.65,1.1]},patioTable:{name:'Garden table',w:[.4,1.8],d:[.4,1.2]},outdoorKitchen:{name:'Outdoor kitchen',w:[1.9,4],d:[.6,.9],wall:true},
  kitchen:{name:'Kitchen run',w:[.6,8],d:[.5,.8],wall:true},island:{name:'Kitchen island',w:[1.2,4],d:[.7,1.5]},fridge:{name:'Fridge',w:[.55,1.4],d:[.55,.85],wall:true},
  gypsum:{name:'Lowered ceiling',w:[.2,30],d:[.2,30]},downlight:{name:'Recessed light',w:[.12,.12],d:[.12,.12]},pendant:{name:'Pendant lamp',w:[.36,.36],d:[.36,.36]},
  speaker:{name:'Ceiling speaker',w:[.24,.24],d:[.24,.24]},outlet:{name:'Power outlet',w:[.09,.09],d:[.02,.02],wall:true},
};
/** Centimetres. */
export const mounts:Readonly<Partial<Record<PieceKind,{label:string;min:number;max:number}>>>={
  gypsum:{label:'Ceiling drop',min:4,max:60},pendant:{label:'Pendant drop',min:25,max:150},outlet:{label:'Height above floor',min:10,max:240},
};
const look=(k:PieceKind,w:number,d:number,style=0,more:Partial<Look>={}):Look=>({k,w,d,style,...more});

export const catalog:readonly Product[]=[
  {id:'sofa3',group:'Living',name:'Three-seat sofa',piece:look('sofa',2.64,.94,3)},
  {id:'sofa2',group:'Living',name:'Two-seat sofa',piece:look('sofa',1.8,.92)},
  {id:'lounge',group:'Living',name:'Cane lounge chair',piece:look('lounge',.78,.8)},
  {id:'armchair',group:'Living',name:'Armchair',piece:look('armchair',.85,.82)},
  {id:'rose',group:'Living',name:'Rose armchair',piece:look('armchair',.85,.82,2)},
  {id:'coffee',group:'Living',name:'Stone coffee table',piece:look('coffee',1.1,.84)},
  {id:'tea',group:'Living',name:'Tea table',piece:look('coffee',.62,.62,2)},
  {id:'media',group:'Living',name:'TV unit',piece:look('media',2,.42)},
  {id:'hearth',group:'Living',name:'TV & fireplace wall',piece:look('media',2.9,.42,1)},
  {id:'wallTv',group:'Living',name:'Wall TV',piece:look('wallTv',1.45,.08)},
  {id:'cinema',group:'Living',name:'Projection screen',piece:look('cinema',2.6,.2)},
  {id:'rug',group:'Living',name:'Woven rug',piece:look('rug',2.8,2)},
  {id:'round',group:'Living',name:'Round rug',piece:look('rug',2.2,2.2,1)},
  {id:'braid',group:'Living',name:'Braided rug',piece:look('rug',1.8,1.8,2)},
  {id:'table4',group:'Dining',name:'Round table for\u00a04',piece:look('dining',1.15,1.15,0,{seats:4})},
  {id:'table6r',group:'Dining',name:'Round table for\u00a06',piece:look('dining',1.45,1.45,0,{seats:6})},
  {id:'table6',group:'Dining',name:'Table for\u00a06',piece:look('dining',1.8,.95,0,{seats:6})},
  {id:'table8',group:'Dining',name:'Stone table for\u00a08',piece:look('dining',2.3,1,1,{seats:8})},
  {id:'run',group:'Kitchen',name:'Kitchen run',piece:look('kitchen',3.6,.62,0,{fit:'run',parts:[{k:'fridge',at:.4},{k:'sink',at:1.7},{k:'hob',at:2.9}]})},
  {id:'short',group:'Kitchen',name:'Short run with sink',piece:look('kitchen',1.8,.62,0,{fit:'run',parts:[{k:'sink',at:.9}]})},
  {id:'tall',group:'Kitchen',name:'Oven & pantry units',piece:look('kitchen',1.12,.62,0,{fit:'run',parts:[{k:'oven',at:.31},{k:'pantry',at:.87}]})},
  {id:'island',group:'Kitchen',name:'Island with 6 stools',piece:look('island',2.6,1.1,0,{fit:'oak'})},
  {id:'bar',group:'Kitchen',name:'Island with a row of stools',piece:look('island',2.4,1,1,{fit:'oak'})},
  {id:'fridge',group:'Kitchen',name:'Fridge',piece:look('fridge',.9,.68,0,{fit:'tower'})},
  {id:'bed',group:'Bedroom',name:'Double bed',piece:look('bed',1.7,2.1)},
  {id:'king',group:'Bedroom',name:'King-size bed',piece:look('bed',1.9,2.15,2)},
  {id:'single',group:'Bedroom',name:'Single bed',piece:look('bed',.95,2.05,1)},
  {id:'nightstand',group:'Bedroom',name:'Nightstand',piece:look('nightstand',.48,.42,1)},
  {id:'wardrobe',group:'Bedroom',name:'Wardrobe',piece:look('closet',1.8,.6)},
  {id:'panels',group:'Bedroom',name:'Panelled wardrobe',piece:look('closet',2.4,.6,1)},
  {id:'vanity',group:'Bathroom',name:'Washbasin unit',piece:look('vanity',.9,.5)},
  {id:'basin',group:'Bathroom',name:'Small washbasin',piece:look('vanity',.5,.4)},
  {id:'toilet',group:'Bathroom',name:'Toilet',piece:look('toilet',.38,.56)},
  {id:'shower',group:'Bathroom',name:'Shower',piece:look('shower',.9,1.2)},
  {id:'walkin',group:'Bathroom',name:'Walk-in shower',piece:look('shower',1,1.6,1)},
  {id:'bath',group:'Bathroom',name:'Bathtub',piece:look('bath',1.7,.75)},
  {id:'hamper',group:'Bathroom',name:'Laundry basket',piece:look('hamper',.42,.42)},
  {id:'washer',group:'Utility',name:'Washing machine',piece:look('washer',.6,.62)},
  {id:'stack',group:'Utility',name:'Washer & dryer',piece:look('washer',.6,.62,1)},
  {id:'lift',group:'Utility',name:'Lift car',piece:look('lift',1.1,1.4)},
  {id:'desk',group:'Work',name:'Oak desk & chair',piece:look('desk',1.45,.65)},
  {id:'shelf',group:'Work',name:'Display shelves',piece:look('shelf',1.5,.4)},
  {id:'entry',group:'Hall & storage',name:'Entry storage & bench',piece:look('entryCloset',2.8,.6)},
  {id:'shoes',group:'Hall & storage',name:'Shoe bench & mirror',piece:look('shoeBench',1.3,.3)},
  {id:'fig',group:'Decor',name:'Fiddle-leaf fig',piece:look('plant',.6,.6,2)},
  {id:'pot',group:'Decor',name:'Potted plant',piece:look('plant',.45,.45)},
  {id:'opal',group:'Decor',name:'Opal floor lamp',piece:look('lamp',.4,.18,1)},
  {id:'shade',group:'Decor',name:'Floor lamp',piece:look('lamp',.42,.42)},
  {id:'art',group:'Decor',name:'Picture',piece:look('art',.9,.04)},
  {id:'seat',group:'Garden',name:'Garden sofa',piece:look('patioSeat',1.9,.82)},
  {id:'chair',group:'Garden',name:'Garden chair',piece:look('patioSeat',.8,.8)},
  {id:'stone',group:'Garden',name:'Garden table',piece:look('patioTable',1.1,.7)},
  {id:'grill',group:'Garden',name:'Outdoor kitchen',piece:look('outdoorKitchen',2.4,.7)},
  {id:'gypsum',group:'Ceiling & power',name:'Lowered ceiling',piece:look('gypsum',3,3,0,{mount:15})},
  {id:'downlight',group:'Ceiling & power',name:'Recessed light',piece:look('downlight',.12,.12)},
  {id:'pendant',group:'Ceiling & power',name:'Pendant lamp',piece:look('pendant',.36,.36,0,{mount:85})},
  {id:'speaker',group:'Ceiling & power',name:'Ceiling speaker',piece:look('speaker',.24,.24)},
  {id:'outlet',group:'Ceiling & power',name:'Power outlet',piece:look('outlet',.09,.02,0,{mount:30})},
];
/** Cars by the names the document uses. Sizes without the mirrors. */
export const cars=[
  {id:'tesla',name:'Tesla Model Y',w:1.92,d:4.79},{id:'sportage',name:'Kia Sportage',w:1.865,d:4.515},
  {id:'i20',name:'Hyundai i20',w:1.775,d:4.065},{id:'picanto',name:'Kia Picanto',w:1.595,d:3.595},
] as const;
export const carSize=(model:string)=>cars.find(c=>c.id===model)??{id:model,name:'Car',w:1.85,d:4.5};
export const pieceName=(p:Pick<Piece,'k'|'style'|'w'|'d'>)=>
  p.k==='media'&&p.style===1?'TV & fireplace wall':p.k==='washer'&&p.style===1?'Washer & dryer':p.k==='sofa'&&p.w<1.25?'Armchair':kinds[p.k].name;
/** Hangs from the ceiling or sits in a wall, clear of everything on the floor. */
export const mounted=(k:PieceKind)=>k==='gypsum'||k==='downlight'||k==='pendant'||k==='speaker'||k==='outlet';
export const fixedSize=(k:PieceKind)=>kinds[k].w[0]===kinds[k].w[1];
/** Lies on the floor or hangs above it, so other things may stand in the same place. */
export const flat=(k:PieceKind)=>k==='rug'||mounted(k);
