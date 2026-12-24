// One real Free Drive page, ordinary player entrypoint, local resources only.
// Software WebGL wall-frame observations are not a physical GPU benchmark.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { loopbackSocketsOnly, restrictLabRequests } from './start-lab-loopback.mjs'
const web = await createServer({
  root: process.env.NS_PERF_ROOT || process.cwd(),
  logLevel: 'error',
  cacheDir: '/tmp/ns29-perf-vite-' + (process.env.NS_VARIANT || 'base'),
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
let browser, page
const errors = []
const dims = (process.env.NS_SIZE || '1120x700').split('x').map(Number)
const samples = Number(process.env.NS_FRAMES || 12)
try {
  await web.listen()
  const software = process.env.NS_SOFTWARE_GL !== '0'
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : software
        ? { executablePath: '/tmp/chromium' }
        : { channel: 'chrome' }),
    headless: true,
    args: [
      ...(software ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : []),
      '--disable-dev-shm-usage',
      '--mute-audio',
    ],
  })
  const context = await browser.newContext({
    viewport: { width: dims[0], height: dims[1] },
    deviceScaleFactor: 1,
  })
  page = await context.newPage()
  await restrictLabRequests(page)
  await page.route(/\.(?:m4a|aac|flac|webm|mp4|midi?|aiff?)(?:\?|$)/i, (r) => r.abort())
  await page.addInitScript(loopbackSocketsOnly)
  await page.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({
        quality: 0,
        adaptive: false,
        resolution: 0,
        music: 0,
        engine: 0,
        world: 0,
        police: 0,
        ui: 0,
        weather: 2,
        stats: true,
      }),
    )
    HTMLMediaElement.prototype.play = () => Promise.resolve()
    window.__qaFocus = []
    for (const name of ['blur', 'focus', 'visibilitychange'])
      addEventListener(name, () =>
        window.__qaFocus.push([name, document.visibilityState, document.hasFocus()]),
      )
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (
      /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete/i.test(m.text()) ||
      (m.type() === 'error' && !/ERR_(?:ABORTED|BLOCKED_BY_CLIENT)|Failed to load resource/i.test(m.text()))
    )
      errors.push(m.text().slice(-500))
  })
  const begin = Date.now()
  await page.goto('http://127.0.0.1:' + web.httpServer.address().port + '/?qa', { timeout: 90000 })
  await page.locator('[data-act=sound]').click()
  console.log('MENU', Date.now() - begin)
  const start = Date.now()
  await page.locator('[data-act=free]').click()
  await page.waitForFunction(
    () => {
      const g = window.nightTest
      return (
        g?.state === 'driving' &&
        g.view.vehicles[0]?.exterior &&
        g.view.scene.getActiveIndices() > 0 &&
        document.querySelector('.hud')
      )
    },
    {},
    { timeout: 180000 },
  )
  const readyMs = Date.now() - start
  console.log('HUD', readyMs)
  const before = await page.evaluate(() => {
    const g = window.nightTest,
      v = g.view,
      engine = v.engine,
      canvas = engine.getRenderingCanvas(),
      gl = canvas.getContext('webgl2')
    if (!g.muted || g.audio) throw Error('not silent')
    window.qaPerf = { frames: [], resizeCalls: 0, sizeChanges: 0, scaleCalls: 0, glErrors: [], prev: 0 }
    const q = window.qaPerf
    const origResize = engine.resize.bind(engine),
      origScale = engine.setHardwareScalingLevel.bind(engine)
    engine.resize = (...a) => {
      q.resizeCalls++
      const oldW = canvas.width,
        oldH = canvas.height,
        result = origResize(...a)
      q.sizeChanges += +(oldW !== canvas.width || oldH !== canvas.height)
      return result
    }
    engine.setHardwareScalingLevel = (...a) => {
      q.scaleCalls++
      return origScale(...a)
    }
    v.scene.onBeforeRenderObservable.add(() => {
      q.submit = performance.now()
    })
    v.scene.onAfterRenderObservable.add(() => {
      const at = performance.now(),
        dt = q.prev ? at - q.prev : 0
      q.prev = at
      q.frames.push({
        dt,
        submit: at - q.submit,
        width: canvas.width,
        height: canvas.height,
        draw: engine._drawCalls.current,
        tri: Math.round(v.scene.getActiveIndices() / 3),
        speed: g.session.player.speed,
      })
      if (q.frames.length > 256) q.frames.shift()
    })
    const effect = v.vehicles[0].mat.getEffect()
    const active = (effect?.getUniformNames?.() || []).filter((n) => effect.getUniform(n) != null)
    return {
      vehicleDefines: effect?.defines || '',
      activeVehicleUniforms: active,
      renderer: engine.getGlInfo().renderer,
      webGL: engine.webGLVersion,
      view: [canvas.clientWidth, canvas.clientHeight],
      frame: [canvas.width, canvas.height],
      scale: engine.getHardwareScalingLevel(),
      glError: gl.getError(),
      resident: v.stream.stats(),
      meshes: v.scene.meshes.length,
      textureCount: v.scene.textures.length,
    }
  })
  console.log('BEFORE', JSON.stringify(before))
  if (process.env.NS_EXPECT_LITE === '1')
    assert.ok(before.vehicleDefines.includes('LITE_VEHICLE'), 'player material not specialized')
  async function phase(n, drive = false) {
    await page.evaluate(() => {
      window.qaPerf.frames = []
      window.qaPerf.prev = 0
    })
    if (drive) await page.keyboard.down('KeyW')
    await page.waitForFunction((n) => window.qaPerf.frames.length >= n, n, { timeout: 120000 })
    if (drive) await page.keyboard.up('KeyW')
    return page.evaluate(() => {
      const g = window.nightTest,
        v = g.view,
        q = window.qaPerf,
        frame = q.frames.slice(1),
        canvas = v.engine.getRenderingCanvas()
      const quant = (a, p) => +a.sort((x, y) => x - y)[Math.max(0, Math.ceil(a.length * p) - 1)].toFixed(2)
      return {
        frames: frame.length,
        p50Ms: quant(
          frame.map((x) => x.dt),
          0.5,
        ),
        p95Ms: quant(
          frame.map((x) => x.dt),
          0.95,
        ),
        cpuSubmitP50Ms: quant(
          frame.map((x) => x.submit),
          0.5,
        ),
        maxMs: quant(
          frame.map((x) => x.dt),
          1,
        ),
        medianDraw: quant(
          frame.map((x) => x.draw),
          0.5,
        ),
        medianTriangles: quant(
          frame.map((x) => x.tri),
          0.5,
        ),
        maxSpeed: Math.max(...frame.map((x) => x.speed)),
        frame: [canvas.width, canvas.height],
        glError: canvas.getContext('webgl2').getError(),
        resizeCalls: q.resizeCalls,
        scaleCalls: q.scaleCalls,
        sizeChanges: q.sizeChanges,
        stream: v.stream.stats(),
        textures: v.scene.textures.length,
      }
    })
  }
  const steady = await phase(samples)
  console.log('STEADY', JSON.stringify(steady))
  const drive = await phase(Number(process.env.NS_DRIVE_FRAMES || samples), true)
  console.log('DRIVE', JSON.stringify(drive))
  const changed = process.env.NS_RESIZE_SIZE
    ? process.env.NS_RESIZE_SIZE.split('x').map(Number)
    : [Math.max(640, dims[0] - 240), Math.max(400, dims[1] - 150)]
  await page.setViewportSize({ width: changed[0], height: changed[1] })
  await page.waitForFunction(
    ([w, h]) => {
      const c = document.getElementById('game')
      return c.width === w && c.height === h
    },
    changed,
    { timeout: 30000 },
  )
  const resized = await phase(Number(process.env.NS_RESIZE_FRAMES || 5))
  console.log('RESIZED', JSON.stringify(resized))
  // A second about:blank tab simulates desktop tab focus/unfocus, with no extra game renderer.
  const blank = await context.newPage()
  await blank.bringToFront()
  await new Promise((r) => setTimeout(r, 450))
  await page.bringToFront()
  await blank.close()
  const resumed = await phase(Number(process.env.NS_RESIZE_FRAMES || 5))
  const focus = await page.evaluate(() => window.__qaFocus)
  assert.ok(steady.medianDraw > 0 && steady.medianTriangles > 0)
  assert.ok(drive.maxSpeed > 0)
  for (const item of [before, steady, drive, resized, resumed]) assert.equal(item.glError, 0)
  assert.deepEqual(resized.frame, changed)
  assert.deepEqual(resumed.frame, changed)
  assert.equal(errors.length, 0, errors.join('\n'))
  const result = {
    entry: 'Free Drive (menu → HUD; actual driving input)',
    readyMs,
    before,
    steady,
    drive,
    resized,
    resumed,
    focus,
    errors,
  }
  if (process.env.NS_PERF_OUT) writeFileSync(process.env.NS_PERF_OUT, JSON.stringify(result, null, 2))
  console.log('RESULT', JSON.stringify(result))
} catch (e) {
  console.error('FAILED', String(e), errors)
  if (page)
    console.error(
      'PAGE',
      await page
        .evaluate(() => ({
          ui: document.querySelector('#ui')?.innerText.slice(0, 200),
          state: window.nightTest?.state,
          frames: window.qaPerf?.frames?.length,
        }))
        .catch(() => null),
    )
  throw e
} finally {
  await browser?.close()
  await web.close()
}
