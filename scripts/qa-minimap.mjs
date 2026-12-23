// Draw the actual HUD and instrument radar; measure the street surface in a
// browser canvas, not a mock stroke recorder. Optional capture stays outside dist.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const baseline = process.argv.includes('--baseline')
const out = process.env.CAPTURES
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  if (out) await mkdir(out, { recursive: true })
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    ...(process.env.QA_SOFTWARE_GL
      ? {
          args: [
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--enable-unsafe-swiftshader',
            '--disable-dev-shm-usage',
          ],
        }
      : {}),
  })
  const page = await browser.newPage({ viewport: { width: 1120, height: 720 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(process.env.QA_SOFTWARE_GL ? 180000 : 60000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0, guide: false }),
    ),
  )
  // Load the real HUD, Session and Atlas, without running the 3D world's
  // frame loop. The browser renders the exact maps in fixed driver poses.
  await page.route('**/radar-fixture', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><meta charset="utf-8"><main id="ui"></main>',
    }),
  )
  await page.goto(server.resolvedUrls.local[0] + 'radar-fixture')
  await page.evaluate(async () => {
    await import('/src/style.css')
    const [{ HUD }, { Session }, { stock }, { Roam }, { Career }, { StreetUI }] = await Promise.all([
      import('/src/ui/hud.ts'),
      import('/shared/session.ts'),
      import('/shared/catalog.ts'),
      import('/src/world/roam.ts'),
      import('/src/career.ts'),
      import('/src/ui/street.ts'),
    ])
    const session = new Session(stock(), 'Balanced', 0, undefined, true),
      roam = new Roam(
        new Career(),
        () => {},
        () => {},
      )
    const root = document.querySelector('#ui')
    new HUD(root, session, undefined, roam)
    const ui = new StreetUI(
      (html) => {
        root.innerHTML = '<div class="screen">' + html + '</div>'
      },
      () => {},
      () => {},
      () => {},
    )
    window.radarFixture = { session, roam, suspend() {} }
    root.addEventListener('click', (e) => {
      if (e.target.closest('[data-act="map"]')) ui.show(window.radarFixture)
    })
  })
  await page.locator('#mini').waitFor()
  console.log('Production HUD ready')
  for (const [id, yaw, name] of [
    [0, 0, 'tee'],
    [4, 0.81, 'cross'],
    [11, 2.28, 'market'],
  ]) {
    const pixels = await page.evaluate(
      async ({ id, yaw }) => {
        const { junctions, roads, connections } = await import('/shared/roads.ts')
        const { drawMap } = await import('/src/ui/hud.ts')
        const j = junctions[id],
          focus = connections[id][0],
          s = radarFixture.session
        // Place the driver along the incoming asphalt; rotate the viewed
        // heading separately to exercise the radar transform.
        const pose = { ...roads[focus.ri].at(focus.s - 46), yaw }
        s.player.reset(pose)
        const radar = document.querySelector('#mini')
        drawMap(radar.getContext('2d'), s.player, undefined, radarFixture.roam, s.cars)
        return radar.toDataURL().split(',')[1]
      },
      { id, yaw },
    )
    if (out) {
      await writeFile(join(out, 'radar-' + name + '.png'), Buffer.from(pixels, 'base64'))
      await page.locator('.radar').screenshot({ path: join(out, 'hud-' + name + '.png') })
    }
  }
  const report = await page.evaluate(async () => {
    const { roads, connections, junctions } = await import('/shared/roads.ts')
    const { drawMap } = await import('/src/ui/hud.ts')
    const { Run, events } = await import('/shared/race.ts')
    const cases = []
    let misses = 0,
      probes = 0,
      gps = false,
      arrow = false
    for (const [size, range] of [
      [360, 275],
      [256, 385],
    ])
      for (const yaw of [0, 0.81, 2.28]) {
        const c = document.createElement('canvas')
        c.width = c.height = size
        const g = c.getContext('2d', { willReadFrequently: true }),
          scale = size / range
        let bad = 0,
          samples = 0
        for (let node = 0; node < connections.length; node++) {
          const j = junctions[node],
            p = { x: j.x - 48 * Math.sin(yaw), z: j.z - 48 * Math.cos(yaw), yaw }
          drawMap(g, p, undefined, undefined, range === 275 ? [] : undefined)
          const data = g.getImageData(0, 0, size, size).data
          for (const d of connections[node])
            for (let step = -15; step <= 15; step += 0.5) {
              const at = d.s + step
              if (!roads[d.ri].loop && (at < 0 || at > roads[d.ri].length)) continue
              const q = roads[d.ri].at(at),
                dx = q.x - p.x,
                dz = q.z - p.z
              const x = Math.round(size / 2 + (Math.cos(yaw) * dx - Math.sin(yaw) * dz) * scale)
              const y = Math.round(size * 0.65 - (Math.sin(yaw) * dx + Math.cos(yaw) * dz) * scale)
              const i = 4 * (size * y + x)
              samples++
              if (Math.abs(data[i] - 21) + Math.abs(data[i + 1] - 36) + Math.abs(data[i + 2] - 51) > 9) bad++
            }
        }
        const e = events[0],
          run = new Run(e, true),
          player = roads[0].at(e.start + 67)
        run.progress = 67
        drawMap(g, player, run, undefined, range === 275 ? [] : undefined)
        const data = g.getImageData(0, 0, size, size).data
        let mint = 0,
          gold = 0
        for (let i = 0; i < data.length; i += 4) {
          if (data[i] === 67 && data[i + 1] === 249 && data[i + 2] === 231) mint++
          if (data[i] === 255 && data[i + 1] === 209 && data[i + 2] === 102) gold++
        }
        if (!mint || !gold) throw Error('missing race/fork overlay ' + JSON.stringify({ size, mint, gold }))
        gps ||= !!mint
        const center = (Math.floor(size * 0.65) * size + Math.floor(size / 2)) * 4
        if (!(data[center] === 255 && data[center + 1] === 255 && data[center + 2] === 255))
          throw Error('player arrow missing')
        arrow = true
        cases.push({ size, range, yaw, samples, misses: bad })
        misses += bad
        probes += samples
      }
    return { nodes: connections.length, probes, misses, cases, gps, arrow }
  })
  console.log(JSON.stringify(report))
  if (out) await writeFile(join(out, 'report.json'), JSON.stringify(report, null, 2))
  await page.locator('[data-act="map"]').first().click()
  const atlas = page.locator('#street-map')
  await atlas.waitFor()
  if (out) await atlas.screenshot({ path: join(out, 'atlas-overview.png') })
  const zoom = page.locator('[data-scale="1.37"]')
  for (let i = 0; i < 5; i++) await zoom.click()
  await page.waitForFunction(() => document.querySelector('[data-ratio]').textContent !== '100%')
  if (out) await atlas.screenshot({ path: join(out, 'atlas-zoom.png') })
  await atlas.click({ position: { x: 70, y: 70 } })
  await page.getByText('Моя отметка', { exact: true }).first().waitFor()
  assert.deepEqual(errors, [])
  if (!baseline) assert.equal(report.misses, 0, 'an outline cuts through a connected street arm')
  console.log('GPS, fork, player arrow and selectable atlas pin OK')
} finally {
  await browser?.close()
  await server.close()
}
