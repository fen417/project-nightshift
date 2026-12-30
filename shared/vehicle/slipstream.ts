import { models } from '../catalog'
import { crossedWall } from '../cityBoundary'
import type { Car, Input } from '../physics'
import { angle, clamp, ground } from '../roads'
import { hullSize } from './coachworkEnvelope'

const sizes = models.map((m) => hullSize(m.shape))
const wakeReach = 42 // bumper-to-bumper metres; full strength in the first 9 m
const wakeBounds = wakeReach + Math.max(...sizes.map(s => s.front)) + Math.max(...sizes.map(s => s.rear)) + 2

// Measured bumper to bumper. A brief brush past a car or a parallel lane
// should never give a boost. Select one wake, even in a six-car train.
export function stepSlipstream(c: Car, field: readonly Car[] | undefined, input: Input, dt: number) {
  let best = 0,
    aim = 0
  if (
    field &&
    c.speed > 12 &&
    c.gear > 0 &&
    !c.flats &&
    !input.hand &&
    input.brake < 0.05 &&
    input.gas > 0.15 &&
    Math.abs(c.lateral) < 2.8 &&
    c.collision < 0.5
  ) {
    const sin = Math.sin(c.yaw),
      cos = Math.cos(c.yaw)
    for (const lead of field) {
      if (
        lead === c ||
        lead.speed <= 12 ||
        Math.abs(lead.lateral) >= 3 ||
        Math.abs(lead.x - c.x) > wakeBounds ||
        Math.abs(lead.z - c.z) > wakeBounds ||
        !lead.body.isEnabled()
      )
        continue
      const dx = lead.x - c.x,
        dz = lead.z - c.z
      const forward = dx * sin + dz * cos
      const gap = forward - sizes[c.build.id].front - sizes[lead.build.id].rear
      if (gap < 0.25 || gap >= wakeReach) continue
      const yaw = angle(lead.yaw - c.yaw)
      if (Math.abs(yaw) >= 0.26) continue
      // On a bend the chord between the cars bisects their headings.
      const lateral = dx * cos - dz * sin - 0.5 * forward * yaw
      const closing = c.speed - lead.speed
      if (Math.abs(lateral) >= 1.65 || closing > gap * 0.8 || Math.abs(closing) > 10) continue
      const strength =
        clamp((Math.min(c.speed, lead.speed) - 12) / 10) *
        clamp((wakeReach - gap) / (wakeReach - 9)) *
        clamp((gap - 0.25) / 1.5) *
        clamp((1.65 - Math.abs(lateral)) / 1.15) *
        clamp((0.26 - Math.abs(yaw)) / 0.16) *
        clamp(2 - (2.5 * closing) / gap)
      if (
        strength <= best ||
        Math.abs(c.y - ground(c.x, c.z)) > 0.6 ||
        Math.abs(lead.y - ground(lead.x, lead.z)) > 0.6 ||
        crossedWall(c, lead)
      )
        continue
      best = strength
      aim = yaw * 0.18 + lateral * 0.014
    }
  }
  // Build over a short hold. Release the force immediately on braking or
  // pulling out. Only the HUD fades after the effect has ended.
  c.slipstream = Math.min(best, c.slipstream + dt / 0.45)
  const trim = clamp(aim, -0.022, 0.022) * c.slipstream
  return input.steer * trim < 0 ? 0 : trim * clamp(1 - Math.abs(input.steer) * 2.5)
}
