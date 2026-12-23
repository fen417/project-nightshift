// Real menu, keyboard + HUD + WebAudio in a temporary browser context.
// With software GL, bring the car up to speed using the normal fixed-step
// session rather than assuming hardware frame times.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const server = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    ...(process.env.QA_SOFTWARE_GL
      ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
      : {}),
  })
  const page = await browser.newPage({ viewport: { width: 1024, height: 640 }, hasTouch: true })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text())
    }
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0 }),
    ),
  )
  await page.goto(server.resolvedUrls.local[0] + '?qa')
  await page.locator('[data-act="free"]').first().click()
  const meter = page.locator('#nitro')
  await meter.waitFor()
  assert.equal(await meter.getAttribute('aria-valuenow'), '100')
  await page.keyboard.down('KeyW')
  if (process.env.QA_SOFTWARE_GL) {
    await page.evaluate(() => {
      const g = window.nightTest,
        s = g.session
      for (let i = 0; i < 900 && s.player.speed < 13; i++) s.tick(g.controls.sample())
    })
  }
  await page.waitForFunction(() => window.nightTest.session.player.speed > 9)
  await page.evaluate(() => {
    const audio = window.nightTest.audio
    const analyser = audio.ctx.createAnalyser()
    analyser.fftSize = 512
    audio.motor.nitro.connect(analyser)
    window.qaNitroPower = () => {
      const a = new Float32Array(512)
      analyser.getFloatTimeDomainData(a)
      return Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length)
    }
  })
  await page.keyboard.down('ShiftLeft')
  await page.waitForFunction(
    () =>
      window.nightTest.session.player.nitroLevel > 0.45 &&
      Number(document.querySelector('#nitro').getAttribute('aria-valuenow')) < 100 &&
      window.qaNitroPower() > 0.0001,
  )
  const on = await page.evaluate(() => ({
    label: document.querySelector('#nitro').textContent,
    charge: window.nightTest.session.player.nitroCharge,
    level: window.nightTest.session.player.nitroLevel,
    signalRMS: window.qaNitroPower(),
    speed: window.nightTest.session.player.groundSpeed * 3.6,
    shaderReady: window.nightTest.view.vehicles[0].fx.getEffect()?.isReady() === true,
  }))
  assert.match(on.label, /ТЯГА/)
  assert.ok(on.shaderReady)
  if (process.env.QA_SCREENSHOT) await page.screenshot({ path: process.env.QA_SCREENSHOT })
  await page.keyboard.up('ShiftLeft')
  await page.waitForFunction(() => document.querySelector('#nitro').textContent.includes('ПАУЗА'))
  const released = await meter.textContent()
  await page.keyboard.up('KeyW')
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ on, released, webglAndJsErrors: errors.length }))
} finally {
  await browser?.close()
  await server.close()
}
