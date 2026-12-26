import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import { printFace } from './streetPrints'
import { sidewalkOffset, sidewalkReserved } from '../../../shared/sidewalks'
import { alleyWalls, edge } from '../../../shared/curbs'
import { alleyAt, alleyLift, type ServiceAlley } from '../../../shared/serviceAlleys'
import { ground, roads } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'
import { PavementFamily } from '../roadSurface'
import { duct, type Landscape } from './kit'

const metal = 0x41494b, dark = 0x262c31
type Opening = [x0:number,x1:number,y0:number,y1:number]
// Generate facade fields around real rectangular openings, and four jamb/
// reveal planes behind each opening. The inset building core closes the back;
// there is no full wall covering the glass/door aperture or z-fighting overlay.
function facadeSkin(b:Batch, point:(x:number,y:number,inset:number)=>Point, span:number, h:number,
  holes: Opening[], ink:number, jamb:number, reverse:boolean, tag:number) {
  const o=point(0,0,0), tangent=point(1,0,0), inward=point(0,0,1)
  const axis=(p:Point,q:Point)=>(p[0]-o[0])*(q[0]-o[0])+(p[2]-o[2])*(q[2]-o[2])
  const quad=(a:Point,c:Point,d:Point,e:Point,color:number)=>{
    const v = reverse?[e,d,c,a] as const:[a,c,d,e] as const
    b.quad(...v,color,tag)
    // Continuous metre UVs, even across the disjoint facade fields. The
    // masonry/folded-metal material must not restart a one-metre UV tile on
    // every panel (which would make a wide wall read as giant toy bricks).
    const x=v.map(p=>axis(p,tangent)), y=v.map(p=>p[1]-ground(p[0],p[2]))
    const z=v.map(p=>axis(p,inward))
    const u=Math.max(...x)-Math.min(...x)<.001?z:x
    const w=Math.max(...y)-Math.min(...y)<.001?z:y
    const first=b.uv.length-8
    for(let i=0;i<4;i++){b.uv[first+2*i]=u[i];b.uv[first+2*i+1]=w[i]}
  }
  const ys=[.25,h-.28,...holes.flatMap(o=>[o[2],o[3]])].sort((a,b)=>a-b)
  for(let i=1;i<ys.length;i++){
    const y0=ys[i-1],y1=ys[i],mid=(y0+y1)/2
    if(y1-y0<1e-6)continue
    let left=-span/2
    const apertures=holes.filter(o=>mid>o[2] && mid<o[3]).sort((a,b)=>a[0]-b[0])
    for(const [x0,x1] of [...apertures.map(h=>[h[0],h[1]]),[span/2,span/2]]){
      if(x0-left>1e-5)quad(point(left,y0,0),point(x0,y0,0),point(x0,y1,0),point(left,y1,0),ink)
      left=x1
    }
  }
  for(const [x0,x1,y0,y1] of holes) {
    quad(point(x0,y0,0),point(x0,y1,0),point(x0,y1,.24),point(x0,y0,.24),jamb)
    quad(point(x1,y1,0),point(x1,y0,0),point(x1,y0,.24),point(x1,y1,.24),jamb)
    quad(point(x0,y0,0),point(x1,y0,0),point(x1,y0,.24),point(x0,y0,.24),jamb)
    quad(point(x1,y1,0),point(x0,y1,0),point(x0,y1,.24),point(x1,y1,.24),jamb)
  }
}
function surface(a: ServiceAlley, s: number, x = 0, extra = 0): Point {
  const p = alleyAt(a, s, x)
  return [p.x, ground(p.x, p.z) + alleyLift(a, p) + extra, p.z]
}
// The retaining curb owns the exact mouth seam. An oblique building
// footprint is much wider than that seam, so set the shell back to leave the
// public carriageway visibly and physically open on both sides of the mouth.
export function serviceFacadeSpan(wall: typeof alleyWalls[number][number]) {
  const { alley: a, side, start, end } = wall
  const clear = (s: number, ri: number) => [1.25, 3.8, 6.8].every(d => {
    const p=alleyAt(a,s,side*(a.width+d)), q=roads[ri].nearest(p)
    const laneSide=q.lane<0?-1:1
    return q.d-Math.abs(edge(ri,q.s,laneSide))-sidewalkOffset(ri,q.s,laneSide) >= .6
  })
  let lo=start+1.8, hi=end-1.8
  while(lo<hi-8 && !clear(lo-.36,a.mouths[0].ri))lo+=.35
  while(hi>lo+8 && !clear(hi+.36,a.mouths[1].ri))hi-=.35
  return {lo,hi}
}
export function buildServiceAlleyScenery(a: ServiceAlley, pair: typeof alleyWalls[number], l: Pick<Landscape,'far'|'light'>) {
  const geo = new Batch(), glow = new Batch()
  const iron = a.style === 'industry' || a.style === 'dock'
  const modern = a.style === 'lumen'
  const masonry = modern ? 0x777572 : iron ? 0x474b48 : 0x79584a
  const foundation = modern ? 0x4c545a : 0x4a4140
  const trim = modern ? 0x6c8793 : iron ? 0x88755a : 0x956b51
  const lampColor = modern ? 0xc9daff : 0xffbb77
  const pose = (s: number, side: number, d = 0) => alleyAt(a, s, side * (a.width + d))
  const at = (s: number, side: number, d: number, y: number): Point => {
    const p = pose(s, side, d)
    return [p.x, ground(p.x, p.z) + y, p.z]
  }
  const box = (s: number, side: number, d: number, y: number, w: number, h: number, len: number, c: number, k = 0) =>
    geo.box(at(s, side, d, y), w, h, len, c, k, a.origin.yaw)
  for (const wall of pair) {
    const { side, start, end } = wall
    // A visible continuous curb follows the authoritative collision line.
    // The rubbish bay and wall sit entirely behind it; nothing blocks a run.
    for (const seg of wall.segments) {
      const s = seg.start, t = seg.end
      const A = surface(a, s, side * a.width), B = surface(a, t, side * a.width)
      const C = at(t, side, 1.08, .38), D = at(s, side, 1.08, .38)
      const lipA = at(s, side, 0, .38), lipB = at(t, side, 0, .38)
      geo.quad(A, B, lipB, lipA, 0x999088)
      geo.quad(lipA, lipB, C, D, foundation, 10, t-s, 1.08)
    }
    // Back-of-house frontage modules: deeper shell and short recessed
    // maintenance doors, repeating brick bands or corrugated warehouse siding.
    const {lo,hi}=serviceFacadeSpan(wall)
    // Short reflective delineators trace the real curb across the recessed
    // entry apron. Positioned outside the clear span, never across the mouth.
    for(const s of [start+1.2,Math.min(lo-.6,start+4.6),Math.max(hi+.6,end-4.6),end-1.2]){
      if(s<=start+.35 || s>=end-.35 || sidewalkReserved(pose(s,side,.22), .3))continue
      box(s,side,.22,.72,.17,1.03,.17,dark)
      box(s,side,.22,1.11,.185,.18,.185,0xd6b264)
      box(s,side,.22,1.24,.18,.075,.18,0xffe3b3,2)
    }
    const count = Math.max(2, Math.round((hi - lo) / 8.5))
    const pitch = (hi-lo)/count
    for (let i = 0; i < count; i++) {
      const s = lo + (i+.5)*pitch
      const recessed = i%3 === 1
      const setback = recessed ? 2.6 : 1.5
      const h = modern ? 8.7 + 1.5*(i%2) : iron ? 6.3 + 1.2*(i%2) : 7.8 + (i%2)
      const ink = i%2 ? masonry : modern ? 0x615d55 : iron ? 0x55514b : 0x69493f
      // Inset masonry core, facade skins and roof coping are separate
      // volumes. The glass, shutter tracks and doors sit inside real reveals.
      const back=setback+3.8, shellSpan=pitch-.08
      const shellTag=modern?15:iron?11:23
      const windowBottom=modern?h-4.12:h-2.91, windowTop=modern?h-.91:h-1.23
      const windowHeight=windowTop-windowBottom, windowY=(windowBottom+windowTop)/2
      box(s,side,setback+1.9,h/2-.13,3.26,h-.28,pitch-.56,ink,shellTag)
      box(s,side,setback+1.9,.06,3.79,.38,shellSpan,foundation)
      box(s,side,setback+1.9,h-.17,3.73,.22,pitch-.13,trim)
      for(const outer of [false,true]){
        const d=outer?back:setback, sign=outer?-1:1, holes:Opening[]=[]
        if((outer&&(i===0||i===count-1||recessed))||(!outer&&(recessed||i===0))){
          const w=outer?(modern?1.58:Math.min(2.45,pitch*.42)):Math.min(pitch*.72,4.5)
          holes.push([-w*.51,w*.51,outer?.45:.33,outer?2.92:3.36])
        }else if(!outer)holes.push([-.64,.64,.29,2.46])
        if(outer || !iron) {
          const count=outer?3:2
          for(let j=0;j<count;j++){
            const x=outer?(j-1)*pitch*.34:(j-.5)*pitch*.47
            const w=pitch*(outer?.25:.31)
            holes.push([x-w*.5,x+w*.5,windowBottom,windowTop])
          }
        }
        facadeSkin(geo,(x,y,inset)=>at(s+x,side,d+sign*inset,y),shellSpan,h,holes,ink,foundation,(side===1)===outer,shellTag)
      }
      // Terminal wall returns also use actual voids in their facing skin.
      for(const end of [-1,1]){
        const face=s+end*shellSpan/2, depth=setback+1.9
        const terminal=end===-1?i===0:i===count-1
        const holes:Opening[]=terminal?[
          [-1.37,.01,.38,2.82],[.30,1.37,1.52,2.62],
          [-1.52,-.20,windowBottom,windowTop],[.20,1.52,windowBottom,windowTop]
        ]:[]
        facadeSkin(geo,(x,y,inset)=>at(face-end*inset,side,depth+x,y),3.8,h,holes,ink,foundation,side!==end,shellTag)
      }
      // Proper roof volumes, not a flat box with another box plopped on top.
      // Roof profile is extruded within the published shell footprint. Each
      // use has its own recognisable silhouette: metal sawtooth workshop,
      // pitched slate service house, or a modern stepped clerestory.
      const roofSpan=pitch-.10, rise=modern?1.28:iron?1.42:1.74
      const profile: [number,number][] = modern
        ? [[setback+.10,h-.06],[setback+.56,h+.30],[setback+1.04,h+.30],
           [setback+1.47,h+rise],[back-.9,h+rise],[back-.1,h-.06]]
        : iron
          ? [[setback+.10,h-.06],[setback+2.57,h+rise],[setback+2.85,h+.10],[back-.10,h-.06]]
          : [[setback+.10,h-.06],[setback+1.90,h+rise],[back-.10,h-.06]]
      const roofTone=modern?0x555e60:iron?0x777568:0x505755
      const rpoint=(j:number,end:number)=>at(s+end*roofSpan/2,side,profile[j][0],profile[j][1])
      const roofQuad=(p:Point,q:Point,r:Point,t:Point,c:number,k=0,w=1,l=1)=>{
        if(side===1)geo.quad(t,r,q,p,c,k,w,l);else geo.quad(p,q,r,t,c,k,w,l)
      }
      for(let n=0;n<profile.length-1;n++){
        const width=Math.hypot(profile[n+1][0]-profile[n][0],profile[n+1][1]-profile[n][1])
        roofQuad(rpoint(n,-1),rpoint(n+1,-1),rpoint(n+1,1),rpoint(n,1),
          roofTone,0,width,roofSpan)
      }
      for(const end of [-1,1])for(let n=0;n<profile.length-1;n++){
        const lowA=at(s+end*roofSpan/2,side,profile[n][0],h-.07),
          lowB=at(s+end*roofSpan/2,side,profile[n+1][0],h-.07)
        const highA=rpoint(n,end), highB=rpoint(n+1,end)
        if((side===1)===(end===1))geo.quad(lowA,lowB,highB,highA,ink,shellTag)
        else geo.quad(lowB,lowA,highA,highB,ink,shellTag)
      }
      // Standing seams read as metal at low viewing angles; no needless
      // rooftop props. On modern/industrial roofs a real eave ties wall and roof.
      box(s,side,setback+.12,h-.08,.21,.22,roofSpan,trim)
      box(s,side,back-.12,h-.08,.21,.22,roofSpan,trim)
      box(s, side, setback-.06, .75, .12, 1.5, pitch-.04, foundation)
      box(s, side, setback-.09, h-.13, .22, .27, pitch-.04, trim)
      // Outer street-facing elevation is a proper building as well, not a
      // blank, backlit block. Keep panels on the surface, behind the alley.
      const panel=modern?0x2d4659:iron?0x3d4243:0x5b413a
      const glass=modern?0x263e51:0x35343b
      const sill=modern?0x70828e:iron?0x7b7770:0x88705a
      box(s,side,back+.025,.62,.065,1.28,pitch-.06,foundation)
      box(s,side,back+.045,h-.23,.11,.28,pitch-.06,trim)
      box(s,side,back+.032,3.55,.075,.16,pitch-.1,sill)
      for (const f of [-.34,0,.34]) {
        const z=s+f*pitch
        box(z,side,back-.14,windowY,.08,windowHeight-.06,pitch*.25,panel)
        box(z,side,back-.09,windowY,.035,windowHeight-.31,pitch*.208,glass,modern?22:13)
        box(z,side,back-.015,windowY,.07,windowHeight-.30,.066,sill)
        box(z,side,back+.117,windowBottom,.14,.14,pitch*.26,sill)
        if(!iron && (i+Math.round(f*3))%2===0)
          box(z,side,back-.065,windowBottom+.32,.022,.29,pitch*.12,modern?0x9dc9e4:0xcfac7e,2)
      }
      for (const f of [-.475,.475]) box(s+f*pitch,side,back+.055,h*.5,.14,h-.18,.13,trim)
      if (iron) {
        for(let j=1;j<Math.ceil(pitch/1.08);j++) {
          const z=lo+i*pitch+j*1.08
          box(z,side,back+.049,1.93,.10,2.35,.062,sill)
        }
      } else {
        // Three broad masonry courses below the upper windows.
        box(s,side,back+.035,2.63,.07,.07,pitch-.11,foundation)
      }
      if(i===0 || i===count-1 || recessed){
        // A narrow street-facing maintenance entrance rather than a fake
        // glazed slab; cap and threshold make it readable at driving speed.
        const w=modern?1.58:Math.min(2.45,pitch*.42)
        box(s,side,back-.15,1.68,.12,2.43,w,panel)
        for(let j=0;j<4;j++) box(s,side,back-.07,.63+j*.52,.035,.045,w-.14,sill)
        box(s,side,back+.14,3.01,.24,.16,w+.38,trim)
        box(s,side,back+.245,2.94,.11,.055,w*.64,lampColor,2)
      }

      // The two terminal return elevations are most prominent from the
      // mapped street. Treat them as small service facades with real depth,
      // without a single part extending into the drivable corridor.
      for (const end of [-1,1]) {
        if((end===-1 && i!==0)||(end===1 && i!==count-1))continue
        const face=s+end*(pitch-.08)/2, depth=setback+1.9
        const cap=(x:number,y:number,w:number,h:number,t:number,c:number,k=0,extr=.05)=>
          box(face+end*extr,side,depth+x,y,w,h,t,c,k)
        cap(0,.67,3.79,1.34,.095,foundation)
        cap(0,h-.25,3.78,.35,.14,trim)
        cap(0,3.54,3.77,.18,.11,sill)
        for(const x of [-1.64,1.64])cap(x,h*.5,modern?.32:.18,h-.18,modern?.24:.13,trim)
        // A pair of inset-looking high panes and a louvered ventilation bay.
        for(const x of [-.86,.86]){
          cap(x,windowY,1.32,windowHeight-.04,.09,panel,0,-.14)
          cap(x,windowY,1.08,windowHeight-.24,.045,glass,modern?22:13,-.08)
          cap(x,windowY,.07,windowHeight-.23,.065,sill,0,-.015)
          cap(x,windowBottom,1.39,.16,.19,sill,0,.12)
          if(modern)cap(x,windowY-.18,1.10,.075,.055,sill,0,-.025)
        }
        cap(-.68,1.62,1.32,2.42,.12,panel,0,-.15)
        cap(-.68,1.64,1.13,2.2,.06,dark,0,-.08)
        if(iron)for(let j=0;j<11;j++)cap(-.68,.62+j*.195,1.1,.049,.04,sill,0,-.03)
        else {
          cap(-.68,2.09,.94,.48,.034,glass,13,-.035)
          cap(-.26,1.31,.075,.28,.045,sill,0,-.02)
        }
        cap(.84,2.06,.99,1.06,.12,metal,0,-.13)
        for(let j=0;j<6;j++)cap(.84,1.61+j*.17,.84,.056,.085,sill,0,-.045)
        cap(-.68,2.91,1.57,.19,.28,trim,0,.14)
        cap(-.68,2.81,.93,.067,.09,lampColor,2,.26)
        // Horizontal stone joints / corrugated ribs retain the visual family.
        if(iron){
          for(let j=0;j<8;j++)cap(-1.49+j*.42,4.31,.067,1.01,.075,sill)
        }else{
          for(let j=0;j<3;j++)cap(0,4.0+j*.47,3.35,.044,.04,sill)
        }
      }
      if (!iron) {
        // Brick mortar or horizontal stone reveals, kept broad enough to resolve at speed.
        for (let j=1; j<7; j++) box(s, side, setback-.045, 1.32+j*.54, .035, .038, pitch-.16, foundation)
        for (let j=0; j<2; j++) {
          const z = s+(j-.5)*pitch*.47
          box(z,side,setback+.14,windowY,.095,windowHeight-.04,pitch*.31,modern?0x294557:0x222d39,modern?22:0)
          box(z,side,setback-.11,windowBottom,.23,.1,pitch*.34,trim)
          box(z,side,setback-.12,windowY,.12,windowHeight-.05,.078,trim)
          if ((i+j)%2===0) box(z,side,setback+.07,windowBottom+.30,.06,.28,pitch*.24,modern?0x536a83:0xa47349,2)
        }
      } else {
        for (let j=1;j<Math.ceil(pitch/.98);j++)
          box(lo+i*pitch+j*.96,side,setback-.07,h/2+.65,.12,h-1.5,.075,trim)
      }
      if (recessed || i === 0) {
        const shutter = Math.min(pitch*.72,4.5)
        box(s,side,setback+.135,1.85,.19,2.98,shutter,0x34434b)
        for (let j=0;j<13;j++) box(s,side,setback+.027,.48+j*.218,.06,.045,shutter-.1,0x68706e)
        for (const end of [-1,1]) {
          box(s+end*shutter*.5,side,setback-.25,1.87,.26,3.15,.17,trim)
          box(s+end*shutter*.64,side,.62,.83,.17,1.58,.16,0xd2a84c)
          for(let j=0;j<3;j++) box(s+end*shutter*.64,side,.62,.38+j*.4,.18,.17,.17,dark)
        }
      } else {
        box(s,side,setback+.13,1.36,.13,2.14,1.18,dark)
        box(s,side,setback-.18,2.56,.31,.17,1.47,trim)
      }
      if (recessed) {
        // The skip, pallets and bins are in a recess behind the collision kerb.
        const packageFace=(station:number,d:number,h:number,w:number)=>{
          const p=(u:number,y:number)=>at(station+u*side,side,d,y)
          printFace(geo,[p(-w,h-.39),p(w,h-.39),p(w,h+.39),p(-w,h+.39)],0,false)
          const label=(u:number,y:number)=>at(station+u*side,side,d-.022,y+h)
          printFace(geo,[label(-.172,-.159),label(.172,-.159),label(.172,.159),label(-.172,.159)],1,false)
          for(const k of [-1,1])box(station,side,d-.018,h+k*.38,.061,.098,w*2+.06,0xb37a45)
        }
        if (iron) {
          for (let j=0;j<2;j++) {
            packageFace(s+(j-.5)*1.39,.52,.84,.59)
            box(s+(j-.5)*1.39,side,1.12,.84,1.17,.91,1.23,0x8d8265)
            for (const k of [-1,1]) box(s+(j-.5)*1.39+k*.42,side,1.12,.79,1.2,.94,.074,dark)
            box(s+(j-.5)*1.39,side,1.12,.32,1.3,.14,1.35,0x6f543a)
          }
        } else {
          box(s-.7,side,1.13,.9,1.26,1.16,1.45,0x424e3a)
          box(s-.7,side,1.13,1.53,1.34,.14,1.53,0x262f2e)
          for (const w of [-1,1]) box(s-.7+w*.52,side,1.15,.31,.17,.29,.16,dark)
          // Pressed ribs, reflective corners and lid catches on the street face.
          for (const rib of [-.44,0,.44]) box(s-.7+rib,side,.49,.88,.056,.84,.07,0x57644c)
          for (const end of [-1,1]) {
            box(s-.7+end*.57,side,.48,1.32,.06,.11,.21,0xe6a558)
            box(s-.7+end*.41,side,.439,1.52,.065,.09,.14,0x727a79)
          }
          packageFace(s+1.25,.64,.83,.49)
          box(s+1.25,side,1.19,.83,1.06,1.04,1.01,0x755c42)
          box(s+1.25,side,1.19,1.44,.91,.24,.87,0x9a744d)
          for(const k of [-1,1]) box(s+1.25+k*.42,side,1.19,.81,1.1,1.06,.07,0x4e4435)
        }
      }
      // Side-mounted light with bracket, shade and pool exactly matched to emitter.
      const lam = pose(s, side, setback-.65), y = ground(lam.x,lam.z)+4.18
      geo.beam(at(s,side,setback-.02,4.45),at(s,side,setback-.65,4.18),.055,metal)
      box(s,side,setback-.65,4.21,.48,.16,.68,metal)
      box(s,side,setback-.65,4.10,.39,.08,.58,lampColor,2)
      glow.box([lam.x,y-.1,lam.z],.49,.08,.68,lampColor,2,a.origin.yaw)
      l.light.lamps.add(lam,y,3.25,.48,lampColor)
      l.light.spot(pose(s,side,.1),5.3,8.9,lampColor,.77)
      // Short visible drainpipes and conduits end in the verge.
      if (i%2===0) duct(geo,at(s-pitch*.4,side,setback-.24,.43),at(s-pitch*.4,side,setback-.24,h-.4),.09,trim,7)
    }
  }
  // Distinct overhead service infrastructure, open ends and enough height for
  // every playable vehicle. Crossbars are behind the mouth, not road obstacles.
  const begin = Math.max(pair[0].start,pair[1].start), finish=Math.min(pair[0].end,pair[1].end)
  const middle = (begin+finish)*.5
  if (finish-begin > 12) {
    const s = begin + Math.min(5.7,(finish-begin)*.19)
    const w=a.width+1.5
    for (const side of [-1,1]) {
      box(s,side,1.1,2.73,.18,5.36,.18,trim)
      box(s,side,1.1,.68,.29,1.36,.29,0xc99b46)
      box(s,side,1.1,1.1,.30,.24,.30,dark)
    }
    const p=alleyAt(a,s)
    geo.box([p.x,ground(p.x,p.z)+5.42,p.z],w*2,.25,.29,trim,0,a.origin.yaw)
    for (const delta of [0, .38]) {
      const lft=at(middle+delta,-1,1.7,5.8+delta), rgt=at(middle+delta,1,1.7,5.8+delta)
      duct(geo,lft,rgt,iron?.20:.09,iron?0x8a6d53:0x7e6751,8)
    }
  }
  l.far(geo,'service/'+a.id,false,430)
  l.far(glow,'service lamps/'+a.id,true,200)
}

export function registerServiceAlleys(l: Landscape, asphalt: ShaderMaterial, add: (m: Mesh) => void) {
  for (const pair of alleyWalls) {
    const a = pair[0].alley
    const floor = new Batch(), n = Math.ceil(a.length/1.25), bands=6
    const color = (Math.round(a.width*10)<<16) | (({ lumen: 92, market: 137, brick: 167, dock: 207, industry: 231 }[a.style])<<8) | (PavementFamily.Service+128)
    for (let j=0;j<n;j++) {
      const s=a.length*j/n,t=a.length*(j+1)/n
      for(let k=0;k<bands;k++) {
        const x=(2*k/bands-1)*a.width, y=(2*(k+1)/bands-1)*a.width
        floor.quad(surface(a,s,x),surface(a,s,y),surface(a,t,y),surface(a,t,x),color,100,y-x,t-s,x,s)
      }
    }
    add(floor.mesh('tarmac · service lane '+a.id,l.scene,asphalt,'precise'))
    buildServiceAlleyScenery(a,pair,l)
  }
}
