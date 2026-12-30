import type { CordonState } from './police/raceCordon'
import type { Build } from './catalog'
import type { TurnSide } from './vehicle/turnSignal'
import type { Input } from './physics'
import type { Pose } from './roads'
import { events } from './race'
import type { DuelFrame } from './duel'
// Version 3 archives only the personal bests on the redesigned courses.
export const courseVersion = 3
// Protocol 17 adds expanded appearance IDs and movable body-layer coordinates.
// Protocol 18 tags each attempt in a persistent room to reject prior-race traffic.
// Protocol 19 carries cumulative zone damage and a durable contact sequence.
// Protocol 20 adds two-leg network duels and rejects controls from the old leg.
// Protocol 21 freezes the extended online race geometry and the host lap selection.
// Protocol 24 requires matching drivable sidewalks and city collision contours.
// Protocol 25 adds host-enforced factory builds and updated contact prediction.
// Protocol 26 shares full-width road edges and destructible street signs.
// Protocol 27 changes route geometry and the moving drag traffic timeline.
// Protocol 28 carries editable, bounded body and window graphics in each build.
// Protocol 29 adds Volf Kaddy Maxi at catalogue index 10.
// Protocol 30 aligns slipstream forces and route progress on the host and predicting clients.
// Protocol 31 changes the collision boundary and breakaway post IDs at the northern junctions.
// Protocol 32 adds the northern courses, rounded race barriers and new street object IDs.
// Protocol 33 aligns breakaway streetlight IDs and the revised barriers.
// Protocol 34 aligns service braking, slipstream, finish gates, drift deadlines and police cordons.
// Protocol 35 aligns drift-only handling on the authority and predicting clients.
// Protocol 36 aligns high-speed steering and wall-contact energy losses.
export const networkVersion = 36
export const rematchSeconds = 20
export const compatiblePhysics = (version: unknown) => version === networkVersion
export const maxRaceEntrants = 6
export const maxCivilianCars = 4
// Each race uses the same four non-entrant slots: two interceptors, two cordon cruisers.
export const racePoliceTiers = [3, 4, 0, 1] as const
export const racePoliceSlots = racePoliceTiers.length
export const loadTimeoutSeconds = 75
export const botId = (slot: number) => 'ai-seat-' + slot
export const isBotId = (id: string) => id.startsWith('ai-seat-')
const legacyVenues = [0, 4, 9, 12, 17, 20, 21, 23, 26, 31, 32, 35]
export const venues = [...legacyVenues, ...events.flatMap((e,i)=>!e.crown && !legacyVenues.includes(i) ? [i] : [])]
export const raceCapacity = (event: number) =>
  events[event]?.kind === 'drag' ? 4 : events[event]?.kind === 'duel' ? 2 : maxRaceEntrants
// Uniform numeric extension on special-mode frames only. Ordinary race frames
// keep their compact existing stride; scores and drag controller state travel
// on every self-contained special-mode snapshot (including reconnect).
export const modeFields = [
  'score','limit','split','trap','chain','driftDistance','remaining',
  'lane','heat','closure','feedback','message','failure','launch','perfect','shifts',
  'penalty','lastShift','lastTurn','staged',
] as const
export type ModeState = Record<(typeof modeFields)[number], number>
export const blankMode = (): ModeState => Object.fromEntries(modeFields.map(k=>[k,0])) as ModeState
export interface Driver {
  id: string
  model: number
  name?: string
  plate?: string
  build?: Build
  ready: boolean
  bot?: boolean
  editing?: true // Seat is in the room workshop; blocks automatic start.
}
export interface CarChoice { model: number; build?: Build; plate?: string }
export interface Lobby {
  owner: string
  courseVersion: number
  event: number
  laps?: number // Optional circuit override; undefined uses the versioned default.
  // Incremented only when the confirmed roster/car/course changes.
  revision?: number
  race?: number // Monotone race attempt in this room.
  racers: Driver[]
  stockOnly?: true
  dry?: true // Owner-selected dry weather; all peers use the same road grip.
  police?: true // Owner-enabled race incident, frozen at start. Default off.
  commonCar?: true // Owner-selected model; each human keeps their own tune. Default off.
}
// Ready commands are absolute, not toggles. A delayed packet cannot approve
// a newer race configuration than the one the pilot actually saw.
export interface ReadyIntent {
  revision: number
  ready: boolean
}
export function readyIntent(lobby: Lobby, self: string): ReadyIntent | undefined {
  const d = lobby.racers.find((r) => r?.id === self && !r.bot)
  if (!d || d.editing || !Number.isSafeInteger(lobby.revision)) return undefined
  return {revision: lobby.revision!, ready: !d.ready}
}
export interface Command extends Input {
  race?: number
  leg?: number
  seq: number
  sent: number
  turnEpoch?: number
  reset?: boolean
  // Fixed-tick analogue history. No resets or shifts can be encoded here.
  sampleTick?: number
  samples?: number[]
}
// Attitude includes road grade (up to 28.3%) plus suspension travel.
export const validAttitude = (pitch: number, roll: number) =>
  Number.isFinite(pitch) && Math.abs(pitch) <= 0.481 && Number.isFinite(roll) && Math.abs(roll) <= 0.441
export interface State extends Pose {
  id: string
  pitch: number
  roll: number
  turnLamp?: TurnSide // Optional cosmetic extension; older 0.21 rooms remain usable.
  nitroCharge: number
  nitroLevel: number
  nitroDelay: number
  // Optional replica hints; absence does not break snapshot decoding.
  vy?: number
  yawRate?: number
  tow?: number
  impact?: number
  wear?: number[]
  hitSerial?: number
  hitPeak?: number
  speed: number
  vx: number
  vz: number
  y: number
  gear: number
  rpm: number
  gate: number
  pos: number
  progress: number
  done: boolean
  failed: boolean
  brake: boolean
  time: number
  sent: number
  mode?: ModeState
}
// Fixed-slot non-entrant traffic. Model is redundantly checked against the
// deterministic grid roster; only the host advances these kinematic bodies.
export interface CivilianState extends Pose {
  model: number
  y: number
  speed: number
  vx: number
  vz: number
  brake: boolean
  enabled: boolean
}
export const maxStreetSlots = 16384
export const debrisSeconds = 4.4
export interface DebrisState {
  id: number
  broken: number
  vx: number
  vz: number
}
export function validDebris(d: DebrisState) {
  return (
    !!d &&
    Number.isInteger(d.id) &&
    d.id >= 0 &&
    d.id < maxStreetSlots &&
    Number.isFinite(d.broken) &&
    d.broken >= 0 &&
    d.broken < 1e6 &&
    [d.vx, d.vz].every((n) => Number.isFinite(n) && Math.abs(n) <= 125)
  )
}
export const unitValue = (n: number) => Number.isFinite(n) && n >= 0 && n <= 1
export function validDamage(d: State) {
  return Array.isArray(d.wear) && d.wear.length === 4 && d.wear.every(unitValue) &&
    Number.isInteger(d.hitSerial) && d.hitSerial! >= 0 && d.hitSerial! <= 0xffffffff && unitValue(d.hitPeak!)
}
export interface Snapshot {
  race?: number
  seq?: number // Host frame counter; gaps can be coalescing, reordering, or loss.
  clock: number
  countdown: number
  duel?: DuelFrame
  states: State[]
  traffic?: CivilianState[]
  police?: CivilianState[] // Fixed cruiser slots, never race entrants.
  cordon?: CordonState // Stationary race barricades and their authoritative break mask.
  debris?: DebrisState[]
  loading?: boolean
  loaded?: number
  required?: number
}
export interface Result {
  id: string
  pos: number
  time: number
  prize: number
  failed: boolean
  score?: number
  duelReason?: number
  draw?: true
}
export const colors = ['#dceaff', '#ff6433', '#377dff', '#b677ff', '#55cc90', '#ffc65a']
