import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { confirmPilotName } from './driver-entry.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const dir = process.env.NS_VEHICLE_OUTPUT || join(tmpdir(), 'ns35-vehicle-qa')
mkdirSync(dir, { recursive: true })
const server = await createServer({
  root: process.cwd(),
  cacheDir: join(tmpdir(), 'ns35-veh-vite-parity'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args:
      process.env.NS_SOFTWARE_GL === '1'
        ? [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--disable-dev-shm-usage',
          ]
        : [],
  })
  const page = await browser.newPage({
    viewport: {
      width: Number(process.env.NS_VEHICLE_WIDTH) || 640,
      height: Number(process.env.NS_VEHICLE_HEIGHT) || 360,
    },
    deviceScaleFactor: 1,
  })
  page.setDefaultTimeout(120000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|Framebuffer is incomplete/i.test(m.text()))
      errors.push(m.text().slice(-500))
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({
        quality: 2,
        resolution: 1,
        adaptive: false,
        weather: 0,
        music: 0,
        engine: 0,
        world: 0,
        police: 0,
        ui: 0,
      }),
    ),
  )
  await page.goto(server.resolvedUrls.local[0] + '?qa', { waitUntil: 'domcontentloaded' })
  await confirmPilotName(page, 'Cabin QA')
  await page.locator('[data-act=free]').first().click()
  await page.waitForFunction(
    () =>
      window.nightTest?.state === 'driving' &&
      nightTest.view.vehicles[0]?.exterior &&
      nightTest.view.scene.getActiveIndices() > 0,
    {},
    { timeout: 180000 },
  )
  console.log('Ready')
  await page.evaluate(async () => {
    const g = nightTest,
      v = g.view,
      s = g.session
    const { roads } = await import('/shared/roads.ts')
    const { Weather } = await import('/shared/weather.ts')
    // Keep a real driver/world and engine loop; only freeze benchmark poses/time.
    s.player.reset(roads[0].at(140))
    v.capture(s.cars)
    v.snap(s.player)
    s.weather = new Weather(0)
    s.tick = () => {}
    const vehicle = v.vehicles[0],
      set = vehicle.setRoadCabin.bind(vehicle),
      original = v.render.bind(v)
    const control = (window.cabinProbe = { mode: 'chase', pending: false, result: null })
    vehicle.setRoadCabin = (chase, d, h, f) => set(control.mode === 'exact' ? false : chase, d, h, f)
    v.render = (...a) => {
      a[0] = 0
      v.time = 10
      const result = original(...a)
      if (!control.pending) return result
      control.pending = false
      const c = v.engine.getRenderingCanvas(),
        image = document.createElement('canvas')
      image.width = c.width
      image.height = c.height
      image.getContext('2d').drawImage(c, 0, 0)
      const active = v.scene.getActiveMeshes()
      const dash = active.data
        .slice(0, active.length)
        .filter((m) => m.name === 'dash')
        .reduce((n, m) => n + m.getTotalIndices() / 3, 0)
      control.result = {
        image: image.toDataURL('image/png').split(',')[1],
        size: [c.width, c.height],
        triangles: v.scene.getActiveIndices() / 3,
        draws: v.engine._drawCalls.current,
        dash,
        fullEnabled: vehicle.inside.isEnabled(),
        compactEnabled: vehicle.roadInterior.isEnabled(),
      }
      return result
    }
    window.cabinProbe.select = (mode) => {
      control.mode = mode
      control.result = null
      v.cameraIndex = mode === 'cockpit' ? 1 : 0
      v.snap(s.player)
      v.capture(s.cars)
      control.pending = true
    }
  })
  const result = {}
  for (const mode of ['chase', 'exact', 'chase', 'cockpit']) {
    await page.evaluate((m) => window.cabinProbe.select(m), mode)
    await page.waitForFunction(() => window.cabinProbe.result !== null, {}, { timeout: 60000 })
    const frame = await page.evaluate(() => window.cabinProbe.result)
    const key = mode === 'chase' && result.chase ? 'chase-resume' : mode
    writeFileSync(resolve(dir, 'parity-' + key + '.png'), Buffer.from(frame.image, 'base64'))
    delete frame.image
    result[key] = frame
    console.log(key, JSON.stringify(frame))
  }
  assert.ok(result.chase.compactEnabled && !result.chase.fullEnabled)
  assert.ok(result.exact.fullEnabled && !result.exact.compactEnabled)
  assert.ok(result['chase-resume'].compactEnabled)
  assert.ok(result.cockpit.fullEnabled && !result.cockpit.compactEnabled)
  result.errors = errors
  writeFileSync(resolve(dir, 'parity.json'), JSON.stringify(result, null, 2))
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
