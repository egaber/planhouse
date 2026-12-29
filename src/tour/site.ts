import { Group,Mesh,type Texture } from 'three';
import { Batch } from '../kit/batch';
import type { Tree } from '../kit/foliage';
import type { Lawn } from '../kit/lawn';
import type { YardLights } from '../kit/night';
import type { Basin } from '../kit/poolWater';
import { corners,rect,type Rect } from '../house/geometry';
import { elevations,type CarSpot,type House } from '../house/model';
import { blockAt,type Block,type Outside,type Placed } from '../house/nav';
import { layAreas } from '../house/regions';
import type { Stop } from '../house/views';
import { carMesh } from '../garden/carMesh';
import { carOf } from '../garden/cars';
import { carsKey,feetKey,gardenPlan,type GardenPlan } from '../garden/compose';
import { boundaryPhoto,photosAtNight,type Boundary } from '../garden/photos';
import { buildGarden,type GardenShop as Shed } from '../garden/scene';
import { gardenStops } from '../garden/stops';
import { streetPlan,type Town } from '../garden/street';
import { plotOf } from '../garden/survey';

export { plotOf } from '../garden/survey';
export interface GardenShop extends Shed {
  town:Town;
}
/** Everything outside the house. */
export interface SiteModel {
  /** Paving, lawn, walls and garden furniture. */
  group:Group;
  /** Trees, beds and grass: left out of the view from above. */
  plants:Group;
  water:Group;
  /** Street, neighbours and the ground beyond the plot, for a visitor on foot. */
  street:Group;
  /** The owner's photographs along the boundary. */
  photos:Group;
  /** A base below the plot, for the view from outside. */
  studio:Group;
  trees:Tree[];
  beds:Mesh[];
  lawn?:Lawn;
  lights:YardLights;
  plot:Rect;
  house:Rect;
  basin?:Basin;
  outside:Outside;
  /** Garden seats a visitor can use. */
  seats:readonly Placed[];
  stops:Stop[];
  plan:GardenPlan;
  /** Lamps and windows along the street. */
  night(on:boolean):void;
  /** Put the cars in their places. The garden stays as it is. */
  park(cars:readonly CarSpot[]):void;
  /** Show a photograph along a side of the plot, or take it away. */
  picture(side:Boundary,map?:Texture):void;
  dispose():void;
}
/** What the garden depends on. A garden with the same key need not be planted again. */
export function siteKey(h:House){
  const {site:{cars,yard,street,front,rear,left,right},floors,ground}=h,g=floors[ground],below=floors.slice(0,ground).map(f=>[f.rise,f.clear,f.flights,f.rooms.filter(r=>r.use==='well').map(r=>r.poly),f.walls.map(w=>[w.a,w.b,w.t])]);
  return JSON.stringify([yard,street,front,rear,left,right,g?.walls.map(w=>[w.a,w.b,w.t,w.kind,w.openings.map(o=>[o.kind,o.at,o.w,o.sill,o.h])]),g?.rooms.map(r=>[r.use,r.poly]),g?.pieces.filter(p=>p.k==='kitchen'||p.k==='patioSeat'||p.k==='outdoorKitchen').map(p=>[p.k,p.x,p.y]),
    below,floors.slice(ground+1).map(f=>[f.walls.map(w=>[w.a,w.b,w.t,w.openings.length]),f.rooms.map(r=>r.poly)]),g&&carsKey(gardenPlan(h).bays,cars),feetKey(h)]);
}

/** Grass as far as one sees, when the street is turned off. */
function meadow(plot:Rect,m:GardenShop['p']){
  const b=new Batch(),wide=rect(plot.x-170,plot.y-170,plot.X+170,plot.Y+170);
  b.slab(layAreas([{poly:corners(wide),tag:1},{poly:corners(plot),tag:null}]),-.3,-.05,{over:()=>m.grass});
  return b.finish('Surrounding ground');
}
/** The plot as a block on a table. It goes down as far as the basement. */
function plinth(h:House,plot:Rect,p:GardenShop['p']){
  const b=new Batch(),lowest=Math.min(0,...elevations(h)),low=lowest<-.1?lowest-.35:-.55,t=.07;
  for(const x of [plot.x-t/2,plot.X+t/2])b.box(x,(plot.y+plot.Y)/2,low,t,plot.Y-plot.y+2*t,-.05-low,p.concrete);
  for(const y of [plot.y-t/2,plot.Y+t/2])b.box((plot.x+plot.X)/2,y,low,plot.X-plot.x,t,-.05-low,p.concrete);
  b.box((plot.x+plot.X)/2,(plot.y+plot.Y)/2,low-.025,400,400,.02,p.roof);
  return b.finish('Study plinth');
}

export function buildSite(h:House,shop:GardenShop):SiteModel{
  const {house,plot}=plotOf(h),plan=gardenPlan(h),garden=buildGarden(plan,shop),{town:{m}}=shop,s=streetPlan(plan,h),{water}=plan.pool??{};
  const town=h.site.street?shop.town.show(s):undefined,street=town?.group??meadow(plot,shop.p),photos=new Group(),studio=plinth(h,plot,shop.p),parked=new Group();
  photos.name='Photographs along the boundary';parked.name='Parked cars';
  garden.group.add(parked);
  // One can walk out to the street, and over the gratings of light wells.
  const ground=layAreas<1>([{poly:corners(plot),tag:1},{poly:corners(s.walk),tag:1},...plan.holes.map(poly=>({poly,tag:null})),...plan.survey.pits.filter(q=>q.grate).map(q=>({poly:q.poly,tag:1 as const})),...water?[{poly:corners(water),tag:null}]:[]]);
  const fixed=[...garden.blocks,...town?.blocks??[]],pictures=()=>photos.children.filter(o=>o instanceof Mesh);
  let cars:Block[]=[],dark=false;
  const site:SiteModel={...garden,street,photos,studio,plot,house,plan,trees:[...garden.trees,...town?.trees??[]],stops:gardenStops(plan,h.ground),
    outside:{ground,get blocks(){return [...fixed,...cars];}},
    night(on){dark=on;m.setNight(on);photosAtNight(pictures(),on);},
    park(list){
      parked.clear();
      cars=list.map(c=>{
        const car=carOf(c.model),shape=carMesh(car,m);
        shape.position.set(c.x,0,-c.y);shape.rotation.y=c.a*Math.PI/180;parked.add(shape);
        return blockAt(c.x,c.y,c.a,car.w,car.d,0,car.h);
      });
    },
    picture(side,map){
      for(const old of pictures().filter(o=>o.name===side)){old.removeFromParent();old.geometry.dispose();(old.material as {dispose():void}).dispose();}
      if(map)photos.add(boundaryPhoto(side,map,plot));
      if(town)town.sides[side].visible=!map;
      photosAtNight(pictures(),dark);
    },
    dispose(){
      for(const g of [garden.group,garden.water,street,photos,studio])g.removeFromParent();
      // The next garden uses the same shaders. Let go of these only once that one is on the screen.
      setTimeout(()=>{
        garden.dispose();
        // The street belongs to the town, which may still show it.
        for(const g of [...town?[]:[street],photos,studio])g.traverse(o=>{if(o instanceof Mesh)o.geometry.dispose();});
        for(const o of pictures())(o.material as {dispose():void}).dispose();
      },1500);
    }};
  site.park(h.site.cars);
  return site;
}
