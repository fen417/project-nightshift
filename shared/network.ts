import type { TurnSide } from './vehicle/turnSignal'
import type { Input } from './physics'
import type { Pose } from './roads'
// Course geometry/record IDs are unchanged for existing profiles.
// The reservoir and boost impulse are authoritative in 0.21; reject older rooms instead
// of predicting with different dynamics. Keep the wire key for old clients.
export const courseVersion = 2
export const networkVersion = 4
export const venues = [0, 4, 9, 12, 17, 20, 21, 23, 26, 31]
export interface Driver {
  id: string
  model: number
  plate?: string
  ready: boolean
}
export interface Lobby {
  courseVersion: number
  event: number
  racers: Driver[]
}
export interface Command extends Input {
  seq: number
  sent: number
  reset?: boolean
}
export interface State extends Pose {
  id: string
  turnLamp?: TurnSide // Optional cosmetic extension; older 0.21 rooms remain usable.
  nitroCharge: number
  nitroLevel: number
  nitroDelay: number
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
export interface Snapshot {
  clock: number
  countdown: number
  states: State[]
}
export interface Result {
  id: string
  pos: number
  time: number
  prize: number
  failed: boolean
}
export const colors = ['#dceaff', '#ff6433', '#377dff', '#b677ff']
