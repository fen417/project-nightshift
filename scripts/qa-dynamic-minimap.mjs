// Real browser canvas and HUD. Explicit speed samples isolate zoom from
// camera motion; no game physics or GPS route is replaced by a mock.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const out = process.env.CAPTURES
const server = await createServer({
  cacheDir: out ? join(out, 'cache') : '/tmp/ns-dynamic-radar-cache',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
})
let browser
try {
  if (out) await mkdir(out, { recursive: true })
  await server.listen()
  const origin = server.resolvedUrls.local[0]
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--disable-dev-shm-usage',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(90000)
  await page.route('**/*', (route) => {
    const request = route.request()
    if (
      !request.url().startsWith(origin) ||
      request.resourceType() === 'media' ||
      (request.resourceType() !== 'script' && /\.(mp3|ogg|opus|wav|m4a|aac|flac)(\?|$)/i.test(request.url()))
    )
      return route.abort()
    return route.continue()
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0, guide: false }),
    ),
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  if (process.argv.includes('--entry')) {
    // Open the normal user entry, including the first-run name prompt, and
    // then a real career race. Hold the render frame for matched radar proof.
    await page.goto(origin + '?qa')
    await page.waitForSelector('#driver-name,[data-act=career]')
    if (await page.locator('#driver-name').count()) {
      await page.locator('#driver-name').fill('Гончик')
      await page.locator('#driver-name-confirm').click()
    }
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    await click('career')
    if (await page.locator('[data-act="setup.confirm"]').count()) await click('setup.confirm')
    await page.waitForFunction(() => window.nightTest?.state === 'driving' && nightTest.roam?.phone)
    await page.evaluate(() => document.querySelector('[data-act=map]').click())
    await click('event.0')
    await click('run.0')
    await page.waitForFunction(() => nightTest.state === 'driving' && !!nightTest.session.run)
    await page.evaluate(() => {
      const { session: s, hud, view } = nightTest
      view.engine.stopRenderLoop()
      s.countdown = 0
      const p = s.run.route.at(s.run.event.start + 67)
      s.player.reset(p)
      s.run.progress = 67
      s.time = 1
      hud.update(s)
      view.snap(s.player)
      view.render(0.016, s.cars, s.weather, s.run, false, s.time)
      window.radarFixture = { session: s, hud }
    })
  } else {
    await page.route(origin + 'dynamic-radar-fixture', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><main id="ui"></main>',
      }),
    )
    await page.goto(origin + 'dynamic-radar-fixture')
    await page.evaluate(async () => {
      await import('/src/style.css')
      const [{ HUD }, { Session }, { stock }, { events }] = await Promise.all([
        import('/src/ui/hud.ts'),
        import('/shared/session.ts'),
        import('/shared/catalog.ts'),
        import('/shared/race.ts'),
      ])
      const session = new Session(stock(), 'Balanced', 0, events[0], false, undefined, { solo: true })
      session.countdown = 0
      session.run.progress = 67
      session.player.reset(session.run.route.at(session.run.event.start + 67))
      const hud = new HUD(document.querySelector('#ui'), session)
      window.radarFixture = { session, hud }
    })
  }
  const results = []
  for (const kmh of [0, 60, 120, 200, 300]) {
    const point = await page.evaluate((kmh) => {
      const { session: s, hud } = radarFixture,
        start = Math.max(performance.now(), window.radarSampleWall ?? 0)
      let before = Number(document.querySelector('#mini').dataset.range)
      s.player.speed = kmh / 3.6
      s.player.lateral = 0
      for (let i = 1; i <= 80; i++) {
        s.time += 0.061
        hud.update(s, undefined, undefined, start + i * 61)
      }
      window.radarSampleWall = start + 80 * 61
      const radar = document.querySelector('#mini')
      const range = Number(radar.dataset.range)
      const canvas = radar.getContext('2d')
      const [red, green, blue] = canvas.getImageData(180, 234, 1, 1).data
      return {
        kmh,
        before,
        range,
        forward: Math.round(0.65 * range),
        arrow: red === 255 && green === 255 && blue === 255,
      }
    }, kmh)
    results.push(point)
    assert.ok(point.arrow, 'player arrow shifted with scale')
    if (out) {
      const suffix = process.argv.includes('--entry') ? '-entry' : ''
      await page.locator('.radar').screenshot({ path: join(out, 'radar-' + kmh + suffix + '.png') })
      if (process.argv.includes('--entry'))
        await page.screenshot({ path: join(out, 'hud-' + kmh + '-entry.png') })
    }
  }
  assert.equal(results[0].range, 275)
  assert.ok(results.every((p, i) => !i || p.range > results[i - 1].range))
  assert.ok(results[3].forward >= 450, '200 km/h should have at least 450 metres of forward preview')
  const probes = await page.evaluate(async () => {
    const { drawMap, HUD } = await import('/src/ui/hud.ts'),
      { radarRange } = await import('/src/ui/radarZoom.ts'),
      { Run, events } = await import('/shared/race.ts'),
      { Session } = await import('/shared/session.ts'),
      { stock } = await import('/shared/catalog.ts'),
      { Roam } = await import('/src/world/roam.ts'),
      { Career } = await import('/src/career.ts'),
      { serviceAlleys, alleyAt } = await import('/shared/serviceAlleys.ts')
    const size = 360
    const c = document.createElement('canvas')
    c.width = c.height = size
    const g = c.getContext('2d', { willReadFrequently: true })
    const event = events[22],
      run = new Run(event)
    const origin = run.route.at(event.start),
      range = radarRange(200 / 3.6),
      scale = size / range
    const project = (p, origin, scale) => {
      const dx = p.x - origin.x,
        dz = p.z - origin.z
      return [
        Math.round(size / 2 + (Math.cos(origin.yaw) * dx - Math.sin(origin.yaw) * dz) * scale),
        Math.round(size * 0.65 - (Math.sin(origin.yaw) * dx + Math.cos(origin.yaw) * dz) * scale),
      ]
    }
    drawMap(g, origin, run, undefined, [], undefined, undefined, range)
    const [x, y] = project(run.route.at(event.start + 440), origin, scale)
    const nearby = g.getImageData(x - 2, y - 2, 5, 5).data
    const extended = [...nearby].some(
      (v, i) => i % 4 === 0 && v === 67 && nearby[i + 1] === 249 && nearby[i + 2] === 231,
    )
    const marker = {
      ...origin,
      x: origin.x + Math.cos(origin.yaw) * 40 + Math.sin(origin.yaw) * 60,
      z: origin.z - Math.sin(origin.yaw) * 40 + Math.cos(origin.yaw) * 60,
      body: { isEnabled: () => true, isKinematic: () => false },
    }
    const area = (span) => {
      drawMap(g, origin, run, undefined, [origin, marker], undefined, 2, span)
      const data = g.getImageData(0, 0, size, size).data
      let sum = 0
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 255 && data[i + 1] === 119 && data[i + 2] === 71) sum++
      return sum
    }
    const markerLow = area(275),
      markerHigh = area(range)
    const a = serviceAlleys[1],
      middle = alleyAt(a, a.length / 2),
      from = {
        x: middle.x - Math.sin(a.origin.yaw) * 150,
        z: middle.z - Math.cos(a.origin.yaw) * 150,
        yaw: a.origin.yaw,
      }
    drawMap(g, from, undefined, undefined, [], undefined, undefined, range)
    const [ax, ay] = project(middle, from, scale)
    const pixel = g.getImageData(ax, ay, 1, 1).data
    const hiddenShortcut = pixel[3] === 0
    const roam = new Roam(
      new Career(),
      () => {},
      () => {},
    )
    const free = new Session(stock(), 'Balanced', 0, undefined, true)
    free.player.speed = 200 / 3.6
    const fixture = document.createElement('section')
    document.body.replaceChildren(fixture)
    new HUD(fixture, free, undefined, roam)
    const freeRange = Number(document.querySelector('#mini').dataset.range)
    free.dispose()
    return { extended, routeProbe: [x, y], markerLow, markerHigh, hiddenShortcut, freeRange }
  })
  assert.ok(probes.extended, JSON.stringify(probes))
  assert.ok(
    probes.markerLow > 60 && Math.abs(probes.markerHigh / probes.markerLow - 1) < 0.15,
    JSON.stringify(probes),
  )
  assert.ok(probes.hiddenShortcut, 'unmarked service alley appeared on the radar')
  assert.equal(probes.freeRange, results[3].range)
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ results, probes }))
  if (out)
    await writeFile(join(out, 'dynamic-radar-report.json'), JSON.stringify({ results, probes }, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
