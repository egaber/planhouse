import * as T from 'three';
import type { Assets } from '../kit/assets';
import { selected } from '../kit/designLibrary';
import { flightLook } from '../kit/flights';
import { Nursery } from '../kit/foliage';
import { separateGlass } from '../kit/glassLayer';
import { palette,railColor,type Palette,type RailFinish } from '../kit/materials';
import { sunsetFrame } from '../kit/cinema';
import { daylight } from '../kit/daylight';
import type { NightSource } from '../kit/night';
import { buildPergola } from '../kit/pergola';
import { pergolaLayout,pergolaOf } from '../kit/pergolaDesign';
import { mainDeck,roofFlooring } from '../kit/roofFloor';
import { StylePaints } from '../kit/styleMaps';
import { readStones } from '../kit/stones';
import { disposeFittings,yardMaterials,type YardMaterials } from '../kit/yard';
import { chairsAt } from '../kit/dining';
import { islandSeats } from '../kit/kitchenFit';
import { positionDoors } from '../kit/doors';
import { leanOf,onSheet,type Lean } from '../garden/lean';
import { boundaries,loadPhoto } from '../garden/photos';
import { Town } from '../garden/street';
import { toWorld } from '../house/geometry';
import { emptyHouse,type House } from '../house/model';
import { layoutOf,Walk,type Block,type Placed } from '../house/nav';
import { levelPlan,outsideAt,shellOf } from '../house/shell';
import { allStops,type Stop } from '../house/views';
import { buildLevel,movePanels,type LevelModel,type Workshop } from './level';
import { buildRoof,pitchedRoof,roofOver,type TopRoof } from './roofs';
import { buildSite,siteKey,type SiteModel } from './site';
import { kitWall,porchLamp } from './walls';

/** The dining chairs and stools that go with a table or an island. */
export function seatsOf(p:Placed,pulls?:readonly number[]){
  if(p.k==='dining')return chairsAt(p);
  return p.k==='island'?islandSeats(p,pulls):[];
}
const same=(a:readonly unknown[],b:readonly unknown[])=>a.length===b.length&&a.every((v,i)=>v===b[i]);

/** The whole house in 3D, kept in step with its document. Only what changed is built again. */
export class HouseModel {
  readonly group=new T.Group();
  readonly p:Palette;
  readonly paints:StylePaints;
  readonly yard:YardMaterials;
  readonly terrace:ReturnType<typeof roofFlooring>;
  house:House=emptyHouse();
  levels:LevelModel[]=[];
  site!:SiteModel;
  walk!:Walk;
  stops:Stop[][]=[];
  pergola?:ReturnType<typeof buildPergola>&{layout:ReturnType<typeof pergolaLayout>;lean:Lean};
  private nursery:Nursery;
  private keys:unknown[][]=[];
  private roof?:T.Group;
  private roofKey:unknown[]=[];
  private top?:TopRoof;
  private groundKey='';
  private pergolaKey='';
  private walkKey:unknown[]=[];
  private frameMap?:T.Texture;
  private shop:Workshop;
  private town:Town;
  private parked='';
  /** Loads the owner's photographs of the boundary, and those that are here already, by their ids. */
  private photos?:(id:string)=>Promise<Blob>;
  private pictures=new Map<string,T.Texture>();
  private hung=new Map<string,string|undefined>();
  private gone=false;
  /** Something has arrived that belongs into the picture. */
  onArrival?:()=>void;
  constructor(assets:Assets){
    this.p=palette(assets);
    this.paints=new StylePaints({},{});
    this.yard=yardMaterials(this.p,assets.plants);
    this.terrace=roofFlooring(assets,this.p);
    this.nursery=new Nursery(assets.plants.library,assets.plants.leaves,assets.plants.bark);
    this.shop={p:this.p,paints:this.paints,frame:()=>this.frameMap??=sunsetFrame()};
    this.town=new Town(this.p,assets,this.nursery);
    this.group.name='House';
  }
  /** What gardens and streets are made of, before there is one. */
  get outdoors():T.Material[]{
    return [...this.nursery.finishes.seen,...Object.values(this.yard),...Object.values(this.town.m)].filter(m=>m instanceof T.Material);
  }
  /** Shadows of plants need finishes of their own. */
  get plantShadows(){return this.nursery.finishes.shadows;}
  /** Bring the model up to date. `built` tells whether anything but colours and positions changed. `soon` hears of new parts one by one, long before they can be drawn. */
  update(next:House,soon?:(part:T.Object3D)=>void):{built:boolean;moved:boolean;site:boolean}{
    const h=this.house=next,{design:d}=h,styles=d.styles??{};
    this.paints.select(styles,readStones(d.stones),{ground:h.floors[h.ground]?.id??'',stairs:d.stairWall==='concrete'?this.p.exposedConcrete:undefined});
    this.p.stairRail.color.set(railColor((d.rail??'black') as RailFinish));
    this.terrace.select(d.roofFloor??'silver',mainDeck(h));
    const top=pitchedRoof(h),over=roofOver(top);
    let built=false,moved=false,site=false;
    this.top=top;
    const layout=layoutOf(h),old=this.levels;
    h.floors.forEach((floor,i)=>{
      const key=[...shellOf(floor),...shellOf(h.floors[i-1]),...shellOf(h.floors[i+1]),i-h.ground,this.shapeOf(h,i),i===h.floors.length-1?over?.vaulted?JSON.stringify(h.roof):!!over:''];
      const at=this.keys.findIndex(k=>same(k,key));
      if(at>=0&&old[at]&&at===i){
        const changed=old[i].refit(d,levelPlan(h,i),layout);
        if(changed!==undefined){built=changed||built;return;}
      }
      const model=buildLevel(this.shop,h,i,i===h.floors.length-1?over:undefined);
      // A screen that is down stays down.
      for(const [id,q] of model.cinemas){q.mode=old[i]?.cinemas.get(id)?.mode??'up';q.advance(Infinity);}
      old[i]?.dispose();
      this.levels[i]=model;this.keys[i]=key;
      this.group.add(model.group);soon?.(model.group);
      built=true;
    });
    for(const extra of this.levels.splice(h.floors.length))extra.dispose();
    this.keys.length=h.floors.length;
    if(this.layout!==layout){
      this.layout=layout;moved=true;
      for(const m of this.levels)m.arrange(layout);
    }
    const roofKey=[...h.floors.flatMap(shellOf),JSON.stringify(h.roof),h.ground];
    if(!same(roofKey,this.roofKey)){
      this.roofKey=roofKey;
      this.discard(this.roof);
      this.roof=buildRoof(h,this.p,this.paints,top);
      this.group.add(this.roof);built=true;
    }
    const ground=siteKey(h);
    if(ground!==this.groundKey){
      this.groundKey=ground;
      this.site?.dispose();
      this.site=buildSite(h,{p:this.p,m:this.yard,nursery:this.nursery,town:this.town});
      for(const g of [this.site.group,this.site.water,this.site.street,this.site.photos,this.site.studio]){separateGlass(g);this.group.add(g);}
      built=site=true;
    }
    this.hang(site);
    const parked=JSON.stringify(h.site.cars),drove=parked!==this.parked;
    if(drove){this.parked=parked;if(!site)this.site.park(h.site.cars);}
    const pergola=JSON.stringify([d.pergola,ground]);
    if(pergola!==this.pergolaKey){
      this.pergolaKey=pergola;
      this.pergola?.dispose();this.pergola=undefined;
      const lean=this.lean();
      if(d.pergola?.on&&lean){
        const choice=pergolaOf(d.pergola,lean.at),g=h.floors[h.ground],made=buildPergola(this.p,choice,lean.at,g.clear);
        made.group.position.set(lean.x,0,-lean.y);made.group.rotation.y=T.MathUtils.degToRad(lean.deg);
        this.group.add(made.group);
        this.pergola={...made,layout:pergolaLayout(choice,lean.at),lean};
      }
      built=true;
    }
    const walkKey=[...h.floors,layout,ground,pergola,h.ground,JSON.stringify([d.stools,d.entryDepth,d.entryStorage,d.entryBench])];
    const changed=!same(walkKey,this.walkKey);
    if(changed||drove){
      this.walkKey=walkKey;
      const {stature}=this.walk??{stature:1.6};
      this.walk=new Walk(h,{ground:this.site.outside.ground,blocks:[...this.site.outside.blocks,...this.posts()]},q=>seatsOf(q,d.stools?.[q.id]),stature);
      // A car on the move leaves the views in the house as they are.
      if(changed){this.stops=allStops(h,this.walk);this.stops[h.ground]?.push(...this.site.stops);}
      moved=true;
    }
    return {built,moved,site};
  }
  private layout:unknown;
  /**
   * The parts of the design that change the shape of a floor, not only its colours. What they change
   * about a single piece of furniture is not among them: the level builds such a piece again by itself.
   */
  private shapeOf(h:House,i:number){
    const {design:d}=h,{book}=this.paints,floor=h.floors[i],flights=[...floor.flights,...h.floors[i-1]?.flights??[]];
    const frame=(key:'window'|'glazing')=>{const s=selected(book,key,floor.id);return s&&[s.division,s.bar];};
    return JSON.stringify([frame('window'),frame('glazing'),selected(book,'doors',floor.id)?.profile??'panel',
      flights.map(f=>{const s=flightLook(d,f.id);return [s.stairs,s.railing];}),d.railing??'mesh',
      floor.walls.flatMap(w=>w.openings.filter(o=>o.kind==='entrance').map(o=>selected(book,'entry',o.id)?.style??o.leaf?.style??'paneled')),
      i===h.ground&&[d.glazingDrop,d.ceiling,d.gypsumDrop,d.gypsumGap,d.perimeterLed,d.curtains]]);
  }
  /** Where a pergola can lean on the house, if there is a straight wall towards the garden. */
  lean():Lean|undefined{return leanOf(this.house);}
  private posts():Block[]{
    const q=this.pergola;
    return q?q.layout.posts.map(r=>{const [x,y]=onSheet(q.lean,(r.x+r.X)/2,(r.y+r.Y)/2);return {x,y,c:1,s:0,u:(r.X-r.x)/2,v:(r.Y-r.y)/2,low:0,high:q.layout.clear};}):[];
  }
  /** The owner's photographs come from here. A picture that cannot be read leaves the boundary as it is. */
  showPhotos(from:(id:string)=>Promise<Blob>){this.photos=from;this.hang(true);}
  private hang(again:boolean){
    for(const side of boundaries){
      const id=this.house.design.photos?.[side],map=id?this.pictures.get(id):undefined;
      if(!again&&this.hung.get(side)===id)continue;
      this.hung.set(side,id);this.site.picture(side,map);
      if(!id||map||!this.photos)continue;
      loadPhoto(this.photos,id).then(ready=>{
        // It may have come twice, after a change of the garden.
        if(this.gone||this.pictures.has(id)){ready.dispose();return;}
        this.pictures.set(id,ready);
        if(this.house.design.photos?.[side]===id){this.site.picture(side,ready);this.onArrival?.();}
      },e=>console.warn('A photograph of the boundary could not be shown:',e));
    }
  }  private discard(g?:T.Object3D){
    g?.removeFromParent();
    g?.traverse(o=>{if(o instanceof T.Mesh)o.geometry.dispose();});
  }
  get roofGroup(){return this.roof;}
  /** Lamps for the night: soft light in every room, and one at each front door. */
  nightSources():NightSource[]{
    const h=this.house,out:NightSource[]=[];
    this.levels.forEach((m,i)=>{
      for(const [x,y] of m.lights.glow)out.push({level:i,porch:false,x,y,z:m.plan.z+m.plan.floor.clear-.94});
      for(const w of m.plan.walls){
        const wall=kitWall(w);
        for(const g of wall.gaps)if(g.leaf==='entrance'){
          const side=outsideAt(w,{at:g.at-w.frame.lo,w:g.w})??1,{u,v}=porchLamp(wall,g,side),[x,y]=toWorld(w.frame,u,v);
          out.push({level:i,porch:i===h.ground,x,y,z:m.plan.z+2.16});
        }
      }
    });
    for(const [x,y] of this.site.lights.lanterns)out.push({level:h.ground,porch:true,x,y,z:.8,intensity:.6});
    return out;
  }
  sky(){
    const top=this.top?.vaulted?this.top:undefined,z=this.levels.at(-1)?.plan.z??0;
    return daylight(this.levels.map(l=>l.plan),this.house.ground,top&&((x,y)=>z+top.height(x,y)));
  }
  /** Tall furniture that stands in the light of a window. */
  solids(level:number):Block[]{
    return this.levels[level]?.pieces.filter(q=>!q.gone&&(q.k==='closet'||q.k==='entryCloset'||q.k==='media'||q.k==='fridge')).map(q=>{
      const a=q.a*Math.PI/180;
      return {x:q.x,y:q.y,c:Math.cos(a),s:Math.sin(a),u:q.w/2,v:q.d/2,low:0,high:2.3};
    })??[];
  }
  /** Open doors near the visitor and close the others, but leave alone those that he holds. Returns the leaves that moved. */
  openDoors(walking:boolean,level:number,x:number,y:number,held?:Parameters<typeof positionDoors>[5]){
    const moved:T.Object3D[]=[];
    this.levels.forEach((m,i)=>{
      positionDoors(m.doors,walking&&i===level,x,y,moved,held);
      movePanels(m,walking&&i===level,x,y,moved);
    });
    return moved;
  }
  rail(flight?:string){return flightLook(this.house.design,flight).railing;}
  dispose(){
    for(const m of this.levels)m.dispose();
    this.discard(this.roof);this.site?.dispose();this.pergola?.dispose();this.nursery.dispose();this.frameMap?.dispose();
    this.gone=true;
    for(const map of this.pictures.values())map.dispose();
    this.town.dispose();disposeFittings(this.yard);
  }
}
