import { hasFittedPanels } from './refinedVehicleAsset'
import { models, wheelRadius, dimensions, type Build, type VinylLayer } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import type { VehicleAsset } from './glb'
import { fitBumperTips } from './bumperFit'
import { Batch, RGB, type Point } from './geometry'

type Part = VehicleAsset[number] & { kind: number; color: number; uvs?: Float32Array }
type XY = [number, number]
import { stickerUvRect } from '../../shared/stickerAtlas'
import { effectivePlacement, presetFilms } from '../../shared/garageStudio'
export { presetFilms } from '../../shared/garageStudio'
import { vinylMotifs } from '../../shared/vinylShapes'
const stamp = vinylMotifs.map((motif) => motif.polygons)
interface Sample {
  u: number
  v: number
  x: number
  y: number
  z: number
  a: number
  b: number
  c: number
}
function clip(initial: Sample[], edge: XY[]) {
  // Sutherland-Hodgman, interpolating actual GLB positions and normals. Never paint glass/tyres.
  let poly = initial
  const order = Math.sign(
    edge.reduce(
      (s, p, i) => s + p[0] * edge[(i + 1) % edge.length][1] - edge[(i + 1) % edge.length][0] * p[1],
      0,
    ),
  )
  for (let i = 0; i < edge.length && poly.length; i++) {
    const [x, y] = edge[i],
      [u, v] = edge[(i + 1) % edge.length],
      side = (p: Sample) => order * ((u - x) * (p.v - y) - (v - y) * (p.u - x))
    const out: Sample[] = []
    let a = poly[poly.length - 1],
      da = side(a)
    for (const b of poly) {
      const db = side(b)
      if (da >= 0 !== db >= 0) {
        const t = da / (da - db),
          lerp = (q: keyof Sample) => a[q] + t * (b[q] - a[q])
        out.push({
          u: lerp('u'),
          v: lerp('v'),
          x: lerp('x'),
          y: lerp('y'),
          z: lerp('z'),
          a: lerp('a'),
          b: lerp('b'),
          c: lerp('c'),
        })
      }
      if (db >= 0) out.push(b)
      a = b
      da = db
    }
    poly = out
  }
  return poly
}
function legacyFilm(asset: VehicleAsset, b: Build, l: VinylLayer, index: number): Part {
  const pos: number[] = [],
    norm: number[] = [],
    ix: number[] = [],
    profile = profiles[models[b.id].shape]
  const z0 = l.slide * 0.14,
    y0 = profile.clearance + 0.48 * (profile.belt - profile.clearance) + l.rise * 0.052
  const turn = (l.angle * Math.PI) / 18,
    cs = Math.cos(turn),
    sn = Math.sin(turn),
    scale = 0.72 + 0.22 * l.size
  const w = 0.59 * scale,
    h = 0.115 * scale,
    rZ = Math.abs(cs * w) + Math.abs(sn * h),
    rY = Math.abs(sn * w) + Math.abs(cs * h)
  for (const part of asset) {
    if (part.name !== 'paint' && part.name !== 'slide__paint') continue
    const p = part.positions,
      n = part.normals
    for (let i = 0; i < part.indices.length; i += 3) {
      const a = part.indices[i] * 3,
        b = part.indices[i + 1] * 3,
        c = part.indices[i + 2] * 3
      if (
        Math.min(Math.abs(p[a]), Math.abs(p[b]), Math.abs(p[c])) < 0.65 ||
        Math.abs(n[a] + n[b] + n[c]) < 1.25 ||
        Math.min(p[a + 2], p[b + 2], p[c + 2]) > z0 + rZ ||
        Math.max(p[a + 2], p[b + 2], p[c + 2]) < z0 - rZ ||
        Math.min(p[a + 1], p[b + 1], p[c + 1]) > y0 + rY ||
        Math.max(p[a + 1], p[b + 1], p[c + 1]) < y0 - rY
      )
        continue
      const tri = [a, b, c].map((j) => {
        const y = p[j + 1] - y0,
          z = p[j + 2] - z0
        return {
          u: (z * cs + y * sn) / w,
          v: (y * cs - z * sn) / h,
          x: p[j],
          y: p[j + 1],
          z: p[j + 2],
          a: n[j],
          b: n[j + 1],
          c: n[j + 2],
        }
      })
      for (const patch of stamp[l.motif] ?? stamp[0]) {
        const slice = clip(tri, patch)
        if (slice.length < 3) continue
        const begin = pos.length / 3
        for (const q of slice) {
          const d = Math.hypot(q.a, q.b, q.c) || 1,
            sep = (0.003 + 0.00085 * index) / d * (q.x*q.a < 0 ? -1 : 1)
          pos.push(q.x + sep * q.a, q.y + sep * q.b, q.z + sep * q.c)
          norm.push(q.a / d, q.b / d, q.c / d)
        }
        for (let k = 2; k < slice.length; k++) ix.push(begin, begin + k - 1, begin + k)
      }
    }
  }
  return {
    name: 'studio-film-' + index,
    kind: 1,
    color: RGB(l.color),
    positions: Float32Array.from(pos),
    normals: Float32Array.from(norm),
    indices: pos.length / 3 > 65535 ? Uint32Array.from(ix) : Uint16Array.from(ix),
  }
}
// Authored shell coordinates use X across the car, Z forward. Placement
// never moves the underlying vertices: projected graphics are intersected with
// the actual selected paint triangles and follow their interpolated normals.
const rectangle: XY[] = [[-1, -1], [1, -1], [1, 1], [-1, 1]]
export function film(asset: VehicleAsset, b: Build, l: VinylLayer, index: number): Part {
  if (!l.placement && !l.surface && !l.decal && !l.mirror) return legacyFilm(asset, b, l, index)
  const p = profiles[models[b.id].shape]
  const placement = effectivePlacement(l)
  const surface = l.surface ?? 'both'
  const zones = surface === 'both' ? ['left', 'right'] : [surface]
  const pos: number[] = [], norm: number[] = [], ix: number[] = [], uv: number[] = []
  const angle = placement.angle * Math.PI / 180
  const cs = Math.cos(angle), sn = Math.sin(angle)
  const patches = l.decal ? [rectangle] : stamp[l.motif] ?? stamp[0]
  const rect = l.decal ? stickerUvRect(l.decal) : undefined
  const material = rect ? 22.25 : 1
  for (const zone of zones) {
    const side = zone === 'left' || zone === 'right'
    const rear = zone === 'rear', hood = zone === 'hood'
    const sign = zone === 'left' ? -1 : zone === 'right' ? 1 : 0
    const w = (side ? .59 : rear ? .49 : .57) * placement.scale
    const h = (side ? (l.decal ? .20 : .115) : rear ? (l.decal ? .17 : .115) : (l.decal ? .25 : .245)) * placement.scale
    // Keep full side/roof panels available, excluding fragile geometry and glass.
    const centerU = side ? placement.u * 1.75
      : placement.u * (hood || rear ? .78 : p.roof_width * .92)
    const lo = hood ? p.screen + .04 : p.sail + .03
    const hi = hood ? p.front_end - .12 : p.crown - .03
    const centerV = side ? p.clearance + .48 * (p.belt - p.clearance) + placement.v * .325
      : rear ? (p.clearance + p.boot) * .5 + placement.v * (p.boot - p.clearance) * .46
      : (lo + hi) * .5 + placement.v * Math.max(.12, (hi - lo) * .49)
    // Babylon's left-handed camera basis: screen-right = up × look.
    // From -X (left), screen-right points towards -Z; from +X (right)
    // it points towards +Z. From the rear (-Z), it points towards +X.
    // Top panels use the nose as up, also giving +X as screen-right.
    // Placement U remains the same physical fore/aft station on both sides.
    const flip = zone === 'left' ? -1 : 1
    const uAxis = side ? 2 : 0, vAxis = side || rear ? 1 : 2
    const radiusU = Math.abs(cs * w) + Math.abs(sn * h)
    const radiusV = Math.abs(sn * w) + Math.abs(cs * h)
    for (const part of asset) {
      const name = part.name.split('__').at(-1)
      if (!['paint','hood','roof','accent'].includes(name!)) continue
      const v = part.positions, n = part.normals
      for (let i = 0; i < part.indices.length; i += 3) {
        const a = part.indices[i]*3, d = part.indices[i+1]*3, c = part.indices[i+2]*3
        const V = (j:number) => (v[a+j]+v[d+j]+v[c+j])/3
        const N = (j:number) => (n[a+j]+n[d+j]+n[c+j])/3
        // Cheap projected AABB reject before face tests, allocating only
        // for triangles which actually overlap the layer's rectangle.
        const ua=v[a+uAxis], ud=v[d+uAxis], uc=v[c+uAxis]
        const va=v[a+vAxis], vd=v[d+vAxis], vc=v[c+vAxis]
        if(Math.min(ua,ud,uc)>centerU+radiusU || Math.max(ua,ud,uc)<centerU-radiusU ||
          Math.min(va,vd,vc)>centerV+radiusV || Math.max(va,vd,vc)<centerV-radiusV)continue
        if (side) {
          // Face outwards on the requested flank; do not wrap through the
          // wheel opening, cabin glass, deck or opposing side.
          if (sign * V(0) < .57 || Math.abs(N(0)) < .52) continue
        } else if (rear) {
          if (V(2) > -p.rear_end + .35 || Math.abs(N(2)) < .55) continue
        } else {
          if (Math.abs(N(1)) < .58 || (hood ? V(2) < p.screen : V(1) < p.height - .19 || V(2) > p.crown + .1 || V(2) < p.sail - .15)) continue
        }
        const tri = [a,d,c].map(j => {
          const du = (v[j+uAxis] - centerU) * flip, dv = v[j+vAxis] - centerV
          // Raw authored mesh contains mirrored normals; orient projection
          // offsets to the physical exterior, regardless of index winding.
          const orient = Math.sign(side ? sign*n[j] : rear ? -n[j+2] : n[j+1]) || 1
          return { u: (du * cs + dv * sn) / w * (l.mirror ? -1 : 1), v: (dv * cs - du * sn) / h,
            x:v[j], y:v[j+1], z:v[j+2], a:n[j]*orient, b:n[j+1]*orient, c:n[j+2]*orient }
        })
        for (const patch of patches) {
          const slice = clip(tri, patch)
          if (slice.length < 3) continue
          const begin = pos.length / 3
          for (const q of slice) {
            const d = Math.hypot(q.a,q.b,q.c) || 1
            const offset = (.003 + .00085 * index) / d
            pos.push(q.x + offset*q.a, q.y + offset*q.b, q.z + offset*q.c)
            norm.push(q.a/d,q.b/d,q.c/d)
            if (rect) uv.push(rect[0] + rect[2] * Math.max(0,Math.min(1,(q.u+1)/2)), rect[1] + rect[3] * Math.max(0,Math.min(1,(q.v+1)/2)))
          }
          for (let k=2;k<slice.length;k++) ix.push(begin,begin+k-1,begin+k)
        }
      }
    }
  }
  return { name:'studio-film-'+index, kind: material, color:l.decal ? 0xffffff : RGB(l.color),
    positions:Float32Array.from(pos),normals:Float32Array.from(norm),
    indices:pos.length/3>65535?Uint32Array.from(ix):Uint16Array.from(ix),
    ...(l.decal ? {uvs:Float32Array.from(uv)} : {}) }
}
export function kitTrim(b: Build): Part[] {
  const k = b.aero ?? 0
  if (!k) return []
  const shape = models[b.id].shape,
    p = profiles[shape],
    base = p.clearance,
    front = p.front_end,
    rear = -p.rear_end
  const scale = dimensions[shape][1]
  const arch = (wheelRadius(shape) + p.gap) * 1.015 / scale
  const sillEnd = 1.34 - arch - .025
  const wrap = (x: number) => {
    const u = Math.min(1, Math.abs(x) / .906)
    return p.roundness * (.32*u*u + .47*u**5 + .21*u**12)
  }
  const parts: Part[] = [],
    graphite = 0x283038,
    accent = RGB(b.accent),
    bolt = 0x879299
  const builder = (name: string, color: number, kind: number, make: (g: Batch) => void) => {
    const g = new Batch()
    make(g)
    if (g.idx.length)
      parts.push({
        name: 'studio-' + name,
        kind,
        color,
        positions: Float32Array.from(g.pos),
        normals: Float32Array.from(g.norm),
        indices: Uint16Array.from(g.idx),
      })
  }
  // Extrude closed, beveled sections. Anchors are in each shell's unscaled authoring frame.
  function extrusion(g: Batch, a: Point[], b: Point[]) {
    // Outward winding, independent of left/right mirror and extrusion axis.
    const center: Point = [0, 0, 0]
    for (const x of [...a, ...b]) for (let k = 0; k < 3; k++) center[k] += x[k] / (2 * a.length)
    const face = (v: Point, w: Point, x: Point, y: Point) => {
      const dx = w[0] - v[0],
        dy = w[1] - v[1],
        dz = w[2] - v[2],
        ex = y[0] - v[0],
        ey = y[1] - v[1],
        ez = y[2] - v[2]
      const dot =
        (dy * ez - dz * ey) * (v[0] - center[0]) +
        (dz * ex - dx * ez) * (v[1] - center[1]) +
        (dx * ey - dy * ex) * (v[2] - center[2])
      if (x === y) {
        // End fans have three corners. Drop the duplicate cap triangle.
        if (dot >= 0) g.quad(v,w,x,x,0)
        else g.quad(v,x,w,w,0)
        g.idx.length -= 3
      } else if (dot >= 0) g.quad(v, w, x, y, 0)
      else g.quad(v, y, x, w, 0)
    }
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length
      face(a[i], a[j], b[j], b[i])
    }
    for (let i = 1; i < a.length - 1; i++) {
      face(a[0], a[i], a[i + 1], a[i + 1])
      face(b[0], b[i], b[i + 1], b[i + 1])
    }
  }
  if (k === 1 || k === 2) {
    builder('lip', graphite, 14, (g) => {
      for (const s of [-1, 1]) {
        // A continuous curved blade, closed under the nose and bent into
        // both cheeks. The root stays ahead of the front wheel opening.
        const edge=(u:number,inner:boolean,top:boolean):Point=>{
          const x=.009+.928*u
          const y=base+.007+.026*u**4+(top?.036:0)
          const z=front-wrap(x)*.78+(inner?-.12:.096)-.046*u**4
          return [s*x,y,Math.max(1.34+arch+.012,z)]
        }
        for(let i=0;i<18;i++){
          const a=i/18,b=(i+1)/18
          for(const h of [false,true]){
            g.quad(edge(a,false,h),edge(b,false,h),edge(b,true,h),edge(a,true,h),0)
            g.quad(edge(a,h,false),edge(b,h,false),edge(b,h,true),edge(a,h,true),0)
          }
        }
        for(const t of [0,1])g.quad(edge(t,false,false),edge(t,true,false),edge(t,true,true),edge(t,false,true),0)
      }
    })
    if (k === 2)
      builder('canards', accent, 1, (g) => {
        for (const s of [-1, 1])
          for (let n = 0; n < 2; n++) {
            const y = base + 0.135 + n * 0.084,
              z = front - wrap(.76) - .016 - n * .071
            const q: Point[] = [
              [s * 0.76, y, z],
              [s * 0.94, y, z - 0.075],
              [s * .999, y + .078, Math.max(1.34+arch+.035,z-.206)],
              [s * .855, y + .059, Math.max(1.34+arch+.048,z-.163)],
            ]
            extrusion(
              g,
              q,
              q.map(([x, y, z]) => [x, y + 0.025, z - 0.007]),
            )
          }
      })
  } else if (k === 3) {
    builder('side-rail', graphite, 14, (g) => {
      for (const s of [-1, 1]) {
        const q: Point[] = [
          [s * 0.86, base + 0.035, -0.96],
          [s * 0.98, base + 0.02, -0.91],
          [s * 1.024, base + 0.012, -0.71],
          [s * 1.014, base + 0.012, 0.69],
          [s * 0.91, base + 0.034, 0.94],
          [s * 0.86, base + 0.035, 0.94],
        ]
        for (const point of q) point[2] *= sillEnd / .96
        extrusion(
          g,
          q,
          q.map(([x, y, z]) => [x * 0.996, y + 0.046, z]),
        )
      }
    })
    builder('rail-fins', accent, 1, (g) => {
      for (const s of [-1, 1])
        for (let j = 0; j < 3; j++) {
          const z = -sillEnd + .135 + j * .13,
            y = base + .044,
            q: Point[] = [
              [s * 0.981, y, z],
              [s * 1.02, y, z + 0.08],
              [s * 1.018, y + 0.072, z + 0.018],
              [s * 0.982, y + 0.093, z - 0.042],
            ]
          extrusion(
            g,
            q,
            q.map(([x, y, z]) => [x * 0.989, y + 0.003, z]),
          )
        }
    })
  } else if (k === 4) {
    const r = wheelRadius(shape)
    builder('mudflaps', 0x2b3037, 0, (g) => {
      for (const s of [-1, 1])
        for (const ax of [-1.34, 1.34]) {
          const z = ax - arch - .005,
            q: Point[] = [
              [s * 0.735, r + 0.051, z],
              [s * 0.996, r + 0.051, z],
              [s * 0.998, 0.108, z - 0.048],
              [s * 0.96, 0.077, z - 0.054],
              [s * 0.75, 0.079, z - 0.054],
            ]
          extrusion(
            g,
            q,
            q.map(([x, y, z]) => [x, y, z - 0.018]),
          )
        }
    })
    builder('flap-retainers', bolt, 13, (g) => {
      for (const s of [-1, 1])
        for (const ax of [-1.34, 1.34]) {
          const z = ax - arch - .019
          g.box([s * 0.872, r + 0.02, z - 0.019], 0.235, 0.024, 0.019, 0)
          g.beam([s * 0.946, 0.12, z - 0.055], [s * 0.922, r - 0.015, z - 0.042], 0.013, 0)
        }
    })
  } else if (k === 5) {
    const tray = Math.min(.42, p.rear_end - 1.34 - arch - .018)
    builder('venturi-undertray', graphite, 14, (g) => {
      const q: Point[] = [
        [-0.8, base + 0.034, rear - 0.044],
        [0.8, base + 0.034, rear - 0.044],
        [0.69, base + 0.034, rear + tray],
        [-0.69, base + 0.034, rear + tray],
      ]
      extrusion(
        g,
        q,
        q.map(([x, y, z]) => [x, y + 0.04, z]),
      )
      for (const x of [-0.62, -0.32, 0, 0.32, 0.62]) {
        const f: Point[] = [
          [x, base + 0.094, rear - 0.05],
          [x, base + 0.1, rear + tray*.86],
          [x, base + 0.042, rear + tray],
          [x, base - 0.025, rear + 0.017],
          [x, base - 0.013, rear - 0.047],
        ]
        extrusion(
          g,
          f,
          f.map(([x, y, z]) => [x + .018, y, z]),
        )
      }
    })
    builder('rear-edge', accent, 1, (g) => {
      const point=(u:number):Point=>[u*.78,base+.077+.009*u**4,rear-.03+.24*wrap(u*.78)]
      for(let i=0;i<16;i++)g.beam(point(i/8-1),point((i+1)/8-1),.019,0)
    })
  }
  if (k===1 || k===2 || k===5) for (const part of parts) fitBumperTips(shape,part.positions,part.normals)
  return parts
}
// Garage drags and color swaps rebuild the same painted shell, but need
// only recompute the layer being edited. Weak keys tie geometry to the GLB
// lifecycle; bound the per-shell cache so drag histories cannot accumulate.
const filmCache = new WeakMap<Float32Array, Map<string, Part>>()
const geometryIds = new WeakMap<Float32Array, number>()
let nextGeometryId = 0
const geometryId = (pts: Float32Array) => {
  let id = geometryIds.get(pts)
  if (id === undefined) { id = ++nextGeometryId; geometryIds.set(pts, id) }
  return id
}
function cachedFilm(asset: VehicleAsset, b: Build, l: VinylLayer, index: number, signature: string) {
  const points = asset.find(p=>p.name === 'paint')?.positions
  if (!points) return film(asset,b,l,index)
  let cache = filmCache.get(points)
  if(!cache) { cache = new Map(); filmCache.set(points,cache) }
  const key = signature + ':' + b.id + ':' + index + ':' + JSON.stringify(l)
  const hit = cache.get(key)
  if(hit) { cache.delete(key); cache.set(key,hit); return hit }
  const result = film(asset,b,l,index)
  cache.set(key,result)
  while(cache.size>24)cache.delete(cache.keys().next().value!)
  return result
}
export function studioParts(asset: VehicleAsset, b: Build): Part[] {
  const preset = presetFilms(b)
  const signature = asset.map(p=>geometryId(p.positions)).join(',')
  return [
    ...(hasFittedPanels(models[b.id].shape) ? [] : kitTrim(b)),
    ...[...preset, ...(b.layers ?? [])].map((l, i) => cachedFilm(asset, b, l, i, signature)).filter((p) => p.indices.length),
  ]
}
