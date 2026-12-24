import type { TurnSide } from './vehicle/turnSignal'
import type { Input } from './physics'
import type { Pose } from './roads'
// Course geometry/record IDs are unchanged for existing profiles.
// Protocol 14 requires the same physical sidewalk and unmarked service-alley collision world.
// Existing centreline routes, course IDs and saved record keys are unchanged.
export const courseVersion = 2
export const networkVersion = 14
export const compatiblePhysics = (version: unknown) => version === networkVersion
export const maxRaceEntrants = 6
export const maxCivilianCars = 4
export const loadTimeoutSeconds = 75
export const botId = (slot: number) => 'ai-seat-' + slot
export const isBotId = (id: string) => id.startsWith('ai-seat-')
export const venues = [0, 4, 9, 12, 17, 20, 21, 23, 26, 31, 32, 35]
export interface Driver {
  id: string
  model: number
  plate?: string
  ready: boolean
  bot?: boolean
}
export interface Lobby {
  owner: string
  courseVersion: number
  event: number
  racers: Driver[]
}
export interface Command extends Input {
  seq: number
  sent: number
  turnEpoch?: number
  reset?: boolean
}
export interface State extends Pose {
  id: string
  turnLamp?: TurnSide // Optional cosmetic extension; older 0.21 rooms remain usable.
  nitroCharge: number
  nitroLevel: number
  nitroDelay: number
  // Optional replica hints; absence does not break snapshot decoding.
  vy?: number
  yawRate?: number
  tow?: number
  impact?: number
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
export interface Snapshot {
  seq?: number // Host frame counter; gaps can be coalescing, reordering, or loss.
  clock: number
  countdown: number
  states: State[]
  traffic?: CivilianState[]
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
}
export const colors = ['#dceaff', '#ff6433', '#377dff', '#b677ff', '#55cc90', '#ffc65a']
