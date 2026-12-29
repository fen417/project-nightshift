import type { Car } from '../physics'
import { chevron } from '../chevron'
import { clamp, ground, offset, type Pose } from '../roads'
import { hullSize } from '../vehicle/hull'
import profiles from '../bodyProfiles.json'
import type { Breakable } from './sites'

type Contact = { x: number; z: number; nx: number; nz: number; depth: number; closing: number }

// Separating axes of both boxes. Clip the relative sweep to the intersection
// of the four time intervals, even when the final rectangles no longer overlap.
// The broad phase costs just two comparisons for a distant piece of scenery.
export function boxContact(
  c: Car,
  p: Pose,
  w: number,
  d: number,
  height = 1.04,
  base?: number,
  sweep = 0,
): Contact | undefined {
  const range = 4.5 + w + d
  if (Math.abs(c.x - p.x) > range || Math.abs(c.z - p.z) > range) return
  const { width, front, rear } = hullSize(c.spec.shape)
  const a = offset(c, 0, (front - rear) * 0.5)
  const ca = Math.cos(a.yaw),
    sa = Math.sin(a.yaw),
    cb = Math.cos(p.yaw),
    sb = Math.sin(p.yaw)
  const length = (front + rear) * 0.5,
    dx = a.x - p.x,
    dz = a.z - p.z
  const v = c.body.linvel()
  let enter = 0,
    leave = 1,
    depth = Infinity,
    nx = 0,
    nz = 0
  const axis = (x: number, z: number) => {
    const radius =
      width * Math.abs(ca * x - sa * z) +
      length * Math.abs(sa * x + ca * z) +
      w * Math.abs(cb * x - sb * z) +
      d * Math.abs(sb * x + cb * z)
    const end = dx * x + dz * z,
      delta = (v.x * x + v.z * z) * sweep
    const start = end - delta
    let entry = -Infinity
    if (Math.abs(delta) < 1e-7) {
      if (Math.abs(end) >= radius) return false
    } else {
      const t0 = (-radius - start) / delta,
        t1 = (radius - start) / delta
      entry = Math.min(t0, t1)
      enter = Math.max(enter, entry)
      leave = Math.min(leave, Math.max(t0, t1))
      if (enter >= leave) return false
    }
    const penetration = radius - Math.abs(start)
    if (enter > 0 ? entry === enter : penetration < depth) {
      depth = penetration
      const sign = Math.sign(start) || Math.sign(end) || 1
      nx = sign * x
      nz = sign * z
    }
    return true
  }
  if (!axis(ca, -sa) || !axis(sa, ca) || !axis(cb, -sb) || !axis(sb, cb)) return
  // Closest point on the struck face, clamped to the overlap on its tangent.
  const t = -nx * dz + nz * dx
  const radius = w * Math.abs(cb * nz + sb * nx) + d * Math.abs(sb * nz - cb * nx)
  const normal = w * Math.abs(cb * nx - sb * nz) + d * Math.abs(sb * nx + cb * nz)
  const tangent = clamp(t, -radius, radius)
  const x = p.x + normal * nx + tangent * nz,
    z = p.z + normal * nz - tangent * nx
  const side = ca * (x - c.x) - sa * (z - c.z),
    along = sa * (x - c.x) + ca * (z - c.z)
  const bottom = c.y + c.roll * side - c.pitch * along
  const floor = base ?? ground(p.x, p.z)
  if (bottom + 0.06 >= floor + height || bottom + profiles[c.spec.shape].height < floor) return
  const lever = (z - c.z) * nx - (x - c.x) * nz
  const closing = -(v.x * nx + v.z * nz + c.body.angvel().y * lever)
  const reach = width * Math.abs(ca * nx - sa * nz) + length * Math.abs(sa * nx + ca * nz)
  return { x, z, nx, nz, depth: normal + reach - dx * nx - dz * nz, closing }
}

// A finite load departs after the impulse. A fixed support instead arrests
// motion along the normal and corrects any remaining overlap.
export function resolveContact(c: Car, hit: Contact, mass: number, key: string) {
  const { x, z, nx, nz, closing, depth } = hit
  const b = c.body,
    kg = c.spec.kg,
    lever = (z - c.z) * nx - (x - c.x) * nz
  const inertia = b.principalInertia().y
  const j = Math.max(0, closing) / (1 / kg + 1 / mass + (lever * lever) / inertia)
  if (j > 0) {
    const dv = j / kg,
      v = b.linvel(),
      w = b.angvel().y
    b.setLinvel({ x: v.x + dv * nx, y: v.y, z: v.z + dv * nz }, true)
    // Collapsible fixtures shear before they can spin the entire car.
    b.setAngvel({ x: 0, y: w + clamp((j * lever) / inertia, -1.35, 1.35), z: 0 }, true)
    c.speed += dv * (Math.sin(c.yaw) * nx + Math.cos(c.yaw) * nz)
    c.lateral += dv * (Math.cos(c.yaw) * nx - Math.sin(c.yaw) * nz)
    c.recordHit(key, x, z, nx, nz, dv)
  }
  if (mass === Infinity && depth > 0) {
    const pos = b.translation()
    c.x = pos.x + nx * depth
    c.z = pos.z + nz * depth
    b.setTranslation({ x: c.x, y: pos.y, z: c.z }, true)
  }
  return j / mass
}

// Half-extents track the body of the mesh. Light drums are filled with
// ballast, the crate and the steel police base resist a stronger blow.
export const materials = {
  // A sign is struck at its narrow tube, never across a one-metre panel
  // suspended above the roof. Light objects yield even at low speed.
  sign: { w: 0.062, d: 0.062, h: 2.91, mass: 19, fracture: 36 },
  signal: { w: 0.185, d: 0.2, h: 1.18, mass: 76, fracture: 155 },
  lamp: { mass: 94, fracture: 195 },
  cone: { w: 0.2, d: 0.2, h: 0.715, mass: 3.2, fracture: 0.35 },
  bollard: { w: 0.089, d: 0.089, h: 0.882, mass: 8, fracture: 5 },
  bin: { w: 0.317, d: 0.32, h: 1.07, mass: 26, fracture: 16 },
  board: { w: 0.371, d: 0.311, h: 1.12, mass: 11, fracture: 3 },
  tyres: { w: 0.363, d: 0.363, h: 0.745, mass: 29, fracture: 11 },
  drums: { w: 0.405, d: 0.405, h: 1.035, mass: 42, fracture: 65 },
  crate: { w: 0.57, d: 0.61, h: 1.073, mass: 88, fracture: 380 },
  barrier: { w: 1.06, d: 0.106, h: 1.04, mass: 62, fracture: 180 },
  shield: { w: 1.06, d: 0.106, h: 1.04, mass: 225, fracture: 720 },
}

interface PropQuery {
  indices: number[]
  moved(index: number): void
  wake?(car: Car): void
}

// A low chevron board can be clipped by the roof or either support.
// Resolve one impulse even if the same bumper catches both uprights.
function chevronContact(c: Car, p: Pose, base: number) {
  const { post, bottom, top, halfWidth, halfDepth } = chevron
  let hit = boxContact(c, p, halfWidth, halfDepth, top - bottom, base + bottom, 0.01)
  for (const x of [-post, post]) {
    const foot = boxContact(c, offset(p, x), 0.045, 0.05, bottom, base, 0.01)
    if (foot && (!hit || foot.closing > hit.closing)) hit = foot
  }
  return hit
}

export function hitProps(
  c: Car,
  items: Breakable[],
  time: number,
  heavy = false,
  anchored = false,
  query?: PropQuery,
) {
  let broke = 0
  const count = query ? query.indices.length : items.length
  for (let j = 0; j < count; j++) {
    const i = query ? query.indices[j] : j
    const obj = items[i],
      p = obj.point
    if (
      obj.closed ||
      obj.broken >= 0 ||
      obj.site?.overhead ||
      Math.abs(p.x - c.x) > 5 ||
      Math.abs(p.z - c.z) > 5
    )
      continue
    const lamp = obj.site?.lamp?.profile
    const m = lamp ? materials.lamp : materials[heavy ? 'shield' : obj.site?.signal ? 'signal' : obj.kind]
    const shape = lamp ?? materials[heavy ? 'shield' : obj.site?.signal ? 'signal' : obj.kind]
    let hit = obj.site?.face === 'chevron'
      ? chevronContact(c, p, obj.site.base)
      : boxContact(c, p, shape.w, shape.d, shape.h, obj.site?.base, 0.01)
    if (obj.site?.signal || (lamp && lamp.height > lamp.h)) {
      // The narrower mast continues above the plinth. Even a jumping
      // car can break it, with only one impulse for the assembly.
      const width = lamp?.mast ?? 0.0975
      const mast = boxContact(c, p, width, width, lamp?.height ?? obj.site!.signal!.height, obj.site!.base, 0.01)
      if (mast && (!hit || mast.closing > hit.closing)) hit = mast
    }
    if (!hit || hit.closing <= 0) continue
    // Lane traffic only switches to a dynamic body after a real hit,
    // never just because one of the roadside cells is occupied.
    if (!c.body.isDynamic()) query?.wake?.(c)
    if (!c.body.isDynamic()) continue
    const reducedMass = 1 / (1 / m.mass + 1 / c.spec.kg)
    // Loose pavement items must never pin a slowly reversing vehicle.
    // Posts, loaded crates and the police base still need a shear impulse.
    const loose = obj.site && obj.kind !== 'sign' && obj.kind !== 'crate'
    const fracture = loose || 0.5 * reducedMass * hit.closing ** 2 >= m.fracture
    const key = (heavy ? 'shield:' : 'street:') + i
    // The police base is anchored. Loose roadside props can be nudged
    // without destruction, and the rendered object follows its live pose.
    if (!fracture) {
      if (heavy || anchored || obj.site) resolveContact(c, hit, Infinity, key)
      else if (hit.depth > 0) {
        resolveContact(c, hit, m.mass, key)
        p.x -= hit.nx * hit.depth
        p.z -= hit.nz * hit.depth
        query?.moved(i)
      }
      continue
    }
    // Adjacent sections of a single checkpoint share a base.
    const speed = heavy && broke > 0 ? hit.closing : resolveContact(c, hit, m.mass, key)
    obj.broken = Math.fround(time)
    // Limit the visual velocity to the wire envelope. Angular contact
    // velocity at the bumper can exceed the car's linear speed.
    const release = Math.min(125, speed)
    obj.vx = Math.fround(-hit.nx * release)
    obj.vz = Math.fround(-hit.nz * release)
    obj.dir = Math.sign(obj.vx * Math.sin(p.yaw) + obj.vz * Math.cos(p.yaw)) || 1
    broke++
  }
  return broke
}

// Sparse broad phase shared by the driver, AI racers, police and local
// ambient traffic. The object index remains the persistent hit/snapshot ID.
const cell = (i: number, j: number) => i * 65536 + j
const cellFor = (p: Pose) => cell(Math.floor(p.x / 32), Math.floor(p.z / 32))
export class StreetPropIndex implements PropQuery {
  readonly indices: number[] = []
  private readonly buckets = new Map<number, number[]>()
  private readonly keys: number[] = []
  private first?: Breakable
  private last?: Breakable

  constructor(
    private readonly items: Breakable[],
    readonly wake?: (c: Car) => void,
    private readonly anchored = false,
  ) {}

  private insert(i: number, key: number) {
    this.keys[i] = key
    const bucket = this.buckets.get(key)
    if (bucket) bucket.push(i)
    else this.buckets.set(key, [i])
  }

  moved(i: number) {
    const next = cellFor(this.items[i].point),
      old = this.keys[i]
    if (old === next) return
    const bucket = this.buckets.get(old)!
    bucket.splice(bucket.indexOf(i), 1)
    if (!bucket.length) this.buckets.delete(old)
    this.insert(i, next)
  }

  // The renderer reads the same buckets with a larger radius. Its list
  // is separate from the transient candidate list used by the simulation.
  collect(x0: number, z0: number, radius: number, out: number[]) {
    if (
      this.keys.length !== this.items.length ||
      this.first !== this.items[0] ||
      this.last !== this.items.at(-1)
    ) {
      this.buckets.clear()
      this.keys.length = 0
      this.first = this.items[0]
      this.last = this.items.at(-1)
      for (let i = 0; i < this.items.length; i++) this.insert(i, cellFor(this.items[i].point))
    }
    out.length = 0
    const endX = Math.floor((x0 + radius) / 32),
      endZ = Math.floor((z0 + radius) / 32)
    for (let x = Math.floor((x0 - radius) / 32); x <= endX; x++)
      for (let z = Math.floor((z0 - radius) / 32); z <= endZ; z++) {
        const ids = this.buckets.get(cell(x, z))
        if (ids) for (const id of ids) out.push(id)
      }
  }
  hit(c: Car, now: number) {
    this.collect(c.x, c.z, 5, this.indices)
    return this.indices.length ? hitProps(c, this.items, now, false, this.anchored, this) : 0
  }
}
