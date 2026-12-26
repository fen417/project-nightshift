import type { Car } from '../shared/physics'

// Independent cursors for the render and sound clocks. Authoritative packets
// can carry a peak and serial without the local contact point.
export class ImpactCursor {
  private serial = 0
  private peak = 0
  reset(car?: Car) {
    this.serial = car?.hitSerial ?? 0
    this.peak = car?.impact ?? 0
  }
  read(c: Car) {
    const fresh = c.hitSerial > this.serial
    const legacy = c.hitSerial === 0 && c.impact > this.peak + 0.075
    this.reset(c)
    if ((!fresh && !legacy) || !(c.impact > 0)) return
    const hit = fresh && c.lastHit?.serial === c.hitSerial ? c.lastHit : undefined
    const zone = hit?.zone ?? 0
    return {
      strength: fresh ? c.hitPeak : c.impact,
      kind: hit?.kind ?? 'bumper',
      side: zone === 2 ? -1 : zone === 3 ? 1 : 0,
      longitudinal: zone === 0 ? 1 : zone === 1 ? -1 : 0,
      vertical: Math.sign(hit?.ny ?? 0),
    }
  }
}
