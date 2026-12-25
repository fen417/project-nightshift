import { clamp } from '../roads'
/** Fixed-step steering rack, radians of average front wheel angle.
 * The old 1.85 rad/s limit consumed much of a short turn just unwinding the
 * old steering. Give the returning rack more authority without extra tyre force.
 * The added parking/city lock fades out before highway speed. */
export function rackLimit(speed: number, geometry: number) {
  const v = Math.abs(speed)
  const t = clamp((v - 16) / 21),
    urban = 1 - t * t * (3 - 2 * t)
  return geometry * (0.56 / (1 + 0.0029 * v * v) + 0.025) * (1 + 0.16 * urban)
}
export function advanceRack(
  current: number,
  demand: number,
  speed: number,
  geometry: number,
  dt: number,
  assist = 0,
  precision = 1,
) {
  const v = Math.abs(speed),
    limit = rackLimit(v, geometry),
    target = clamp(demand, -1, 1) * limit
  const u = clamp((v - 8) / 36),
    blend = u * u * (3 - 2 * u)
  const baseRate = 3.18 - 1.42 * blend,
    center = 4.45 - 1.66 * blend
  // As high speed narrows wheel lock, a fixed angular rate used to throw the
  // rack to its stop in ~40ms. Short keys should trim a line, not request max lateral force.
  // Blend into highway response from 90 km/h, avoiding a sudden sensitivity cliff at 120.
  // Short keyboard input remains progressive; small analog changes start on the
  // next tick, and release keeps its original centring rate.
  const h = assist > 0 ? clamp((speed - 25) / 17) : 0
  // Set the assisted full-travel time (roughly 165–180 ms) independently
  // of the narrowing motorway lock. A short press still starts from centre.
  const rise = h * h * (3 - 2 * h) * (0.129 - 0.009 * assist) * precision
  const turn = rise ? limit / (limit / baseRate + rise) : baseRate
  if (target * current < 0) {
    // Cross neutral at return speed, then spend only the remaining time turning in.
    const neutral = Math.abs(current) / center
    if (neutral >= dt) return current - Math.sign(current) * center * dt
    return Math.sign(target) * Math.min(Math.abs(target), turn * (dt - neutral))
  }
  const rate = Math.abs(target) < Math.abs(current) ? center : turn
  return current + clamp(target - current, -rate * dt, rate * dt)
}

/** Yaw assistance must not fight a deliberate gripped corner as strongly as it
 * settles an uncommanded swing. Release, sliding, handbrake and motorway damping stay intact. */
export function rackYawDamping(speed: number, steer: number, lateral: number, assist: number, hand: boolean) {
  if (hand) return 0.7
  const v = Math.abs(speed)
  const city = clamp((v - 3) / 8) * clamp((34 - v) / 10)
  const command = clamp((Math.abs(steer) - 0.1) / 0.62)
  const grip = clamp((3 - Math.abs(lateral)) / 2)
  return (1.35 + 2 * assist) * (1 - 0.42 * city * command * grip)
}

// A driver steering into a slide can ask the released rear tyres to catch.
// No target direction, road data, airborne torque, or aid while sustaining it.
export function driftRecovery(speed: number, lateral: number, steer: number, assist: number, hand: boolean) {
  if (!assist || hand || speed < 5 || steer * lateral <= 0) return 0
  const slide = clamp((Math.abs(lateral) / Math.max(10, speed) - 0.105) / 0.14)
  const counter = clamp((Math.abs(steer) - 0.18) / 0.42)
  return Math.sqrt(assist) * counter * slide * slide * (3 - 2 * slide)
}

/** Arcade pavement cornering envelope. Only a deliberate input with rolling tyres can ask
 * for extra lateral force. A released stick, reverse, handbrake, established drift, highway
 * corrections and Simulation use the original envelope. No idea where any road or apex is. */
export function streetCorner(
  velocity: number,
  demand: number,
  lateral: number,
  assist: number,
  hand: boolean,
) {
  if (!assist || hand || velocity <= 5 || velocity >= 36) return 0
  const band = clamp((velocity - 5) / 8) * clamp((36 - velocity) / 10)
  const turn = clamp((Math.abs(demand) - 0.23) / 0.49)
  const rolling = clamp((0.22 - Math.abs(lateral) / Math.max(8, velocity)) / 0.13)
  return band * (turn * turn * (3 - 2 * turn)) * rolling * Math.sqrt(assist)
}

/** Progressive high-speed, gripped cornering reserve. Fraction of the actual rack, not a
 * path target: a held key can commit to a sweeper; a small correction stays quiet. */
export function sweepingCorner(
  v: number,
  rack: number,
  limit: number,
  lateral: number,
  assist: number,
  hand: boolean,
) {
  if (!assist || hand || v <= 22) return 0
  const f = clamp((v - 22) / 13),
    a = clamp((Math.abs(rack) / Math.max(0.01, limit) - 0.105) / 0.68)
  // Do not switch off the reserve abruptly at the first small lateral load.
  // It still fades completely before a committed drift (23.5% side speed).
  const rolling = clamp((0.235 - Math.abs(lateral) / v) / 0.125)
  return f * f * (3 - 2 * f) * (a * (2 - a)) * rolling * Math.sqrt(assist)
}
