import type { Command } from './network'
import { deliberateTurn } from './vehicle/turnSignal'
import type { Input } from './physics'

// Observe every local physics sample, even if analog packets go only at 25–30Hz.
// A release+repress cannot become one uninterrupted indicator hold after loss.
export class IntentClock {
  private side = 0
  private shift = 0
  epoch = 0
  observe(d: Input) {
    const side = d.turnIntent ?? deliberateTurn(d.steer),
      shift = d.shift ?? 0
    if (side !== this.side) {
      this.side = side
      ++this.epoch
    }
    const edge = shift !== 0 && shift !== this.shift ? shift : 0
    this.shift = shift
    return edge
  }
}
export type Pulse = Pick<Command, 'seq' | 'sent' | 'reset' | 'shift' | 'race'>
export function splitDrive(d: Command, analog: (d: Command) => void, pulse: (p: Pulse) => void) {
  const { reset, shift, ...axes } = d
  // Reliable, idempotent edge. It does not set/rewind analog axes, even if a
  // newer unordered drive already arrived. Current online venues are automatic.
  if (reset || shift)
    pulse({ seq: d.seq, sent: d.sent, ...(d.race !== undefined ? {race:d.race} : {}), ...(reset ? { reset: true } : {}), ...(shift ? { shift } : {}) })
  analog(axes)
}
