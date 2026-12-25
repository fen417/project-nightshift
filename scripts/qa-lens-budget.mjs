// Real game menu, active render loop, photo and optics toggles. The companion
// qa-lens-targets.mjs isolates exact pixel parity; this checks live integration.
import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { mkdirSync, writeFileSync } from 'node:fs'
import { confirmPilotName } from './driver-entry.mjs'

const server = await createServer({
  cacheDir: process.env.NS_LENS_CACHE || 'node_modules/.vite-lens-budget',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5288, strictPort: true, hmr: false, watch: null },
})
let b
try {
  await server.listen()
  const software = process.env.NS_SOFTWARE_GL === '1'
  b = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    headless: true,
    args: [
      '--disable-background-networking',
      '--no-sandbox',
      ...(software ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
    ],
  })
  const p = await b.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })
  p.setDefaultTimeout(120000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|feedback loop|Framebuffer is incomplete/i.test(m.text()))
      errors.push(m.text().slice(-320))
  })
  await p.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({
        quality: 2,
        resolution: 8,
        renderPercent: 100,
        adaptive: false,
        weather: 2,
        music: 0,
        engine: 0,
        world: 0,
        police: 0,
        ui: 0,
      }),
    ),
  )
  await p.goto('http://127.0.0.1:5288/?qa', { waitUntil: 'domcontentloaded' })
  await confirmPilotName(p, 'Graphics QA')
  await p.locator('[data-act=free]').first().click()
  await p.waitForFunction(
    () =>
      window.nightTest?.state === 'driving' &&
      nightTest.view.lens.ready &&
      !nightTest.view.surfaceMaps.worker &&
      nightTest.view.scene.getActiveIndices() > 0,
    {},
    { timeout: 180000 },
  )
  const renderer = await p.evaluate(() => nightTest.view.engine.getGlInfo().renderer)
  console.log('Renderer', renderer)
  const sample = () =>
    p.evaluate(async () => {
      const v = nightTest.view,
        gl = v.engine._gl
      const viewport = {}
      const monitors = v.lens.passes.map((p) => [
        p,
        p.onBeforeRenderObservable.add(() => (viewport[p.name] = Array.from(gl.getParameter(gl.VIEWPORT)))),
      ])
      try {
        // PhotoMode normally stops drawing when the scene settles. Its reset
        // action schedules a real redraw after the viewport observers attach.
        nightTest.photo?.command('reset')
        for (let i = 0; i < 8 && !viewport.Lens; i++) await new Promise(requestAnimationFrame)
        return {
          budget: v.lens.passBudget,
          samples: v.lens.passes[0].samples,
          depth: !!v.lens.passes[0].inputTexture?.depthStencilTexture,
          effects: v.lens.streetEffects,
          viewport,
          dimensions: [gl.drawingBufferWidth, gl.drawingBufferHeight],
          error: gl.getError(),
        }
      } finally {
        for (const [p, o] of monitors) p.onBeforeRenderObservable.remove(o)
      }
    })
  await p.keyboard.press('p')
  await p.waitForFunction(() => nightTest.photo && nightTest.view.lens.ready, {}, { timeout: 120000 })
  const photo = await sample()
  console.log('PHOTO', JSON.stringify(photo))
  assert.equal(photo.samples, 1)
  assert.ok(photo.depth)
  assert.equal(photo.error, 0)
  assert.deepEqual(photo.viewport.Lens.slice(2), photo.dimensions)
  await p.keyboard.press('Escape')
  await p.waitForFunction(
    () => !nightTest.photo && nightTest.state === 'driving' && nightTest.view.lens.ready,
  )
  console.log('Photo exit confirmed')
  const results = []
  for (const [name, extra] of [
    ['High', {}],
    ['No bloom', { bloom: false }],
    ['No depth', { ao: false, ssr: false }],
    ['MSAA request', { ao: false, ssr: false, msaa: 2 }],
    ['Depth restored', { msaa: 2 }],
    ['No FXAA', { fxaa: false }],
    ['Named restored', {}],
  ]) {
    await p.evaluate(async (extra) => {
      const { settings } = await import('/src/settings.ts')
      const { namedGraphics } = await import('/src/graphicsProfile.ts')
      Object.assign(settings, {
        quality: 2,
        customActive: !!Object.keys(extra).length,
        customRecipe: { ...namedGraphics(2), ...extra },
      })
      // Same View.quality() path used by the live settings screen.
      nightTest.view.quality()
    }, extra)
    await p.waitForFunction(
      () =>
        nightTest.state === 'driving' &&
        nightTest.view.lens.ready &&
        nightTest.view.lens.passes[0].inputTexture?.texture,
      {},
      { timeout: 120000 },
    )
    const stats = await sample()
    console.log(name, JSON.stringify(stats))
    assert.equal(stats.error, 0)
    assert.deepEqual(stats.viewport.Lens.slice(2), stats.dimensions)
    if (name !== 'MSAA request') assert.equal(stats.samples, 1)
    if (name === 'No depth') assert.ok(!stats.effects.depthContact && !stats.effects.wetSSR)
    if (name === 'No bloom')
      assert.deepEqual(
        stats.budget.map((p) => p.name),
        ['Lens', 'AA'],
      )
    results.push({ name, ...stats })
  }
  assert.deepEqual(errors, [])
  if (process.env.NS_LENS_OUTPUT) {
    mkdirSync(process.env.NS_LENS_OUTPUT, { recursive: true })
    writeFileSync(
      process.env.NS_LENS_OUTPUT + '/game.json',
      JSON.stringify({ renderer, photo, results, errors }, null, 2),
    )
  }
  console.log('Real game entry, photo and live optical transitions passed.')
} finally {
  await b?.close()
  await server.close()
}
