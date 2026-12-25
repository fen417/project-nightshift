import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { confirmPilotName } from './driver-entry.mjs'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { tmpdir } from 'node:os'
import assert from 'node:assert/strict'

const dir = process.env.NS_VEHICLE_OUTPUT || join(tmpdir(), 'ns35-vehicle-qa')
mkdirSync(dir, { recursive: true })
const variant = process.env.NS_VEHICLE_VARIANT || 'candidate'
const server = await createServer({
  root: process.cwd(),
  cacheDir: join(tmpdir(), 'ns35-veh-vite-' + variant),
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
      width: Number(process.env.NS_VEHICLE_WIDTH) || 1280,
      height: Number(process.env.NS_VEHICLE_HEIGHT) || 720,
    },
    deviceScaleFactor: 1,
  })
  page.setDefaultTimeout(180000)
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
  const start = Date.now()
  await page.locator('[data-act=free]').first().click()
  await page.waitForFunction(
    () =>
      window.nightTest?.state === 'driving' &&
      nightTest.view.vehicles[0]?.exterior &&
      nightTest.view.scene.getActiveIndices() > 0,
    {},
    { timeout: 180000 },
  )
  console.log(variant, 'ready', Date.now() - start)
  const initial = await page.evaluate(() => {
    const v = nightTest.view,
      meshes = v.vehicles.flatMap((c) => c.root.getChildMeshes(false))
    const geos = new Set(meshes.map((m) => m.geometry).filter(Boolean))
    const bytes = (geo) => {
      const data = geo.getIndices()
      let n = data?.byteLength ?? (data?.length || 0) * 4
      for (const k of geo.getVerticesDataKinds()) {
        const b = geo.getVertexBuffer(k)?.getData()
        n += b?.byteLength ?? (b?.length || 0) * 4
      }
      return n
    }
    return {
      vehicles: v.vehicles.length,
      meshes: meshes.length,
      geos: geos.size,
      bytes: [...geos].reduce((n, g) => n + bytes(g), 0),
      wheelMeshes: meshes.filter((m) => m.name === 'rim').length,
      uniqueWheelGeometries: new Set(meshes.filter((m) => m.name === 'rim').map((m) => m.geometry)).size,
    }
  })
  writeFileSync(resolve(dir, variant + '-resource.json'), JSON.stringify({ ...initial, errors }, null, 2))
  console.log('initial', JSON.stringify(initial))
  assert.deepEqual(errors, [])
  assert.ok(initial.vehicles > 0 && initial.meshes > 0 && initial.geos > 0 && initial.bytes > 0)
  if (variant === 'candidate') assert.ok(initial.uniqueWheelGeometries < initial.wheelMeshes / 3)
} finally {
  await browser?.close()
  await server.close()
}
