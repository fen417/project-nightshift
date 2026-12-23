// Checks the actual first-person camera and input pipeline, not a showroom pose.
// The second car uses the same local Game.start path; no save or owned vehicle is changed.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const capture = !!process.env.CAPTURES
const dir = process.env.CAPTURES || '/tmp/nightshift-cockpit-hands'
await mkdir(dir, { recursive: true })
const vite = await createServer({
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
})
let browser
const deadline = setTimeout(() => {
  console.error('Cockpit browser budget exhausted')
  void browser?.close()
}, 240000)
deadline.unref()
try {
  await vite.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: process.env.QA_SOFTWARE_GL
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [],
  })
  const p = await browser.newPage({ viewport: { width: 960, height: 640 } })
  p.setDefaultTimeout(120000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, renderPercent: 75, resolution: 8 }),
    )
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
      mapping: 'standard',
      connected: true,
      index: 0,
    }
    window.handPad = pad
    window.handPadEnabled = false
    Object.defineProperty(navigator, 'getGamepads', { value: () => (window.handPadEnabled ? [pad] : []) })
  })
  await p.goto(vite.resolvedUrls.local[0] + '?qa')
  await p.locator('[data-act=free]').click()
  await p.waitForFunction(() => window.nightTest?.session?.player)
  await p.locator('.hud').waitFor({ state: 'visible' })
  console.log('HUD ready; switching camera')
  await p.keyboard.press('c')
  await p.waitForFunction(() => nightTest.view.cameraIndex === 1)
  await p.evaluate(() => nightTest.view.engine.stopRenderLoop())
  console.log('Entered free drive and first-person camera from the actual menu and C key')
  const captures = []
  async function grab(model, label, axis, fov) {
    const pad = label.startsWith('pad'),
      key = axis < 0 ? 'a' : 'd'
    await p.evaluate(
      async ({ model, pad, axis, fov }) => {
        if (model != null && nightTest.session.player.build.id !== model) {
          const { stock } = await import('/shared/catalog.ts')
          await nightTest.start(stock(model))
          nightTest.view.engine.stopRenderLoop()
        }
        window.handPadEnabled = pad
        window.handPad.axes[0] = pad ? axis : 0
        const { settings } = await import('/src/settings.ts')
        settings.cabinFov = fov
        nightTest.view.cameraIndex = 1
        nightTest.view.look = false
      },
      { model, pad, axis, fov },
    )
    if (axis && !pad) await p.keyboard.down(key)
    const row = await p.evaluate(
      async ({ axis, fov, label, capture }) => {
        const g = nightTest,
          s = g.session,
          v = g.view,
          c = s.player
        // Drive all frames with the browser's unmodified input mapper; rendering every intermediate
        // frame is not required for the physics or the wheel-to-wrist transform.
        for (let i = 0; i < 110; i++) s.tick(g.controls.sample())
        const { settings } = await import('/src/settings.ts')
        settings.cabinFov = fov
        for (let k = 0; k < 1; k++) v.render(1 / 60, s.cars, s.weather, s.run, false, s.time)
        const car = v.vehicles[0],
          driver = car.driver
        const ctx = v.engine._gl
        // Read the fully composed framebuffer in the same frame. In software
        // GL the compositor can stop producing screenshots after we deliberately
        // stop the animation loop, even though Babylon has rendered correctly.
        const snap = () => {
          if (!capture) return {}
          const shot = document.createElement('canvas'),
            canvas = v.engine.getRenderingCanvas()
          shot.width = canvas.width
          shot.height = canvas.height
          const gc = shot.getContext('2d')
          gc.drawImage(canvas, 0, 0)
          const rgba = gc.getImageData(0, 0, shot.width, shot.height).data
          const palette = new Set()
          for (let i = 0; i < rgba.length; i += 132)
            palette.add(((rgba[i] / 8) | 0) * 1024 + ((rgba[i + 1] / 8) | 0) * 32 + ((rgba[i + 2] / 8) | 0))
          return { image: shot.toDataURL('image/png').split(',')[1], colors: palette.size }
        }
        return {
          ...snap(),
          label,
          id: c.build.id,
          steering: c.steering,
          rack: car.steer.rotation.z,
          visible: driver.hands.isEnabled(),
          arms: driver.arms.map((a) => a.isEnabled()),
          fov: v.camera.fov,
          width: ctx.drawingBufferWidth,
          height: ctx.drawingBufferHeight,
        }
      },
      { axis, fov, label, capture },
    )
    if (axis && !pad) await p.keyboard.up(key)
    assert.ok(row.visible && row.arms.every(Boolean))
    if (axis) assert.ok(row.steering * axis > 0.03, label + ': missed steering input ' + row.steering)
    else assert.ok(Math.abs(row.steering) < 0.025)
    assert.ok(Math.abs(row.fov - (fov * Math.PI) / 180) < 0.045)
    if (capture) {
      assert.ok(row.colors > 20, 'blank game framebuffer')
      await writeFile(join(dir, label + '.png'), Buffer.from(row.image, 'base64'))
      delete row.image
    }
    console.log(row)
    captures.push(row)
  }
  await grab(null, 'straight-standard', 0, 70)
  await grab(null, 'left-keyboard', -1, 70)
  await grab(0, 'pad-right-coupe', 0.92, 88)
  await grab(0, 'straight-tight', 0, 55)
  await writeFile(join(dir, 'hands.json'), JSON.stringify({ captures, errors }, null, 2))
  assert.deepEqual(errors, [])
} finally {
  clearTimeout(deadline)
  await browser?.close()
  await vite.close()
}
