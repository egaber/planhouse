import type { Design,House } from '../../house/model';
import type { Mode,State } from '../../tour/state';
import type { Tour } from '../../tour/tour';

export type PanelId='finishes'|'styles'|'stone'|'kitchen'|'living'|'dining'|'entry'|'parking'|'garden'|'stairs'|'heights'|'roof'|'pergola'|'site'|'solar';
/** What every design tool works with. */
export interface PanelProps {
  house:House;
  state:State;
  tour:Tour;
  /** Change finishes and settings; `undefined` takes one back. Calls with the same `gesture` in a row are one step to undo. */
  design(change:Partial<Design>,note:string,gesture?:string):void;
  /** Change anything else about the house. Return the same house to leave it alone. */
  edit(change:(h:House)=>House,note:string,gesture?:string):void;
  /** Go to a viewpoint by its id. */
  visit(stop:string,mode?:Mode):void;
  message(text:string):void;
  close():void;
  /** Go on to another tool. */
  open(panel:PanelId):void;
  /** The owner's photographs and drawings. */
  files:{put(data:Blob):Promise<string>;get(id:string):Promise<Blob>;remove(id:string):Promise<void>};
}