import type { Projection } from '../kit/cinema';
import type { Reading } from '../kit/measure';
import type { Light,SunPosition } from '../kit/solar';
import type { SeatKind } from './seats';

export type Mode='walk'|'cutaway'|'house';
export type Quality='standard'|'fast'|'insane';
/** Clear size of the room at hand, and the height of its ceiling. */
export interface RoomSize {w:number;d:number;h:number|null}
export interface CabinetPreview {level:number;label:string;blocked:boolean;opened:number}
export interface Measuring {
  measuring:boolean;dimensions:boolean;tape:Reading|null;anchored:boolean;aligned:boolean;tapes:number;
  room:RoomSize|null;cabinet:CabinetPreview|null;
}
/** What the controls around the picture show. */
export interface State extends Measuring {
  /** Index of the floor in the house. */
  level:number;
  mode:Mode;
  quality:Quality;
  light:Light;
  solar:SunPosition|null;
  zoom:number;
  minZoom:number;
  maxZoom:number;
  x:number;
  y:number;
  yaw:number;
  /** Id and name of the viewpoint, or 'free' after walking away from it. */
  stop:string;
  spot:string;
  /** Id of the room the visitor stands in. */
  roomId:string|null;
  locked:boolean;
  seated:boolean;
  /** What he could sit down on from here. */
  canSit:false|SeatKind;
  lying:boolean;
  /** He sits on something that one can lie on. */
  canLie:boolean;
  /** The television in front of him. */
  tv:false|'on'|'off';
  /** The door in front of him, if there is no seat. */
  door:false|'open'|'closed';
  /** Something that he has asked for takes a moment: the person, or the film on a television. */
  preparing:boolean;
  breeze:boolean;
  thirdPerson:boolean;
  personHeight:number;
  projection:Projection;
  hasCinema:boolean;
  cinemaBusy:boolean;
}
export const noMeasure:Measuring={measuring:false,dimensions:false,tape:null,anchored:false,aligned:false,tapes:0,room:null,cabinet:null};
export const firstState:State={...noMeasure,level:0,mode:'walk',quality:'standard',light:'day',solar:null,zoom:100,minZoom:50,maxZoom:200,x:0,y:0,yaw:0,
  stop:'free',spot:'',roomId:null,locked:false,seated:false,canSit:false,lying:false,canLie:false,tv:false,door:false,preparing:false,breeze:false,thirdPerson:false,personHeight:160,projection:'up',hasCinema:false,cinemaBusy:false};
