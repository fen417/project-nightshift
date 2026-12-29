import type { DataConnection } from 'peerjs'
import type { Command, Snapshot } from '../../shared/network'
import { splitDrive, type Pulse } from '../../shared/inputsWire'
import { FramePriority, LatestSend } from '../../shared/freshWire'
import { packFrame, unpackFrame } from '../../shared/raceWire'
import type { Notice } from '../../shared/host'
import { lobbyPackets } from './lobbyParts'

type Fresh = { type: 'drive'; body: Command } | { type: 'frame'; body: Snapshot }
// PeerJS 1.5.5 publicly exposes peerConnection. Its "reliable:false" only
// changes ordered, NOT maxRetransmits. A negotiated channel avoids triggering
// PeerJS's ondatachannel handler/replacing its reliable control connection.
export class RacePipe {
  private channel?: RTCDataChannel
  private phase = new FramePriority()
  private congestedUntil = 0
  private frameBucket = -Infinity
  private remoteReady = false
  private active = false
  private disabled = false
  private probeTimer?: ReturnType<typeof setTimeout>
  private attempts = 0
  private roster: string[] = []
  private queue: LatestSend<Fresh>
  private wasNeutral = true
  constructor(
    private conn: DataConnection,
    private owner: boolean,
    private receive: (d: Fresh) => void,
    private allowFast?: () => boolean,
    private encode = packFrame,
  ) {
    this.queue = new LatestSend(
      () =>
        this.active && this.channel
          ? this.channel.bufferedAmount
          : (this.conn.dataChannel?.bufferedAmount ?? 0),
      (m) => this.writeFresh(m),
    )
  }
  get fast() {
    return this.active
  }
  get bytes() {
    return (this.conn.dataChannel?.bufferedAmount ?? 0) + (this.channel?.bufferedAmount ?? 0)
  }
  control(m: unknown) {
    if (this.conn.open) void this.conn.send(m)
  }
  private slot() {
    const id = this.conn.dataChannel?.id
    return Number.isInteger(id) && id! >= 0 ? (id === 10 ? 12 : 10) : undefined
  }
  private disable(notify = true) {
    if (this.disabled) return
    this.disabled = true
    clearTimeout(this.probeTimer)
    this.active = false
    const lane = this.channel
    this.channel = undefined
    if (lane) {
      lane.onopen = lane.onmessage = lane.onclose = lane.onerror = lane.onbufferedamountlow = null
      lane.close()
    }
    if (notify) this.control({ type: 'fresh-off' })
  }
  close() {
    this.queue.clear()
    this.disable(false)
  }
  offer() {
    const id = this.slot()
    if (this.owner && id !== undefined && this.create(id)) this.control({ type: 'fresh-offer', body: id })
  }
  handshake(raw: { type: unknown; body?: unknown }) {
    if (raw.type === 'fresh-off') {
      this.disable(false)
      return true
    }
    if (raw.type === 'fresh-offer' && !this.owner) {
      const id = this.slot()
      if (id === undefined || raw.body !== id || !this.create(id)) this.disable()
      return true
    }
    if (raw.type === 'fresh-ready' && this.owner && this.channel) {
      this.remoteReady = true
      this.tryOpen()
      return true
    }
    if (raw.type === 'fresh-go' && !this.owner && this.channel?.readyState === 'open') {
      this.active = true
      return true
    }
    return false
  }
  private tryOpen() {
    if (this.disabled || this.active || this.channel?.readyState !== 'open') return
    if (this.owner && this.remoteReady) {
      if (!this.attempts) this.probe()
    } else if (!this.owner) this.control({ type: 'fresh-ready' })
  }
  // negotiated:onopen proves local SCTP availability, not bidirectional
  // delivery with the agreed ID. Keep ALL traffic on ordered until a real echo.
  // Continue to probe occasionally: a broken optional stream must not trigger
  // the main Link watchdog while its reliable sibling is still usable.
  private probe() {
    if (this.disabled || this.channel?.readyState !== 'open') return
    if (++this.attempts > 4) {
      this.disable()
      return
    }
    try {
      this.channel.send('?')
    } catch {
      this.disable()
      return
    }
    this.probeTimer = setTimeout(() => this.probe(), 500)
  }
  private echo(data: unknown) {
    if (data === '?' && !this.owner) {
      try {
        this.channel?.send('!')
      } catch {
        this.disable()
      }
      return true
    }
    if (data === '!' && this.owner) {
      if (this.attempts) {
        this.attempts = 0
        clearTimeout(this.probeTimer)
        if (!this.active) {
          this.control({ type: 'fresh-go' })
          this.active = true
        }
        this.probeTimer = setTimeout(() => this.probe(), 2500)
      }
      return true
    }
    return false
  }
  private create(id: number) {
    if (this.disabled || this.channel || !this.conn.peerConnection?.createDataChannel) return false
    try {
      const dc = this.conn.peerConnection.createDataChannel('nightshift.fresh.v6', {
        id,
        negotiated: true,
        ordered: false,
        maxRetransmits: 0,
      })
      this.channel = dc
      if (dc.negotiated !== true || dc.id !== id || dc.ordered !== false || dc.maxRetransmits !== 0) {
        this.disable()
        return false
      }
      dc.binaryType = 'arraybuffer'
      // Flush the replaceable slot at drain time. The timer still handles
      // browsers that don't report the threshold crossing.
      dc.bufferedAmountLowThreshold = 512
      dc.onbufferedamountlow = () => this.queue.flush()
      dc.onopen = () => this.tryOpen()
      dc.onclose = dc.onerror = () => this.disable()
      dc.onmessage = ({ data }) => {
        if (this.disabled || !this.conn.open || (this.allowFast && !this.allowFast())) return
        if (this.echo(data)) return
        if (this.owner) {
          if (typeof data !== 'string' || data.length > 768) return
          let d: Command
          try {
            d = JSON.parse(data)
          } catch {
            return
          }
          // Fast lane admits axes only, never privileged/lobby/pulse messages.
          if (d && typeof d === 'object' && d.reset === undefined && d.shift === undefined)
            this.receive({ type: 'drive', body: d })
        } else {
          const d = unpackFrame(data, this.roster)
          if (d) this.receive({ type: 'frame', body: d })
        }
      }
      if (dc.readyState === 'open') queueMicrotask(() => this.tryOpen())
      return true
    } catch {
      this.disable()
      return false
    }
  }
  start(ids: string[]) {
    this.queue.clear(); this.phase = new FramePriority(); this.wasNeutral = true
    this.congestedUntil = 0
    this.frameBucket = -Infinity
    this.roster = [...ids]
  }
  send(n: Notice) {
    if (n.type === 'grid' || n.type === 'start') {
      if (n.type === 'start') this.start(n.body.racers.map((d) => d.id))
      const packets = lobbyPackets(n)
      if (!packets) { this.conn.close(); return }
      for (const p of packets) this.control(p)
      return
    }
    if (n.type === 'frame') {
      const now = performance.now()
      const k = this.phase.classify(n.body, now, this.conn.dataChannel?.bufferedAmount ?? 0)
      if (k === 'skip') return
      if (k === 'fresh') {
        // The fallback sends full JSON. Cap that peer and backlogged RTC
        // streams at 25 Hz without delaying control, leg or result frames.
        if (this.bytes > 2048) this.congestedUntil = now + 750
        const bucket = Math.floor((n.body.clock - n.body.countdown) * 25 + 1e-7)
        if ((!this.active || now < this.congestedUntil) && bucket === this.frameBucket) return
        this.frameBucket = bucket
        this.queue.offer(n)
        return
      }
    }
    if (n.type === 'cancel' || n.type === 'end') this.endRace()
    this.control(n)
  }
  endRace() { this.queue.clear(); this.roster = []; this.wasNeutral = true }
  drive(d: Command) {
    splitDrive(
      d,
      (body) => {
        const neutral = body.gas === 0 && body.steer === 0 && body.brake === 0 && !body.hand && !body.nitro
        // A blur/pause may be the LAST drive ever sent; do not depend on a
        // subsequent analog update to release a held pedal or steering.
        if (neutral && !this.wasNeutral) {
          this.queue.clear()
          this.control({ type: 'drive', body })
        } else this.queue.offer({ type: 'drive', body })
        this.wasNeutral = neutral
      },
      (body: Pulse) => this.control({ type: 'pulse', body }),
    )
  }
  private writeFresh(m: Fresh) {
    if (!this.conn.open) return
    if (this.active && this.channel?.readyState === 'open') {
      try {
        if (m.type === 'drive') {
          this.channel.send(JSON.stringify(m.body))
          return
        }
        const bytes = this.encode(m.body, this.roster)
        if (bytes) {
          this.channel.send(bytes)
          return
        }
      } catch {
        this.disable()
      }
    }
    // Feature negotiation is optional. Missing APIs, closing lanes, non-packable
    // values all keep the seat on its original ordered connection.
    if ((this.conn.dataChannel?.bufferedAmount ?? 0) <= 512) this.control(m)
  }
}
