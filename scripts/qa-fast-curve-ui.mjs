// Drives a shipped browser build through its ordinary career import and keyboard UI.
// No dev hook, image capture, position write, clock change or traffic suppression.
import { preview } from 'vite'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { roads, angle, clamp } from '../shared/roads.ts'
import { stock } from '../shared/catalog.ts'
const port = Number(process.env.PORT || 5581),
  r = roads[14],
  from = 245,
  entryS = 505,
  exitS = 730
const host = await preview({
  build: { outDir: process.env.NS_DIST || 'dist' },
  preview: { host: '127.0.0.1', port, strictPort: true },
  logLevel: 'error',
})
let browser
try {
  browser = await chromium.launch({
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  })
  const p = await browser.newPage({ viewport: { width: 800, height: 500 } }),
    errs = []
  p.setDefaultTimeout(120000)
  p.on('pageerror', (e) => errs.push(String(e)))
  await p.addInitScript((noRaster) => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, adaptive: false, renderPercent: 50, mode: 'Balanced', weather: 0 }),
    )
    const gl = WebGL2RenderingContext.prototype,
      get = gl.getUniformLocation,
      put = gl.uniform4f,
      drivers = new WeakSet()
    gl.getUniformLocation = function (p, n) {
      const l = get.call(this, p, n)
      if (l && n === 'driver') drivers.add(l)
      return l
    }
    gl.uniform4f = function (l, x, z, s, c) {
      if (l && drivers.has(l) && Math.abs(s * s + c * c - 1) < 0.002)
        window.submittedCar = { x, z, yaw: Math.atan2(s, c) }
      return put.call(this, l, x, z, s, c)
    }
    if (noRaster)
      for (const k of [
        'drawElements',
        'drawArrays',
        'drawElementsInstanced',
        'drawArraysInstanced',
        'drawRangeElements',
      ])
        gl[k] = function () {}
  }, process.env.NS_INPUT_ONLY === '1')
  await p.goto(host.resolvedUrls.local[0])
  const release = await p
    .locator('meta[name=application-version]')
    .getAttribute('content', { timeout: 1300 })
    .catch(() => null)
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  const click = (a) =>
    p
      .locator('[data-act="' + a + '"]')
      .first()
      .click()
  const fixture = JSON.parse(
    await readFile(new URL('../tests/fixtures/career-020-pilot.json', import.meta.url), 'utf8'),
  )
  fixture.profile.name = 'Mirage QA'
  fixture.profile.street = { ri: 14, s: from, dir: 1 }
  fixture.profile.wanted = 0
  fixture.profile.car = 6
  fixture.profile.cars = [stock(0), stock(6)]
  await click('profiles')
  const f = p.waitForEvent('filechooser')
  await click('profile.import-1')
  await (
    await f
  ).setFiles({
    name: 'Mirage-QA.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  })
  assert.equal(await p.locator('#driver').inputValue(), 'Mirage QA')
  await click('profile.confirm')
  await click('career')
  await p.waitForSelector('.hud')
  await p.setViewportSize({ width: 420, height: 270 })
  await p.waitForFunction(() => !!window.submittedCar)
  const keys = { w: false, a: false, d: false },
    set = async (k, b) => {
      if (keys[k] !== b) {
        keys[k] = b
        await p.keyboard[b ? 'down' : 'up'](k)
      }
    }
  const sample = () =>
    p.evaluate(() => [window.submittedCar, Number(document.querySelector('#speed')?.textContent)])
  let en,
    ex,
    maxDev = 0,
    best = 0,
    n = 0,
    previous,
    rate = 0,
    lastLog = 0
  const start = performance.now(),
    limit = Number(process.env.NS_BROWSER_TIMEOUT || 1200000)
  while (performance.now() - start < limit) {
    const [pose, v] = await sample(),
      s = r.nearest(pose)
    if (Math.abs(s.s - from) > 15 && !best) {
      await p.waitForTimeout(80)
      continue
    } // ignore previous garage uniform
    if (!best) assert.ok(s.d < 10)
    best = Math.max(best, s.s)
    if (best > lastLog + 35) {
      console.log('station', Math.round(best), 'speed', v)
      lastLog = best
    }
    if (previous) {
      const ds = Math.hypot(pose.x - previous.x, pose.z - previous.z)
      if (ds > 0.025)
        rate = 0.65 * rate + (0.35 * angle(pose.yaw - previous.yaw)) / (ds / Math.max(3, v / 3.6))
    }
    const lane = 2,
      look = r.at(s.s + 5 + (v / 3.6) * 0.57, lane),
      a = angle(Math.atan2(look.x - pose.x, look.z - pose.z) - pose.yaw),
      ctrl = clamp(3.3 * a - 0.16 * rate, -1, 1)
    await set('a', ctrl < -0.105)
    await set('d', ctrl > 0.105)
    await set('w', v < 147 && Math.abs(a) < 0.4)
    if (s.s >= entryS && !en) en = { v, yaw: pose.yaw, s: s.s }
    if (en) {
      maxDev = Math.max(maxDev, Math.abs(s.lane - lane))
      n++
    }
    if (s.s >= exitS) {
      ex = { v, yaw: pose.yaw, s: s.s }
      break
    }
    previous = pose
    await p.waitForTimeout(65)
  }
  await set('w', false)
  await set('a', false)
  await set('d', false)
  assert.ok(en && ex, JSON.stringify({ best, en, ex }))
  const turn = (angle(ex.yaw - en.yaw) * 180) / Math.PI
  assert.ok(
    en.v > 107 && ex.v > 100 && Math.abs(turn) > 32 && maxDev < 8,
    JSON.stringify({ en, ex, turn, maxDev }),
  )
  await p.keyboard.press('Escape')
  await p.waitForSelector('[data-act=resume]')
  assert.deepEqual(errs, [])
  console.log(
    JSON.stringify({
      release,
      road: 'Бульвар Мираж',
      car: 'Ion Z10',
      raster: process.env.NS_INPUT_ONLY !== '1',
      en,
      ex,
      turn,
      maxDev,
      n,
    }),
  )
} finally {
  await browser?.close()
  await new Promise((done) => host.httpServer.close(done))
}
