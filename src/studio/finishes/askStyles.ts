import type { Category } from '../../kit/designLibrary';
import type { StoneWall } from '../../kit/stones';

/** Which finish Styles opens with, when another tool leads on to it. */
let next:{key:Category;scope:string}|undefined;
export const askStyles=(key:Category,scope:string)=>{next={key,scope};};
export const askedStyles=()=>next;
export const stylesAnswered=()=>{next=undefined;};

/** The same for Stone: the walls to clad. */
let walls:readonly StoneWall[]|undefined;
export const askStone=(w:readonly StoneWall[])=>{walls=w;};
export const askedStone=()=>walls;
export const stoneAnswered=()=>{walls=undefined;};
