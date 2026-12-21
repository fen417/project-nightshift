import type { Command } from '../../shared/network'
import type { Notice } from '../../shared/host'
export interface Receiver {
  receive(id: string, self: string, notice: Notice): void
  disconnected(reason?: string): void
  recovering(): void
}
export interface Transport {
  ready(): void
  drive(input: Command): void
  close(): void
}
export interface Request {
  code: string
  model: number
  event: number
  server: string
}
export type Open = (request: Request, receiver: Receiver) => Promise<Transport>
