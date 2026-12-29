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

// A monotone sweep has no hidden tap. Its current value can be used on
// the next host tick, even when a joystick supplied four different values
// during one slow frame. Reversals and switch edges retain their history.
function directSweep(samples: number[], first: number, held: number) {
  const target = samples[samples.length - 1]
  for (let i = first; i < samples.length; i++) {
    const sample = samples[i]
    if ((sample ^ held) >>> 30) return false
    for (let shift = 0; shift < 30; shift += 10) {
      const a = (held >>> shift) & 1023
      const b = (sample >>> shift) & 1023
      const c = (target >>> shift) & 1023
      if (b < Math.min(a, c) || b > Math.max(a, c)) return false
    }
    held = sample
  }
  return true
}

// The direct host already extended the last input while waiting for this
// packet. Do not replay that hold before applying a fresh steering change.
// Keep short taps (including press + release in one packet), but after a
// blackout prefer the latest controls over driving through a long backlog.
export function mergeDirectSamples(queue: number[], data: Command, old?: Command) {
  const samples = data.samples
  if (!samples || !data.sampleTick) {
    queue.length = 0
    return
  }
  const unseen = data.sampleTick - (old?.sampleTick ?? 0)
  let i = Math.max(0, samples.length - unseen)
  const held = queue.at(-1) ?? (old && packAxes(old))
  while (i < samples.length && samples[i] === held) i++
  if (!queue.length && held !== undefined && directSweep(samples, i, held)) return
  // Preserve the duration of taps inside the packet. Only the final hold
  // can be extended by the host without needing extra queued ticks.
  let end = samples.length - 1
  while (end > i && samples[end - 1] === samples[end]) end--
  for (; i <= end; i++) queue.push(samples[i])
  if (queue.length > 4) queue.splice(0, queue.length - 4)
}

// Observe every local physics sample, even when analog packets are coalesced.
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
