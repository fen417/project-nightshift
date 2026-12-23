import type { Command } from '../../shared/network'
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
  changeModel(model: number): void
  setEvent(event: number): void
  setBots(count: number): void
  loaded(): void
  drive(input: Command): void
  close(): void
}
export interface Request {
  code: string
  model: number
  plate?: string
  event: number
  server: string
  publish?: (listed: boolean) => void
}
export type Open = (request: Request, receiver: Receiver) => Promise<Transport>
