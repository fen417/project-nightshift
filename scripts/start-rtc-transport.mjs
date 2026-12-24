// Transport isolation, NOT a frame/FPS test: four real browser RTC peers,
// blank same-origin pages, no canvas/assets; the real room owns all motion.
import assert from 'node:assert/strict'
import { loopbackSocketsOnly, restrictLabRequests } from './start-lab-loopback.mjs'
import { players, bots, event, stats, output } from './start-lab.mjs'

export async function rtcTransport(browser, origin, port, pages = [], errors = []) {
  for (let i = 0; i < players; i++) {
    const p = await browser.newPage()
    pages.push(p)
    await p.addInitScript(loopbackSocketsOnly)
    p.setDefaultTimeout(90000)
    if (process.env.RTC_DEBUG) {
      p.on('console', (m) => console.log('RTC', i, m.type(), m.text().slice(0, 180)))
      p.on('websocket', (ws) => console.log('WS', i, new URL(ws.url()).origin))
      p.on('requestfailed', (r) =>
        console.log('request failed', new URL(r.url()).pathname, r.failure()?.errorText),
      )
    }
    p.on('pageerror', (e) => errors.push(String(e)))
    // Serve an empty, same-origin document without booting the game renderer.
    await restrictLabRequests(p)
    await p.goto(origin + '/rtc-transport-qa')
    await p.evaluate(
      async ({ i, port, debug }) => {
        const [{ Link }, { options }, { autopilot }] = await Promise.all([
          import('/src/client.ts'),
          import('/src/multiplayer/directory.ts'),
          import('/shared/race.ts'),
        ])
        Object.assign(options, {
          debug: debug ? 2 : 0,
          host: '127.0.0.1',
          port,
          secure: false,
          path: '/',
          config: { iceServers: [] },
        })
        const q = (window.rtcGrid = { starts: 0, peers: [], log: [] })
        const PC = window.RTCPeerConnection
        window.RTCPeerConnection = class extends PC {
          constructor(...a) {
            super(...a)
            q.peers.push(this)
          }
        }
        const link = (q.link = new Link({
          grid: (code, lobby) => Object.assign(q, { code, lobby }),
          start: () => q.starts++,
          finish: (rows) => (q.rows = rows),
          disconnected: (why) => (q.reason = String(why || 'disconnected')),
        }))
        link.measure(true)
        const receive = link.receive.bind(link)
        let previous
        link.receive = (...args) => {
          const res = receive(...args),
            n = args[2],
            f = n.body
          if (n.type === 'frame' && !f.loading && link.latest === f && f.clock <= 15) {
            const now = performance.now(),
              d = link.diagnostics()
            q.log.push({
              t: f.clock,
              dt: previous == null ? null : now - previous,
              queue: d.queueBytes,
              rtt: d.rttMs,
              lane: d.lane,
              speed: f.states.find((x) => x.id === link.self).speed,
            })
            previous = now
          }
          return res
        }
        q.drive = () => {
          let then = performance.now(),
            acc = 0
          q.loop = setInterval(() => {
            const s = link.s
            if (!s || link.loading || q.rows) return
            const now = performance.now()
            acc += Math.min(0.12, (now - then) / 1000)
            then = now
            while (acc >= 0.01) {
              link.predict(autopilot(s.player, s.run, i, 1))
              acc -= 0.01
            }
          }, 10)
        }
      },
      { i, port, debug: !!process.env.RTC_DEBUG },
    )
    const code = i ? await pages[0].evaluate(() => window.rtcGrid.code) : ''
    await p.evaluate(
      ({ code, i, event }) =>
        window.rtcGrid.link.connect({ code, model: i, event, server: '', publish: false }),
      { code, i, event },
    )
    await p.waitForFunction(() => !!window.rtcGrid?.code)
    console.log('RTC transport seat joined:', i + 1)
  }
  const each = (f, arg) => Promise.all(pages.map((p) => p.evaluate(f, arg)))
  const allWait = (f, arg) =>
    Promise.all(pages.map((p) => p.waitForFunction(f, arg, { timeout: 90000, polling: 250 })))
  await pages[0].evaluate((b) => window.rtcGrid.link.setBots(b), bots)
  await allWait(
    ({ players, bots }) => {
      const l = window.rtcGrid.lobby.racers
      return l.length === players + bots && l.filter((r) => r.bot).length === bots
    },
    { players, bots },
  )
  await each(() => window.rtcGrid.link.ready())
  await allWait(() => window.rtcGrid.starts === 1)
  await each(() => {
    const q = window.rtcGrid
    q.drive()
    q.link.loaded()
  })
  await allWait(() => window.rtcGrid.link.latest?.clock >= 15 || !!window.rtcGrid.reason)
  const readings = await each(async () => {
    const q = window.rtcGrid,
      channels = []
    for (const pc of q.peers)
      for (const s of (await pc.getStats()).values())
        if (s.type === 'data-channel')
          channels.push({
            label: s.label,
            sent: s.messagesSent,
            received: s.messagesReceived,
            state: s.state,
          })
    clearInterval(q.loop)
    return { starts: q.starts, reason: q.reason, channels, frames: q.log, time: q.link.latest?.clock }
  })
  // Every remote seat must have genuinely exchanged SCTP data, not a mocked pipe.
  assert.deepEqual(errors, [])
  for (const r of readings) {
    assert.ok(
      !r.reason &&
        r.starts === 1 &&
        r.time >= 15 &&
        r.frames.length > 50 &&
        r.frames.some((f) => f.speed > 1),
    )
    if (players > 1) assert.ok(r.channels.some((c) => c.sent > 0) && r.channels.some((c) => c.received > 0))
  }
  await output(
    {
      mode: 'real browser RTC/loopback, no renderer',
      players,
      bots,
      event,
      clients: readings.map((r) => ({
        time: r.time,
        frames: r.frames.length,
        channels: r.channels,
        gapMs: stats(r.frames.map((f) => f.dt)),
        rtt: stats(r.frames.map((f) => f.rtt)),
        queueBytes: stats(r.frames.map((f) => f.queue)),
        lanes: [...new Set(r.frames.map((f) => f.lane))],
      })),
    },
    { clients: readings },
  )
}
