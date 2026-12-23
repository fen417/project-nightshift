import test from 'node:test'
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import R from '#rapier'
import type { Peer } from 'peerjs'
import { openDirect } from '../src/multiplayer/direct'
import { listing, validListing } from '../src/multiplayer/directory'
import type { Notice } from '../shared/host'
import type { Transport } from '../src/multiplayer/transport'
import type { Lobby } from '../shared/network'
const sleep = (ms = 0) => new Promise<void>((ok) => setTimeout(ok, ms))
const waitFor = async (ok: () => boolean) => {
  const until = performance.now() + 4000
  while (!ok()) {
    assert.ok(performance.now() < until, 'direct room did not deliver notice')
    await sleep(20)
  }
}
test('actual direct room handlers: one host and a guest change their own car, event, AI fill, and release after both load', async () => {
  await R.init()
  const peers = new Map<string, MockPeer>(),
    connections: MockConn[] = []
  class MockConn extends EventEmitter {
    open = false
    label = ''
    serialization = 'json'
    metadata: unknown
    mate!: MockConn
    dataChannel = { bufferedAmount: 0 }
    constructor(readonly peer: string) {
      super()
    }
    send(data: unknown) {
      const copy = structuredClone(data)
      queueMicrotask(() => this.mate.emit('data', copy))
    }
    close() {
      if (!this.open) return
      this.open = this.mate.open = false
      this.emit('close')
      this.mate.emit('close')
    }
  }
  class MockPeer extends EventEmitter {
    open = true
    disconnected = false
    constructor(readonly id: string) {
      super()
      peers.set(id, this)
      queueMicrotask(() => this.emit('open'))
    }
    connect(id: string, opts: Pick<MockConn, 'label' | 'serialization' | 'metadata'>) {
      const a = new MockConn(id),
        b = new MockConn(this.id)
      Object.assign(a, opts)
      Object.assign(b, opts)
      a.mate = b
      b.mate = a
      connections.push(a)
      queueMicrotask(() => {
        peers.get(id)!.emit('connection', b)
        a.open = b.open = true
        b.emit('open')
        a.emit('open')
      })
      return a
    }
    destroy() {
      peers.delete(this.id)
    }
  }
  const open = (code: string, model: number, log: { body: Notice; self: string; room: string }[]) =>
    openDirect(
      { code, model, event: 0, server: '' },
      {
        receive(room, self, body) {
          log.push({ room, self, body: structuredClone(body) })
        },
        recovering() {},
        disconnected() {},
      },
      (id) => new MockPeer(id) as unknown as Peer,
    )
  const a: { body: Notice; self: string; room: string }[] = [],
    b: typeof a = []
  let host: Transport | undefined, guest: Transport | undefined
  const grid = (log: typeof a) => log.filter((n) => n.body.type === 'grid').at(-1)!.body.body as Lobby
  try {
    host = await open('', 0, a)
    guest = await open(a[0].room, 8, b)
    assert.equal(grid(b).owner, a[0].self)
    assert.equal(grid(a).racers.length, 2)
    guest.changeModel(7)
    host.setEvent(12)
    host.setBots(4)
    await sleep()
    assert.equal(grid(a).racers[1].model, 7)
    assert.equal(grid(b).event, 12)
    assert.equal(grid(b).racers.length, 6)
    const visible = listing(a[0].room, grid(b))
    assert.ok(validListing(visible))
    assert.equal(visible.players, 6)
    assert.equal(visible.event, 12)
    connections[0].send({ type: 'bots', body: 0 })
    connections[0].send({ type: 'event', body: 0 })
    connections[0].send({ type: 'model', body: { id: a[0].self, model: 3 } })
    await sleep()
    assert.equal(grid(a).event, 12)
    assert.equal(grid(a).racers[0].model, 0)
    host.ready()
    guest.ready()
    await waitFor(() => a.some((n) => n.body.type === 'frame' && !!n.body.body.loading))
    assert.ok(a.some((n) => n.body.type === 'start'))
    assert.ok(b.some((n) => n.body.type === 'start'))
    assert.ok(a.some((n) => n.body.type === 'frame' && n.body.body.loading))
    host.loaded()
    await waitFor(() => b.some((n) => n.body.type === 'frame' && n.body.body.loaded === 1))
    assert.ok(b.some((n) => n.body.type === 'frame' && n.body.body.loading && n.body.body.loaded === 1))
    guest.loaded()
    await waitFor(() =>
      a.some((n) => n.body.type === 'frame' && !n.body.body.loading && n.body.body.countdown < 4),
    )
    assert.ok(a.some((n) => n.body.type === 'frame' && !n.body.body.loading && n.body.body.countdown < 4))
  } finally {
    guest?.close()
    host?.close()
  }
})
