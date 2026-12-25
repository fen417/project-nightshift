import { offset, type Pose } from '../../../shared/roads'
import { Batch, type Point } from '../geometry'

type Tier = 1 | 2
type Kind = 'urban' | 'industrial' | 'timber' | 'resort'
type Strip = { x0: number; x1: number; y0: number; y1: number; depth: number; color: number }
type Surface = {
  w: number
  h: number
  u0: number
  v0: number
  uw: number
  vh: number
  k: number
  color: number
  score: number
  at: (x: number, y: number, depth: number) => Point
}
const mix = (a: number, b: number, t: number) => [16, 8, 0].reduce(
  (n, shift) => n | (Math.round(((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t) << shift), 0,
)
const colorOf = (b: Batch, vertex: number) => [0, 1, 2].reduce(
  (n, c) => n | (Math.round(b.col[vertex * 4 + c] * 255) << (16 - 8 * c)), 0,
)
const readPoint = (b: Batch, at: number): Point => [b.pos[at], b.pos[at + 1], b.pos[at + 2]]
const span = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[2] - b[2])

/** Exact rectangles from the already-authored, already-conformed shell.
 * Window material codes and UV coordinates are the same as builtWindow().
 * A positive extrusion is physically out of the glass, not a second flat decal.
 * Only the existing parcel-side envelope is used; no collision or shell vertices change. */
function surfaces(source: Batch, front: Pose, depth: number, kind: Kind): Surface[] {
  const out: Surface[] = []
  const center = offset(front, 0, depth * 0.5)
  const inward = offset(front, 0, 1)
  const fx = inward.x - front.x, fz = inward.z - front.z
  for (let j = 0; j + 11 < source.pos.length; j += 12) {
    const i = j / 3
    const k = ((source.col[i * 4 + 3] % 32) + 32) % 32
    const repeated = k === 1 || k === 13 || k === 22
    const pane = k === 22.25 || k === 8 || k === .25 || k === 2.25
    const shutter = k === 12
    const masonry = k === 23 || k === 15 || (kind === 'industrial' && (k === 0 || k === 11))
    if (!(repeated || pane || shutter || masonry)) continue
    const a = readPoint(source, j), b = readPoint(source, j + 3)
    const c = readPoint(source, j + 6), d = readPoint(source, j + 9)
    const w = span(a, b), h = d[1] - a[1]
    // Skip any angled roof, bevel, triangular remnant, narrow trim or tiny sign.
    if (w < .72 || h < (shutter ? .42 : .71) || Math.abs(b[1] - a[1]) > .065 || Math.abs(c[1] - d[1]) > .065 ||
        span(a,d) > .065 || span(b,c) > .065 || Math.abs(c[1]-b[1]-h) > .065) continue
    if (k === 8 && (w < 1.4 || h < 1.3)) continue
    // Parkade panel strips and broad industrial shutters are physically
    // different families; narrow wood/painted utility pieces are excluded.
    if (shutter && (w < 2.8 || (h > 1.2 && kind !== 'industrial'))) continue
    if (masonry && (w < 4.2 || h < 2.65)) continue
    const x = (a[0] + b[0]) * .5, z = (a[2] + b[2]) * .5
    const forward = (x-front.x)*fx + (z-front.z)*fz
    // Back-of-lot faces may be exposed from side streets. Keep them eligible,
    // but prioritise frontage and returns over hidden service/rear faces.
    if (forward > depth + 8) continue
    const tx = (b[0] - a[0]) / w, tz = (b[2] - a[2]) / w
    let nx = tz, nz = -tx
    if ((x - center.x)*nx + (z - center.z)*nz < 0) { nx = -nx; nz = -nz }
    const u = i * 2
    const u0 = source.uv[u], v0 = source.uv[u+1]
    const uw = source.uv[u+2] - u0, vh = source.uv[u+7] - v0
    if (uw < .01 || vh < .01) continue
    out.push({ w, h, u0, v0, uw, vh, k, color: colorOf(source,i),
      score: 4.6 - Math.max(0,forward)*.14 + Math.max(0, -(nx*fx+nz*fz))*1.4 + (k===8 ? 1.45 : 0),
      at: (u,y,t) => [a[0]+tx*u+nx*t, a[1]+y, a[2]+tz*u+nz*t],
    })
  }
  return out
}

// One front face and two visible returns, not an entire six-sided box.
// Returns run right back to the source face; no hovering mouldings or z-fight.
function emit(b: Batch, f: Surface, r: Strip) {
  const p = f.at, { x0,x1,y0,y1,depth,color } = r
  const a=p(x0,y0,depth), c=p(x1,y0,depth), d=p(x1,y1,depth), e=p(x0,y1,depth)
  b.quad(a,c,d,e,color,0,x1-x0,y1-y0)
  if (x1-x0 > y1-y0) {
    b.quad(a,c,p(x1,y0,0),p(x0,y0,0),mix(color,0x263136,.36))
    b.quad(e,p(x0,y1,0),p(x1,y1,0),d,mix(color,0xa5a299,.21))
  } else {
    b.quad(a,p(x0,y0,0),p(x0,y1,0),e,mix(color,0x263136,.28))
    b.quad(c,d,p(x1,y1,0),p(x1,y0,0),mix(color,0x9c9d91,.13))
  }
}

// Some authored return panels overlap a wider coplanar glass carrier.
// Treat coincident candidate profiles as one physical fitting, and skip a
// whole duplicate frame job instead of leaving an intermittent z-fighting strip.
type ProfilePlane={tx:number;tz:number;plane:number;u0:number;u1:number;y0:number;y1:number}
function profilePlane(f:Surface,r:Strip):ProfilePlane {
  const a=f.at(r.x0,r.y0,r.depth),b=f.at(r.x1,r.y0,r.depth)
  const len=Math.hypot(b[0]-a[0],b[2]-a[2])
  let tx=(b[0]-a[0])/len,tz=(b[2]-a[2])/len
  if(tx<-.00001||(Math.abs(tx)<.00001&&tz<0)){tx=-tx;tz=-tz}
  const u=a[0]*tx+a[2]*tz,v=b[0]*tx+b[2]*tz
  return {tx,tz,plane:a[0]*tz-a[2]*tx,u0:Math.min(u,v),u1:Math.max(u,v),y0:a[1],y1:f.at(r.x0,r.y1,r.depth)[1]}
}
function overlap(a:ProfilePlane,b:ProfilePlane) {
  return a.tx*b.tx+a.tz*b.tz>.999999&&Math.abs(a.plane-b.plane)<.0015&&
    Math.min(a.u1,b.u1)-Math.max(a.u0,b.u0)>.003&&
    Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0)>.003
}

/** Existing shell and Low batches remain byte-for-byte untouched.
 * A compact grouped rank budget keeps every street family represented:
 * medium adds continuous floor copings and actual frame depth; high adds
 * individual transoms/jambs and extra upper-storey trim, never a second shell. */
export function addFacadeProfiles(
  b: Batch, source: Batch, front: Pose, depth: number, tier: Tier, kind: Kind = 'urban',
) {
  const jobs: { f: Surface; strips: Strip[]; score: number }[] = []
  for (const f of surfaces(source,front,depth,kind)) {
    const { w,h,k,color } = f
    const stone = kind==='timber' ? 0x805b42 : mix(color,kind==='resort'?0xa19380:0x807c72,.58)
    const metal = kind==='timber' ? 0x503d32 : mix(color,kind==='resort'?0x5a5143:0x354244,.82)
    const rail = (x0:number,x1:number,y0:number,y1:number,t:number,c:number):Strip => ({
      x0:Math.max(.012,x0), x1:Math.min(w-.012,x1),
      y0:Math.max(.012,y0), y1:Math.min(h-.012,y1), depth:t, color:c,
    })
    const add=(priority:number,...strips:Strip[]) => {
      strips=strips.filter(r=>r.x1-r.x0>.018&&r.y1-r.y0>.014)
      if(strips.length)jobs.push({f,strips,score:f.score+priority})
    }
    if(k===23||k===15||k===11||(kind==='industrial'&&k===0)){
      // Broad existing brick, concrete and warehouse-cladding rectangles
      // receive a non-emissive base/coping course and a few structural seams.
      // Never cover a glazing pane or put an extra wall in front of it.
      if(tier===1){
        add(.45,rail(.03,w-.03,.075,.19,.075,stone),rail(.03,w-.03,h-.21,h-.08,.096,stone))
      }else if(w>7&&h>3.6){
        for(const v of [w*.333,w*.667])add(.35,rail(v-.033,v+.033,.20,h-.22,.033,metal))
      }
      continue
    }
    if(k===12&&h<=1.2){
      // Open multi-storey parkades read through their original balustrade;
      // add structural edge beads to each existing narrow parapet.
      if(tier===1)add(2.1,rail(.02,w-.02,.027,.105,.063,metal),rail(.02,w-.02,h-.105,h-.027,.072,stone))
      else for(let j=1,n=Math.max(2,Math.round(w/3.5));j<n;j++){
        const x=w*j/n;add(1.8,rail(x-.032,x+.032,.105,h-.105,.072,metal))
      }
      continue
    }
    const explicit=k===22.25||k===8||k===.25||k===2.25||(kind==='industrial'&&k===12)
    if(explicit) {
      const m=k===8?.085:.047, n=kind==='timber'?.068:.046
      if(tier===1){
        // The existing pane's original recess is retained. These joinery
        // profiles sit INSIDE the opening and connect to its four edges.
        add(2.2,
          rail(.018,w-.018,.018,m+.025,n,stone),
          rail(.018,w-.018,h-m-.025,h-.018,n,metal),
          rail(.018,m+.018,m+.025,h-m-.025,n,metal),
          rail(w-m-.018,w-.018,m+.025,h-m-.025,n,metal))
      } else if(w>1.1) {
        const o=k===8?.55:.50
        add(2.4,
          rail(w*o-.027,w*o+.027,m,h-m,.071,metal),
          ...(h>1.5?[rail(m,w-m,h*.73-.023,h*.73+.023,.065,metal)]:[]))
      }
      continue
    }
    // Synchronise with the exact metre-grid in the city material, including
    // address-offset U, partial upper floors and real chamfered/recessed faces.
    const home=k===13, curtain=k===22
    const sx=home?.37:curtain?.58:.54, sy=home?.2857:curtain?.276:.303
    const gx=f.u0*sx, gy=f.v0*sy, gw=f.uw*sx, gh=f.vh*sy
    const lx=home?.22:curtain?.033:.054, hx=curtain?.973:.99
    const ly=curtain?.04:.28, hy=curtain?.958:.91
    const xx=(c:number)=>(c-gx)/gw*w, yy=(c:number)=>(c-gy)/gh*h
    const umin=Math.floor(gx), umax=Math.ceil(gx+gw)
    const vmin=Math.floor(gy), vmax=Math.ceil(gy+gh)
    // Bound the number of generated floor rows per facade; high rises also
    // receive their highest cornice, but no distant microgrid of triangles.
    const minRows=tier===1?4:6
    const maxRows=Math.min(vmax,vmin+minRows)
    const head=Math.max(.045, Math.min(.105,h/110))
    if(tier===1){
      for(let row=vmin;row<maxRows;row++){
        const y=yy(row+ly)
        if(y>.09&&y<h-.1)
          add(2.6-(row-vmin)*.13,rail(.018,w-.018,y-.096,y-.018,.105,stone))
      }
      const top=yy(maxRows-.06)
      const ymax=Math.min(h-.025,Math.max(.12,top))
      // Whole structural mullion/pilaster, aligned with the shader's existing
      // jamb. A short run of vertical posts reads as one real framed facade.
      for(let col=umin;col<umax;col++){
        const x=xx(col+lx)
        if(x>.07&&x<w-.07)add(1.4,rail(x-.044,x+.035,.025,ymax,.063,metal))
      }
      if(w>2.4&&h>5)add(1.9,rail(.022,w-.022,h-.23,h-.08,.12,stone))
    }else{
      for(let row=vmin;row<maxRows;row++){
        const bottom=yy(row+ly), top=yy(row+hy)
        if(top<.16||bottom>h-.16)continue
        for(let col=umin;col<umax;col++){
          const l=xx(col+lx), r=xx(col+hx), x=xx(col+(lx+hx)*.56)
          if(r-l<.45||r<.09||l>w-.09)continue
          add(2.5-(row-vmin)*.17,
            rail(l+.025,r-.025,top-.022,top+head*.42,.073,metal),
            rail(x-.024,x+.024,bottom+.035,top-.035,.079,metal))
        }
      }
      if(w>2.4&&h>5)add(1.7,rail(.03,w-.03,h-.36,h-.29,.078,stone))
    }
  }
  // Every selected opening is emitted as a complete job; never cut halfway
  // through a frame. This limit is PER actual building, not per map/district.
  let used=0
  const limit=tier===1?48:28
  const accepted:ProfilePlane[]=[]
  jobs.sort((a,b)=>b.score-a.score)
  for(const job of jobs){
    if(used+job.strips.length>limit)continue
    const planes=job.strips.map(r=>profilePlane(job.f,r))
    if(planes.some((p,j)=>accepted.some(q=>overlap(p,q))||planes.slice(0,j).some(q=>overlap(p,q))))continue
    for(const r of job.strips)emit(b,job.f,r)
    accepted.push(...planes)
    used+=job.strips.length
  }
  return used
}
