// Real local game menu / Colyseus server / Chromium. No public signaling or remote endpoints.
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createServer as netServer } from 'node:net'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
const out = process.env.QA_OUT ?? '/tmp/nightshift-drive-stats'
mkdirSync(out, { recursive: true })
const probe = netServer()
await new Promise((ok) => probe.listen(0, '127.0.0.1', ok))
const port = probe.address().port
await new Promise((ok) => probe.close(ok))
process.env.PORT = String(port)
process.env.HOST = '127.0.0.1'
delete process.env.DATABASE_URL
const { server } = await import('../server/index.ts')
const web = await createServer({
  cacheDir: out + '/cache',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
await web.listen()
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? {
        executablePath: process.env.CHROME_PATH,
        args: [
          '--enable-unsafe-swiftshader',
          '--use-angle=swiftshader',
          '--use-gl=angle',
          '--disable-dev-shm-usage',
          '--disable-renderer-backgrounding',
        ],
      }
    : { channel: 'chrome' },
)
try {
  const page = await browser.newPage({ viewport: { width: 624, height: 400 } })
  page.setDefaultTimeout(35000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') console.warn(m.text().slice(0, 200))
  })
  await page.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 0, renderPercent: 65, music: 0 }),
    )
  })
  await page.goto('http://127.0.0.1:' + web.httpServer.address().port + '/?qa')
  const click = async (id) =>
    page
      .locator('[data-act="' + id + '"]')
      .first()
      .click()
  await click('config')
  const toggle = page.locator('[data-opt=stats]')
  assert.equal(await toggle.isChecked(), false)
  await toggle.check()
  await click('home')
  await click('net')
  await page.locator('#endpoint').fill('ws://127.0.0.1:' + port)
  await click('create')
  await page.locator('#lobby-bots').selectOption('1')
  await page.waitForFunction(() => document.querySelector('.pit-count')?.textContent.includes('2 / 6'))
  await click('ready')
  await page.waitForSelector('.hud', { timeout: 90000 })
  await page.waitForFunction(
    () =>
      document.querySelector('#net-health')?.textContent.match(/Джиттер [\d,]+ мс/) &&
      document.querySelector('#net-health').textContent.match(/RTT [\d,]+ мс/) &&
      /Кадр (?:P95 )?[\d,]+ мс/.test(document.querySelector('#stats').textContent),
    undefined,
    { timeout: 45000 },
  )
  const read = await page.evaluate(() => ({
    text: document.querySelector('#net-health').textContent,
    frame: document.querySelector('#stats').textContent,
    packet: window.nightTest.link.diagnostics(),
    fps: window.nightTest.view.engine.getFps(),
  }))
  assert.match(read.text, /Colyseus/)
  assert.match(read.text, /Пропуски № \d/)
  assert.match(read.frame, /Кадр (?:P95 )?[\d,]+ мс/)
  assert.doesNotMatch(read.text, /127\.0\.0\.1|ws:|wss:|\.local/i)
  console.log('Live HUD', JSON.stringify(read))
  if (process.env.QA_SHOTS) {
    // Freeze an already rendered frame for a screenshot on software GPUs, not for the measurement.
    await page.evaluate(() => window.nightTest.view.engine.stopRenderLoop())
    try {
      await page.screenshot({ path: out + '/network-stats.png', timeout: 5000 })
    } catch (error) {
      console.warn('Optional screenshot:', String(error).slice(0, 100))
    }
    await page.evaluate(() => window.nightTest.view.engine.runRenderLoop(window.nightTest.frame))
  }
  await click('pause')
  await click('config')
  await page.locator('[data-opt=stats]').uncheck()
  await click('pause-menu')
  await click('resume')
  await page.waitForFunction(
    () =>
      document.querySelector('#net-health')?.hidden === true &&
      /^RTT /.test(document.querySelector('#stats').textContent),
  )
  console.log('Stats off: compact RTT only; no detailed panel.')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
  await server.gracefullyShutdown(false)
}
