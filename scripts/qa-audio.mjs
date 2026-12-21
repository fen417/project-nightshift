// Exercise actual Web Audio in the game, with no microphone/device recording.
// Read the summed output and each post-fader bus. The deterministic section
// pauses rendering and sends local telemetry to the unchanged audio graph.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { writeFile, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const web = await createServer({ server: { host: '127.0.0.1', port: 5207, strictPort: true } })
const browser = await chromium.launch({ headless: true, channel: process.env.CHANNEL || 'chrome' })
const page = await browser.newPage({ viewport: { width: 1300, height: 760 } })
const issues = []
page.on('pageerror', (e) => issues.push(e.stack))
page.on('console', (m) => {
  if (m.type() === 'error' || /DOMException|AudioContext.+not allowed/i.test(m.text()))
    issues.push(m.text().slice(-300))
})
try {
  await web.listen()
  await page.goto('http://127.0.0.1:5207/?qa')
  await page.click('[data-act="free"]')
  await page.waitForSelector('.hud')
  await page.waitForFunction(() => window.nightTest?.audio?.ctx.state === 'running', null, { timeout: 6500 })
  await page.evaluate(() => {
    const a = window.nightTest.audio
    const monitor = (node) => {
      const m = a.ctx.createAnalyser()
      m.fftSize = a.ctx.sampleRate > 96000 ? 16384 : 4096
      m.smoothingTimeConstant = 0
      node.connect(m)
      const arr = new Float32Array(m.fftSize)
      return () => {
        m.getFloatTimeDomainData(arr)
        let energy = 0,
          peak = 0,
          previous = 0,
          slope = 0
        for (const v of arr) {
          peak = Math.max(peak, Math.abs(v))
          energy += v * v
          slope += (v - previous) ** 2
          previous = v
        }
        const rms = Math.sqrt(energy / arr.length)
        return {
          rms: +rms.toFixed(6),
          peak: +peak.toFixed(6),
          slope: +Math.sqrt(slope / arr.length).toFixed(6),
        }
      }
    }
    const meters = Object.fromEntries(Object.entries(a.buses).map(([k, node]) => [k, monitor(node)]))
    const master = monitor(a.output)
    const splitter = a.ctx.createChannelSplitter(2)
    a.traffic.connect(splitter)
    const stereo = [0, 1].map((i) => {
      const node = a.ctx.createGain()
      splitter.connect(node, i, 0)
      return monitor(node)
    })
    window.readMeters = () => ({
      ...Object.fromEntries(Object.entries(meters).map(([k, m]) => [k, m().rms])),
      ...master(),
      left: stereo[0]().rms,
      right: stereo[1]().rms,
    })
  })
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.nightTest?.session?.player.speed > 10)
  await page.keyboard.up('w')
  const drive = await page.evaluate(async () => {
    const readings = []
    for (let i = 0; i < 18; i++) {
      readings.push(window.readMeters())
      await new Promise((resolve) => setTimeout(resolve, 16))
    }
    return Object.fromEntries(
      Object.keys(readings[0]).map((k) => [k, Math.max(...readings.map((v) => v[k]))]),
    )
  })
  console.log('Drive', drive)
  assert.ok(drive.engine > 0.002 && drive.world > 0.0001 && drive.music > 0.0001 && drive.rms > 0.002)
  await page.keyboard.press('Escape')
  await page.waitForFunction(() => window.nightTest.audio.ctx.state === 'suspended')
  const clock = () => page.evaluate(() => window.nightTest.audio.ctx.currentTime)
  const at = await clock()
  await page.waitForTimeout(310)
  const hold = await clock()
  assert.ok(Math.abs(hold - at) < 0.01, 'audio clock moved in pause')
  await page.click('[data-act="resume"]')
  await page.waitForFunction((t) => window.nightTest.audio.ctx.currentTime > t + 0.14, at)
  const report = await page.evaluate(async () => {
    const g = window.nightTest,
      a = g.audio
    const { settings } = await import('/src/settings.ts')
    const { stock, tune } = await import('/shared/catalog.ts')
    const { Weather } = await import('/shared/weather.ts')
    const { WiperMotor } = await import('/src/rendering/wiperMotor.ts')
    const { shelter } = await import('/shared/shelter.ts')
    const { ring, roads } = await import('/shared/roads.ts')
    const { Run, events } = await import('/shared/race.ts')
    g.suspend()
    await a.ctx.suspend()
    await a.ctx.resume()
    const wiper = new WiperMotor()
    const sampleRate = a.ctx.sampleRate
    const run = new Run(events[11])
    const rows = []
    const road = ring.at(120)
    const vehicle = (i, x, z) => {
      const b = stock(i)
      return {
        ...road,
        x,
        z,
        y: 0,
        yaw: 0,
        build: b,
        spec: tune(b),
        rpm: 4460,
        gear: 3,
        speed: 27,
        lateral: 0,
        gearbox: {},
        loads: [3300, 3300, 3300, 3300],
        impact: 0,
        slip: 0,
        braking: false,
      }
    }
    const car = vehicle(0, road.x, road.z)
    let weather = new Weather(3),
      gas = 0.81,
      cabin = false,
      cars = [car]
    const sample = async (label, duration = 0.45, ui = false) => {
      const start = a.ctx.currentTime
      let last = start,
        peak = 0
      const watchdog = performance.now()
      let cue = -1,
        wiping = 0
      const readings = []
      while (a.ctx.currentTime - start < duration) {
        await new Promise((r) => setTimeout(r, 15))
        const t = a.ctx.currentTime
        if (performance.now() - watchdog > 5000) throw Error('Audio clock stalled')
        wiper.step(t - last, weather.rain * (1 - shelter(car.x, car.z)), car.speed)
        last = t
        a.update(car, cars, weather, gas, cabin, 0, { wiper, clock: t, run })
        if (ui && Math.floor((t - start) * 5) !== cue) {
          cue = Math.floor((t - start) * 5)
          a.cue(723, 0.32, 0.41, 653)
        }
        const meter = window.readMeters()
        if (t - start > 0.29) readings.push(meter)
        peak = Math.max(peak, meter.peak)
        wiping = Math.max(wiping, a.city.wiper.gain.value)
      }
      const row = {
        label,
        ...Object.fromEntries(
          Object.keys(readings[0]).map((k) => [
            k,
            +Math.sqrt(readings.reduce((sum, v) => sum + v[k] ** 2, 0) / readings.length).toFixed(6),
          ]),
        ),
        wiping: +wiping.toFixed(3),
        windowPeak: peak,
        echo: +a.returnGain.gain.value.toFixed(3),
        rainGain: +a.rain.gain.value.toFixed(3),
      }
      rows.push(row)
      return row
    }
    const set = (key, volume = 1) => {
      for (const channel in a.buses) settings[channel] = !key || key === channel ? volume : 0
    }
    set('none')
    await sample('silent', 0.57)
    for (const key of ['engine', 'world', 'music', 'ui']) {
      set(key)
      await sample(key, 0.67, true)
    }
    set('engine')
    await sample('outside', 0.73)
    cabin = true
    await sample('cabin', 0.73)
    cabin = false
    for (let i = 0; i < 10; i++) {
      Object.assign(car, vehicle(i, road.x, road.z))
      await sample(car.spec.name, 0.42)
    }
    car.build.mods.turbo = 3
    car.build.mods.exhaust = 3
    gas = 1
    await sample('tune', 0.52)
    gas = 0
    car.braking = true
    car.slip = 0.91
    await sample('lift and skid', 0.48)
    gas = 1
    car.slip = 0
    car.braking = false
    Object.assign(car, ring.at(757))
    set('world')
    await sample('inside tunnel', 0.81)
    Object.assign(car, roads[2].at(296))
    await sample('rail', 0.57)
    cabin = true
    Object.assign(car, road)
    await sample('rain on glass', 1.01)
    Object.assign(car, roads[4].at(343))
    await sample('harbour', 0.73)
    Object.assign(car, roads[6].at(77))
    await sample('market', 0.73)
    cabin = false
    weather = new Weather(0)
    Object.assign(car, vehicle(2, road.x, road.z))
    const pass = vehicle(1, car.x - 5, car.z)
    cars = [car, pass]
    await sample('pass left', 0.69)
    pass.x += 10
    await sample('pass right', 0.69)
    cars = [car]
    await sample('traffic gone', 0.63)
    set('')
    car.slip = 1
    car.impact = 1
    car.speed = 64
    car.rpm = 7360
    car.gear = 6
    car.build.mods.turbo = 3
    car.build.mods.engine = 3
    car.build.mods.exhaust = 3
    car.build.mods.intake = 3
    weather = new Weather(3)
    run.progress = run.event.length * 0.94
    cars = [car, pass, vehicle(4, car.x - 4, car.z), vehicle(5, car.x, car.z + 6)]
    await sample('all at 100%', 1.35, true)
    for (let i = 0; i < 8; i++) {
      a.start()
      a.update(car, cars, weather, 1, false, 2, { run })
    }
    await sample('restart', 0.82)
    const voices = a.city.cars.length
    const live = a.active.size
    g.stop()
    a.dispose()
    a.dispose()
    for (let i = 0; i < 100 && a.ctx.state !== 'closed'; i++) await new Promise((r) => setTimeout(r, 10))
    return { sampleRate, rows, voices, live, disposed: a.ctx.state }
  })
  console.log('AudioContext Hz', report.sampleRate, 'pause movement', hold - at)
  console.table(report.rows)
  if (process.env.CAPTURES) {
    await mkdir(process.env.CAPTURES, { recursive: true })
    await writeFile(
      join(process.env.CAPTURES, 'audio.json'),
      JSON.stringify({ drive, paused: hold - at, ...report }, null, 2),
    )
  }
  const row = (label) => report.rows.find((r) => r.label === label)
  for (const channel of ['engine', 'world', 'music', 'ui']) {
    const r = row(channel)
    assert.ok(r.rms > 0.0005 && r[channel] > 0.0005, 'silent ' + channel)
    for (const other of ['engine', 'world', 'music', 'ui'])
      if (channel !== other) assert.equal(r[other], 0, 'leak ' + other)
  }
  assert.equal(row('silent').rms, 0)
  assert.ok(row('outside').engine > row('cabin').engine * 1.1)
  assert.ok(row('outside').slope > row('cabin').slope * 1.13, 'high frequencies should be muffled inside')
  for (const label of [
    'Sora R',
    'Pico S',
    'Kestrel V8',
    'Terra X',
    'Oria LX',
    'Velis GT',
    'Ion Z10',
    'Yarix SCP-10',
    'Volf Plus',
    'Koralla Verto',
  ])
    assert.ok(row(label).engine > 0.02, 'missing engine signal on ' + label)
  assert.ok(row('inside tunnel').echo > 0.49 && row('inside tunnel').rainGain < 0.04)
  assert.ok(row('rail').rainGain < 0.08)
  assert.ok(row('rain on glass').world > 0.0005 && row('rain on glass').wiping > 0.06)
  assert.ok(row('pass left').left > row('pass left').right * 1.09)
  assert.ok(row('pass right').right > row('pass right').left * 1.09)
  assert.ok(row('traffic gone').left < 0.00001 && row('traffic gone').right < 0.00001)
  for (const r of report.rows)
    assert.ok(Number.isFinite(r.rms) && r.windowPeak < 0.99, 'clipping in ' + r.label)
  assert.equal(report.voices, 3)
  assert.ok(report.live < 58)
  assert.equal(report.disposed, 'closed')
  assert.deepEqual(issues, [])
} finally {
  if (issues.length) console.error(issues)
  await browser.close()
  await web.close()
}
