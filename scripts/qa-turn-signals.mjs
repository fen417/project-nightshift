// Real keyboard/touch entry -> Controls -> fixed Session steps -> player lamp shader.
// Pin the number of physics ticks, not wall time or software-renderer frame rate.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const web = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await web.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: process.env.QA_SOFTWARE_GL
      ? [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--disable-dev-shm-usage',
        ]
      : [],
  })
  const p = await browser.newPage({ viewport: { width: 880, height: 550 }, hasTouch: true })
  p.setDefaultTimeout(process.env.QA_SOFTWARE_GL ? 360_000 : 90000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  await p.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0, guide: false }),
    ),
  )
  await p.goto(web.resolvedUrls.local[0] + '?qa', { waitUntil: 'domcontentloaded' })
  await p.locator('[data-act=free]').click()
  await p.locator('#speed').waitFor()
  await p.waitForFunction(() => window.nightTest?.state === 'driving')
  await p.evaluate(() => {
    const g = window.nightTest
    g.view.engine.stopRenderLoop()
    window.readTurn = (ticks) => {
      const s = g.session,
        c = s.player
      for (let i = 0; i < ticks; i++) {
        s.tick(g.controls.sample())
        g.controls.consumed()
      }
      const v = g.view.vehicles[0]
      v.update(c, false, 0, 0, 0, false)
      const u = v.mat._vectors4.signals
      return { lamps: [u.z, u.w], steering: c.steering, shader: v.mat.getEffect()?.isReady() === true }
    }
  })
  const rows = []
  const check = async (label, n, expect) => {
    const r = await p.evaluate((n) => window.readTurn(n), n)
    rows.push({ label, ticks: n, ...r })
    assert.deepEqual(r.lamps, expect, label)
    assert.ok(r.shader, label + ' shader not ready')
  }
  for (let i = 0; i < 3; i++) {
    await p.keyboard.down('KeyD')
    await check('short right', 20, [0, 0])
    await p.keyboard.up('KeyD')
    await check('released', 1, [0, 0])
  }
  await p.keyboard.down('KeyD')
  await check('interrupted hold starts', 110, [0, 0])
  await p.keyboard.up('KeyD')
  await p.keyboard.down('KeyD') // release occurred with no intervening physics step.
  await check('separate holds, no false light', 110, [0, 0])
  await p.keyboard.up('KeyD')
  await check('reset for left', 1, [0, 0])
  await p.keyboard.down('KeyA')
  await check('1.19 s left', 119, [0, 0])
  await check('1.20 s left', 1, [1, 0])
  await check('off phase', 35, [0, 0])
  await check('second pulse', 35, [1, 0])
  await p.keyboard.up('KeyA')
  await p.keyboard.down('KeyD')
  await check('opposite, no borrowed time', 119, [0, 0])
  await check('new right signal', 1, [0, 1])
  await p.keyboard.up('KeyD')
  await check('released, no residual blink', 1, [0, 0])
  const touch = p.locator('[data-key=left]'),
    bounds = await touch.boundingBox()
  assert.ok(bounds?.width)
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }],
  })
  await check('touch held left', 120, [1, 0])
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await check('touch released', 1, [0, 0])
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(rows, null, 2))
} finally {
  await browser?.close()
  await web.close()
}
