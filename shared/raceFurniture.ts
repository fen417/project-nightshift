import type { DebrisState } from './network'
import type { Car } from './physics'
import { StreetPropIndex } from './police/contact'
import { streetItems, type Breakable } from './police/sites'
import type { RouteClosure } from './routeClosures'
import type { Event } from './race'
import { distance, ring, type Pose } from './roads'

// Cache placement only: every race, host and replica owns fresh mutable slots.
const layouts = new WeakMap<readonly RouteClosure[], readonly Breakable[]>()
let furniture: Breakable[] | undefined

function blocked(obj: Breakable, closures: readonly RouteClosure[]) {
  const turn = obj.site?.turn
  for (const g of closures) {
    if (turn && g.node === turn.node && g.ri === turn.exit) return true
    const x = obj.point.x - g.x,
      z = obj.point.z - g.z
    if (Math.abs(x) + Math.abs(z) > (g.arc ? 114 : 64)) continue
    // A bent face leaves the original plane at the mouth of the side road.
    // Test its full footprint, including the tapered ends at the kerb.
    if (g.arc) {
      const line = g.arc.points
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i]
        const dx = b.x - a.x, dz = b.z - a.z
        const u = obj.point.x - a.x, v = obj.point.z - a.z
        const t = Math.min(1, Math.max(0, (u * dx + v * dz) / (dx * dx + dz * dz)))
        if ((u - t * dx) ** 2 + (v - t * dz) ** 2 < 1.4 ** 2) return true
      }
    }
    const side = x * Math.cos(g.yaw) - z * Math.sin(g.yaw)
    if (side > g.left - 1 && side < g.right + 1 && Math.abs(x * Math.sin(g.yaw) + z * Math.cos(g.yaw)) < 1.4)
      return true
  }
  return false
}

// A hot run keeps the same street and all damage when the course opens.
// Preserve each slot ID so the render batches never need rebuilding.
export function closeStreetItems(objects: readonly Breakable[], closures: readonly RouteClosure[]) {
  for (const o of objects) if (o.site) o.closed = blocked(o, closures)
}

export class RaceFurniture {
  now = 0
  private states?: DebrisState[]
  readonly streetIndex: StreetPropIndex
  private constructor(readonly objects: Breakable[]) {
    this.streetIndex = new StreetPropIndex(objects, undefined, true)
  }

  static for(event: Event, gates: readonly number[], closures: readonly RouteClosure[]) {
    const looseLoads =
      !event.crown &&
      !event.fork?.narrow &&
      ['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(event.kind)
    let template = layouts.get(closures)
    if (!template) {
      const out: Breakable[] = [],
        route = event.route ?? ring
      const all = (furniture ??= streetItems())
      // Keep the two legacy loads away from the starting grid, narrow
      // splits and scoring disciplines. New objects are on the verge.
      if (looseLoads)
        for (const obj of all) {
          if (obj.site) continue
          const at = route.nearest(obj.point)
          if (at.d < 6.8 || at.d > 11 || obj.kind === 'barrier') continue
          const progress = route.loop
            ? (at.s - event.start + route.length) % route.length
            : at.s - event.start
          if (progress < 180 || progress > Math.min(event.length, route.length) - 120) continue
          if (gates.some((g) => Math.abs(progress - (route.loop ? g % route.length : g)) < 18)) continue
          if (out.some((o) => distance(o.point, obj.point) < 150)) continue
          out.push(obj)
          if (out.length === 2) break
        }
      // Include the adjoining streets in view, both branches and the
      // run-out. Do not add contacts through a temporary race barrier.
      const tile = (p: Pose) => Math.floor(p.x / 96) * 65536 + Math.floor(p.z / 96)
      const corridor = new Set<number>()
      for (const path of event.fork ? [route, event.fork.bypass] : [route]) {
        const extent = Math.min(event.length, path.length)
        for (let d = -24; d <= extent + 48; d += 32) {
          const k = tile(path.at(event.start + d))
          for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) corridor.add(k + dx * 65536 + dz)
        }
      }
      for (const obj of all) {
        if (!obj.site || !corridor.has(tile(obj.point))) continue
        if (blocked(obj, closures)) {
          // A lamp also has a static street mesh and a pool of light.
          // Retain a hidden slot so both disappear under the race barrier.
          if (obj.site.lamp) out.push({ ...obj, closed: true })
          continue
        }
        out.push(obj)
      }
      template = out
      layouts.set(closures, template)
    }
    if (template.length) return new RaceFurniture(template.map((o) => ({ ...o, point: { ...o.point } })))
  }

  after(now: number, cars: readonly Car[]) {
    this.now = now
    // No bodies are allocated. Slots are anchored until fracture, so a late
    // guest needs only the immutable slot index, timestamp and release vector.
    if (this.states?.length === this.objects.length) return
    let changes = 0
    for (const c of cars)
      if (c.body.isEnabled() && c.body.isDynamic()) changes += this.streetIndex.hit(c, now)
    if (changes)
      this.states = this.objects.flatMap((p, id) =>
        p.broken < 0 ? [] : [{ id, broken: p.broken, vx: p.vx ?? 0, vz: p.vz ?? 0 }],
      )
  }

  // Immutable on the authority: a Tape or next snapshot may retain this
  // array after another slot breaks.
  reset(now: number) {
    this.now = now
    this.states = undefined
    for (const p of this.objects) {
      p.broken = -1
      p.vx = p.vz = undefined
      p.dir = 1
    }
  }
  debris() {
    return this.states
  }

  sync(now: number, states?: readonly DebrisState[], replay = false) {
    const rewinding = replay && now < this.now
    this.now = now
    if (rewinding)
      for (const p of this.objects)
        if (p.broken > now) {
          p.broken = -1
          p.vx = p.vz = undefined
          p.dir = 1
        }
    for (const d of states ?? []) {
      const p = this.objects[d.id]
      if (!p || p.broken >= 0 || (replay && d.broken > now)) continue
      p.broken = d.broken
      p.vx = d.vx
      p.vz = d.vz
      p.dir = Math.sign(d.vx * Math.sin(p.point.yaw) + d.vz * Math.cos(p.point.yaw)) || 1
    }
  }
}
