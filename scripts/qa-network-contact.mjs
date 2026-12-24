// Real production PeerJS -> WebRTC/SCTP -> Link/RaceHost in two independent
// Chromium contexts. Only the signaling directory is replaced with loopback.
// Production peers still exchange controls and snapshots over RTCDataChannel.
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { WebSocketServer } from 'ws'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const signal = new WebSocketServer({ host: '127.0.0.1', port: 0 })
await once(signal, 'listening')
const peers = new Map()
signal.on('connection', (socket, req) => {
  const id = new URL(req.url, 'http://127.0.0.1').searchParams.get('id')
  if (process.env.RTC_DEBUG) console.log('connected signal', id)
  peers.set(id, socket)
  socket.send(JSON.stringify({ type: 'OPEN' }))
  socket.on('message', (raw) => {
    const m = JSON.parse(raw.toString())
    if (process.env.RTC_DEBUG) console.log(m.type, id, m.dst)
    if (['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE'].includes(m.type))
      peers.get(m.dst)?.send(JSON.stringify({ ...m, src: id }))
  })
  socket.on('close', () => peers.delete(id))
})
const web = await createServer({
  cacheDir: '/tmp/nightshift-network-qa-vite',
  server: { host: '127.0.0.1', port: 0 },
  plugins: [
    {
      name: 'rtc-check',
      configureServer(s) {
        s.middlewares.use('/rtc-qa', (_, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!DOCTYPE html><title>Two-driver contact QA</title>')
        })
      },
    },
  ],
})
let browser
try {
  await web.listen()
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
    args: [
      '--allow-loopback-in-peer-connection',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
    ],
  })
  const pages = await Promise.all([0, 1].map(() => browser.newPage()))
  for (const [index, p] of pages.entries()) {
    if (process.env.RTC_DEBUG) p.on('console', (m) => console.log('browser', index, m.text().slice(0, 240)))
    p.on('pageerror', (e) => console.error('page error', index, e.message))
    await p.goto('http://127.0.0.1:' + web.httpServer.address().port + '/rtc-qa')
    await p.evaluate(
      async ({ port, index }) => {
        const [{ Link }, { RaceHost }, { options }, { ring }, { idle }] = await Promise.all([
          import('/src/client.ts'),
          import('/shared/host.ts'),
          import('/src/multiplayer/directory.ts'),
          import('/shared/roads.ts'),
          import('/shared/physics.ts'),
        ])
        Object.assign(options, {
          host: '127.0.0.1',
          port,
          secure: false,
          path: '/',
          debug: 2,
          config: { iceServers: [] },
        })
        // No NAT relay, external server or replacement for the real data plane.
        window.connections = []
        const PC = window.RTCPeerConnection
        window.RTCPeerConnection = class extends PC {
          constructor(...args) {
            super(...args)
            window.connections.push(this)
          }
        }
        const q = (window.netQA = { code: '', log: [], hits: 0, hostHit: 0, frames: 0 })
        if (index === 0) {
          let placed = false
          const advance = RaceHost.prototype.advance
          RaceHost.prototype.advance = function (dt) {
            if (this.game && !placed) {
              placed = true
              this.game.countdown = 0
              this.game.cars.slice(0,this.game.runs.length).forEach((c, i) => {
                c.reset(ring.at(i ? 34 : 19, i ? 0.48 : 0))
                const v = i ? 1 : 20
                c.body.setLinvel({ x: Math.sin(c.yaw) * v, y: 0, z: Math.cos(c.yaw) * v }, true)
                c.speed = v
                for (const tire of c.tires) tire.speed = v
              })
            }
            advance.call(this, dt)
            if (this.game?.cars[0].impact > 0.2) q.hostHit++
          }
        }
        const link = (q.link = new Link({
          grid(code, l) {
            q.code = code
            q.grid = l.racers.length
          },
          start() {
            link.loaded()
            q.loop = setInterval(() => {
              link.predict({
                ...idle,
                brake: link.s.time > 1.7 && link.s.player.speed > 0.45 ? 1 : 0,
                hand: link.s.time > 1.7,
              })
              if (link.s.player.impact > 0.2) q.hits++
            }, 10)
          },
          finish() {},
          disconnected(reason) {
            q.reason = String(reason)
          },
        }))
        const recv = link.receive.bind(link)
        link.receive = (...args) => {
          if (args[2].type === 'frame') q.frames++
          return recv(...args)
        }
      },
      { port: signal.address().port, index },
    )
  }
  const [a, b] = pages
  await a.evaluate(() => window.netQA.link.connect({ code: '', model: 0, event: 0, server: '' }))
  const room = await a.evaluate(() => window.netQA.code)
  await b.evaluate((code) => window.netQA.link.connect({ code, model: 0, event: 0, server: '' }), room)
  await Promise.all(pages.map((p) => p.waitForFunction(() => window.netQA.grid === 2)))
  await Promise.all(pages.map((p) => p.evaluate(() => window.netQA.link.ready())))
  await Promise.all(
    pages.map((p) => p.waitForFunction(() => window.netQA.link.s?.time > 5.5, undefined, { timeout: 25000 })),
  )
  const readings = await Promise.all(
    pages.map((p) =>
      p.evaluate(async () => {
        const q = window.netQA,
          l = q.link,
          car = l.s.player,
          f = l.latest.states.find((d) => d.id === l.self)
        let sent = 0,
          received = 0
        for (const pc of window.connections)
          for (const s of (await pc.getStats()).values())
            if (s.type === 'data-channel') {
              sent += s.messagesSent || 0
              received += s.messagesReceived || 0
            }
        return {
          frames: q.frames,
          visibleHitTicks: q.hits,
          hostHit: q.hostHit,
          settledError: Math.hypot(car.x - f.x, car.z - f.z),
          sent,
          received,
          reason: q.reason,
        }
      }),
    ),
  )
  console.log('two-browser WebRTC impact:', JSON.stringify(readings))
  assert.ok(
    readings.every(
      (r) =>
        r.frames > 70 &&
        r.visibleHitTicks > 0 &&
        r.settledError < 0.35 &&
        r.sent > 50 &&
        r.received > 50 &&
        !r.reason,
    ),
  )
  assert.ok(readings[0].hostHit > 0)
  await Promise.all(
    pages.map((p) =>
      p.evaluate(() => {
        clearInterval(window.netQA.loop)
        window.netQA.link.leave()
      }),
    ),
  )
} finally {
  await browser?.close()
  await web.close()
  signal.close()
}
