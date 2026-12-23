// Measurements of this client's accepted application snapshots, not SCTP packet loss.
// No addresses, getStats polling, message traffic or analytics are required.
export interface NetHealth {
  role: 'host' | 'peer' | 'server'
  lane?: 'rtc-fresh' | 'rtc-ordered' | 'websocket'
  rttMs?: number
  intervalMs?: number
  ageMs?: number
  jitterMs?: number
  delayMs?: number
  skipped?: number
  queueBytes?: number
  hostStepMs?: number
}
export class SnapshotMeter {
  private times = new Float64Array(64)
  private head = 0
  private count = 0
  private sequence?: number
  private gaps?: number
  reset() {
    this.head = this.count = 0
    this.sequence = this.gaps = undefined
  }
  accept(at: number, seq?: number) {
    const previous = this.count && this.times[(this.head + this.count - 1) % this.times.length]
    if (!Number.isFinite(at) || (this.count && at < previous)) return
    while (this.count && (this.count === this.times.length || this.times[this.head] < at - 2000)) {
      this.head = (this.head + 1) % this.times.length
      this.count--
    }
    this.times[(this.head + this.count++) % this.times.length] = at
    // Unknown or restarted sequence => no estimate, never substitute clock/dt.
    if (seq === undefined || !Number.isSafeInteger(seq) || seq < 0) {
      this.sequence = this.gaps = undefined
    } else {
      if (this.sequence !== undefined) {
        if (seq > this.sequence) this.gaps = (this.gaps ?? 0) + seq - this.sequence - 1
        else if (seq < this.sequence) this.gaps = undefined
      }
      this.sequence = seq
    }
  }
  read(now: number) {
    if (!this.count) return {}
    const last = this.times[(this.head + this.count - 1) % this.times.length]
    const ageMs = Math.max(0, now - last)
    return {
      ageMs,
      intervalMs:
        this.count >= 2 && ageMs < 2000 ? (last - this.times[this.head]) / (this.count - 1) : undefined,
      skipped: this.gaps,
    }
  }
}
// Time between local game frames (CPU/GPU/scheduler together, not GPU timer queries).
// Allocate only with the existing stats toggle. Sort at HUD cadence, never per frame.
export class FrameTimes {
  private at = new Float64Array(240)
  private ms = new Float64Array(240)
  private write = 0
  private count = 0
  private last?: number
  frame(now: number) {
    if (!Number.isFinite(now)) return
    if (this.last !== undefined && now > this.last) {
      this.at[this.write] = now
      this.ms[this.write] = now - this.last
      this.write = (this.write + 1) % this.at.length
      this.count = Math.min(this.count + 1, this.at.length)
    }
    this.last = now
  }
  get lastMs() {
    return this.count ? this.ms[(this.write + this.ms.length - 1) % this.ms.length] : undefined
  }
  p95(now: number) {
    const values: number[] = []
    for (let i = 0; i < this.count; i++) if (this.at[i] >= now - 2000) values.push(this.ms[i])
    if (values.length < 4) return undefined
    values.sort((a, b) => a - b)
    return values[Math.ceil(0.95 * values.length) - 1]
  }
}
