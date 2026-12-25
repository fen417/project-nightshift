import type { VehicleAsset } from './glb'

type Part = VehicleAsset[number]
type V = [number, number, number]
type Rail = [V, V, V, V]
type Side = 1 | -1
type Finish = 'metal' | 'carbon' | 'black' | 'opal' | 'ruby' | 'lens' | 'lamp' | 'tail'
interface Facet {
  p: Float32Array
  a: number
  b: number
  c: number
  denom: number
}
const bin = (x: number, y: number) => Math.floor(x * 16) + 64 * Math.floor(y * 16)
const cross = (ax: number, ay: number, bx: number, by: number) => ax * by - ay * bx
class Skin {
  bins = new Map<number, Facet[]>()
  constructor(
    asset: VehicleAsset,
    names: readonly string[],
    readonly side: Side,
  ) {
    for (const g of asset) {
      if (!names.includes(g.name)) continue
      const p = g.positions
      for (let t = 0; t < g.indices.length; t += 3) {
        const a = 3 * g.indices[t],
          b = 3 * g.indices[t + 1],
          c = 3 * g.indices[t + 2]
        if (Math.min(p[a + 2] * side, p[b + 2] * side, p[c + 2] * side) < 1.53) continue
        const denom = cross(p[b] - p[a], p[b + 1] - p[a + 1], p[c] - p[a], p[c + 1] - p[a + 1])
        if (Math.abs(denom) < 1e-8) continue
        const f = { p, a, b, c, denom }
        const x0 = Math.floor(Math.min(p[a], p[b], p[c]) * 16),
          x1 = Math.floor(Math.max(p[a], p[b], p[c]) * 16)
        const y0 = Math.floor(Math.min(p[a + 1], p[b + 1], p[c + 1]) * 16),
          y1 = Math.floor(Math.max(p[a + 1], p[b + 1], p[c + 1]) * 16)
        for (let y = y0; y <= y1; y++)
          for (let x = x0; x <= x1; x++) {
            const key = x + 64 * y,
              group = this.bins.get(key)
            if (group) group.push(f)
            else this.bins.set(key, [f])
          }
      }
    }
  }
  z(x: number, y: number) {
    let best = -Infinity
    for (const { p, a, b, c, denom } of this.bins.get(bin(x, y)) ?? []) {
      const u = cross(x - p[a], y - p[a + 1], p[c] - p[a], p[c + 1] - p[a + 1]) / denom
      const v = cross(p[b] - p[a], p[b + 1] - p[a + 1], x - p[a], y - p[a + 1]) / denom
      if (u < -0.0005 || v < -0.0005 || u + v > 1.0005) continue
      const z = p[a + 2] + u * (p[b + 2] - p[a + 2]) + v * (p[c + 2] - p[a + 2])
      best = Math.max(best, z * this.side)
    }
    return best === -Infinity ? undefined : best * this.side
  }
}

class Raw {
  p: number[] = []
  n: number[] = []
  i: number[] = []
  quad(a: V, b: V, c: V, d: V, side: Side) {
    const ux = b[0] - a[0],
      uy = b[1] - a[1],
      uz = b[2] - a[2],
      vx = d[0] - a[0],
      vy = d[1] - a[1],
      vz = d[2] - a[2]
    let nx = uy * vz - uz * vy,
      ny = uz * vx - ux * vz,
      nz = ux * vy - uy * vx
    const l = Math.hypot(nx, ny, nz)
    if (l < 1e-10) return
    const invert = nz * side < 0
    if (invert) {
      nx = -nx
      ny = -ny
      nz = -nz
    }
    const start = this.p.length / 3
    for (const v of [a, b, c, d]) {
      this.p.push(...v)
      this.n.push(nx / l, ny / l, nz / l)
    }
    if (invert) this.i.push(start, start + 2, start + 1, start, start + 3, start + 2)
    else this.i.push(start, start + 1, start + 2, start, start + 2, start + 3)
  }
  pack(name: string): Part {
    return {
      name,
      positions: new Float32Array(this.p),
      normals: new Float32Array(this.n),
      indices: new Uint16Array(this.i),
    }
  }
}

/** Identify each actual emitter's optical bowl. Seams split by Blender's normals
 * are welded by the identical 16-bit source position, not by rounding off a gap. */
function projectors(asset: VehicleAsset) {
  const mesh = asset.find((p) => p.name === 'opal')
  if (!mesh) return []
  const p = mesh.positions,
    link = new Int32Array(p.length / 3)
  for (let i = 0; i < link.length; i++) link[i] = i
  const root = (i: number) => {
    while (link[i] !== i) {
      link[i] = link[link[i]]
      i = link[i]
    }
    return i
  }
  const two = (i: number, j: number) => {
    link[root(i)] = root(j)
  }
  const verts = new Map<string, number>()
  for (let i = 0; i < link.length; i++) {
    const k = p[3 * i] + ':' + p[3 * i + 1] + ':' + p[3 * i + 2],
      other = verts.get(k)
    if (other === undefined) verts.set(k, i)
    else two(other, i)
  }
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const t = mesh.indices
    two(t[i], t[i + 1])
    two(t[i], t[i + 2])
  }
  const bounds = new Map<number, [number, number, number, number]>()
  for (let i = 0; i < link.length; i++) {
    const x = p[i * 3],
      y = p[i * 3 + 1],
      z = p[i * 3 + 2]
    if (Math.abs(x) < 0.25 || z < 1.55) continue
    const id = root(i),
      b = bounds.get(id)
    if (!b) bounds.set(id, [x, y, x, y])
    else {
      b[0] = Math.min(b[0], x)
      b[1] = Math.min(b[1], y)
      b[2] = Math.max(b[2], x)
      b[3] = Math.max(b[3], y)
    }
  }
  return [...bounds.values()].filter(([x, y, xx, yy]) => {
    const w = xx - x,
      h = yy - y
    return w > 0.038 && w < 0.167 && h > 0.036 && h / w > 0.68 && h / w < 1.36
  })
}

const custom = {
  coupe: ['blades', 0.068, 0.018, 0.08],
  fastback: ['cross', 0.078, 0.015, 0.11],
  hatch: ['blades', 0.057, 0.018, -0.05],
  sedan: ['vertical', 0.065, 0.016, 0.12],
  suv: ['vertical', 0.076, 0.025, 0.03],
  sport: ['cross', 0.075, 0.015, 0.19],
  gt: ['cross', 0.071, 0.017, 0.14],
  yarix: ['vertical', 0.081, 0.006, 0.0],
  volf: ['blades', 0.049, 0.014, 0.002],
  verto: ['cross', 0.052, 0.009, 0.07],
} as const
function isShape(s: string): s is keyof typeof custom {
  return Object.prototype.hasOwnProperty.call(custom, s)
}
const cache = new WeakMap<VehicleAsset, Map<string, VehicleAsset>>()

/** Refines only the selected HD coachwork. Pure for the input GLB and safe to cache;
 * no texture, renderer, world/physics state, independent light or separate draw call. */
export function refineVehicleOptics(asset: VehicleAsset, shape: string): VehicleAsset {
  if (!isShape(shape)) return asset
  const old = cache.get(asset)?.get(shape)
  if (old) return old
  const parts = new Map<Finish, Raw>()
  const raw = (k: Finish) => {
    let obj = parts.get(k)
    if (!obj) {
      obj = new Raw()
      parts.set(k, obj)
    }
    return obj
  }
  const [style, pitch, depth, tilt] = custom[shape]
  const front = new Skin(asset, ['vent'], 1),
    clear = new Skin(asset, ['opal', 'lamp'], 1),
    rearCover = new Skin(asset, ['ruby'], -1),
    rearEmit = new Skin(asset, ['tail'], -1)
  // Cross-section through a single blade. Sample both edges of the ACTUAL donor
  // triangles; never bridge a gap between two lamp pockets, a badge or two grilles.
  function blade(
    skin: Pick<Skin, 'side' | 'z'>,
    ox: number,
    oy: number,
    dx: number,
    dy: number,
    length: number,
    width: number,
    relief: number,
    step: number,
    shoulder: Finish,
    crown: Finish,
    sector = false,
  ) {
    const l = Math.hypot(dx, dy)
    dx /= l
    dy /= l
    const count = Math.ceil(length / step)
    let run: Rail[] = []
    const patch = (kind: Finish,a:V,b:V,c:V,d:V) => {
      // Rear cover/guide quads can cross a sub-centimetre gap even when
      // all of their rail vertices are valid. Check the midpoint/centres
      // on the same safe donor before emitting either triangle.
      if(skin.side===-1){
        const supported=(points:V[])=>{
          let x=0,y=0,z=0
          for(const p of points){x+=p[0];y+=p[1];z+=p[2]}
          x/=points.length;y/=points.length;z/=points.length
          const donor=skin.z(x,y)
          const h=donor===undefined?-1:(z-donor)*skin.side
          return h>=-.0005&&h<=.009
        }
        for(const [u,v,w] of [[a,b,c],[a,c,d]])
          if(!supported([u,v,w])||!supported([u,v])||!supported([v,w])||!supported([w,u])) return
      }
      raw(kind).quad(a,b,c,d,skin.side)
    }
    const flush = () => {
      if (run.length < 2) {
        run = []
        return
      }
      let last = 0
      for (let k = 1; k < run.length; k++) {
        const left = run[last],
          right = run[k]
        let bend = false
        for (let j = last + 1; j < k && !bend; j++) {
          const u = (j - last) / (k - last)
          for (const e of [0, 3])
            if (Math.abs(run[j][e][2] - (left[e][2] + (right[e][2] - left[e][2]) * u)) > 0.0011) {
              bend = true
              break
            }
        }
        if (k < run.length - 1 && k - last < 7 && !bend) continue
        const end = bend && k - last > 1 ? k - 1 : k,
          next = run[end]
        patch(shoulder,left[0],next[0],next[1],left[1])
        patch(crown,left[1],next[1],next[2],left[2])
        patch(shoulder,left[2],next[2],next[3],left[3])
        last = end
        if (end !== k) k--
      }
      run = []
    }
    for (let i = 0; i <= count; i++) {
      const t = (length * i) / count,
        x = ox + dx * t,
        y = oy + dy * t
      if (sector && Math.abs(x) < 0.3) {
        flush()
        continue
      }
      const rail: V[] = []
      let complete = true
      for (const [off, h] of [
        [-0.5, 0.0015],
        [-0.32, relief],
        [0.25, relief * 0.9],
        [0.5, 0.0018],
      ]) {
        const xx = x - dy * width * off,
          yy = y + dx * width * off,
          z = skin.z(xx, yy)
        if (z === undefined) {
          complete = false
          break
        }
        rail.push([xx, yy, z + skin.side * h])
      }
      if (!complete) {
        flush()
        continue
      }
      if (run.length && Math.abs(run[run.length - 1][1][2] - rail[1][2]) > step * 2.6) flush()
      run.push(rail as Rail)
    }
    flush()
  }
  // Backed three-dimensional cooling fins. Long blades catch along their
  // rolled edge; V and GT models keep an open diamond pattern over the radiator.
  if (style === 'vertical')
    for (let x = -0.94; x <= 0.94; x += pitch)
      blade(front, x, 0.14, tilt, 1, 0.82, 0.015, depth, 0.014, 'carbon', 'metal')
  else if (style === 'cross') {
    for (const sign of [-1, 1])
      for (let y = -0.72; y < 1.72; y += pitch)
        blade(
          front,
          -0.97,
          y,
          1,
          sign * 0.5,
          2.27,
          0.008,
          sign === 1 ? depth : depth * 0.54,
          0.021,
          'black',
          sign === 1 && shape !== 'verto' ? 'metal' : 'carbon',
        )
  } else
    for (let y = 0.16; y < 0.87; y += pitch * 0.56)
      blade(front, -0.94, y, 1, tilt * 0.18, 1.89, 0.014, depth, 0.017, 'carbon', 'metal')
  // Existing forward lens diffusion cuts. Rear optics below use measured
  // separate ruby and emitting donor surfaces, not opaque upright baffles
  // spanning the entire lens and obscuring its working light guides.
  for (const s of [-1, 1])
    for (let h = 0.245; h < 1.0; h += style === 'blades' ? 0.041 : 0.045)
      blade(clear, s * 0.29, h, s, tilt, 0.69, 0.009, 0.009, 0.012, 'metal', 'opal', true)
  // Reflector slugs and the crown catch different light as the camera turns.
  // Preserve the factory emitter core, blinkers and reversing lamps rather than
  // turning the whole lens into a new emissive patch.
  const emitting = new Skin(asset, ['lamp'], 1)
  for (const [x, y, xx, yy] of projectors(asset)) {
    const cx = (x + xx) * 0.5,
      cy = (y + yy) * 0.5,
      rx = (xx - x) * 0.5,
      ry = (yy - y) * 0.5
    if (emitting.z(cx, cy) === undefined) continue
    const sectors = rx > 0.039 ? 14 : 10,
      lip = Math.min(0.012, rx * 0.23)
    const dot = (ang: number, r: number, h: number): V | undefined => {
      const px = cx + Math.cos(ang) * rx * r,
        py = cy + Math.sin(ang) * ry * r,
        base = clear.z(px, py)
      return base === undefined ? undefined : [px, py, base + h]
    }
    for (let j = 0; j < sectors; j++) {
      const a = (Math.PI * 2 * (j + 0.035)) / sectors,
        b = (Math.PI * 2 * (j + 0.953)) / sectors
      const strip = (lo: number, hi: number, l: number, h: number, k: Finish) => {
        const aa = dot(a, lo, l),
          bb = dot(b, lo, l),
          cc = dot(b, hi, h),
          dd = dot(a, hi, h)
        if (aa && bb && cc && dd) raw(k).quad(aa, bb, cc, dd, 1)
      }
      strip(0.52, 0.63, lip * 0.08, lip * 0.75, j % 3 ? 'metal' : 'opal')
      strip(0.63, 0.82, lip * 0.75, lip * 1.05, j % 4 ? 'metal' : 'opal')
      strip(0.82, 0.93, lip * 1.05, lip * 0.11, 'carbon')
    }
  }
  const signalCover = new Skin(asset, ['reverse', 'turnL', 'turnR', 'amber'], -1)
  // A true lens comprises transmitting red guides and darker pressed cover.
  // Sample both sides of each narrow bevel on the corresponding actual
  // donor. Never invent an emitter over a cover, badge, signal or aperture.
  const safe: (skin: Skin, other: Skin, margin: number) => Pick<Skin, 'side' | 'z'> = (skin, other, margin) => ({
    side: -1,
    z: (x, y) => {
      const z = skin.z(x, y), signal = signalCover.z(x, y), cover = other.z(x, y)
      return z !== undefined && (signal === undefined || signal > z + 0.006) &&
        (cover === undefined || cover > z + margin) ? z : undefined
    },
  })
  const safeEmit=safe(rearEmit,rearCover,-.002),
    safeCover=safe(rearCover,rearEmit,.001)
  function heightsFor(name:string) {
    const heights:number[]=[]
    for (const g of asset)
      if (g.name === name)
        for (let i = 0; i < g.positions.length; i += 3)
          if (g.positions[i + 2] < -1.53 && g.positions[i] > 0.30) heights.push(g.positions[i + 1])
    return heights.sort((a,b)=>a-b)
  }
  const core=heightsFor('tail'), cover=heightsFor('ruby')
  for (const s of [-1, 1]) {
    // Exported emitter vertices also contain the back and upper edge of a
    // lens housing. A percentile of those vertices can pick empty space
    // between narrow real strips (notably the city hatchbacks and GT).
    // Pick rows by actual four-rail occupancy on the safe donor surface.
    const small=shape==='gt'||shape==='volf'||shape==='verto'
    const width=small?.008:.0115,step=small?.006:.009
    const slope=style==='blades'?.055:style==='cross'?-.040:.018
    const rows:{y:number;score:number}[]=[]
    if(core.length)for(let y=core[0]-.015;y<=core[core.length-1]+.015;y+=.011){
      let run=0,best=0,count=0
      for(let x=.30;x<=1.03;x+=.012){
        const yy=y+slope*(x-.66)
        if(safeEmit.z(s*x,yy-width*.49)!==undefined&&safeEmit.z(s*x,yy+width*.49)!==undefined){
          count++;best=Math.max(best,++run)
        }else run=0
      }
      if(best>=2) rows.push({y,score:count+best*.70})
    }
    rows.sort((a,b)=>b.score-a.score||a.y-b.y)
    const chosen:number[]=[]
    for(const row of rows){
      if(chosen.some(y=>Math.abs(y-row.y)<.024))continue
      chosen.push(row.y)
      if(chosen.length>=4)break
    }
    chosen.sort((a,b)=>a-b)
    // Leave the authored tiny upright emitter untouched when no horizontal
    // guide physically fits; its ruby cover still receives the relief below.
    for(const y of chosen)
      blade(safeEmit,s*.30,y-slope*.36,s,slope,.73,width,.006,step,'ruby','tail',true)
    let last=-1
    // The cover's two small relief lines continue the folded surface
    // without adding illumination at unpowered sections of the cluster.
    for(const t of [.19,.81]){
      const y=cover[Math.floor((cover.length-1)*t)]
      if(y===undefined||y-last<.028)continue
      last=y
      const slope=style==='blades'?.055:style==='cross'?-.040:.018
      blade(safeCover,s*.30,y-slope*.36,s,slope,.73,.009,.004,.010,'lens','ruby',true)
    }
  }
  const additions = [...parts.entries()].filter(([, r]) => r.i.length).map(([k, r]) => r.pack(k))
  const result = additions.length ? [...asset, ...additions] : asset
  let variants = cache.get(asset)
  if (!variants) {
    variants = new Map()
    cache.set(asset, variants)
  }
  variants.set(shape, result)
  return result
}
