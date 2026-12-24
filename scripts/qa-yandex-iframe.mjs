// Secure local two-origin sandbox, no Yandex account, external services, audio
// or renderer. Real production Link + Colyseus or PeerJS, no mocked race.
import assert from 'node:assert/strict'
import { createServer as httpsServer } from 'node:https'
import { request as httpRequest } from 'node:http'
import { once } from 'node:events'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { WebSocketServer } from 'ws'
import { lab, stats, output, checkout, players, bots, event } from './start-lab.mjs'
import { loopbackSocketsOnly, restrictLabRequests } from './start-lab-loopback.mjs'
const rtc = process.argv.includes('--rtc'),
  finish = process.argv.includes('--finish'),
  compact = process.argv.includes('--compact')
const dir = await mkdtemp(join(tmpdir(), 'nightshift-iframe-'))
const key = join(dir, 'key.pem'),
  cert = join(dir, 'cert.pem')
execFileSync(
  'openssl',
  [
    'req',
    '-x509',
    '-newkey',
    'rsa:2048',
    '-nodes',
    '-keyout',
    key,
    '-out',
    cert,
    '-days',
    '1',
    '-subj',
    '/CN=127.0.0.1',
    '-addext',
    'subjectAltName=IP:127.0.0.1',
  ],
  { stdio: 'ignore' },
)
const tls = { key: await readFile(key), cert: await readFile(cert) }
const listen = async (s) => {
  s.listen(0, '127.0.0.1')
  await once(s, 'listening')
  return s.address().port
}
const room = rtc ? null : await lab()
let signal, endpoint, web, parent, browser
const pages = [],
  errors = [],
  violations = [],
  wsObserved = [],
  signalCounts = { connected: 0, offer: 0, answer: 0, candidate: 0 }
async function websocketProxy(srv, target) {
  srv.on('upgrade', (req, socket, head) => {
    const up = httpRequest(target, { method: req.method, path: req.url, headers: req.headers })
    up.on('upgrade', (res, other, rest) => {
      socket.write(
        'HTTP/1.1 ' +
          res.statusCode +
          ' ' +
          (res.statusMessage || '') +
          '\r\n' +
          res.rawHeaders.reduce((a, x, i) => a + (i % 2 ? ': ' + x + '\r\n' : x), '') +
          '\r\n',
      )
      if (head.length) other.write(head)
      if (rest.length) socket.write(rest)
      socket.pipe(other).pipe(socket)
      socket.on('error', () => other.destroy())
      other.on('error', () => socket.destroy())
    })
    up.on('response', (res) => {
      res.resume()
      socket.destroy()
    })
    up.on('error', () => socket.destroy())
    up.end()
  })
}
try {
  const backend = room ? room.url.replace('ws://', 'http://') : null
  endpoint = httpsServer(tls, (req, res) => {
    if (!backend) {
      res.writeHead(404)
      res.end()
      return
    }
    const upstream = httpRequest(
      backend,
      { method: req.method, path: req.url, headers: req.headers },
      (r) => {
        res.writeHead(r.statusCode, r.headers)
        r.pipe(res)
      },
    )
    upstream.on('error', () => {
      res.writeHead(502)
      res.end()
    })
    req.pipe(upstream)
  })
  const port = await listen(endpoint),
    api = 'https://127.0.0.1:' + port,
    wss = 'wss://127.0.0.1:' + port
  if (room) {
    await websocketProxy(endpoint, backend)
    process.env.VITE_NIGHTSHIFT_SERVER = wss
  } else {
    process.env.VITE_NIGHTSHIFT_PEER_SIGNAL = wss
    delete process.env.VITE_NIGHTSHIFT_PEER_PUBLIC
    delete process.env.VITE_NIGHTSHIFT_STUN_URLS
    signal = new WebSocketServer({ server: endpoint })
    const peers = new Map()
    signal.on('connection', (ws, req) => {
      const id = new URL(req.url, api).searchParams.get('id')
      peers.set(id, ws)
      signalCounts.connected++
      ws.send(JSON.stringify({ type: 'OPEN' }))
      ws.on('message', (raw) => {
        const m = JSON.parse(raw.toString())
        if (['OFFER', 'ANSWER', 'CANDIDATE', 'LEAVE'].includes(m.type)) {
          if (m.type !== 'LEAVE') signalCounts[m.type.toLowerCase()]++
          peers.get(m.dst)?.send(JSON.stringify({ ...m, src: id }))
        }
      })
      ws.on('close', () => peers.delete(id))
    })
  }
  web = await createServer({
    root: checkout,
    mode: 'yandex',
    cacheDir: join(tmpdir(), 'nightshift-yandex-iframe-vite'),
    server: { host: '127.0.0.1', port: 0, https: tls, watch: null, hmr: false },
    plugins: [
      {
        name: 'secure-iframe-transport-fixture',
        configureServer(s) {
          s.middlewares.use('/embed-qa', (_, res) => {
            res.setHeader('Content-Type', 'text/html')
            // This is a controlled test policy, NOT Yandex's actual headers.
            res.setHeader(
              'Content-Security-Policy',
              "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' " +
                api +
                ' ' +
                wss,
            )
            res.end('<!doctype html><title>Embedded game transport QA</title>')
          })
        },
      },
    ],
  })
  await web.listen()
  const gameOrigin = 'https://127.0.0.1:' + web.httpServer.address().port
  parent = httpsServer(tls, (_, res) => {
    res.setHeader('Content-Type', 'text/html')
    res.end(
      '<!doctype html><title>Local portal fixture</title>' +
        Array.from(
          { length: compact ? players : 1 },
          (_, i) =>
            '<iframe id="game' +
            i +
            '" sandbox="allow-scripts allow-same-origin" src="' +
            gameOrigin +
            '/embed-qa"></iframe>',
        ).join(''),
    )
  })
  const portal = 'https://127.0.0.1:' + (await listen(parent))
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      '--allow-loopback-in-peer-connection',
      '--disable-dev-shm-usage',
      '--disable-background-timer-throttling',
      '--disable-renderer-backgrounding',
      '--disable-backgrounding-occluded-windows',
      // Isolated certificate and loopback-only requests. Never run against the public web.
      '--ignore-certificate-errors',
    ],
  })
  const each = (f, arg) => Promise.all(pages.map((p) => p.frame.evaluate(f, arg)))
  const allWait = (f, arg, ms = 90000) =>
    Promise.all(pages.map((p) => p.frame.waitForFunction(f, arg, { timeout: ms, polling: 250 })))
  let common
  for (let i = 0; i < players; i++) {
    const p = compact && common ? common : await browser.newPage({ ignoreHTTPSErrors: true })
    if (!compact || !common) {
      await p.addInitScript(loopbackSocketsOnly)
      await p.addInitScript(() =>
        document.addEventListener('securitypolicyviolation', (e) => {
          console.warn('QA_CSP:' + e.violatedDirective + ':' + new URL(e.blockedURI, location.href).origin)
        }),
      )
      await restrictLabRequests(p)
      p.on('pageerror', (e) => errors.push(String(e)))
      p.on('console', (m) => {
        if (m.text().startsWith('QA_CSP:')) violations.push(m.text())
      })
      p.on('websocket', (ws) => wsObserved.push(new URL(ws.url()).origin))
      await p.goto(portal)
      if (compact) common = p
    }
    const frame = await (await p.locator('#game' + (compact ? i : 0)).elementHandle()).contentFrame()
    pages.push({ p, frame })
    await frame.waitForLoadState('domcontentloaded')
    const ctx = await frame.evaluate(
      async ({ i, rtc }) => {
        const [{ Link }, { endpoints }, { autopilot }] = await Promise.all([
          import('/src/client.ts'),
          import('/src/multiplayer/endpoints.ts'),
          import('/shared/race.ts'),
        ])
        const q = (window.iframeLab = {
          starts: 0,
          log: [],
          samples: [],
          peers: [],
          context: {
            secure: isSecureContext,
            embedded: window !== window.top,
            origin: location.origin,
            policy: endpoints.yandex,
            peerEnabled: endpoints.peerEnabled,
            serverEnabled: endpoints.serverEnabled,
          },
          reason: '',
        })
        if (rtc && typeof RTCPeerConnection === 'function') {
          const PC = RTCPeerConnection
          window.RTCPeerConnection = class extends PC {
            constructor(...a) {
              super(...a)
              q.peers.push(this)
            }
          }
        }
        const link = (q.link = new Link({
          grid: (code, lobby) => Object.assign(q, { code, lobby }),
          start: () => q.starts++,
          finish: (rows) => (q.rows = rows),
          disconnected: (why) => (q.reason = String(why || 'disconnected')),
        }))
        link.measure(true)
        const recv = link.receive.bind(link)
        let previous
        link.receive = (...args) => {
          const res = recv(...args),
            n = args[2],
            f = n.body
          if (n.type === 'frame' && !f.loading && link.latest === f && f.clock <= 15) {
            const now = performance.now(),
              d = link.diagnostics()
            q.log.push({
              t: f.clock,
              dt: previous == null ? null : now - previous,
              lane: d.lane,
              queue: d.queueBytes,
              rtt: d.rttMs,
              traffic: f.traffic?.length || 0,
              speed: f.states.find((c) => c.id === link.self).speed,
            })
            if (f.seq % 25 === 0) q.samples.push({ seq: f.seq, traffic: f.traffic })
            previous = now
          }
          return res
        }
        q.drive = () => {
          let then = performance.now(),
            acc = 0
          q.timer = setInterval(() => {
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
        return q.context
      },
      { i, rtc },
    )
    assert.ok(ctx.secure && ctx.embedded && ctx.policy && ctx.origin === gameOrigin)
    assert.ok(rtc ? ctx.peerEnabled : ctx.serverEnabled)
    const code = i ? await pages[0].frame.evaluate(() => window.iframeLab.code) : ''
    await frame.evaluate(
      ({ code, i, event, server }) =>
        window.iframeLab.link.connect({ code, model: i, event, server, publish: false }),
      { code, i, event, server: rtc ? '' : wss },
    )
    await frame.waitForFunction(() => !!window.iframeLab.code, undefined, { timeout: 30000, polling: 250 })
    console.log('Embedded secure seat joined:', i + 1)
  }
  await pages[0].frame.evaluate((b) => window.iframeLab.link.setBots(b), bots)
  await allWait(
    ({ players, bots }) => {
      const r = window.iframeLab.lobby.racers
      return r.length === players + bots && r.filter((x) => x.bot).length === bots
    },
    { players, bots },
  )
  await each(() => window.iframeLab.link.ready())
  await allWait(() => window.iframeLab.starts === 1)
  for (const { frame } of pages.slice(0, -1)) await frame.evaluate(() => window.iframeLab.link.loaded())
  await allWait(
    (n) =>
      window.iframeLab.link.latest?.loaded === n &&
      window.iframeLab.link.loading &&
      window.iframeLab.link.latest.clock === 0,
    players - 1,
  )
  console.log('Loading barrier held at zero with', players - 1, '/', players, 'ready')
  await pages.at(-1).frame.evaluate(() => window.iframeLab.link.loaded())
  await each(() => window.iframeLab.drive())
  await allWait(
    () => window.iframeLab.link.latest?.clock >= 15 || !!window.iframeLab.reason,
    undefined,
    120000,
  )
  const readings = await each(async () => {
    const q = window.iframeLab
    const channels = []
    for (const pc of q.peers)
      for (const s of (await pc.getStats()).values())
        if (s.type === 'data-channel')
          channels.push({ label: s.label, sent: s.messagesSent, received: s.messagesReceived })
    return {
      context: q.context,
      starts: q.starts,
      reason: q.reason,
      clock: q.link.latest?.clock,
      seatCount: q.link.order.length,
      carCount: q.link.s?.cars.length,
      frames: q.log,
      samples: q.samples,
      channels,
    }
  })
  assert.deepEqual(errors, [])
  assert.deepEqual(violations, [])
  const observed = new Map()
  for (const r of readings) {
    assert.ok(
      !r.reason &&
        r.starts === 1 &&
        r.clock >= 15 &&
        r.seatCount === players + bots &&
        r.carCount > r.seatCount,
    )
    assert.ok(
      r.frames.length >= 40 &&
        r.frames.some((x) => x.speed > 1) &&
        r.frames.every((x) => x.traffic >= 2 && x.traffic <= 4),
    )
    if (rtc && players > 1)
      assert.ok(r.channels.some((c) => c.sent > 0) && r.channels.some((c) => c.received > 0))
    for (const s of r.samples) {
      if (observed.has(s.seq)) assert.deepEqual(s.traffic, observed.get(s.seq).traffic)
      else observed.set(s.seq, { traffic: s.traffic, count: 0 })
      observed.get(s.seq).count++
    }
  }
  const matching = [...observed.values()].filter((s) => s.count === players).length
  assert.ok(matching >= 2)
  console.log(
    'First 15 seconds verified:',
    JSON.stringify({
      players,
      bots,
      matching,
      civilians: readings[0].frames[0].traffic,
      intervals: readings.map((r) => stats(r.frames.map((f) => f.dt))),
      compact,
    }),
  )
  let podium = false
  if (finish) {
    await allWait(() => !!window.iframeLab.rows, undefined, 180000)
    const rows = await each(() => window.iframeLab.rows)
    for (const r of rows) {
      assert.deepEqual(r, rows[0])
      assert.equal(r.length, players + bots)
    }
    podium = true
  }
  await output(
    {
      mode: rtc ? 'embedded real PeerJS/RTC' : 'embedded real Colyseus/WSS',
      secure: true,
      compact,
      players,
      bots,
      event,
      matching,
      wsConnections: wsObserved.length,
      podium,
      signalCounts,
      host: room?.report(),
      clients: readings.map((r) => ({
        clock: r.clock,
        frames: r.frames.length,
        civilians: r.frames[0].traffic,
        deliveryMs: stats(r.frames.map((x) => x.dt)),
        queue: stats(r.frames.map((x) => x.queue)),
        rttMs: stats(r.frames.map((x) => x.rtt)),
        channels: r.channels,
      })),
    },
    { clients: readings, host: room?.trace },
  )
} catch (e) {
  console.error('FAILED', String(e), { signalCounts, errors, violations, wsObserved })
  for (const { frame } of pages) {
    console.error(
      'seat',
      await frame
        .evaluate(() => {
          const q = window.iframeLab
          return {
            context: q?.context,
            reason: q?.reason,
            joined: !!q?.code,
            starts: q?.starts,
            clock: q?.link.latest?.clock,
            rtc: q?.peers.map((p) => ({ ice: p.iceConnectionState, gather: p.iceGatheringState })),
          }
        })
        .catch((e) => String(e)),
    )
  }
  throw e
} finally {
  await browser?.close()
  await web?.close()
  parent?.close()
  endpoint?.close()
  signal?.close()
  await room?.close()
  await rm(dir, { recursive: true, force: true })
}
