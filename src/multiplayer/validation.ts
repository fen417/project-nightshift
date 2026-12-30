import { validRaceBuild } from '../../shared/buildCodec'
import { validTurnSide } from '../../shared/vehicle/turnSignal'
import { divisions } from '../../shared/police/fleet'
import { validCordon } from '../../shared/police/raceCordon'
import { racePoliceEligible } from '../../shared/police/racePolice'
import { events } from '../../shared/race'
import { validCircuitLaps } from '../../shared/onlineCourses'
import { validDuel, duelReasons } from '../../shared/duel'
import { nitroRules } from '../../shared/vehicle/nitro'
import { models, plateText } from '../../shared/catalog'
import { driverName } from '../../shared/driverName'
import {
  isBotId,
  maxRaceEntrants,
  maxCivilianCars,
  racePoliceSlots,
  racePoliceTiers,
  networkVersion,
  maxStreetSlots,
  venues,
  raceCapacity,
  modeFields,
  validAttitude,
  validDamage,
  validDebris,
  type ModeState,
  type Lobby,
  type Result,
  type Snapshot,
  type CivilianState,
} from '../../shared/network'

const validId = (id: string) => typeof id === 'string' && /^[a-z0-9_-]{1,64}$/i.test(id)
const ok = (num: number) => Number.isFinite(num) && Math.abs(num) < 1e6
const seat = (n: number) => Number.isInteger(n) && n >= 1 && n <= maxRaceEntrants
const unique = (rows: { id: string }[]) => new Set(rows.map((d) => d.id)).size === rows.length
export const validLobby = (l: Lobby, self: string) =>
  !!l &&
  l.courseVersion === networkVersion &&
  (l.race === undefined || (Number.isSafeInteger(l.race) && l.race >= 0 && l.race <= 0xffffffff)) &&
  (l.revision === undefined || (Number.isSafeInteger(l.revision) && l.revision >= 0)) &&
  venues.includes(l.event) &&
  validCircuitLaps(l.event, l.laps) &&
  (l.stockOnly === undefined || l.stockOnly === true) &&
  (l.dry === undefined || l.dry === true) &&
  (l.commonCar === undefined || l.commonCar === true) &&
  (l.police === undefined || (l.police === true && racePoliceEligible(events[l.event], true))) &&
  Array.isArray(l.racers) &&
  seat(l.racers.length) && l.racers.length<=raceCapacity(l.event) &&
  l.racers.every(
    (d) =>
      d &&
      validId(d.id) &&
      (!l.stockOnly || (d.build === undefined && d.plate === undefined && d.editing === undefined)) &&
      (d.bot === undefined || typeof d.bot === 'boolean') &&
      (d.editing === undefined || (d.editing === true && !d.bot)) &&
      (d.bot ? isBotId(d.id) && d.ready : !isBotId(d.id)) &&
      (d.plate === undefined || d.plate === plateText(d.plate)) &&
      (d.name === undefined || (!!driverName(d.name) && d.name === driverName(d.name))) &&
      Number.isInteger(d.model) &&
      !!models[d.model] &&
      (d.build === undefined || (!d.bot && validRaceBuild(d.build, d.model) && (d.plate ?? '') === d.build.plate)) &&
      typeof d.ready === 'boolean',
  ) &&
  unique(l.racers) &&
  l.racers.some((d) => d.id === l.owner && !d.bot) &&
  l.racers.some((d) => d.id === self && !d.bot) &&
  (!l.commonCar || (() => {
    const owner = l.racers.find(d => d.id === l.owner)!
    return l.racers.every(d => d.model === owner.model && (d.build !== undefined || !d.plate))
  })())
const validMode = (m: ModeState) => m && modeFields.every(k=>ok(m[k])) &&
  m.score>=0 && m.limit>=0 && m.split>=0 && m.trap>=0 && m.chain>=0 && m.driftDistance>=0 &&
  m.remaining>=0 && m.remaining<=2.5 && m.heat>=0 && m.heat<=1 &&
  [m.lane,m.closure,m.feedback,m.failure,m.launch,m.perfect,m.shifts,m.lastShift,m.lastTurn,m.staged].every(Number.isInteger) &&
  m.lane>=0 && m.lane<=3 && m.closure>=0 && m.closure<=32 && m.feedback>=0 && m.feedback<=8 &&
  m.failure>=0&&m.failure<=3&&m.launch>=0&&m.launch<=1&&m.staged>=0&&m.staged<=1&&
  m.perfect>=0&&m.shifts>=m.perfect&&m.message>=0&&m.message<=1&&m.penalty>=0&&m.penalty<=1&&
  Math.abs(m.lastShift)<=1&&Math.abs(m.lastTurn)<=1
export function validFrame(f: Snapshot, order: string[], gates: number, trafficModels?: readonly number[], policeModels?: readonly number[], debrisSlots = maxStreetSlots) {
  // For Link the expected model roster is supplied and mandatory. The generic
  // public decoder can also validate independently of a loaded game world.
  const traffic = f?.traffic
  const police = f?.police
  const cruiser = police === undefined ? !policeModels?.length :
    Array.isArray(police) && police.length === racePoliceSlots &&
    (!policeModels || police.length === policeModels.length) &&
    police.every((d: CivilianState, i: number) => d && d.model === divisions[racePoliceTiers[i]].model &&
      (!policeModels || d.model === policeModels[i]) &&
      [d.x,d.y,d.z,d.yaw,d.speed,d.vx,d.vz].every(ok) &&
      Math.abs(d.speed) <= 125 && typeof d.brake === 'boolean' && typeof d.enabled === 'boolean')
  const civil = traffic === undefined ? !trafficModels?.length :
    Array.isArray(traffic) && traffic.length <= maxCivilianCars &&
    (!trafficModels || traffic.length === trafficModels.length) &&
    traffic.every((d,i)=>d && Number.isInteger(d.model) && !!models[d.model] &&
      (!trafficModels || d.model === trafficModels[i]) &&
      [d.x,d.y,d.z,d.yaw,d.speed,d.vx,d.vz].every(ok) &&
      Math.abs(d.speed) <= 125 && typeof d.brake === 'boolean' && typeof d.enabled === 'boolean')

  return (
    !!f && civil && cruiser &&
    (f.cordon === undefined || (!!police?.[2]?.enabled && !!police?.[3]?.enabled && validCordon(f.cordon))) &&
    (f.duel===undefined||(order.length===2&&validDuel(f.duel)&&Array.isArray(f.states)&&f.states.every(d=>d&&!d.mode))) &&
    (f.debris === undefined || (Array.isArray(f.debris) &&
      f.debris.length <= debrisSlots && f.debris.every(d => validDebris(d) && d.id < debrisSlots) &&
      new Set(f.debris.map(d=>d.id)).size === f.debris.length)) &&
    (f.race === undefined || (Number.isSafeInteger(f.race) && f.race >= 0 && f.race <= 0xffffffff)) &&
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
        validAttitude(d.pitch, d.roll) &&
        [d.nitroCharge, d.nitroLevel].every((x) => Number.isFinite(x) && x >= 0 && x <= 1) &&
        (d.turnLamp === undefined || validTurnSide(d.turnLamp)) &&
        Number.isFinite(d.nitroDelay) &&
        d.nitroDelay >= 0 &&
        d.nitroDelay <= nitroRules.recoveryDelay &&
        (d.vy === undefined || ok(d.vy)) &&
        (d.yawRate === undefined || ok(d.yawRate)) &&
        (d.tow === undefined || (Number.isSafeInteger(d.tow) && d.tow >= 0)) &&
        (d.impact === undefined || (Number.isFinite(d.impact) && d.impact >= 0 && d.impact <= 1)) &&
        ((d.wear === undefined && d.hitPeak === undefined && d.hitSerial === undefined) || validDamage(d)) &&
        (d.mode===undefined || validMode(d.mode)) &&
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
      d && order.includes(d.id) && seat(d.pos) && ok(d.time) && ok(d.prize) && (d.score===undefined || (ok(d.score)&&d.score>=0)) && typeof d.failed === 'boolean' && (d.duelReason===undefined||(Number.isInteger(d.duelReason)&&d.duelReason>=0&&d.duelReason<duelReasons.length)) && (d.draw===undefined||d.draw===true),
  ) &&
  unique(rows)
