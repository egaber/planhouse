import type { Floor,House,Pt,SheetRef } from '../house/model';
import { dist,mm,rotate } from '../house/geometry';
import { floorOf,onFloor } from './floors';
import { go,less,round } from './joints';

/** The original drawing under a floor. `a` turns it about its upper left corner, in degrees anticlockwise. */
export type Underlay=SheetRef&{a?:number};
/** Metres of a pixel: the upper left corner of the picture lies at x, y, and its rows run down the sheet. */
export const toMetres=(s:Underlay,[px,py]:Pt):Pt=>rotate([s.x+px*s.scale,s.y-py*s.scale],s.a??0,[s.x,s.y]);
export function toPixels(s:Underlay,p:Pt):Pt{
  const [x,y]=rotate(p,-(s.a??0),[s.x,s.y]);
  return [(x-s.x)/s.scale,(s.y-y)/s.scale];
}
export const sheetCorners=(s:Underlay):Pt[]=>([[0,s.height],[s.width,s.height],[s.width,0],[0,0]] as Pt[]).map(p=>toMetres(s,p));

const change=(h:House,level:string,edit:(s:Underlay)=>Underlay)=>onFloor(h,level,f=>f.sheet?{...f,sheet:edit(f.sheet)}:f);
export const moveSheet=(h:House,level:string,d:Pt)=>d[0]||d[1]?change(h,level,s=>({...s,x:mm(s.x+d[0]),y:mm(s.y+d[1])})):h;
export const turnSheet=(h:House,level:string,deg:number,about:Pt)=>deg?change(h,level,s=>{
  const [x,y]=rotate([s.x,s.y],deg,about),a=((s.a??0)+deg+540)%360-180,next:Underlay={...s,x:mm(x),y:mm(y),a:Math.round(a*100)/100};
  if(!next.a)delete next.a;
  return next;
}):h;

/** A floor k times as large in plan, as if its drawing had been read at another scale. Heights stay. */
export function scaleFloor(f:Floor,k:number,about:Pt):Floor{
  const at=(p:Pt)=>round(go(about,less(p,about),k));
  return {...f,
    walls:f.walls.map(w=>({...w,a:at(w.a),b:at(w.b),t:mm(w.t*k),openings:w.openings.map(o=>({...o,at:mm(o.at*k),w:mm(o.w*k)}))})),
    rooms:f.rooms.map(r=>({...r,poly:r.poly.map(at)})),
    pieces:f.pieces.map(p=>{const [x,y]=at([p.x,p.y]);return {...p,x,y,w:mm(p.w*k),d:mm(p.d*k),...(p.parts?{parts:p.parts.map(q=>({...q,at:mm(q.at*k)}))}:{})};}),
    flights:f.flights.map(s=>({...s,path:s.path.map(at),w:mm(s.w*k)})),
  };
}
export interface Calibration {/** Scale what was read from the drawing too. */geometry:boolean;/** Do the same on every level. */all:boolean}
/** Two points of the drawing are really this far apart. The first one stays where it is. */
export function calibrate(h:House,level:string,p:Pt,q:Pt,metres:number,{geometry,all}:Calibration):House{
  const k=metres/dist(p,q);
  if(!Number.isFinite(k)||k<=0||Math.abs(k-1)<1e-5||!floorOf(h,level))return h;
  return {...h,floors:h.floors.map(f=>{
    if(f.id!==level&&!all||!geometry&&!f.sheet)return f;
    const next=geometry?scaleFloor(f,k,p):f;
    return f.sheet?{...next,sheet:{...f.sheet,scale:f.sheet.scale*k,x:mm(p[0]+(f.sheet.x-p[0])*k),y:mm(p[1]+(f.sheet.y-p[1])*k)}}:next;
  })};
}
