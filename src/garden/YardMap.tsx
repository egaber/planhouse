import { memo } from 'react';
import { boundsOf,rect,type Rect } from '../house/geometry';
import type { Pt } from '../house/model';
import type { Fitting } from '../kit/yardPlans';
import type { GardenPlan } from './compose';

const box=(r:Rect)=>({x:r.x,y:r.y,width:r.X-r.x,height:r.Y-r.y});
const outline=(shapes:readonly (readonly Pt[])[])=>shapes.map(s=>`M${s.map(p=>p.map(v=>+v.toFixed(2)).join(' ')).join('L')}Z`).join('');
const labels:Record<Fitting['k'],string>={
  bar:'Outdoor bar and grill',counter:'Outdoor kitchen',stool:'Bar stool',dining:'Dining table',chair:'Dining chair',sofa:'Garden sofa',armchair:'Armchair',
  coffee:'Coffee table',sunbed:'Sunbed',lounge:'Lounge chair',side:'Side table',shower:'Outdoor shower',planter:'Raised bed',bench:'Bench',firepit:'Fire pit',
};
function FittingMark({f}:{f:Fitting}){
  const {k,w,d}=f;
  return <g className="yardPiece" transform={`translate(${f.x} ${f.y}) rotate(${f.a})`}>
    <title>{labels[k]}</title>
    {k==='bar'&&<rect x={-1.48} y={.695} width={1} height={.71} rx=".02"/>}
    {k==='shower'||k==='firepit'||k==='stool'?<circle r={w/2}/>:<rect x={-w/2} y={-d/2} width={w} height={d} rx={k==='bar'||k==='counter'||k==='bench'||k==='planter'?.02:.09}/>}
    {k==='sunbed'&&<path d={`M${-w/2} ${d/2-.62}H${w/2}M${-w*.33} ${d/2-.10}H${w*.33}`}/>}
    {k==='planter'&&<path className="yardCrop" d={[-.3,0,.3].map(v=>w>d?`M${-w*.42} ${v*d*.9}H${w*.42}`:`M${v*w*.9} ${-d*.42}V${d*.42}`).join('')}/>}
    {k==='firepit'&&<circle className="yardFire" r={w/4}/>}
    {k==='sofa'&&<path d={`M${-w/2+.12} ${d/2-.26}H${w/2-.12}M${-w/6} ${d/2-.26}V${-d/2}M${w/6} ${d/2-.26}V${-d/2}`}/>}
    {(k==='armchair'||k==='lounge')&&<path d={`M${-w/2+.10} ${d/2-.22}H${w/2-.10}`}/>}
    {k==='chair'&&<path d={`M${-w/2+.05} ${d/2-.10}H${w/2-.05}`}/>}
  </g>;
}
/** The garden in plan metres, y up. */
function YardMarks({plan,fine=true}:{plan:GardenPlan;fine?:boolean}){
  const {survey:s,area,pool}=plan;
  return <g>
    <rect {...box(area)} className="yard-bed"/>
    {plan.lawns.map((l,i)=><path key={i} className="yard-lawn" fillRule="evenodd" d={outline([l.shape,...l.beds])}/>)}
    {plan.rings.map((r,i)=><circle key={i} className="yard-bed" cx={r.x} cy={r.y} r={r.r}/>)}
    {plan.paving.map((p,i)=><path key={i} className={`yard-${p.kind}`} d={outline([p.shape])}/>)}
    <path className="yard-slab" d={outline(plan.stones.map(q=>q.shape))}/>
    {pool&&<g>
      <title>{`Pool · ${poolSize(plan)}`}</title>
      <rect {...box(pool.outer)} className="yardCoping"/><rect {...box(pool.water)} className="yardWater"/>
      {pool.steps.map((q,i)=><rect key={i} {...box(q.r)} className="yardStep"/>)}
    </g>}
    {fine&&plan.fittings.map((f,i)=><FittingMark key={i} f={f}/>)}
    {plan.trees.map((t,i)=><g key={i} className={`yardTree ${t.crown}`}><circle cx={t.x} cy={t.y} r={t.r}/><circle cx={t.x} cy={t.y} r=".08" className="yardTrunk"/></g>)}
    <path className="yardPit" d={outline(s.pits.map(p=>p.poly))}/>
    <path className="yardWall" d={outline([...plan.walls.map(({r}):Pt[]=>[[r.x,r.y],[r.X,r.y],[r.X,r.Y],[r.x,r.Y]]),...s.fences])}/>
  </g>;
}
/** The house as a quiet shape, with its doors and glass drawn in. */
function HouseMark({plan}:{plan:GardenPlan}){
  const {survey:s}=plan;
  return <g>
    <path className="yardHouse" d={outline(s.built)}/>
    <path className="yardTerrace" d={outline(s.terraces.map(r=>r.poly))}/>
    <path className="yardFacade" d={outline(s.walls)}/>
    {s.doors.filter(d=>d.kind!=='window').map(d=><path key={d.id} className={d.kind==='glass'?'yardGlass':'yardDoor'} d={`M${d.at[0]-d.out[1]*d.w/2} ${d.at[1]+d.out[0]*d.w/2}L${d.at[0]+d.out[1]*d.w/2} ${d.at[1]-d.out[0]*d.w/2}`}/>)}
  </g>;
}
/** Overall size to the outside of the coping. */
export function poolSize({pool}:Pick<GardenPlan,'pool'>){
  if(!pool)return '';
  const {x,y,X,Y}=pool.outer,w=X-x,d=Y-y;
  return `${Math.max(w,d).toFixed(2)} × ${Math.min(w,d).toFixed(2)} m`;
}
/** A complete miniature of the plot, or only of its garden. `bare` leaves out the frame, to draw it into another picture. */
export const YardMap=memo(function YardMap({plan,garden,bare}:{plan:GardenPlan;garden?:boolean;bare?:boolean}){
  const drawing=<g transform="scale(1 -1)"><YardMarks plan={plan}/><HouseMark plan={plan}/></g>;
  if(bare)return drawing;
  const v=garden?gardenView(plan):plan.survey.plot,m=.02*Math.max(v.X-v.x,v.Y-v.y),{pool}=plan,w=pool?pool.outer.X-pool.outer.x:0,d=pool?pool.outer.Y-pool.outer.y:0,tall=d>w,size=Math.min(.9,Math.max(w,d)/7);
  return <svg className="yardMap" viewBox={`${v.x-m} ${-v.Y-m} ${v.X-v.x+2*m} ${v.Y-v.y+2*m}`} aria-hidden="true">
    {drawing}
    {pool&&<text transform={`translate(${(pool.water.x+pool.water.X)/2} ${-(pool.water.y+pool.water.Y)/2})${tall?' rotate(-90)':''}`} dy={size*.35} fontSize={size} textAnchor="middle">{poolSize(plan).replace(/\.00/g,'')}</text>}
  </svg>;
});
/** The garden side of the plot with a slice of the house, in the shape of a card. */
function gardenView(plan:GardenPlan,ratio=1.16):Rect{
  const {plot}=plan.survey,h=plan.aim.box(plan.survey.house),a=plan.aim.box(plot),near=Math.min(h.Y-1.6,...plan.terraces.map(t=>t.box.y-1.2));
  let r=rect(a.x,near,a.X,a.Y);
  const w=r.X-r.x,d=r.Y-r.y;
  if(w/d>ratio)r=rect(r.x,r.Y-w/ratio,r.X,r.Y);
  else{const e=(d*ratio-w)/2;r=rect(r.x-e,r.y,r.X+e,r.Y);}
  return boundsOf([plan.aim.pt(r.x,r.y),plan.aim.pt(r.X,r.Y)]);
}
