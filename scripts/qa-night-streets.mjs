// npm run build; CHROME_PATH=/usr/bin/chromium node scripts/qa-night-streets.mjs
// The production scenario uses only the visible UI and a native audio node
// analyser. The deterministic road telemetry scenario uses an isolated page
// and the same graph, not a hidden API installed in the shipped game.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
import { measurePowertrains } from './powertrain-meter.mjs'
import { confirmFirstCareer } from './driver-entry.mjs'
let b, web, source
try {
  const port = Number(process.env.AUDIO_QA_PORT || 5314)
  web = await preview({ preview: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'error' })
  source = await createServer({
    server: { host: '127.0.0.1', port: port + 1, strictPort: true },
    logLevel: 'error',
    plugins: [
      {
        name: 'audio-test-page',
        configureServer(s) {
          s.middlewares.use('/meter-fixture', (_q, r) => {
            r.setHeader('Content-Type', 'text/html')
            r.end('<button>Start audio fixture</button>')
          })
        },
      },
    ],
  })
  await source.listen()
  b = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--mute-audio'],
  })
  const p = await b.newPage({ viewport: { width: 480, height: 320 } })
  p.setDefaultTimeout(90000)
  const issues = []
  p.on('pageerror', (e) => issues.push(e.message))
  await p.addInitScript(() => {
    window.measureNode = (node) => {
      const a = node.context.createAnalyser(),
        buf = new Float32Array(4096)
      a.fftSize = buf.length
      node.connect(a)
      return () => {
        a.getFloatTimeDomainData(buf)
        let e = 0,
          peak = 0
        for (const s of buf) {
          e += s * s
          peak = Math.max(peak, Math.abs(s))
        }
        return { rms: Math.sqrt(e / buf.length), peak }
      }
    }
    const real = AudioNode.prototype.connect
    AudioNode.prototype.connect = function (dest, ...args) {
      const result = real.call(this, dest, ...args)
      if (dest === this.context.destination && this instanceof GainNode) {
        const meter = window.measureNode(this)
        window.gameAudio = { ctx: this.context, meter }
      }
      return result
    }
  })
  await p.goto('http://127.0.0.1:' + port)
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  const action = (key) =>
    p
      .locator('[data-act="' + key + '"]')
      .first()
      .click()
  await action('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.selectOption('[data-opt=weather]', '3')
  await p.keyboard.press('Escape')
  await action('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('.hud')
  await p.keyboard.down('w')
  await p.waitForFunction(
    () => +document.querySelector('#speed')?.textContent > 20 && window.gameAudio?.meter().rms > 0.001,
  )
  const drive = await p.evaluate(() => ({
    ...window.gameAudio.meter(),
    speed: +document.querySelector('#speed').textContent,
  }))
  await p.keyboard.up('w')
  await p.keyboard.press('Escape')
  await p.waitForSelector('[data-act=resume]')
  await p.waitForFunction(() => window.gameAudio.ctx.state === 'suspended')
  const t = await p.evaluate(() => window.gameAudio.ctx.currentTime)
  await p.waitForTimeout(320)
  assert.equal(await p.evaluate(() => window.gameAudio.ctx.currentTime), t)
  await action('resume')
  await p.waitForFunction((t) => window.gameAudio.ctx.currentTime > t + 0.16, t)
  assert(drive.rms > 0.001 && drive.peak < 0.99)
  console.log('Production: real career, heavy rain, W, Esc, Continue', drive, 'pausedClockDelta=0')
  await p.goto('http://127.0.0.1:' + (port + 1) + '/meter-fixture')
  await p.click('button')
  const rows = await p.evaluate(async () => {
    const [{ Sound }, { settings }, { roads }, { stock, tune }, { places }] = await Promise.all([
      import('/src/audio.ts'),
      import('/src/settings.ts'),
      import('/shared/roads.ts'),
      import('/shared/catalog.ts'),
      import('/src/audio/nightStreets.ts'),
    ])
    const a = new Sound()
    await a.ctx.resume()
    const car = {
      ...roads[0].at(650),
      y: 1,
      speed: 28,
      groundSpeed: 28,
      lateral: 0,
      rpm: 4050,
      gear: 3,
      gearbox: {},
      build: stock(0),
      spec: tune(stock(0)),
      loads: [0, 0, 0, 0],
      nitroLevel: 0,
      slip: 0,
      water: [0, 0, 0, 0],
      impact: 0,
      braking: false,
    }
    const weather = { wet: 0, rain: 0 }
    Object.assign(settings, { engine: 0.65, world: 0.67, music: 0, police: 0, ui: 0 })
    a.levels(true)
    const road = a.city.rainfall
    const voices = a.city.surroundings.voices
    const monitors = Object.fromEntries(
      Object.entries({
        tire: road.treadAir.volume,
        spray: road.spray.volume,
        early: a.motor.firstReturns,
        echo: a.returnGain,
        world: a.buses.world,
        engine: a.buses.engine,
        traffic: a.traffic,
        master: a.output,
        ...Object.fromEntries(Object.entries(voices).map(([k, v]) => [k, v.level])),
      }).map(([k, v]) => [k, window.measureNode(v)]),
    )
    const rows = {}
    let traffic = []
    async function sample(label, ms = 1200) {
      const start = a.ctx.currentTime,
        readings = []
      while ((a.ctx.currentTime - start) * 1000 < ms) {
        const env = a.city.update(car, traffic, weather, false)
        a.motor.update(car, 0.62, false, 0, 0, env.wet, env.enclosed, env.bridge, false)
        a.levels()
        if ((a.ctx.currentTime - start) * 1000 > ms - 350)
          readings.push(Object.fromEntries(Object.entries(monitors).map(([k, f]) => [k, f()])))
        await new Promise((r) => setTimeout(r, 20))
      }
      const row = Object.fromEntries(
        Object.keys(monitors).map((k) => [
          k,
          +Math.sqrt(readings.reduce((n, r) => n + r[k].rms ** 2, 0) / readings.length).toFixed(6),
        ]),
      )
      row.peak = Math.max(...readings.map((r) => r.master.peak))
      rows[label] = row
    }
    try {
      await sample('dry')
      weather.wet = 0.86
      car.water = [0.7, 0.08, 0.55, 0.02]
      await sample('wet')
      car.slip = 0.86
      await sample('slide')
      car.groundSpeed = car.speed = 0
      await sample('park')
      car.speed = car.groundSpeed = 23
      car.slip = 0
      car.water = [0, 0, 0, 0]
      weather.wet = 0
      Object.assign(car, roads[0].at(758))
      await sample('tunnel')
      for (const key of ['city', 'plant', 'surf', 'ridge']) {
        Object.assign(car, places[key][0])
        await sample(key)
      }
      const pass = { ...car, build: stock(6), spec: tune(stock(6)), x: car.x + 7, z: car.z + 2 }
      traffic = [pass]
      await sample('pass')
      pass.build = stock(8)
      pass.spec = tune(pass.build)
      await sample('passVolf')
      traffic = []
      await sample('trafficGone')
      settings.world = 0
      await sample('worldMuted')
      settings.engine = 0
      await sample('muted')
    } finally {
      a.dispose()
    }
    return rows
  })
  console.table(rows)
  assert.equal(rows.dry.tire, 0)
  assert(rows.wet.tire > 0.0001 && rows.wet.spray > 0.0003)
  assert(rows.slide.tire > rows.wet.tire * 2)
  assert(rows.park.tire < 0.00005 && rows.park.spray < 0.00005)
  assert(rows.tunnel.early > 0.001 && rows.tunnel.echo > 0.001)
  assert(rows.dry.early < 0.00001)
  for (const k of ['city', 'plant', 'surf', 'ridge']) assert(rows[k][k] > 0.0003, k)
  assert(rows.pass.traffic > 0.0002 && rows.passVolf.traffic > 0.0002 && rows.trafficGone.traffic < 0.00005)
  assert.equal(rows.worldMuted.world, 0)
  assert(rows.worldMuted.engine > 0.0005)
  assert.equal(rows.muted.master, 0)
  for (const d of Object.values(rows)) assert(d.peak < 0.99)
  const fleet = await p.evaluate(measurePowertrains)
  console.table(fleet.rows)
  console.log(
    'Engine spectrum: 45 normalized pairs; nearest',
    fleet.nearest,
    'same-car repeat',
    fleet.repeatDb,
    'upgrade lift',
    fleet.upgradeLift,
  )
  assert.equal(fleet.rows.length, 10)
  assert(fleet.nearest.db > Math.max(0.4, fleet.repeatDb * 2))
  for (const row of fleet.rows) {
    assert(row.pull > row.cruise * 1.12 && row.exterior > row.cabin * 1.1, row.name)
    assert(row.shift > 0.001 && row.lift > 0.0002 && row.mute < 1e-6 && row.peak < 0.99, row.name)
  }
  assert(fleet.upgradeLift > fleet.rows[0].lift * 1.18)
  assert.deepEqual(issues, [])
} finally {
  await b?.close()
  await web?.close()
  await source?.close()
}
