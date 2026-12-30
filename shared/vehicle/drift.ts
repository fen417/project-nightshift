import { clamp, mix } from '../roads'
import type { Model } from '../catalog'
import type { Input } from '../physics'

/**
 * The score discipline is an arcade dance around the direction of travel, not
 * ordinary cornering with weaker tyres. No saved mode or invisible route
 * follower: the controls and actual slip alone determine the desired attitude.
 * All authority/prediction ticks can reconstruct it without extra wire state.
 */
export function driftHandling(speed: number, lateral: number, input: Input, drive: Model['drive']) {
  const slip = Math.atan2(lateral, Math.max(0.01, speed))
  const magnitude = Math.abs(slip)
  const band = clamp((speed - 7) / 4) * clamp((46 - speed) / 14)
  const throttle = clamp((input.gas - 0.13) / 0.55) * (1 - clamp(input.brake / 0.48))
  const demand = clamp(input.steer, -1, 1)
  const entry = clamp((Math.abs(demand) - 0.32) / 0.56)
  // Once the tail is out, neutral holds the slide; opposite steer decides how
  // fast to unwind it. A hard counter steer or lifted pedal asks to straighten.
  const existing = clamp((magnitude - 0.095) / 0.085)
  const turn = magnitude > 0.04 ? -Math.sign(slip) : Math.sign(demand)
  const counter = Math.max(0, -turn * demand)
  const commitment = Math.max(0, turn * demand)
  const catchSlide = clamp((counter - 0.25) / 0.65)
  const carry = existing * throttle * (1 - catchSlide)
  const initiation = entry * (input.hand ? 1 : throttle) * (1 - existing * catchSlide)
  const active = band * Math.max(clamp(magnitude / 0.18), initiation)
  const character = drive === 'RWD' ? 1.08 : drive === 'FWD' ? 0.88 : 1
  const wanted = -character * band * (
    turn * (0.34 + 0.16 * commitment - 0.12 * counter) * carry +
    Math.sign(demand) * ((0.31 + 0.14 * Math.abs(demand)) * initiation * (1 - existing) +
      (input.hand ? 0.17 * entry : 0))
  )
  return {
    slip,
    wanted,
    active,
    rearScale: mix(1, 0.67 + 0.24 * catchSlide, active),
    frontScale: 1 + 0.1 * active,
    rackGeometry: 1 + 0.88 * active * (1 - catchSlide),
    rackDemand: demand * (1 - 0.7 * active * catchSlide),
    damping: mix(1, 0.31, active),
  }
}
