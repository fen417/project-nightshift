import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { port: 5192, strictPort: true, host: '127.0.0.1' } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await server.listen()
  const p = await browser.newPage({ viewport: { width: 1380, height: 780 } })
  const errors = []
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-250))
  })
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(8000)
  await p.addInitScript(() => {
    window.pad = {
      id: 'Virtual Gamepad',
      index: 1,
      mapping: 'standard',
      timestamp: 0,
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    }
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => {
        window.pad.sampled = true
        return [null, window.pad]
      },
    })
  })
  await p.goto('http://127.0.0.1:5192/?qa')
  await p.waitForSelector('.menu')
  const button = (i, value) =>
    p.evaluate(
      ([i, value]) => {
        window.pad.sampled = false
        window.pad.buttons[i] = { value, pressed: value > 0.5 }
      },
      [i, value],
    )
  const tap = async (i) => {
    // A cold start can take longer than a tap between two frames.
    // Let the game poll both edges before the test sends the next input.
    await button(i, 1)
    await p.waitForFunction(() => window.pad.sampled)
    await button(i, 0)
    await p.waitForFunction(() => window.pad.sampled)
  }
  const click = (k) => p.click('[data-act="' + k + '"]')
  const axis = (v) =>
    p.evaluate((v) => {
      window.pad.axes[0] = v
    }, v)
  await tap(13)
  assert.equal(await p.locator('.menu .sel').getAttribute('data-act'), 'free')
  await tap(0)
  await p.waitForSelector('.hud')
  await axis(0.08)
  assert.equal(await p.evaluate(() => window.nightTest.controls.sample().steer), 0)
  await button(7, 1)
  await p.waitForFunction(() => window.nightTest.session.player.speed > 11)
  await axis(0.75)
  await p.waitForFunction(() => window.nightTest.session.player.steering > 0.12)
  await axis(0)
  await tap(3)
  assert.equal(await p.evaluate(() => window.nightTest.view.cameraIndex), 1)
  await button(2, 1)
  await p.waitForFunction(() => window.nightTest.view.look === true)
  await button(2, 0)
  await button(7, 0)
  await button(6, 1)
  await p.waitForFunction(
    () => window.nightTest.session.player.gear === -1 && window.nightTest.session.player.speed < -2,
  )
  await button(6, 0)
  await tap(1)
  await tap(9)
  await p.waitForSelector('[data-act="resume"]')
  await tap(9)
  await p.waitForSelector('.hud')
  await p.keyboard.press('Escape')
  await click('home')
  await click('config')
  await click('bind.left')
  await p.keyboard.press('ArrowRight')
  await click('bind.gas')
  await p.keyboard.press('s')
  await p.reload()
  await click('free')
  await p.waitForSelector('.hud')
  await p.keyboard.down('ArrowRight')
  await p.keyboard.down('s')
  const remap = await p.evaluate(() => window.nightTest.controls.sample())
  assert.ok(remap.gas === 1 && remap.brake === 0 && remap.steer < -0.5)
  await p.keyboard.up('ArrowRight')
  await p.keyboard.up('s')
  await p.keyboard.press('Escape')
  assert.ok((await p.locator('.panel p').innerText()).startsWith('S / W'))
  console.log('Virtual pad, menu, triggers, reversing, camera, reset, pause and saved keyboard remap', remap)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
