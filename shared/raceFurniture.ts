import type { DebrisState } from './network'
import type { Car } from './physics'
import { hitProps } from './police/contact'
import { streetItems, type Breakable } from './police/sites'
import type { Event } from './race'
import { distance, ring } from './roads'

// Cache placement only: every race, host and replica owns fresh mutable slots.
const layouts = new WeakMap<Event, readonly Breakable[]>()
let furniture: Breakable[] | undefined

export class RaceFurniture {
  now = 0
  private states?: DebrisState[]
  private constructor(readonly objects: Breakable[]) {}

  static for(event: Event, gates: readonly number[]) {
    // Preserve authored drag lanes, narrow splits and score disciplines.
    if (
      event.crown ||
      event.fork?.narrow ||
      !['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(event.kind)
    )
      return
    let template = layouts.get(event)
    if (!template) {
      const out: Breakable[] = [],
        route = event.route ?? ring
      for (const obj of (furniture ??= streetItems())) {
        const at = route.nearest(obj.point)
        if (at.d < 6.8 || at.d > 11 || obj.kind === 'barrier') continue
        const progress = route.loop ? (at.s - event.start + route.length) % route.length : at.s - event.start
        if (progress < 180 || progress > Math.min(event.length, route.length) - 120) continue
        if (gates.some((g) => Math.abs(progress - (route.loop ? g % route.length : g)) < 18)) continue
        if (out.some((o) => distance(o.point, obj.point) < 150)) continue
        out.push(obj)
        if (out.length === 2) break
      }
      template = out
      layouts.set(event, template)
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
      if (c.body.isEnabled() && c.body.isDynamic()) changes += hitProps(c, this.objects, now, false, true)
    if (changes)
      this.states = this.objects.flatMap((p, id) =>
        p.broken < 0 ? [] : [{ id, broken: p.broken, vx: p.vx ?? 0, vz: p.vz ?? 0 }],
      )
  }

  // Immutable on the authority: a Tape or next snapshot may retain this
  // array after another slot breaks.
  reset(now: number) {
    this.now=now;this.states=undefined
    for(const p of this.objects){p.broken=-1;p.vx=p.vz=undefined;p.dir=1}
  }
  debris() {
    return this.states
  }

  sync(now: number, states?: readonly DebrisState[], replay = false) {
    this.now = now
    if (replay)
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
