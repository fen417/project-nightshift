import { validTurnSide } from '../../shared/vehicle/turnSignal'
import { nitroRules } from '../../shared/vehicle/nitro'
import { models, plateText } from '../../shared/catalog'
import { networkVersion, venues, type Lobby, type Result, type Snapshot } from '../../shared/network'

const validId = (id: string) => typeof id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(id)
const ok = (num: number) => Number.isFinite(num) && Math.abs(num) < 1e6
const seat = (n: number) => Number.isInteger(n) && n >= 1 && n <= 4
const unique = (rows: { id: string }[]) => new Set(rows.map((d) => d.id)).size === rows.length
export const validLobby = (l: Lobby, self: string) =>
  !!l &&
  l.courseVersion === networkVersion &&
  venues.includes(l.event) &&
  Array.isArray(l.racers) &&
  seat(l.racers.length) &&
  l.racers.every(
    (d) =>
      d &&
      validId(d.id) &&
      (d.plate === undefined || d.plate === plateText(d.plate)) &&
      Number.isInteger(d.model) &&
      !!models[d.model] &&
      typeof d.ready === 'boolean',
  ) &&
  unique(l.racers) &&
  l.racers.some((d) => d.id === self)
export function validFrame(f: Snapshot, order: string[], gates: number) {
  return (
    !!f &&
    ok(f.clock) &&
    ok(f.countdown) &&
    Array.isArray(f.states) &&
    f.states.length === order.length &&
    f.states.every(
      (d) =>
        d &&
        order.includes(d.id) &&
        seat(d.pos) &&
        Number.isInteger(d.gate) &&
        d.gate >= 0 &&
        d.gate <= gates &&
        [d.x, d.y, d.z, d.yaw, d.vx, d.vz, d.speed, d.rpm, d.gear, d.progress, d.time].every(ok) &&
        [d.nitroCharge, d.nitroLevel].every((x) => Number.isFinite(x) && x >= 0 && x <= 1) &&
        (d.turnLamp === undefined || validTurnSide(d.turnLamp)) &&
        Number.isFinite(d.nitroDelay) &&
        d.nitroDelay >= 0 &&
        d.nitroDelay <= nitroRules.recoveryDelay &&
        Number.isFinite(d.sent) &&
        typeof d.brake === 'boolean' &&
        typeof d.failed === 'boolean' &&
        typeof d.done === 'boolean',
    ) &&
    unique(f.states)
  )
}
export const validPodium = (rows: Result[], order: string[]) =>
  Array.isArray(rows) &&
  rows.length === order.length &&
  rows.every(
    (d) =>
      d && order.includes(d.id) && seat(d.pos) && ok(d.time) && ok(d.prize) && typeof d.failed === 'boolean',
  ) &&
  unique(rows)
