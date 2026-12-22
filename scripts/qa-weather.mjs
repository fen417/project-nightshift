// Inspect real scene inputs before tone mapping, plus the composed frame.
// Let the motor approach each pose through its public step method.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const capture = process.env.CAPTURES
if (capture) await mkdir(capture, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: process.env.CHANNEL || 'chrome' })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5193, strictPort: true } })
const viewport = { width: 1440, height: 810 }
const p = await browser.newPage({ viewport })
const errors = []
p.on('pageerror', (e) => errors.push(e.stack))
p.on('console', (m) => {
  if (
    m.type() === 'error' ||
    /built-in vehicle LOD|INVALID_OPERATION|GL_INVALID|framebuffer incomplete/i.test(m.text())
  ) {
    errors.push(m.text().slice(-500))
    console.error(errors.at(-1))
  }
})
try {
  await vite.listen()
  await p.goto('http://127.0.0.1:5193/?qa')
  await p.click('[data-act=free]')
  await p.waitForSelector('.hud')
  const hardware = await p.evaluate(async () => {
    const { settings } = await import('/src/settings.ts')
    const { stock } = await import('/shared/catalog.ts')
    const { Weather } = await import('/shared/weather.ts')
    const { roads } = await import('/shared/roads.ts')
    const { shelter } = await import('/shared/shelter.ts')
    const g = window.nightTest
    settings.adaptive = false
    settings.weather = 3
    g.suspend()
    window.setup = async ({
      car = 0,
      quality = 2,
      at = 5,
      camera = 1,
      mode = 3,
      extreme = 0,
      enabled = true,
      back = false,
      ri = 0,
      fallback = false,
    }) => {
      Object.assign(settings, {
        quality,
        weather: mode,
        windscreen: enabled,
        cabinFov: [70, 55, 88][extreme],
        seatHeight: [0, -0.045, 0.05][extreme],
        seatDepth: [0, -0.075, 0.1][extreme],
      })
      const v = g.view
      v.cameraIndex = camera
      v.look = back
      if (g.session.player.build.id !== car) {
        await g.start(stock(car))
        g.suspend()
      }
      const caps = v.engine.getCaps(),
        available = caps.textureHalfFloatRender
      if (fallback) caps.textureHalfFloatRender = false
      try {
        v.quality()
      } finally {
        caps.textureHalfFloatRender = available
      }
      const s = g.session
      s.weather = new Weather(mode)
      s.player.reset(roads[ri].at(at))
      v.snap(s.player)
      const render = (dt) => {
        v.render(dt, s.cars, s.weather)
        g.hud.update(s, v)
      }
      const frames = async (n, dt) => {
        for (let i = 0; i < n; i++) {
          await new Promise(requestAnimationFrame)
          render(dt)
        }
      }
      for (let i = 0; !v.vehicles[0].exterior && i < 140; i++) await frames(1, 0.01)
      if (!v.vehicles[0].exterior) throw Error('GLB did not load')
      await frames(10, 0.06)
      const player = v.vehicles[0],
        driver = player.driver
      if (!driver || driver.hands.parent !== player.steer || driver.arms.length !== 2)
        throw Error('steering rig missing')
      if ([driver.hands, ...driver.arms].some((m) => m.isEnabled() !== (camera === 1 && !back)))
        throw Error('driver visible in wrong view')
      if (v.vehicles.slice(1).some((other) => other.driver)) throw Error('duplicate driver')
      const m = v.vehicles[0].screen.motor
      const cover = shelter(s.player.x, s.player.z)
      window.pose = async (phase) => {
        for (let i = 0; i < 750; i++) {
          if (m.film > 0.95 && Math.abs(m.phase - phase) < 0.011) break
          m.step(0.01, s.weather.rain * (1 - cover), 0)
        }
        await frames(3, 0)
      }
      await window.pose(0.29)
      window.sample = async () => {
        const first = v.lens.passes[0],
          input = first.inputTexture.texture
        const pixels = await v.engine._readTexturePixels(input, first.width, first.height)
        const scale = pixels instanceof Uint8Array ? 1 / 255 : 1
        let glass = 0,
          drops = 0,
          peak = 0,
          bottom = 0,
          hot = 0,
          invalid = 0
        for (let i = 0; i < pixels.length; i += 4) {
          const alpha = pixels[i + 3] * scale
          const val = Math.max(pixels[i], pixels[i + 1], pixels[i + 2]) * scale
          if (!Number.isFinite(val + alpha)) invalid++
          peak = Math.max(peak, val)
          if (val > 1.005) hot++
          if (alpha < 0.69) {
            glass++
            if (alpha > 0.036) drops++
            // The low corners include side glass at 88 degrees. Probe
            // the central instrument cluster, which is always inside.
            const x = ((i / 4) % first.width) / first.width
            if (i < pixels.length * 0.24 && x > 0.33 && x < 0.67) bottom++
          }
        }
        return {
          car: s.player.spec.name,
          mode,
          quality,
          camera,
          hdr: v.lens.hdr,
          type: input.type,
          samples: first.samples,
          size: first.width + 'x' + first.height,
          passes: v.camera._postProcesses.filter(Boolean).length,
          slots: v.camera._postProcesses.length,
          resident: v.engine.postProcesses.length,
          peak: +peak.toFixed(3),
          hot,
          invalid,
          glass,
          drops,
          bottom,
          cover: +cover.toFixed(3),
          phase: +m.phase.toFixed(3),
          film: +m.film.toFixed(3),
          active: v.lens.glass,
          rain: v.rain.mesh.isEnabled(),
          rear: v.rear.enabled,
        }
      }
      return window.sample()
    }
    return {
      renderer: g.view.engine.getGlInfo().renderer,
      hdr: ['textureHalfFloat', 'textureHalfFloatRender', 'textureHalfFloatLinearFiltering'].every(
        (k) => g.view.engine.getCaps()[k],
      ),
    }
  })
  console.log(hardware)
  const rows = []
  const grab = async (name, data = {}) => {
    const row = await p.evaluate(
      (d) => (typeof d === 'number' ? window.pose(d).then(window.sample) : window.setup(d)),
      data,
    )
    rows.push({ name, ...row })
    if (capture) await p.screenshot({ path: join(capture, name + '.jpg'), quality: 94 })
    return row
  }
  const first = await grab('cabin')
  console.log(first)
  const parked = await grab('park', 0.99)
  const sweep = await grab('sweep', 0.5)
  const off = await grab('off', { enabled: false })
  const tunnel = await grab('tunnel', { at: 751 })
  const dry = await grab('dry', { mode: 0 })
  const chase = await grab('avenue', { at: 153, camera: 0 })
  const back = await grab('rear', { back: true })
  const scopes = []
  const fleet = await p.evaluate(async () => (await import('/shared/catalog.ts')).models.length)
  for (let i = 0; i < fleet; i++)
    for (let extreme = 0; extreme < 3; extreme++)
      scopes.push(await grab('model-' + i + '-' + extreme, { car: i, extreme }))
  for (const quality of [0, 1, 3, 0, 2]) await grab('quality-' + quality, { quality })
  const fallback = await grab('fallback', { quality: 3, fallback: true })
  assert.equal(fallback.hdr, false)
  assert.equal(fallback.type, 0)
  await p.setViewportSize({ width: 390, height: 844 })
  const phone = await grab('phone')
  await p.setViewportSize({ width: 2560, height: 1080 })
  const wide = await grab('wide')
  console.table(
    rows.map(({ name, quality, size, peak, hot, glass, drops, bottom, active }) => ({
      name,
      quality,
      size,
      peak,
      hot,
      glass,
      drops,
      bottom,
      active,
    })),
  )
  if (capture) await writeFile(join(capture, 'weather.json'), JSON.stringify({ hardware, rows }, null, 2))
  assert.deepEqual(errors, [])
  assert.equal(first.hdr, hardware.hdr)
  assert.ok(!first.hdr || (first.hot > 100 && first.peak > 1.15))
  for (const row of rows) {
    assert.equal(row.invalid, 0)
    assert.ok(row.slots <= 5)
    assert.equal(row.passes, row.resident)
    assert.equal(row.passes, row.quality ? 5 : 2)
    assert.equal(row.type, row.hdr ? 2 : 0)
    if (row.quality < 2) assert.equal(row.hdr, false)
    if (!row.hdr) assert.equal(row.samples, 1)
    assert.ok([1, 2, 4].includes(row.samples))
    if (row.quality < 3) assert.ok(row.samples <= 2)
  }
  for (const row of [first, parked, sweep, ...scopes])
    assert.ok(row.active && row.glass > 120000 && row.drops > 300 && row.bottom === 0, JSON.stringify(row))
  assert.ok(parked.drops < first.drops * 0.85, 'the return stroke should clear water')
  assert.ok(!tunnel.active && tunnel.cover > 0.98 && tunnel.film < 0.01)
  assert.ok(!dry.active && !dry.rain)
  assert.ok(!off.active && !off.drops)
  assert.ok(chase.rain && !chase.active && !chase.rear)
  assert.ok(!back.active && !back.rear)
  assert.ok(phone.active && !phone.rear)
  assert.ok(wide.active && wide.rear)
} finally {
  await browser.close()
  await vite.close()
}
