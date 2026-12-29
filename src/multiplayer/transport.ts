import type { Build } from '../../shared/catalog'
import type { CarChoice, Command } from '../../shared/network'
import type { Notice } from '../../shared/host'
export interface Receiver {
  receive(id: string, self: string, notice: Notice): void
  disconnected(reason?: string): void
  recovering(): void
}
export interface Transport {
  diagnostics?(): {
    queueBytes?: number
    hostStepMs?: number
    lane?: 'rtc-fresh' | 'rtc-ordered' | 'websocket'
  }
  ready(): void
  nextRace(): void
  changeModel(model: number | CarChoice): void
  setEditing(enabled: boolean): void
  setEvent(event: number): void
  setLaps(laps: number): void
  setBots(count: number): void
  setStockOnly(enabled: boolean): void
  setDry(enabled: boolean): void
  setPolice(enabled: boolean): void
  setCommonCar(enabled: boolean): void
  loaded(): void
  drive(input: Command): void
  close(): void
}
export interface Request {
  code: string
  model: number
  build?: Build
  garage?: Build[]
  plate?: string
  name?: string
  event: number
  server: string
  listed?: boolean
  signal?: AbortSignal
  publish?: (listed: boolean) => void
}
export type Open = (request: Request, receiver: Receiver) => Promise<Transport>
