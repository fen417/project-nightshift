// One self-contained frame, no dependency on its predecessor. Use ONLY with the
// authoritative, frozen start roster. No string dictionaries survive a race.
// Physics floats stay binary64 (including RTT echo). Visual attitude uses
// binary32, quantized at the authority; integer packing refuses overflow.
import { maxStreetSlots, debrisSeconds, maxRaceEntrants, maxCivilianCars, racePoliceSlots, modeFields, blankMode, validAttitude, validDamage, validDebris, type CivilianState, type Snapshot, type State, type DebrisState } from './network'

import { validCordon, type CordonState } from './police/raceCordon'
import { duelFields, validDuel, type DuelFrame } from './duel'

const duelMagic=0x4e42, duelBytes=duelFields.length*8
const fields = [
  'x',
  'y',
  'z',
  'yaw',
  'speed',
  'vx',
  'vz',
  'vy',
  'yawRate',
  'rpm',
  'time',
  'progress',
  'sent',
  'nitroCharge',
  'nitroLevel',
  'nitroDelay',
  'impact',
] as const
const cordonBytes = 9 // road u16, station f32, heading/side flags, broken panel bits u16
const header = 28,
  baseStride = fields.length * 8 + 8 + 18, modeStride = modeFields.length * 8
// Civilian slots don't carry race gates, RTT echo, nitro or prize. 58 bytes
// per car, self-contained on every fresh packet, no separate reliable queue.
const civilFields = ['x','y','z','yaw','speed','vx','vz'] as const
const civilStride = civilFields.length * 8 + 2
const magic = 0x4e40, modeMagic=0x4e41, debrisStride=14
const uint = (n: number | undefined, max: number) => Number.isInteger(n) && n! >= 0 && n! <= max
export function packFrame(f: Snapshot, ids: readonly string[]): ArrayBuffer | undefined {
  const traffic = f.traffic ?? [], police = f.police ?? []
  const debris = f.debris ?? []
  const cordon = f.cordon
  if (cordon !== undefined && (!validCordon(cordon) || !police[2]?.enabled || !police[3]?.enabled)) return
  if (!Array.isArray(debris) || debris.length > maxStreetSlots || !debris.every(validDebris)) return
  if (!Array.isArray(traffic) || traffic.length > maxCivilianCars ||
      !Array.isArray(police) || (police.length !== 0 && police.length !== racePoliceSlots)) return
  if (
    f.loading ||
    !uint(f.seq, 0xffffffff) || !uint(f.race ?? 0, 0xffffffff) ||
    ids.length < 1 ||
    ids.length > maxRaceEntrants ||
    f.states.length !== ids.length ||
    !Number.isFinite(f.clock) ||
    !Number.isFinite(f.countdown)
  )
    return
  const special=f.states.some(d=>!!d.mode)
  const duel=f.duel
  if(special && (!f.states.every(d=>!!d.mode)||duel))return
  if(duel && (ids.length!==2||!validDuel(duel)))return
  const stride=baseStride+(special?modeStride:0)
  const endCars = header + ids.length * stride + (traffic.length + police.length) * civilStride
  const tail = endCars + (cordon ? cordonBytes : 0)
  // A self-contained packet survives loss and late spectating. Once an
  // object has settled, send just its slot. No per-frame cost for intact
  // objects. No extra bytes in an uneventful race.
  const expired = f.clock - debrisSeconds
  let size = tail
  for (const d of debris) size += d.broken <= expired ? 2 : debrisStride
  const view = new DataView(new ArrayBuffer(size + (duel?duelBytes:0)))
  view.setUint16(0, duel?duelMagic:special?modeMagic:magic)
  view.setUint8(2, ids.length)
  view.setUint8(3, traffic.length | police.length << 3 | (debris.length ? 64 : 0) | (cordon ? 128 : 0))
  view.setUint32(4, f.seq!, true)
  view.setFloat64(8, f.clock, true)
  view.setFloat64(16, f.countdown, true)
  view.setUint32(24, f.race ?? 0, true)
  for (let i = 0; i < ids.length; i++) {
    const d = f.states[i]
    if (
      d.id !== ids[i] ||
      !uint(d.gear + 1, 255) ||
      !uint(d.gate, 65535) ||
      !uint(d.pos, 255) ||
      !uint(d.tow, 0xffffffff) ||
      ![-1, 0, 1].includes(d.turnLamp!)
    )
      return
    let p = header + i * stride
    for (const key of fields) {
      const n = d[key]
      if (!Number.isFinite(n)) return
      view.setFloat64(p, n!, true)
      p += 8
    }
    if (!validAttitude(d.pitch, d.roll) || !validDamage(d)) return
    view.setFloat32(p, d.pitch, true)
    view.setFloat32(p + 4, d.roll, true)
    p += 8
    view.setUint32(p, d.tow!, true)
    view.setUint16(p + 4, d.gate, true)
    view.setUint8(p + 6, d.gear + 1)
    view.setUint8(p + 7, d.pos)
    view.setUint8(p + 8, (d.done ? 1 : 0) | (d.failed ? 2 : 0) | (d.brake ? 4 : 0) | ((d.turnLamp! + 1) << 3))
    view.setUint8(p + 9, Math.round(d.hitPeak! * 255))
    view.setUint32(p + 10, d.hitSerial!, true)
    for (let j = 0; j < 4; j++) view.setUint8(p + 14 + j, Math.round(d.wear![j] * 255))
    if(special)for(const [j,k] of modeFields.entries()){
      const n=d.mode![k]
      if(!Number.isFinite(n))return
      view.setFloat64(p+18+j*8,n,true)
    }
  }
  for (const [i,c] of [...traffic, ...police].entries()) {
    if (!c || !uint(c.model,255) || typeof c.brake !== 'boolean' || typeof c.enabled !== 'boolean') return
    let p = header + ids.length * stride + i * civilStride
    for (const key of civilFields) {
      if (!Number.isFinite(c[key])) return
      view.setFloat64(p,c[key],true)
      p += 8
    }
    view.setUint8(p,c.model)
    view.setUint8(p+1,(c.brake?1:0)|(c.enabled?2:0))
  }
  if (cordon) {
    view.setUint16(endCars, cordon.ri, true)
    view.setFloat32(endCars+2, cordon.s, true)
    view.setUint8(endCars+6, (cordon.dir>0 ? 1 : 0) | (cordon.side>0 ? 2 : 0))
    view.setUint16(endCars+7, cordon.broken, true)
  }
  let pos = tail
  for (const d of debris) {
    const p = pos
    if (d.broken <= expired) {
      view.setUint16(p, d.id | 0x8000, true)
      pos += 2
      continue
    }
    pos += debrisStride
    view.setUint16(p, d.id, true)
    view.setFloat32(p + 2, d.broken, true)
    view.setFloat32(p + 6, d.vx, true)
    view.setFloat32(p + 10, d.vz, true)
  }
  if (duel) for (const [i, k] of duelFields.entries()) view.setFloat64(size + i * 8, duel[k], true)
  return view.buffer as ArrayBuffer
}
export function unpackFrame(data: unknown, ids: readonly string[]): Snapshot | undefined {
  if (
    !(data instanceof ArrayBuffer) ||
    ids.length < 1 ||
    ids.length > maxRaceEntrants ||
    data.byteLength < header + ids.length * baseStride
  )
    return
  const v = new DataView(data)
  const tag=v.getUint16(0),special=tag===modeMagic,isDuel=tag===duelMagic
  const stride=baseStride+(special?modeStride:0)
  const count = v.getUint8(3) & 7, policeCount = (v.getUint8(3) >> 3) & 7, hasDebris = !!(v.getUint8(3) & 64), hasCordon = !!(v.getUint8(3) & 128)
  const endCars = header + ids.length * stride + (count + policeCount) * civilStride
  const tail = endCars + (hasCordon ? cordonBytes : 0)
  const end = data.byteLength - (isDuel?duelBytes:0)
  if ((tag !== magic && !special && !isDuel) || (isDuel&&ids.length!==2) || v.getUint8(2) !== ids.length ||
      count > maxCivilianCars || (policeCount !== 0 && policeCount !== racePoliceSlots) ||
      (hasCordon && !policeCount) || (hasDebris ? end <= tail || end-tail > maxStreetSlots * debrisStride : end !== tail)) return
  const states: State[] = []
  for (let i = 0; i < ids.length; i++) {
    let p = header + i * stride
    const d = { id: ids[i] } as State
    for (const k of fields) {
      d[k] = v.getFloat64(p, true)
      p += 8
    }
    d.pitch = v.getFloat32(p, true)
    d.roll = v.getFloat32(p + 4, true)
    p += 8
    if (!validAttitude(d.pitch, d.roll)) return
    const bits = v.getUint8(p + 8)
    if (bits >= 24) return
    d.hitPeak = v.getUint8(p + 9) / 255
    d.hitSerial = v.getUint32(p + 10, true)
    d.wear = [0, 1, 2, 3].map(j => v.getUint8(p + 14 + j) / 255)
    d.tow = v.getUint32(p, true)
    d.gate = v.getUint16(p + 4, true)
    d.gear = v.getUint8(p + 6) - 1
    d.pos = v.getUint8(p + 7)
    d.done = !!(bits & 1)
    d.failed = !!(bits & 2)
    d.brake = !!(bits & 4)
    d.turnLamp = ((bits >> 3) - 1) as -1 | 0 | 1
    if(special){d.mode=blankMode();for(const [j,k] of modeFields.entries())d.mode[k]=v.getFloat64(p+18+j*8,true)}
    states.push(d)
  }
  const traffic: CivilianState[] = [], police: CivilianState[] = []
  for(let i=0;i<count+policeCount;i++) {
    let p = header + ids.length * stride + i*civilStride
    const c = {} as CivilianState
    for(const key of civilFields) {
      c[key] = v.getFloat64(p,true)
      p += 8
    }
    c.model=v.getUint8(p)
    const bits=v.getUint8(p+1)
    if(bits>3) return
    c.brake=!!(bits&1)
    c.enabled=!!(bits&2)
    ;(i < count ? traffic : police).push(c)
  }
  let cordon: CordonState | undefined
  if (hasCordon) {
    const flags = v.getUint8(endCars+6)
    cordon = {ri: v.getUint16(endCars,true), s: v.getFloat32(endCars+2,true),
      dir: flags&1 ? 1 : -1, side: flags&2 ? 1 : -1, broken: v.getUint16(endCars+7,true)}
    if (flags>3 || !validCordon(cordon) || !police[2]?.enabled || !police[3]?.enabled) return
  }
  const debris: DebrisState[] = []
  const clock = v.getFloat64(8, true)
  for (let p = tail; p < end;) {
    if (p + 2 > end || debris.length >= maxStreetSlots) return
    const key = v.getUint16(p, true)
    if (key & 0x8000) {
      const id = key & 0x7fff
      if (id >= maxStreetSlots || clock < debrisSeconds) return
      debris.push({ id, broken: 0, vx: 0, vz: 0 })
      p += 2
    } else {
      if (p + debrisStride > end) return
      const d = {
        id: key,
        broken: v.getFloat32(p + 2, true),
        vx: v.getFloat32(p + 6, true),
        vz: v.getFloat32(p + 10, true),
      }
      if (!validDebris(d)) return
      debris.push(d)
      p += debrisStride
    }
  }
  let duel: DuelFrame | undefined
  if (isDuel) {
    duel = Object.fromEntries(duelFields.map((k, i) => [k, v.getFloat64(end + i * 8, true)])) as DuelFrame
    if (!validDuel(duel)) return
  }
  return {
    ...(duel?{duel}:{}),
    ...(cordon?{cordon}:{}),
    ...(debris.length ? {debris}:{}),
    ...(traffic.length ? {traffic}:{}),
    ...(police.length ? {police}:{}),
    seq: v.getUint32(4, true),
    ...(v.getUint32(24,true) ? {race:v.getUint32(24,true)} : {}),
    clock: v.getFloat64(8, true),
    countdown: v.getFloat64(16, true),
    loading: false,
    states,
  }
}
