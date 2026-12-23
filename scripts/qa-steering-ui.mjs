// Shipped production entry. Read actual submitted vehicle yaw, not dev/game hooks or images.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { confirmFirstCareer } from './driver-entry.mjs'
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
})
let server
try {
  server = await preview({ preview: { host: '127.0.0.1', port: 5294, strictPort: true }, logLevel: 'error' })
  const p = await browser.newPage({ viewport: { width: 500, height: 300 } })
  p.setDefaultTimeout(150000)
  const errors = []
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-240))
  })
  await p.addInitScript(() => {
    // Isolated test-only input; the actual Controls and fixed-step vehicle remain untouched.
    const pad = {
      connected: true,
      mapping: 'standard',
      id: 'test pad',
      index: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad] })
    window.qaStick = (v) => {
      pad.axes[0] = v
    }
    const gl = WebGL2RenderingContext.prototype,
      origin = gl.getUniformLocation,
      send = gl.uniform4f,
      drivers = new WeakSet()
    gl.getUniformLocation = function (program, name) {
      const loc = origin.call(this, program, name)
      if (loc && name === 'driver') drivers.add(loc)
      return loc
    }
    gl.uniform4f = function (loc, x, z, s, c) {
      if (loc && drivers.has(loc) && Math.abs(s * s + c * c - 1) < 0.001) window.qaHeading = Math.atan2(s, c)
      return send.call(this, loc, x, z, s, c)
    }
  })
  await p.goto('http://127.0.0.1:5294')
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  const click = (a) =>
    p
      .locator('[data-act="' + a + '"]')
      .first()
      .click()
  await click('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.keyboard.press('Escape')
  await click('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('.hud')
  await p.keyboard.press('m')
  await click('run.0')
  await p.waitForSelector('.hud')
  // Exercise the actual in-race pause/settings flow, not only a startup preference.
  await p.keyboard.press('Escape')
  await click('config')
  await p.selectOption('[data-opt=mode]', 'Simulation')
  await click('defaults')
  assert.equal(await p.locator('[data-opt=mode]').inputValue(), 'Balanced')
  await p.selectOption('[data-opt=quality]', '0')
  await p.selectOption('[data-opt=mode]', 'Arcade')
  await p.keyboard.press('Escape')
  await click('resume')
  await p.waitForSelector('.hud')
  await p.keyboard.down('w')
  await p.waitForFunction(
    () => Number(document.querySelector('#speed')?.textContent) > 30 && Number.isFinite(window.qaHeading),
  )
  const start = await p.evaluate(() => window.qaHeading)
  await p.keyboard.down('d')
  await p.waitForFunction(
    (a) => Math.atan2(Math.sin(window.qaHeading - a), Math.cos(window.qaHeading - a)) > 0.085,
    start,
  )
  await p.keyboard.up('d')
  const right = await p.evaluate(() => window.qaHeading)
  await p.evaluate(() => window.qaStick(-0.8))
  await p.waitForFunction(
    (a) => Math.atan2(Math.sin(window.qaHeading - a), Math.cos(window.qaHeading - a)) < -0.095,
    right,
  )
  await p.evaluate(() => window.qaStick(0))
  await p.keyboard.up('w')
  const [end, speed] = await p.evaluate(() => [
    window.qaHeading,
    document.querySelector('#speed').textContent,
  ])
  await p.keyboard.press('Escape')
  await p.waitForSelector('[data-act=resume]')
  assert.deepEqual(errors, [])
  console.log(
    'Keyboard right',
    (Math.atan2(Math.sin(right - start), Math.cos(right - start)) * 180) / Math.PI,
    'pad left',
    (Math.atan2(Math.sin(end - right), Math.cos(end - right)) * 180) / Math.PI,
    'speed HUD',
    speed,
  )
} finally {
  await browser.close()
  await server?.close()
}
