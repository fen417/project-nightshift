import * as peerjs from 'peerjs'
import type { Peer, DataConnection } from 'peerjs'
import { raceCapacity, networkVersion, venues, type Lobby } from '../../shared/network'
import { models } from '../../shared/catalog'
import { validCircuitLaps } from '../../shared/onlineCourses'
import { endpoints, rtcAvailable } from './endpoints'
import { roomPattern } from './roomCode'

// A signalling server can resolve a known Peer ID even when the server
// does not expose a list of clients. One open lobby holds this ID. The
// game channel retains its own invite code if the directory changes hands.
const indexId =
  'fen417-nightshift-public-lobbies-v' +
  networkVersion +
  (import.meta.env?.DEV && location.search === '?qa' ? '-qa' : '')
const label = 'liora-list-2'
export const options = endpoints.peerOptions
export type Listing = { code: string; event: number; model: number; players: number; ready: number; laps?: number }
export type Discovery = 'search' | 'online' | 'empty' | 'retry'
export function listing(code: string, grid: Lobby): Listing {
  return {
    code,
    event: grid.event,
    ...(grid.laps !== undefined ? {laps:grid.laps} : {}),
    model: grid.racers[0]?.model ?? 0,
    players: grid.racers.length,
    ready: grid.racers.filter((r) => r.ready).length,
  }
}
export function validListing(raw: unknown): raw is Listing {
  const r = raw as Listing
  return (
    r != null &&
    typeof r.code === 'string' &&
    roomPattern.test(r.code) &&
    venues.includes(r.event) &&
    validCircuitLaps(r.event, r.laps) &&
    Number.isInteger(r.model) &&
    !!models[r.model] &&
    Number.isInteger(r.players) &&
    r.players >= 1 &&
    r.players <= raceCapacity(r.event) &&
    Number.isInteger(r.ready) &&
    r.ready >= 0 &&
    r.ready <= r.players
  )
}
const channelOptions = { label, serialization: 'json' as const, reliable: true }
const ttl = 16000
function send(c: DataConnection, payload: unknown) {
  if (c.open && c.dataChannel.bufferedAmount < 32768) void c.send(payload)
}
type Seat = { reader: boolean; socket: DataConnection; at: number; row?: Listing; last: number }
function catalogue(peer: Peer, own: () => Listing) {
  const slots = new Map<string, Seat>()
  function snapshot() {
    const rows = [own()]
    for (const entry of slots.values()) if (entry.row) rows.push(entry.row)
    return rows
  }
  function publish() {
    const rows = snapshot()
    for (const entry of slots.values()) if (entry.reader) send(entry.socket, rows)
  }
  peer.on('connection', (c) => {
    const owner = c.peer.match(/^nightshift-2-([A-HJ-NP-Z2-9]{8})$/)?.[1]
    const reader = /^browse-[A-HJ-NP-Z2-9]{8}$/.test(c.peer)
    if (
      c.label !== label ||
      c.serialization !== 'json' ||
      (!owner && !reader) ||
      slots.size >= 64 ||
      slots.has(c.peer)
    ) {
      c.close()
      return
    }
    const entry: Seat = { reader, socket: c, at: performance.now(), last: -1000 }
    slots.set(c.peer, entry)
    const drop = () => {
      if (slots.get(c.peer) !== entry) return
      slots.delete(c.peer)
      if (entry.row) publish()
    }
    c.on('close', drop)
    c.on('error', drop)
    c.on('open', () => {
      if (reader) send(c, snapshot())
    })
    c.on('data', (data) => {
      if (slots.get(c.peer) !== entry) return
      const now = performance.now()
      if (now - entry.last < 80) return
      entry.last = now
      if (reader && data === 1) {
        entry.at = now
        send(c, 1)
        return
      }
      if (!owner || !validListing(data) || data.code !== owner) {
        drop()
        c.close()
        return
      }
      const { code, event, players, ready, model, laps } = data
      const changed =
        !entry.row ||
        entry.row.players !== players ||
        entry.row.ready !== ready ||
        entry.row.model !== model ||
        entry.row.event !== event ||
        entry.row.laps !== laps
      entry.at = now
      entry.row = { code, event, players, ready, model, laps }
      send(c, 1)
      if (changed) publish()
    })
  })
  return {
    publish,
    tick() {
      const now = performance.now()
      for (const [id, item] of slots)
        if (now - item.at > ttl) {
          slots.delete(id)
          item.socket.close()
        }
      publish()
    },
  }
}

// A directory connection never receives gameplay frames and never reserves
// a seat. If its owner starts a race, another lobby takes over the shared ID.
export function advertise(peer: Peer, room: Listing, visible: (online: boolean) => void) {
  let owner: Peer | undefined,
    leader: ReturnType<typeof catalogue> | undefined,
    stream: DataConnection | undefined
  let last = 0,
    timer = 0,
    done = false,
    online: boolean | undefined,
    queued = 0
  const status = (ok: boolean) => {
    if (online !== ok) {
      online = ok
      visible(ok)
    }
  }
  function release() {
    const old = owner,
      conn = stream
    owner = undefined
    leader = undefined
    stream = undefined
    clearTimeout(timer)
    clearTimeout(queued)
    conn?.close()
    old?.destroy()
  }
  function retry() {
    if (done) return
    release()
    status(false)
    timer = window.setTimeout(elect, 550 + Math.random() * 1150)
  }
  function follow() {
    if (done || !peer.open) return retry()
    const c = (stream = peer.connect(indexId, channelOptions))
    last = performance.now()
    c.on('open', () => {
      if (stream === c) send(c, room)
    })
    c.on('data', (v) => {
      if (stream === c && v === 1) {
        last = performance.now()
        status(true)
      }
    })
    const lost = () => {
      if (stream === c) retry()
    }
    c.on('close', lost)
    c.on('error', lost)
  }
  function elect() {
    if (done) return
    const p = (owner = new peerjs.Peer(indexId, options))
    p.on('open', () => {
      if (owner !== p) return
      clearTimeout(timer)
      leader = catalogue(p, () => room)
      status(true)
    })
    p.on('error', (e) => {
      if (owner !== p) return
      if (e.type === 'unavailable-id') {
        release()
        follow()
      } else if (!leader || p.disconnected) retry()
    })
    p.on('disconnected', () => {
      if (owner === p) retry()
    })
    timer = window.setTimeout(retry, 10500)
  }
  const clock = window.setInterval(() => {
    if (leader) leader.tick()
    else if (stream) {
      if (performance.now() - last > ttl) retry()
      else send(stream, room)
    }
  }, 3900)
  elect()
  return {
    update(next: Listing) {
      room = next
      if (leader) leader.publish()
      else if (stream) {
        clearTimeout(queued)
        queued = window.setTimeout(() => {
          if (stream) send(stream, room)
        }, 115)
      }
    },
    close() {
      done = true
      clearInterval(clock)
      release()
    },
  }
}

export function browse(ticket: () => string, notify: (rows: Listing[], state: Discovery) => void) {
  if (!endpoints.peerEnabled || !rtcAvailable()) {
    notify([], 'retry')
    return () => {}
  }
  let client: Peer | undefined, conn: DataConnection | undefined
  let timer = 0,
    clock = 0,
    done = false,
    last = 0
  function reset() {
    const old = client
    clearTimeout(timer)
    clearInterval(clock)
    client = undefined
    conn = undefined
    old?.destroy()
  }
  function retry(state: Discovery) {
    reset()
    if (!done) {
      notify([], state)
      timer = window.setTimeout(find, 4500)
    }
  }
  function find() {
    if (done) return
    reset()
    const p = (client = new peerjs.Peer('browse-' + ticket(), options))
    timer = window.setTimeout(() => retry('retry'), 11000)
    p.on('connection', (c) => c.close())
    p.on('error', (err) => {
      if (client === p) retry(err.type === 'peer-unavailable' ? 'empty' : 'retry')
    })
    p.on('disconnected', () => {
      if (client === p) retry('retry')
    })
    p.on('open', () => {
      if (client !== p) return
      const c = (conn = p.connect(indexId, channelOptions))
      const lost = () => {
        if (conn === c) retry('search')
      }
      c.on('close', lost)
      c.on('error', lost)
      c.on('data', (data) => {
        if (conn !== c) return
        if (data === 1) {
          last = performance.now()
          return
        }
        if (!Array.isArray(data) || data.length > 65 || !data.every(validListing)) return
        if (new Set(data.map((d) => d.code)).size !== data.length) return
        last = performance.now()
        clearTimeout(timer)
        const rows = data.map(({ code, event, model, players, ready, laps }) => ({
          code,
          event,
          model,
          players,
          ready,
          laps,
        }))
        notify(rows, rows.length ? 'online' : 'empty')
      })
      last = performance.now()
      clock = window.setInterval(() => {
        if (performance.now() - last > ttl) lost()
        else send(c, 1)
      }, 4000)
    })
  }
  notify([], 'search')
  find()
  return () => {
    done = true
    reset()
  }
}
