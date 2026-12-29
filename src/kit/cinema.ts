import * as T from 'three';
import { Batch } from './batch';
import { random,surface,texture,type Palette } from './materials';
import { screenHeight,type Item } from './plan';

// Original sunset on a lake. The projection also works in the offline file and traced photos.
export function sunsetFrame(){
  const {c,g}=surface(1280),rand=random(942);
  c.height=720;
  const horizon=425,sun=823;
  const gradient=g.createLinearGradient(0,0,0,c.height);
  for(const [at,rgb] of [[0,0x173758],[.27,0x97869d],[.48,0xffac77],[.59,0xffdf91],[.62,0xffb481],[1,0x132f4d]])
    gradient.addColorStop(at,new T.Color(rgb).getStyle());
  g.fillStyle=gradient;g.fillRect(0,0,c.width,c.height);
  g.fillStyle=new T.Color(0xfffada).getStyle();
  g.shadowColor=new T.Color(0xffcc64).getStyle();g.shadowBlur=76;
  g.beginPath();g.arc(sun,310,54,0,Math.PI*2);g.fill();g.shadowBlur=0;
  for(const [j,rgb] of [0xba7170,0x804e66,0x433958,0x172842].entries()){
    const relief=165-j*29;
    g.fillStyle=new T.Color(rgb).getStyle();g.beginPath();g.moveTo(0,horizon);
    for(let x=0;x<=c.width;x++){
      const slope=Math.abs(x-sun)/sun;
      const ridge=.93+.22*Math.sin(x*.018+j*5)+.09*Math.cos(x*.043-j)+.04*Math.cos(x*.13);
      g.lineTo(x,horizon-relief*(slope*ridge+.47-j*.19)-rand()*(j===3?16:4));
    }
    g.lineTo(c.width,horizon);g.closePath();g.fill();
  }
  for(let y=horizon;y<c.height;y++){
    const d=y-horizon,shift=rand()*(2+.07*d);
    g.globalAlpha=.62-d*.0013;
    g.drawImage(c,0,horizon-1-d,c.width,1,-shift,y,c.width+shift*2,1);
    g.fillStyle=new T.Color(0xffdc80).getStyle();
    for(let j=0;j<4;j++)g.fillRect(sun+(rand()-.5)*(65+d*.65),y,rand()*36,1);
  }
  g.globalAlpha=1;
  g.fillStyle=new T.Color(0x111e32).getStyle();
  g.fill(new Path2D('M344 513h149l-24 14H362z M424 508V312l-72 196z M432 508V348l55 160z'));
  g.globalAlpha=.42;
  for(let j=0;j<94;j++)g.fillRect(352+rand()*124,532+rand()*135,rand()*14,1);
  return texture(c,1);
}

export type Projection='up'|'down'|'on';
/**
 * A motorised screen in front of the wall behind it, and its projector on the ceiling. Drawn in the
 * piece's own metres: the wall at y = d/2, the audience towards -y. It moves towards its `mode`.
 */
export function buildCinema(i:Pick<Item,'x'|'y'|'a'|'w'|'d'>,clear:number,drop:number,throwTo:number,p:Palette,frame:T.Texture){
  const width=i.w-.18,height=screenHeight(width),bottom=Math.max(.62,Math.min(1.02,clear-drop-.2-height)),y=i.d/2-.09,lens0=y-throwTo;
  const group=new T.Group(),b=new Batch(),hem=.04,ceiling=clear-drop,slot=ceiling-.105;
  group.name='Cinema';
  group.position.set(i.x,0,-i.y);group.rotation.y=i.a*Math.PI/180;
  const lens=new T.MeshStandardMaterial({name:'Projector lens',color:p.screen.color,roughness:.12,emissive:p.white.color});
  b.at(0,lens0,ceiling,180,()=>{
    b.cyl(0,0,-.014,.076,.076,.014,p.trim,24);
    b.cyl(0,0,-.205,.019,.019,.194,p.white,16);
    b.box(0,0,-.347,.405,.302,.151,p.white,.024);
    b.box(0,-.148,-.331,.38,.014,.119,p.coal,.006);
    for(let k=0;k<8;k++)b.box(.084+k*.012,-.157,-.306,.005,.004,.068,p.steel);
    for(const side of [-1,1])for(let j=0;j<12;j++)b.box(side*.202,-.06+j*.014,-.306,.003,.008,.065,p.coal);
    b.rod(0,-.154,-.272,0,-.179,-.272,.057,p.gunmetal,.051,36);
    b.rod(0,-.179,-.272,0,-.181,-.272,.043,lens,.043,36);
  });
  b.box(0,y,slot,i.w,.126,ceiling-slot,p.white,.015);
  b.box(0,y,slot-.002,width+.10,.039,.005,p.screen);
  group.add(b.finish('Projector and roller cassette'));
  b.box(0,y,-1,width+.08,.006,1,p.coal);
  const backing=b.finish('Blackout backing');
  b.box(0,y,-.021,width+.10,.036,.025,p.gunmetal,.006);
  const bar=b.finish('Weighted screen hem');
  const fabric=new T.MeshStandardMaterial({name:'Matte projection screen',roughness:1,emissiveMap:frame,emissive:0xffffff});
  const picture=new T.Mesh(new T.PlaneGeometry(width,1),fabric);
  const spill=new T.RectAreaLight(0xffc7a0,0,width,height);
  spill.rotation.y=Math.PI;
  spill.userData.daylightProxy=true; // The traced version already emits light from the fabric.
  group.add(backing,bar,picture,spill);

  let roll=0,power=0;
  const cinema={group,mode:'up' as Projection,settled:()=>roll===Number(cinema.mode!=='up')&&power===Number(cinema.mode==='on'),advance,dispose(){fabric.dispose();lens.dispose();}};
  function advance(seconds:number){
    const {mode}=cinema,travel=1.9,remaining=(1-roll)*travel;
    roll=T.MathUtils.clamp(roll+(mode==='up'?-seconds:seconds)/travel,0,1);
    power=mode==='on'?Math.min(1,power+Math.max(0,seconds-remaining)/.48):0;
    position();
  }
  function position(){
    const length=(slot-bottom+hem)*T.MathUtils.smoothstep(roll,0,1);
    backing.position.y=slot;
    backing.visible=length>0;backing.scale.y=length;
    bar.position.y=slot-length;
    // Feed the white field out bottom-first. The black leader follows at the top.
    const field=Math.min(height,Math.max(0,length-hem));
    picture.visible=field>0;picture.scale.y=field;
    picture.position.set(0,slot-length+hem+field/2,-y+.005);
    if(picture.visible){
      spill.position.set(0,picture.position.y,-y+.025);
      spill.height=field;
    }
    fabric.color.setScalar(.86-.845*power);
    fabric.emissiveIntensity=1.68*power;lens.emissiveIntensity=5*power;spill.intensity=picture.visible?1.05*power:0;
  }
  position();
  return cinema;
}
export type Cinema=ReturnType<typeof buildCinema>;
