import { edge, facilityAt, yardAt } from '../../../shared/curbs'
import { isLumenRoad } from '../../../shared/lumen'
import { sidewalkAccessAt } from '../../../shared/sidewalks'
import { alleyHitsRect, alleyMouth } from '../../../shared/serviceAlleys'
import { ground, offset, random, roads } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { Front } from '../frontage'
import { Print } from '../prints'
import type { GroundLight } from '../groundLight'
import { clearance, terrainPoint } from '../streetscape'
import { streetMassing } from './facadeVolumes'
import { sign } from '../cityAtlas'
import { circle, lathe } from './kit'
import { roadsidePlan, type PocketFamily } from './roadsidePlan'

const concrete=0x777d7e, slate=0x283849, iron=0x333f49, trim=0x89928d
const brick=[0x866456,0x8b7563,0x776d59,0x6d7279,0x878077]
const panels=[0x435665,0x5b645e,0x66636b,0x5a5149,0x586c71]
const glow=[0xffc18a,0xa9dedf,0xe59161,0xdfd5bb,0x80caba]
const localPrints=[Print.Bakery,Print.Noodles,Print.Copper,Print.Studio,Print.Grand,Print.Botanic,Print.North]
const key=(ri:number,s:number,side:number)=>ri*100000+s*2+Number(side>0)
const byAddress=new Map<number,{w:number;d:number;family:PocketFamily}>()
for(const [ri,plots] of roadsidePlan)for(const [s,side,size,family] of plots)
  byAddress.set(key(ri,s,side),{w:size?18:12,d:size?16:10,family})
export const roadsideCount=byAddress.size

function seedAt(ri:number,s:number,side:number) {
  let n=Math.imul(ri+91,0x45d9f3b)^Math.imul(s+7,0x119de1f3)^Math.imul(side+2,0x9e3779b1)
  n=Math.imul(n^(n>>>16),0x45d9f3b)
  return (n^(n>>>16))>>>0
}
function panelGround(a:Front,x:number,z:number,w:number,d:number,color:number) {
  a.b.quad(a.at(x-w/2,.016,z-d/2),a.at(x-w/2,.016,z+d/2),a.at(x+w/2,.016,z+d/2),a.at(x+w/2,.016,z-d/2),color,15,w,d)
}
function pad(b:Batch,p:Front['p'],w:number,d:number) {
  const g=[]
  for(const x of [-w/2,0,w/2])for(const z of [0,d/2,d]){
    const q=offset(p,x,z);g.push([ground(q.x,q.z),terrainPoint(q.x,q.z)])
  }
  const top=Math.max(...g.map(v=>v[0]))+.19
  const a=new Front(b,p,top)
  const corners=[[-w/2+.12,.12],[w/2-.12,.12],[w/2-.12,d-.12],[-w/2+.12,d-.12]]
  const bottom=(x:number,z:number):Point=>{const q=offset(p,x,z);return a.at(x,terrainPoint(q.x,q.z)-top-.24,z)}
  // Coping follows the actual foundation; the retaining wall descends into
  // local terrain at each corner instead of leaving a floating flat box.
  for(let i=0;i<4;i++){
    const [x,z]=corners[i],[u,v]=corners[(i+1)%4]
    b.quad(bottom(x,z),bottom(u,v),a.at(u,-.24,v),a.at(x,-.24,z),0x636a6a,15)
    b.quad(a.at(x,-.24,z),a.at(u,-.24,v),a.at(u,0,v),a.at(x,0,z),concrete,15)
  }
  a.b.quad(a.at(-w/2+.12,0,.12),a.at(-w/2+.12,0,d-.12),a.at(w/2-.12,0,d-.12),a.at(w/2-.12,0,.12),concrete,15,w,d)
  panelGround(a,0,d/2,w-.48,d-.48,0x555c62)
  return a
}
function plinth(a:Front,x:number,z:number,w:number,d:number) {
  a.box(x,.19,z,w,.38,d,0x8a8c80,15)
  a.box(x,.415,z,w-.15,.09,d-.15,0x3f5544)
}
// The shipped alpha-tested canopy atlas has thousands of individually painted
// leaves. Three crossed planes plus physical trunk/branches read as foliage
// at street distance, without the old faceted green spheres.
function leafy(a:Front,x:number,z:number,h:number,seed:number,small=false) {
  const q=offset(a.p,x,z),f=new Front(a.b,q,a.y),angle0=seed*.037,lean=.2*Math.sin(seed)
  const width=Math.min(small?2.75:4.55,h*.81),id=seed%5===0?55:54
  if(!small){
    f.b.beam(f.at(0,-.14,0),f.at(lean,h*.63,0),.14,0x574639,12)
    f.b.beam(f.at(lean,h*.37,0),f.at(-.58,h*.74,.25),.065,0x67513f,12)
    f.b.beam(f.at(lean,h*.41,0),f.at(.62,h*.78,-.24),.06,0x5a473a,12)
  }
  for(let i=0;i<3;i++)sign(f.b,{...q,yaw:angle0+i*Math.PI/3},f.y+h*.475,width,id,h,9)
}
function deciduous(a:Front,x:number,z:number,h:number,seed:number) {leafy(a,x,z,h,seed)}
function palm(a:Front,x:number,z:number,seed:number) {
  const h=5.6+(seed%5)*.54,f=new Front(a.b,offset(a.p,x,z),a.y),lean=.31*Math.sin(seed)
  f.b.beam(f.at(0,0,0),f.at(lean,h,0),.24,0x826147,12)
  for(let i=0;i<9;i++){
    const phi=i*circle/9+seed*.01,l=2.1+.46*Math.sin(i*3.2+seed)
    const leaf=(u:number,v:number,y:number)=>f.at(lean+Math.cos(phi)*l*u-Math.sin(phi)*v,h+y,Math.sin(phi)*l*u+Math.cos(phi)*v)
    f.b.quad(leaf(0,-.07,0),leaf(.45,-.32,.9),leaf(.45,.32,.9),leaf(0,.07,0),0x657d45,30)
    f.b.quad(leaf(.45,-.32,.9),leaf(1,0,-.8),leaf(1,0,-.8),leaf(.45,.32,.9),0x7b8d4a,30)
  }
}
function bench(a:Front,x:number,z:number,seed:number) {
  const col=seed%2?0x8d624a:0x726c60
  for(const dx of [-.76,.76])a.box(x+dx,.24,z,.12,.48,.48,iron)
  for(const dz of [-.2,.0,.2])a.box(x,.51,z+dz,2.01,.11,.16,col,12)
  for(const y of [.83,1.04])a.box(x,y,z+.25,2,.13,.09,col,12)
}
function lamp(a:Front,x:number,z:number,ink:number) {
  a.box(x,1.66,z,.12,3.32,.12,iron)
  a.box(x,3.35,z,.49,.14,.48,iron)
  a.box(x,3.18,z,.29,.24,.28,ink,2)
  a.box(x,3.48,z,.28,.13,.28,iron)
}
function garden(a:Front,w:number,d:number,seed:number,coast=false) {
  const r=random(seed),ink=coast?0xffc18a:0xc2d3b2
  panelGround(a,0,d*.48,w*.89,d*.83,0x63716b)
  panelGround(a,0,d*.48,w*.24,d*.86,0x919392)
  for(const side of [-1,1]){
    const x=side*w*.27,z=d*.56
    plinth(a,x,z,w*.31,d*.56)
    const t=new Front(a.b,offset(a.p,x,z),a.y+.46)
    if(coast)palm(t,0,0,seed%997);else deciduous(t,0,0,5.1+r()*1.85,(seed%10000)+side+4)
    bench(a,x,d*.2,seed)
    lamp(a,x,d*.82,ink)
    for(let j=0;j<3;j++){
      const v=d*.32+j*d*.18
      a.box(x+side*w*.077,.48,v,.19,.17,.44,0xcda986,2)
    }
  }
  // Distinct civic marker, low stone plinth and a metal relief.
  if(w>=17&&seed%3===0){
    a.box(0,.35,d*.78,2.65,.7,2.65,0x8d9389,15)
    lathe(a,0,d*.78,.7,2.55,.43,.27,0x717d7c,0,10)
    a.box(0,2.61,d*.78,1.35,.18,1.35,0x9ea99c)
  }
}
function roof(a:Front,w:number,d:number,z:number,y:number,h:number,col:number,round=false) {
  const n=round?7:2
  const p=(i:number,zz:number)=>{const x=-w/2+w*i/n;const dy=round?Math.sin(Math.PI*i/n)*h:h*(1-Math.abs(2*i/n-1));return a.at(x,y+dy,zz)}
  for(let i=0;i<n;i++){
    a.b.quad(p(i,z),p(i,z+d),p(i+1,z+d),p(i+1,z),col,12,d,w/n)
    for(const end of [z,z+d])
      a.b.quad(a.at(-w/2+w*i/n,y,end),a.at(-w/2+w*(i+1)/n,y,end),p(i+1,end),p(i,end),col,12)
    a.b.beam(p(i,z),p(i,z+d),.052,0x9b9c99)
  }
}
function townhouse(a:Front,w:number,d:number,seed:number,lumen:boolean) {
  const variant=seed%4,pick=random(seed),col=brick[seed%brick.length],ink=glow[seed%glow.length]
  const W=w-2.1,D=d-3.1,z=1.4,H=8.8+Math.floor(pick()*3)*3.45
  // Chamfered corners and roof setback change the outline, rather than a flat
  // textured cuboid. All reveals lie inward of the audited plot envelope.
  const body=new Front(a.b,offset(a.p,0,z-.34),a.y)
  streetMassing(body,W,D,.46,H,col,variant,variant===1||variant===3,lumen&&variant===0)
  a.box(0,.225,z+D/2,W,.45,D,0x8a8d84,15)
  const roofW=W*(.48+pick()*.1),roofD=D*.57
  a.box((variant-1.5)*.38,H+1.52,z+D*.56,roofW,1.42,roofD,panels[variant],12)
  a.box((variant-1.5)*.38,H+2.29,z+D*.56,roofW+.25,.18,roofD+.3,trim)
  // Ground-floor frontage contains transparent-looking recesses, canopy,
  // brass transom and shop sign; geometry stays behind the pavement.
  a.box(0,3.64,z-.31,W*.91,.38,.94,iron)
  a.box(0,3.42,z-.65,W*.78,.065,.075,ink,2)
  a.box(0,3.85,z-.76,W*.74,.68,.12,iron)
  a.label(0,3.85,z-.84,Math.min(6,W*.67),.62,localPrints[seed%localPrints.length])
  for(const side of [-1,1])a.box(side*W*.42,1.81,z-.56,.16,3.62,.18,iron)
  for(const side of [-1,1]){
    a.box(side*W*.42,.35,.63,1.08,.7,.83,0x70756a,15)
    a.box(side*W*.42,.73,.63,.78,.13,.61,0x3e6045)
  }
  return ink
}
function arcade(a:Front,w:number,d:number,seed:number,coast:boolean) {
  const col=coast?0xb29a7b:brick[seed%brick.length],ink=glow[seed%glow.length],W=w-2.5,D=d-2.3,z=1.1,H=coast?4.12:5.8+(seed%3)*.8
  // A stepped masonry arcade with real shaded bays and a pitched roof.
  a.box(0,H/2,z+D*.57,W,H,D*.82,col,13)
  roof(a,W+.3,D*.82,z+D*.16,H+.18,coast?1.1:1.47,0x3e5261,coast)
  const bays=w>15?4:3,bw=W/bays
  for(let i=0;i<bays;i++){
    const x=(i-(bays-1)/2)*bw
    a.panel(x,1.88,z+D*.16-.012,bw*.82,2.87,0x39545c,20)
    a.box(x,.63,z+D*.16-.14,bw*.86,.23,.3,trim)
    a.box(x,3.2,z+D*.16-.12,bw*.83,.14,.17,ink,2)
    a.box(x-bw*.46,1.84,z+D*.16-.31,.18,3.46,.38,col)
    // Segment the awning with alternating curved returns, not a rectangle billboard.
    for(let k=0;k<3;k++){
      const x0=x-bw*.43+bw*.86*k/3,x1=x-bw*.43+bw*.86*(k+1)/3
      a.b.quad(a.at(x0,3.6,z+D*.16-.1),a.at(x1,3.6,z+D*.16-.1),a.at(x1,3.27,z-.22),a.at(x0,3.27,z-.22),k%2?0x7e4c3e:0xb09879,15)
    }
  }
  a.box(0,3.93,z+D*.16-.08,W*.88,.72,.18,iron)
  a.label(0,3.93,z+D*.16-.21,Math.min(5.7,W*.66),.68,coast?(seed%2?Print.Marina:Print.Ferry):localPrints[seed%localPrints.length])
  if(w>=17)for(const side of [-1,1]){
    bench(a,side*W*.35,.6,seed)
    a.box(side*W*.44,.37,d*.78,.72,.74,.7,trim)
  }
  return ink
}
function freight(a:Front,w:number,d:number,seed:number,hangar:boolean,lumen:boolean) {
  const W=w-2.1,D=d-3.2,z=1.4,H=hangar?5.8:4.45+(seed%3)*.44,ink=hangar?0x9ddcff:0xffb769
  const style=seed%3,col=hangar?0x71828a:lumen||style===2?brick[seed%brick.length]:panels[seed%panels.length],wallTag=lumen||style===2?13:12
  // The facade uses separate inset workshop doors, return walls and roof ribs.
  const bayCount=w>=17?3:2,bw=W/bayCount
  a.box(-W/2+.16,H/2,z+D/2,.32,H,D,col,wallTag)
  a.box(W/2-.16,H/2,z+D/2,.32,H,D,col,wallTag)
  a.box(0,H/2,z+D-.14,W,H,.28,col,wallTag)
  roof(a,W+.32,D+.22,z-.11,H,hangar?2.7:style===1?.73:style===2?2.05:1.42,hangar?0x526b7b:0x52606a,hangar)
  for(const side of [-1,1]){
    const f=new Front(a.b,{...offset(a.p,side*W/2,z+D/2),yaw:a.p.yaw+side*Math.PI/2},a.y)
    const count=Math.max(2,Math.floor(D/3));
    for(let j=0;j<count;j++){
      const x=(j-(count-1)/2)*D/count
      f.panel(x,H*.68,.035,D/count*.58,1.14,0x354f60,22)
      f.box(x,H*.68,.085,D/count*.64,.095,.08,trim)
      f.box(x,H*.68+.6,.055,D/count*.66,.095,.12,iron)
      if(style===2)f.box(x+D/count*.4,H*.5,.11,.17,H,.22,0xa38a75)
    }
  }
  if(!hangar&&style===1){
    a.box(0,H+.9,z+D*.66,W*.64,.85,D*.28,iron)
    a.panel(0,H+.9,z+D*.52-.012,W*.61,.54,0x43737c,22)
    a.box(0,H+1.38,z+D*.66,W*.66,.12,D*.3,trim)
  }
  a.box(0,H-.38,z+.09,W,.76,.18,col,wallTag)
  for(let i=0;i<bayCount;i++){
    const x=(i-(bayCount-1)/2)*bw
    a.box(x,1.89,z+.26,bw-.34,3.52,.22,0x444f5b,12)
    a.box(x,3.72,z+.09,bw-.34,.15,.28,iron)
    for(let k=0;k<5;k++)a.panel(x,.48+k*.59,z+.137,bw-.52,.058,0x84929b)
    a.box(x-bw*.47,1.87,z+.03,.32,3.64,.38,0x8b979b)
    a.box(x,3.89,z-.02,bw*.7,.1,.17,ink,2)
    // Yellow loading bollards and measured loading apron.
    if(w>=17){a.box(x-bw*.38,.45,.52,.24,.9,.24,0xd59c45);a.box(x+bw*.38,.45,.52,.24,.9,.24,0xd59c45)}
  }
  a.label(0,H-.36,z-.025,Math.min(W*.58,6),.54,hangar?Print.Vector:seed%2?Print.Foundry:Print.Mill)
  if(!hangar){
    lathe(a,W*.32,z+D*.74,H+.21,H+2.33,.36,.3,0x75848e,12,8)
    a.box(-W*.28,H+.23,z+D*.78,1.35,.55,1.7,0x65727b,12)
  }else{
    a.box(0,H+2.78,z+D*.1,.31,.24,.29,0xef543f,2)
  }
  return ink
}
function serviceYard(a:Front,w:number,d:number,seed:number,airport:boolean) {
  const ink=airport?0xa2c8e2:0xffa952
  // Fenced industrial compound with compact equipment and visible access apron.
  for(const side of [-1,1]){
    const x=side*(w/2-.55)
    a.box(x,.22,d*.53,.27,.44,d*.81,0x737f83)
    for(let i=1;i<=3;i++){a.box(x,.91,d*i/4,.13,1.82,.14,iron)}
    a.b.beam(a.at(x,1.53,d*.13),a.at(x,1.53,d*.9),.045,trim)
    a.b.beam(a.at(x,.83,d*.13),a.at(x,.83,d*.9),.031,iron)
  }
  const col=panels[seed%panels.length],x=-(w*.23)
  a.box(x,1.43,d*.69,w*.4,2.86,d*.39,col,12)
  a.box(x,2.96,d*.69,w*.42,.21,d*.42,slate)
  a.panel(x,1.83,d*.49-.07,w*.26,.79,0x4f6b78,20)
  a.box(x,2.9,d*.48,w*.31,.07,.13,ink,2)
  for(let i=0;i<3;i++){
    const cx=w*.22+(i%2)*.9,zz=d*.39+i*d*.13
    lathe(a,cx,zz,0,1.18,.5,.5,[0x97684f,0x546f75,0xb09159][i],12,8)
    lathe(a,cx,zz,.35,.42,.54,.54,iron,0,8)
  }
  if(w>=17){
    a.box(w*.22,.44,d*.78,3.15,.88,1.72,0x77634c,12)
    a.box(w*.22,.98,d*.78,3.02,.18,1.59,0x6a777e,12)
    a.b.beam(a.at(w*.15,1.08,d*.78),a.at(w*.3,1.08,d*.78),.085,0x969c9f)
  }
  lamp(a,w*.33,d*.14,ink)
  return ink
}
function landscape(b:Batch,p:Front['p'],w:number,d:number,seed:number,airport:boolean) {
  // Natural grade is retained; plant each anchor against the actual terrain.
  const r=random(seed)
  for(let i=0;i<(w>=17?3:2);i++){
    const x=(i-(w>=17?1:.5))*w*.26,z=d*.48+((i%2)*.2-.08)*d
    const q=offset(p,x,z),a=new Front(b,q,terrainPoint(q.x,q.z)-.12)
    if(airport){
      leafy(a,0,0,2.2,seed%9999+i,true)
    }else deciduous(a,0,0,4.65+r()*2.9,(seed%9999)+i)
  }
  // Ground cover and angular outcrops close blank soil without a solid cliff.
  for(let i=0;i<4;i++){
    const x=-w*.34+i*w*.225,z=d*.2+(i%2)*d*.12,q=offset(p,x,z),a=new Front(b,q,terrainPoint(q.x,q.z)-.12),h=.38+r()*.56
    a.b.quad(a.at(-.8,-.44,-.52),a.at(.68,-.44,-.63),a.at(.43,h,.08),a.at(-.35,h*.8,.2),0x62675f,14)
    a.b.quad(a.at(-.8,-.44,-.52),a.at(-.35,h*.8,.2),a.at(.36,h*.7,.73),a.at(-.51,-.44,.64),0x535d50,14)
  }
}
export interface RoadsideBuilt { family:PocketFamily; shell:boolean }
/** Fixed audited sites are evaluated during the existing 128m street batch;
 * no additional streaming objects, physics bodies or road graph changes. */
export function roadsideLot(b:Batch,light:GroundLight,ri:number,s:number,side:number):RoadsideBuilt|undefined {
  const spec=byAddress.get(key(ri,s,side));if(!spec)return
  const {w,d,family}=spec
  if(facilityAt(ri,s,side,52)||yardAt(ri,s,side,48)||sidewalkAccessAt(ri,s,side,20)||alleyMouth(ri,s,side,26))return
  const p=roads[ri].at(s,side*(Math.abs(edge(ri,s,side))+7.2));p.yaw+=side*Math.PI/2
  if(alleyHitsRect(offset(p,0,d/2),w+4,d+4,2.3))return
  // Recheck the road envelope in case a future version adjusts the graph.
  for(const x of [-w/2,0,w/2])for(const z of [0,d/2,d])if(clearance(offset(p,x,z))<3.8)return
  const seed=seedAt(ri,s,side),lumen=isLumenRoad(ri)
  if(family===7){landscape(b,p,w,d,seed,ri===16);return {family,shell:false}}
  const a=pad(b,p,w,d)
  let ink=0xffbf82
  if(family===0)ink=townhouse(a,w,d,seed,lumen)
  else if(family===1)ink=arcade(a,w,d,seed,false)
  else if(family===2){garden(a,w,d,seed,ri===45);ink=0xd3e0c0}
  else if(family===3||family===4)ink=freight(a,w,d,seed,family===4,lumen)
  else if(family===5)ink=serviceYard(a,w,d,seed,ri===16)
  else if(family===6)ink=arcade(a,w,d,seed,true)
  const point=offset(p,0,1.25)
  light.spot(point,w*.65,10,ink,family===2?.34:.53)
  // One restrained source per occupied plot, not lights on every window.
  if((family===0||family===1||family===6)||(family===2?seed%5===0:seed%3===0))light.lamps.add(point,a.y+(family===4?4.4:3.45),family===2?2.3:6.1,.34,ink)
  return {family,shell:[0,1,3,4,6].includes(family)}
}
