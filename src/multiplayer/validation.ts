import { validTurnSide } from '../../shared/vehicle/turnSignal'
import { nitroRules } from '../../shared/vehicle/nitro'
import { models, plateText } from '../../shared/catalog'
import {
  isBotId,
  maxRaceEntrants,
  maxCivilianCars,
  networkVersion,
  venues,
  type Lobby,
  type Result,
  type Snapshot,
} from '../../shared/network'

const validId = (id: string) => typeof id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(id)
const ok = (num: number) => Number.isFinite(num) && Math.abs(num) < 1e6
const seat = (n: number) => Number.isInteger(n) && n >= 1 && n <= maxRaceEntrants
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
      (d.bot === undefined || typeof d.bot === 'boolean') &&
      (d.bot ? isBotId(d.id) && d.ready : !isBotId(d.id)) &&
      (d.plate === undefined || d.plate === plateText(d.plate)) &&
      Number.isInteger(d.model) &&
      !!models[d.model] &&
      typeof d.ready === 'boolean',
  ) &&
  unique(l.racers) &&
  l.racers.some((d) => d.id === l.owner && !d.bot) &&
  l.racers.some((d) => d.id === self && !d.bot)
export function validFrame(f: Snapshot, order: string[], gates: number, trafficModels?: readonly number[]) {
  // For Link the expected model roster is supplied and mandatory. The generic
  // public decoder can also validate independently of a loaded game world.
  const traffic = f?.traffic
  const civil = traffic === undefined ? !trafficModels?.length :
    Array.isArray(traffic) && traffic.length <= maxCivilianCars &&
    (!trafficModels || traffic.length === trafficModels.length) &&
    traffic.every((d,i)=>d && Number.isInteger(d.model) && !!models[d.model] &&
      (!trafficModels || d.model === trafficModels[i]) &&
      [d.x,d.y,d.z,d.yaw,d.speed,d.vx,d.vz].every(ok) &&
      d.speed >= 0 && d.speed <= 36 && typeof d.brake === 'boolean' && typeof d.enabled === 'boolean')

  return (
    !!f && civil &&
    (f.seq === undefined || (Number.isSafeInteger(f.seq) && f.seq >= 0)) &&
    ok(f.clock) &&
    ok(f.countdown) &&
    (f.loading === undefined || typeof f.loading === 'boolean') &&
    (!f.loading ||
      (f.clock === 0 &&
        f.countdown > 0 &&
        Number.isInteger(f.required) &&
        f.required! >= 1 &&
        f.required! <= order.length &&
        Number.isInteger(f.loaded) &&
        f.loaded! >= 0 &&
        f.loaded! <= f.required!)) &&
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
        (d.vy === undefined || ok(d.vy)) &&
        (d.yawRate === undefined || ok(d.yawRate)) &&
        (d.tow === undefined || (Number.isSafeInteger(d.tow) && d.tow >= 0)) &&
        (d.impact === undefined || (Number.isFinite(d.impact) && d.impact >= 0 && d.impact <= 1)) &&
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
