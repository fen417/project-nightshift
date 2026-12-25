import type { Command } from './network'
import { deliberateTurn } from './vehicle/turnSignal'
import type { Input } from './physics'

// One uint32 carries three 10-bit axes and two held switches. Leave the
// steady-state command lossless; the tail only bridges coalesced input edges.
// Match the maximum 250ms catch-up window in Game.frame.
export const historyTicks = 25
export function packAxes(d: Input) {
  return ((Math.round(d.steer * 511) + 511) |
    (Math.round(d.gas * 1023) << 10) | (Math.round(d.brake * 1023) << 20) |
    (+d.hand << 30) | (+!!d.nitro << 31)) >>> 0
}
export function unpackAxes(n: number): Input {
  return {
    steer: ((n & 1023) - 511) / 511,
    gas: ((n >>> 10) & 1023) / 1023,
    brake: ((n >>> 20) & 1023) / 1023,
    hand: !!(n & (1 << 30)),
    nitro: !!(n >>> 31),
  }
}
export function validSamples(d: Command) {
  if (d.sampleTick === undefined) return d.samples === undefined
  if (!Number.isSafeInteger(d.sampleTick) || d.sampleTick <= 0) return false
  if (d.samples === undefined) return true
  return Array.isArray(d.samples) && d.samples.length >= 1 && d.samples.length <= Math.min(d.sampleTick, historyTicks) &&
    d.samples.every(n => Number.isInteger(n) && n >= 0 && n <= 0xffffffff && (n & 1023) <= 1022) &&
    d.samples.at(-1) === packAxes(d)
}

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
export type Pulse = Pick<Command, 'seq' | 'sent' | 'reset' | 'shift' | 'race' | 'leg'>
export function splitDrive(d: Command, analog: (d: Command) => void, pulse: (p: Pulse) => void) {
  const { reset, shift, ...axes } = d
  // Reliable, idempotent edge. It does not set/rewind analog axes, even if a
  // newer unordered drive already arrived. Current online venues are automatic.
  if (reset || shift)
    pulse({ seq: d.seq, sent: d.sent, ...(d.race !== undefined ? {race:d.race} : {}), ...(d.leg !== undefined ? {leg:d.leg} : {}), ...(reset ? { reset: true } : {}), ...(shift ? { shift } : {}) })
  analog(axes)
}
