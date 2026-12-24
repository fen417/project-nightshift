// Four fully rendered game pages by default. Ordinary menu, loading barrier,
// physics, render loop and input; no teleports, debug time or forced finish.
// Run with --rtc to use real WebRTC data channels and a loopback signal relay.
import assert from 'node:assert/strict'
import { loopbackSocketsOnly, restrictLabRequests } from './start-lab-loopback.mjs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { WebSocketServer } from 'ws'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { checkout, players, bots, event, lab, stats, output } from './start-lab.mjs'
const isolate = process.argv.includes('--transport-only')
const rtc = process.argv.includes('--rtc'),
  local = '127.0.0.1',
  errors = []
assert.ok(!isolate || rtc, 'transport-only mode is for RTC; use qa-start-sdk.mjs for Colyseus')
const srv = rtc ? undefined : await lab()
const signal = rtc ? new WebSocketServer({ noServer: true }) : null
if (signal) {
  const peers = new Map()
  signal.on('connection', (ws, req) => {
    const id = new URL(req.url, 'http://127.0.0.1').searchParams.get('id')
    if (process.env.RTC_DEBUG) console.log('signal connected:', peers.size + 1)
    peers.set(id, ws)
    ws.send(JSON.stringify({ type: 'OPEN' }))
    ws.on('message', (raw) => {
      const m = JSON.parse(raw.toString())
      if (['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE'].includes(m.type))
        peers.get(m.dst)?.send(JSON.stringify({ ...m, src: id }))
    })
    ws.on('close', () => peers.delete(id))
  })
}
const web = await createServer({
  root: checkout,
  cacheDir: process.env.NS_VITE_CACHE || '/tmp/nightshift-grid-start-vite',
  server: { host: local, port: 0, watch: null, hmr: false },
  plugins: [
    {
      name: 'local-rtc-transport-qa',
      configureServer(s) {
        s.middlewares.use('/rtc-transport-qa', (_req, res) => {
          res.setHeader('Content-Type', 'text/html')
          res.end('<!doctype html><title>RTC transport QA</title>')
        })
      },
    },
  ],
})
// Same-origin localhost signaling. Some browser builds restrict WebSocket
// upgrades to a second loopback origin; accept only PeerJS's path here.
if (signal)
  web.httpServer.on('upgrade', (req, socket, head) => {
    if (new URL(req.url, 'http://127.0.0.1').pathname !== '/peerjs') return
    signal.handleUpgrade(req, socket, head, (ws) => signal.emit('connection', ws, req))
  })
let browser
const pages = []
try {
  await web.listen()
  const origin = 'http://' + local + ':' + web.httpServer.address().port
  const sw = process.env.NS_SOFTWARE_GL === '1'
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      '--allow-loopback-in-peer-connection',
      '--disable-dev-shm-usage',
      '--disable-renderer-backgrounding',
      '--disable-background-timer-throttling',
      '--disable-backgrounding-occluded-windows',
      ...(sw ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    ],
  })
  if (isolate) {
    const { rtcTransport } = await import('./start-rtc-transport.mjs')
    await rtcTransport(browser, origin, web.httpServer.address().port, pages, errors)
  } else await rendered(origin)
} catch (e) {
  const diagnostics = await Promise.allSettled(
    pages.map((p) =>
      p.evaluate(() => ({
        visibility: document.visibilityState,
        stage: document.querySelector('.grid-loading')?.dataset.stage,
        rtc: window.rtcGrid && {
          joined: !!window.rtcGrid.code,
          starts: window.rtcGrid.starts,
          reason: window.rtcGrid.reason,
          clock: window.rtcGrid.link?.latest?.clock,
          received: window.rtcGrid.log.length,
        },
        alert: document.querySelector('#alert')?.textContent,
        game: window.nightTest?.state,
        frames: window.startLab?.frames.length,
        latest: window.nightTest?.link?.latest?.clock,
        ui: document.querySelector('#ui')?.innerText.slice(0, 200),
      })),
    ),
  )
  console.error('Partial diagnostics (not a passed run):', diagnostics)
  if (process.env.NS_TRACE) {
    const partial = await Promise.allSettled(
      pages.map((p) => p.evaluate(() => window.startLab || { frames: window.rtcGrid?.log })),
    )
    await output(
      {
        status: 'FAILED',
        mode: isolate
          ? 'real browser RTC/loopback, no renderer'
          : rtc
            ? 'rendered loopback WebRTC'
            : 'rendered localhost Colyseus',
        players,
        bots,
        event,
        error: String(e),
        pageErrors: errors,
        host: srv?.report(),
        diagnostics,
      },
      { host: srv?.trace, clients: partial },
    )
  }
  if (errors.length) console.error(errors)
  throw e
} finally {
  await browser?.close()
  await web.close()
  await srv?.close()
  signal?.close()
}

async function rendered(origin) {
  const act = (p, k) => p.locator('[data-act="' + k + '"]').click()
  for (let i = 0; i < players; i++) {
    // Isolated profiles. No shared persisted quality or identity.
    const p = await browser.newPage({ viewport: { width: 640, height: 400 } })
    pages.push(p)
    await p.addInitScript(loopbackSocketsOnly)
    p.setDefaultTimeout(90000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.text().startsWith('START-LAB:')) console.log('Seat', i + 1, m.text())
    })
    await p.addInitScript(
      ({ quality }) => {
        localStorage.setItem(
          'nightshift.settings',
          JSON.stringify({ quality, resolution: 0, renderPercent: 65, music: 0, stats: true }),
        )
      },
      { quality: Number(process.env.NS_QUALITY || 0) },
    )
    await restrictLabRequests(p)
    await p.goto(origin + '/?qa')
    await act(p, 'sound')
    await p.evaluate(
      async ({ i, rtc, port }) => {
        const [{ Link }, { autopilot }] = await Promise.all([
          import('/src/client.ts'),
          import('/shared/race.ts'),
        ])
        if (rtc) {
          const { options } = await import('/src/multiplayer/directory.ts')
          Object.assign(options, {
            host: '127.0.0.1',
            port,
            secure: false,
            path: '/',
            config: { iceServers: [] },
          })
        }
        const log = (window.startLab = {
          frames: [],
          net: [],
          corrections: [],
          host: [],
          ready: 0,
          moved: false,
          ids: [],
        })
        let lastReceive,
          prevDraw,
          initialized = false,
          lastFrameId
        const correct = Link.prototype.correct
        Link.prototype.correct = function (state, age) {
          const c = this.s.player,
            x = c.x,
            z = c.z
          correct.call(this, state, age)
          if (this.latest.clock <= 15) log.corrections.push([this.latest.clock, Math.hypot(c.x - x, c.z - z)])
        }
        const original = Link.prototype.receive
        Link.prototype.receive = function (room, self, n) {
          const f = n.body,
            at = performance.now(),
            p = this.s?.player,
            x = p?.x,
            z = p?.z
          if (n.type === 'start') {
            console.log('START-LAB: entered loading barrier')
            this.measure(true)
            log.ids = f.racers.map((r) => [r.id, !!r.bot])
            log.ready++
          }
          const result = original.call(this, room, self, n)
          if (n.type === 'frame' && f.loading && log.loaded !== f.loaded) {
            log.loaded = f.loaded
            console.log('START-LAB: acknowledged', f.loaded, '/', f.required)
          }
          if (n.type === 'frame' && !f.loading && !log.released && this.latest === f) {
            log.released = true
            console.log('START-LAB: authoritative clock released')
          }
          if (n.type === 'frame' && !f.loading && this.latest === f && f.clock <= 15) {
            const d = this.diagnostics(),
              own = f.states.find((v) => v.id === self)
            log.net.push({
              t: f.clock,
              dt: lastReceive === undefined ? null : at - lastReceive,
              rtt: d.rttMs,
              jitter: d.jitterMs,
              queue: d.queueBytes,
              gaps: d.skipped,
              lane: d.lane,
              snapM: p ? Math.hypot(p.x - x, p.z - z) : null,
              poseDistanceM: p ? Math.hypot(p.x - own.x, p.z - own.z) : null,
              impact: own.impact,
            })
            lastReceive = at
          }
          return result
        }
        if (rtc && i === 0) {
          const { RaceHost } = await import('/shared/host.ts')
          const a = RaceHost.prototype.advance
          RaceHost.prototype.advance = function (dt) {
            const at = performance.now(),
              t = this.game?.time
            const res = a.call(this, dt)
            if (!this.loading && t !== undefined && t <= 15)
              log.host.push([t, dt * 1000, performance.now() - at])
            return res
          }
        }
        // Record actual advancing Babylon frames, not idle rAF calls in hidden tabs.
        function sample(at) {
          const g = window.nightTest,
            s = g?.session,
            v = g?.view,
            l = g?.link
          if (g?.state === 'driving' && s && l && s.time <= 15 && !l.loading) {
            if (!initialized) {
              initialized = true
              console.log('START-LAB: rendering race')
              g.controls.sample = () => autopilot(s.player, s.run, i, 1)
              log.visible = document.visibilityState
              log.gpu = v.engine.getGlInfo().renderer
              log.webGL = v.engine.webGLVersion
              log.dimensions = [v.engine.getRenderWidth(), v.engine.getRenderHeight()]
            }
            const frame = v.scene.getFrameId()
            if (frame !== lastFrameId) {
              const d = l.diagnostics()
              log.frames.push({
                t: s.time,
                dt: prevDraw === undefined ? null : at - prevDraw,
                draws: v.engine._drawCalls.current,
                age: d.ageMs,
                ms: at,
                // Actual rendered-world poses, not a claim about the cause of a hitch.
                // Distinguish camera movement, an individual replica and a whole-frame gap.
                camera: [v.camera.position.x, v.camera.position.y, v.camera.position.z],
                player: [s.player.x, s.player.y, s.player.z],
                remote: [s.cars[1].x, s.cars[1].y, s.cars[1].z],
                retainedSnapshots: l.timeline.frames.length,
                farAheadMs: l.latest
                  ? 1000 * (l.timeline.cursor - (l.latest.clock - l.latest.countdown))
                  : null,
              })
              prevDraw = at
              lastFrameId = frame
            }
            if (s.player.groundSpeed > 1) log.moved = true
          }
          if (!s || s.time < 15) requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      },
      { i, rtc, port: rtc ? web.httpServer.address().port : undefined },
    )
    await act(p, 'net')
    if (rtc) {
      await act(p, 'direct')
      await p.locator('#visibility').selectOption('private')
    } else await p.locator('#endpoint').fill(srv.url)
    if (i) {
      await p.locator('#code').fill(await pages[0].locator('.pit code').innerText())
      await p.locator('#model').selectOption(String(i))
      await act(p, 'join')
    } else await act(p, 'create')
    await p.waitForSelector('.pit')
    console.log('Browser seat joined:', i + 1)
  }
  await pages[0].locator('#lobby-event').selectOption(String(event))
  await pages[0].locator('#lobby-bots').selectOption(String(bots))
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(
        ({ players, bots, event }) =>
          document.querySelector('#lobby-event')?.dataset.synced === String(event) &&
          document.querySelector('#lobby-bots')?.dataset.synced === String(bots) &&
          document.querySelectorAll('.pit-field li:not(.pit-open)').length === players + bots,
        { players, bots, event },
      ),
    ),
  )
  console.log('All browser lobbies agree:', players, 'human clients +', bots, 'bots.')
  await Promise.all(pages.map((p) => act(p, 'ready')))
  const dir = process.env.NS_SCREENSHOTS
  if (dir) {
    await mkdir(dir, { recursive: true })
    await pages[0].waitForFunction(() => window.nightTest?.state === 'driving')
    await pages[0].screenshot({ path: join(dir, 'six-car-start.png'), timeout: 10000 })
  }
  await Promise.all(
    pages.map((p) =>
      p.waitForFunction(() => window.nightTest?.session?.time >= 15, undefined, {
        timeout: 150000,
        polling: 300,
      }),
    ),
  )
  const logs = await Promise.all(pages.map((p) => p.evaluate(() => window.startLab)))
  for (const l of logs) {
    assert.equal(l.ids.filter((x) => !x[1]).length, players)
    assert.equal(l.ids.filter((x) => x[1]).length, bots)
    assert.equal(l.ready, 1)
    assert.ok(l.webGL >= 2 && l.moved && l.frames.some((f) => f.draws > 0), 'must actually move and render')
    assert.ok(
      l.net.length > 25 && l.frames.length > 10 && l.frames.some((f) => f.t > 14),
      'insufficient samples',
    )
  }
  assert.deepEqual(errors, [])
  const summary = logs.map((l, i) => {
    const moving = l.frames.filter((f) => f.t > 0),
      dt = moving.map((f) => f.dt).filter(Number.isFinite)
    return {
      seat: i,
      visibilityAtStart: l.visible,
      gpu: l.gpu,
      webGL: l.webGL,
      dimensions: l.dimensions,
      frames: stats(dt),
      framesOver33: dt.filter((x) => x > 33).length,
      framesOver50: dt.filter((x) => x > 50).length,
      snapshotAgeMs: stats(moving.map((f) => f.age)),
      deliveryMs: stats(l.net.map((f) => f.dt)),
      farPlayheadBeyondLatest: moving.filter((f) => Number.isFinite(f.farAheadMs) && f.farAheadMs > 0).length,
      retainedSnapshots: stats(moving.map((f) => f.retainedSnapshots)),
      rttMs: stats(l.net.map((f) => f.rtt)),
      jitterMs: stats(l.net.map((f) => f.jitter)),
      renderDrawCalls: stats(moving.map((f) => f.draws)),
      correctionOnReceiptM: stats(l.net.map((f) => f.snapM)),
      poseDistanceM: stats(l.net.map((f) => f.poseDistanceM)),
      impact: stats(l.net.map((f) => f.impact)),
      continuousCorrectionM: stats(l.corrections.map((x) => x[1])),
      acceptedSequenceGaps: l.net.at(-1).gaps,
      queueBytes: stats(l.net.map((f) => f.queue)),
      lane: l.net.at(-1).lane,
    }
  })
  await output(
    {
      mode: rtc ? 'rendered loopback WebRTC' : 'rendered localhost Colyseus',
      players,
      bots,
      event,
      host: srv?.report() ?? { tickMs: stats(logs[0].host.map((r) => r[2])) },
      clients: summary,
    },
    { host: srv?.trace, clients: logs },
  )
}
