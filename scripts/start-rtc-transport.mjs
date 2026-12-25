// Transport isolation, NOT a frame/FPS test: four real browser RTC peers,
// blank same-origin pages, no canvas/assets; the real room owns all motion.
import assert from 'node:assert/strict'
import { loopbackSocketsOnly, restrictLabRequests } from './start-lab-loopback.mjs'
import { players, bots, event, stats, output } from './start-lab.mjs'

const common033 = process.env.NS_COMMON033 === '1'
const rematch331 = process.env.NS_REMATCH331 === '1'
const targetClock = common033 ? 22 : 15
// Optional loopback-only TURN for headless environments that enumerate no ICE
// interfaces. The app still uses real PeerJS, SCTP and unmodified game transport.
const relayPort = Number(process.env.NS_TEST_TURN_PORT || 0)
const relayKey = process.env.NS_TEST_TURN_SECRET
assert.ok(!relayPort || (Number.isInteger(relayPort) && relayPort > 0 && relayPort <= 65535 && relayKey))
const iceConfig = relayPort
  ? { iceTransportPolicy: 'relay', iceServers: [{ urls: 'turn:127.0.0.1:' + relayPort + '?transport=udp', username: 'local-qa', credential: relayKey }] }
  : { iceServers: [] }
export async function rtcTransport(browser, origin, port, pages = [], errors = []) {
  assert.ok(!(common033 || rematch331) || players === 2, 'common/rematch scenario expects two humans')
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
      async ({ i, port, debug, common033,targetClock, iceConfig }) => {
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
          config: iceConfig,
        })
        const q = (window.rtcGrid = { starts: 0, ends: [], peers: [], log: [], policeSlots: 0, maxChase: 0, maxCordon: 0 })
        if (common033) {
          const { stock, models } = await import('/shared/catalog.ts')
          const { newLayer, readLayers } = await import('/shared/garageStudio.ts')
          q.garage = models.map((_,id) => { const b=stock(id); b.paint=i?'#9028c2':'#205dba'; b.rims=12; b.neon=42; b.hood=7; b.wing=8; b.mods.engine=i?2:3; b.layers=readLayers(Array.from({length:12},(_,k)=>({...newLayer(k),decal:24+k,placement:{u:(k-6)*.1,v:.2,angle:k*10,scale:1.1}}))); return b })
        }
        const PC = window.RTCPeerConnection
        window.RTCPeerConnection = class extends PC {
          constructor(...a) {
            super(...a)
            q.peers.push(this)
          }
        }
        const link = (q.link = new Link({
          grid: (code, lobby) => Object.assign(q, { code, lobby }),
          start: () => {q.starts++;q.rows=undefined},
          finish: (rows) => {q.rows=rows;q.ends.push(rows);clearInterval(q.loop)},
          disconnected: (why) => (q.reason = String(why || 'disconnected')),
        }))
        link.measure(true)
        const receive = link.receive.bind(link)
        let previous
        link.receive = (...args) => {
          const res = receive(...args),
            n = args[2],
            f = n.body
          if (n.type === 'frame' && !f.loading && link.latest === f && f.clock <= targetClock) {
            const now = performance.now(),
              d = link.diagnostics()
            if (common033 && f.police) { q.policeSlots=Math.max(q.policeSlots,f.police.length); q.maxChase=Math.max(q.maxChase,f.police.slice(0,2).filter(p=>p.enabled).length); q.maxCordon=Math.max(q.maxCordon,f.police.slice(2).filter(p=>p.enabled).length) }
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
      { i, port, debug: !!process.env.RTC_DEBUG, common033,targetClock, iceConfig },
    )
    const code = i ? await pages[0].evaluate(() => window.rtcGrid.code) : ''
    await p.evaluate(
      ({ code, i, event }) =>
        window.rtcGrid.link.connect({ code, model: i, event, server: '', publish: false, ...(window.rtcGrid.garage?{garage:window.rtcGrid.garage}: {}) }),
      { code, i, event },
    )
    await p.waitForFunction(() => !!window.rtcGrid?.code)
    console.log('RTC transport seat joined:', i + 1)
  }
  const each = (f, arg) => Promise.all(pages.map((p) => p.evaluate(f, arg)))
  const allWait = (f, arg, timeout=90000) =>
    Promise.all(pages.map((p) => p.waitForFunction(f, arg, { timeout, polling: 250 })))
  await pages[0].evaluate((b) => window.rtcGrid.link.setBots(b), bots)
  await allWait(
    ({ players, bots }) => {
      const l = window.rtcGrid.lobby.racers
      return l.length === players + bots && l.filter((r) => r.bot).length === bots
    },
    { players, bots },
  )
  if (common033) {
    // Actual ordered WebRTC admission sends the complete (max-size) garage directory in bounded per-car packets.
    await pages[0].evaluate(() => { const link=window.rtcGrid.link; link.setCommonCar(true); link.setPolice(true) })
    await allWait(() => window.rtcGrid.lobby.commonCar && window.rtcGrid.lobby.police)
    await pages[1].evaluate(() => window.rtcGrid.link.ready())
    await allWait(() => window.rtcGrid.lobby.racers[1].ready)
    await pages[0].evaluate(() => window.rtcGrid.link.changeModel({model:6,build:window.rtcGrid.garage[6]}))
    await allWait(() => { const r=window.rtcGrid.lobby.racers; return r.every(d=>d.model===6) && r[1].ready && !r[0].ready && r[0].build.paint==='#205dba' && r[1].build.paint==='#9028c2' && r.slice(2).every(b=>!b.build) })
    await pages[0].evaluate(() => window.rtcGrid.link.ready())
  } else await each(() => window.rtcGrid.link.ready())
  await allWait(() => window.rtcGrid.starts === 1)
  await each(() => {
    const q = window.rtcGrid
    q.drive()
    q.link.loaded()
  })
  if(rematch331){
    const before=await each(()=>({code:rtcGrid.code,owner:rtcGrid.lobby.owner,event:rtcGrid.lobby.event,commonCar:rtcGrid.lobby.commonCar,police:rtcGrid.lobby.police,drivers:rtcGrid.lobby.racers.map(({ready,...d})=>d)}))
    await allWait(()=>rtcGrid.ends.length===1,undefined,210000)
    const first=await each(()=>rtcGrid.ends[0])
    assert.deepEqual(first[0],first[1])
    assert.ok(first[0].some(d=>!d.failed))
    console.log('Real RTC first finish:',JSON.stringify(first[0]))
    await pages[1].evaluate(()=>rtcGrid.link.nextRace())
    await new Promise(r=>setTimeout(r,150))
    assert.ok(await pages[1].evaluate(()=>!!rtcGrid.link.s))
    await pages[0].evaluate(()=>rtcGrid.link.nextRace())
    await allWait(()=>!rtcGrid.link.s&&rtcGrid.lobby.racers.filter(d=>!d.bot).every(d=>!d.ready))
    const after=await each(()=>({code:rtcGrid.code,owner:rtcGrid.lobby.owner,event:rtcGrid.lobby.event,commonCar:rtcGrid.lobby.commonCar,police:rtcGrid.lobby.police,drivers:rtcGrid.lobby.racers.map(({ready,...d})=>d)}))
    assert.deepEqual(after,before)
    await each(()=>rtcGrid.link.ready())
    await allWait(()=>rtcGrid.starts===2&&rtcGrid.link.loading)
    await each(()=>{rtcGrid.drive();rtcGrid.link.loaded()})
    await allWait(()=>rtcGrid.ends.length===2,undefined,210000)
    const second=await each(()=>rtcGrid.ends[1])
    assert.deepEqual(second[0],second[1])
    assert.ok(second[0].some(d=>!d.failed))
    console.log('Real RTC second finish in same room:',JSON.stringify(second[0]))
  }else await allWait(t => window.rtcGrid.link.latest?.clock >= t || !!window.rtcGrid.reason,targetClock)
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
    return { starts: q.starts, reason: q.reason, channels, frames: q.log, time: q.link.latest?.clock, policeSlots:q.policeSlots, maxChase:q.maxChase, maxCordon:q.maxCordon, ownBuild:q.link.s?.player.build }
  })
  // Every remote seat must have genuinely exchanged SCTP data, not a mocked pipe.
  assert.deepEqual(errors, [])
  for (const r of readings) {
    assert.ok(
      !r.reason &&
        r.starts === (rematch331?2:1) &&
        r.time >= targetClock &&
        r.frames.length > 50 &&
        r.frames.some((f) => f.speed > 1),
    )
    if (players > 1) assert.ok(r.channels.some((c) => c.sent > 0) && r.channels.some((c) => c.received > 0))
  }
  if(common033) {
    for (const [i,r] of readings.entries()) {
      assert.equal(r.ownBuild.id,6); assert.equal(r.ownBuild.paint,i?'#9028c2':'#205dba'); assert.equal(r.ownBuild.layers.length,12)
      assert.equal(r.policeSlots,4); assert.equal(r.maxChase,2); assert.equal(r.maxCordon,2)
    }
    console.log('Real RTC: own 12-layer tuning, preserved readiness, two chase and two roadblock slots verified.')
  }
  await output(
    {
      mode: 'real browser RTC/loopback, no renderer',
      ice: relayPort ? 'local TURN relay' : 'direct',
      players,
      bots,
      event,
      clients: readings.map((r) => ({
        time: r.time,
        ...(common033?{model:r.ownBuild.id,paint:r.ownBuild.paint,policeSlots:r.policeSlots,maxChase:r.maxChase,maxCordon:r.maxCordon}:{}),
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
