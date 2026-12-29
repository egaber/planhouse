import * as T from 'three';

/** A television that can be switched on: the middle of its glass in the world, and the way it faces. */
export interface Screen {/** The piece of furniture it belongs to. */key:string;level:number;at:T.Vector3;yaw:number;w:number;h:number;glass:T.Mesh}

/** The televisions of a floor, wherever they stand or hang now. `dark` is the finish of their glass. */
export function screensIn({furniture,level}:{furniture:T.Object3D;level:number},dark:T.Material):Screen[]{
  furniture.updateWorldMatrix(true,true);
  return furniture.children.flatMap((piece):Screen[]=>{
    const all:T.Mesh[]=[];
    piece.traverse(o=>{if(o instanceof T.Mesh&&o.material===dark)all.push(o);});
    const glass=all.at(0),key=piece.userData.piece as string|undefined;
    if(!glass||!key||!piece.visible)return [];
    const g=glass.geometry;
    if(!g.boundingBox)g.computeBoundingBox();
    const {min,max}=g.boundingBox!,scale=glass.getWorldScale(new T.Vector3()).x,{x,z}=glass.getWorldDirection(new T.Vector3());
    // The picture lies a hair in front of the dark glass, inside its frame.
    return [{key,level,at:glass.localToWorld(new T.Vector3((min.x+max.x)/2,(min.y+max.y)/2,max.z+.002)),yaw:Math.atan2(x,z),w:(max.x-min.x-.016)*scale,h:(max.y-min.y-.016)*scale,glass}];
  });
}
