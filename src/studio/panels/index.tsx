import { lazy,type ComponentType,type LazyExoticComponent } from 'react';
import type { RoomTool } from '../icons';
import type { PanelId,PanelProps } from './types';

export type { PanelId,PanelProps } from './types';
interface Tool {label:string;title:string;view:LazyExoticComponent<ComponentType<PanelProps>>}
export const tools:Record<PanelId,Tool>={
  finishes:{label:'Finishes',title:'Materials and fittings where you are',view:lazy(()=>import('./Finishes'))},
  styles:{label:'Styles',title:'Choose a designer look or change an individual finish',view:lazy(()=>import('./Styles'))},
  stone:{label:'Stone',title:'Natural stone for the ground-floor facade and the TV walls · חיפוי אבן',view:lazy(()=>import('./Stone'))},
  kitchen:{label:'Kitchen',title:'Island, worktop, stools and storage',view:lazy(()=>import('./Kitchen'))},
  living:{label:'Living',title:'Sofas, armchairs, television and cinema',view:lazy(()=>import('./Living'))},
  dining:{label:'Dining',title:'Dining table and chairs',view:lazy(()=>import('./Dining'))},
  entry:{label:'Entry',title:'Front door, wardrobe and bench',view:lazy(()=>import('./Entry'))},
  parking:{label:'Parking',title:'Cars in front of the house',view:lazy(()=>import('./Parking'))},
  garden:{label:'Garden',title:'Pool, lawn, deck and planting',view:lazy(()=>import('./Garden'))},
  stairs:{label:'Stairs',title:'Stairs and railings',view:lazy(()=>import('./Stairs'))},
  heights:{label:'Heights',title:'Walking height and view, glazing, gypsum ceiling, LEDs and curtains',view:lazy(()=>import('./Heights'))},
  roof:{label:'Roof',title:'Flat or tiled roof, its pitch and overhang',view:lazy(()=>import('./Roof'))},
  pergola:{label:'Pergola',title:'Shade over the garden terrace',view:lazy(()=>import('./Pergola'))},
  site:{label:'Site',title:'Address, surroundings and photographs',view:lazy(()=>import('./Site'))},
  solar:{label:'Sun & shadow',title:'Choose a season and time of day',view:lazy(()=>import('./Solar'))},
};
/** The tools on the shelf below the picture. */
export const shelf:readonly (PanelId&RoomTool)[]=['styles','stone','kitchen','living','dining','entry','parking','garden','stairs','heights','roof','pergola'];
