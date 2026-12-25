// PeerJS 1.5.5's JSONDataConnection rejects payloads >= chunkedMTU (16,300
// bytes). A six-human grid with twelve vinyl layers per seat can exceed it.
// Keep ordinary notices unchanged, and split only the oversized control
// notices; no race inputs, snapshots or fresh-lane messages use this path.
import type { Notice } from '../../shared/host'
import { buildObject } from '../../shared/buildCodec'

type LobbyNotice = Extract<Notice, { type: 'grid' | 'start' }>
const partTag = 'lobby-part'
const encoder = new TextEncoder()
export const lobbyPacketLimit = 16000
export const lobbyTotalLimit = 48000
export const lobbyChunkLength = 3000
export const lobbyChunkLimit = 16
export const lobbyPartTimeout = 5000

type Part = { type: typeof partTag; body: { index: number; count: number; data: string } }
export const lobbyPackets = (n: LobbyNotice): (LobbyNotice | Part)[] | undefined => {
  const json = JSON.stringify(n)
  const bytes = encoder.encode(json).byteLength
  if (bytes < lobbyPacketLimit) return [n]
  if (bytes > lobbyTotalLimit) return
  const count = Math.ceil(json.length / lobbyChunkLength)
  if (count > lobbyChunkLimit) return
  const pieces = Array.from({ length: count }, (_, index): Part => ({
    type: partTag,
    body: { index, count, data: json.slice(index * lobbyChunkLength, (index + 1) * lobbyChunkLength) },
  }))
  return pieces.every(p => encoder.encode(JSON.stringify(p)).byteLength < lobbyPacketLimit) ? pieces : undefined
}

/** The channel is reliable and ordered. Only one complete notice is accepted
 * at a time. A missing, duplicate, interleaved or late part closes admission,
 * never changes local readiness or starts a partial roster. */
export class LobbyParts {
  private pieces: string[] = []
  private count = 0
  private bytes = 0
  private timer?: ReturnType<typeof setTimeout>
  constructor(private timeout: () => void, private duration = lobbyPartTimeout) {}
  close() {
    clearTimeout(this.timer)
    this.timer = undefined
    this.pieces = []
    this.count = this.bytes = 0
  }
  consume(raw: unknown): unknown {
    if (!buildObject(raw) || raw.type !== partTag) {
      if (this.count) {
        this.close()
        throw Error('Interleaved lobby fragments')
      }
      return raw
    }
    const b = raw.body
    if (!buildObject(b) || Object.keys(raw).length !== 2 || Object.keys(b).length !== 3 ||
        typeof b.index !== 'number' || !Number.isInteger(b.index) || b.index < 0 ||
        typeof b.count !== 'number' || !Number.isInteger(b.count) || b.count < 2 || b.count > lobbyChunkLimit ||
        b.index >= b.count || typeof b.data !== 'string' || !b.data.length || b.data.length > lobbyChunkLength ||
        (b.index < b.count - 1 && b.data.length !== lobbyChunkLength) ||
        encoder.encode(JSON.stringify(raw)).byteLength >= lobbyPacketLimit) {
      this.close()
      throw Error('Invalid lobby fragment')
    }
    if (!this.count) {
      if (b.index !== 0) throw Error('Missing lobby fragment')
      this.count = b.count
      this.timer = setTimeout(() => { this.close(); this.timeout() }, this.duration)
    }
    if (this.count !== b.count || b.index !== this.pieces.length) {
      this.close()
      throw Error('Duplicate or out-of-order lobby fragment')
    }
    this.bytes += encoder.encode(b.data).byteLength
    // Encoding each fragment separately may count a split UTF-16 surrogate
    // pair as two replacements; this conservative bound remains safe.
    if (this.bytes > lobbyTotalLimit) {
      this.close()
      throw Error('Oversize lobby fragments')
    }
    this.pieces.push(b.data)
    if (this.pieces.length < this.count) return
    const text = this.pieces.join('')
    this.close()
    const n: unknown = JSON.parse(text)
    if (!buildObject(n) || (n.type !== 'grid' && n.type !== 'start') || Object.keys(n).length !== 2 ||
        !buildObject(n.body) || encoder.encode(text).byteLength > lobbyTotalLimit)
      throw Error('Invalid reassembled lobby')
    return n
  }
}
