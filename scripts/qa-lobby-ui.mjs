// Real menu -> Colyseus lobby -> asset preparation -> held grid -> countdown.
// A second SDK driver deliberately withholds its loaded ack until this page is ready.
import { confirmPilotName } from './driver-entry.mjs'
import assert from 'node:assert/strict'
import { mkdirSync, writeFileSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
import { createServer as netServer } from 'node:net'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { Link } from '../src/client.ts'
import { stock } from '../shared/catalog.ts'
const out = process.env.QA_OUT || '/tmp/nightshift-lobby-ui'
mkdirSync(out, { recursive: true })
const probe = netServer()
await new Promise((ok) => probe.listen(0, '127.0.0.1', ok))
const port = probe.address().port
await new Promise((ok) => probe.close(ok))
process.env.HOST = '127.0.0.1'
process.env.PORT = String(port)
delete process.env.DATABASE_URL
const { server } = await import('../server/index.ts')
const http = await createServer({
  cacheDir: out + '/vite-cache',
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
})
await http.listen()
const url = 'http://127.0.0.1:' + http.httpServer.address().port
const ws = 'ws://127.0.0.1:' + port
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? {
        executablePath: process.env.CHROME_PATH,
        args: [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--disable-dev-shm-usage',
          '--disable-renderer-backgrounding',
          '--disable-background-timer-throttling',
          '--disable-backgrounding-occluded-windows',
        ],
      }
    : { channel: 'chrome' },
)
let guest
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  page.setDefaultTimeout(30000)
  const cdp = await page.context().newCDPSession(page)
  async function shot(name) {
    if (!process.env.QA_SHOTS) return
    try {
      const cap = await Promise.race([
        cdp.send('Page.captureScreenshot', {
          format: 'png',
          fromSurface: false,
          captureBeyondViewport: false,
        }),
        sleep(4500).then(() => null),
      ])
      if (cap?.data) writeFileSync(out + '/' + name + '.png', Buffer.from(cap.data, 'base64'))
      else console.warn('Screenshot busy: ' + name)
    } catch (e) {
      console.warn('Screenshot unavailable:', String(e))
    }
  }
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (['warning', 'error'].includes(m.type())) console.log('browser:', m.text().slice(0, 210))
  })
  const hostTune=stock(8), guestTune=stock(8)
  hostTune.mods.engine=3; hostTune.paint='#ff0088'; hostTune.plate='HOST8'
  guestTune.mods.engine=1; guestTune.paint='#11cc55'; guestTune.plate='GUEST8'
  await page.addInitScript((hostTune) => {
    localStorage.setItem('nightshift.free-garage-v1', JSON.stringify({builds:{8:hostTune},designs:{}}))
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 0, renderPercent: 65, music: 0 }),
    )
    window.pilotPad = {
      id: 'QA',
      index: 0,
      mapping: 'standard',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ value: 0, pressed: false })),
    }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [window.pilotPad] })
  }, hostTune)
  await page.route(/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i, route => route.abort())
  await page.goto(url + '/?qa')
  await confirmPilotName(page, 'Ночной хост')
  const click = async (act) => page.locator('[data-act="' + act + '"]').click()
  await click('net')
  await page.locator('#endpoint').fill(ws)
  await click('create')
  await page.waitForSelector('.pit')
  const code = await page.locator('.pit code').innerText()
  let grid
  guest = new Link({
    grid: (id, g) => {
      grid = g
    },
    start: () => {},
    finish: () => {},
    disconnected: (e) => console.log('guest:', e),
  })
  await guest.connect({ server: ws, code, model: 3, garage:[guestTune], event: 4, name: 'Ночной гость' })
  const until = async (fn) => {
    for (let i = 0; i < 1800; i++) {
      if (fn()) return
      await sleep(35)
    }
    throw Error('Timeout ' + fn)
  }
  await until(() => grid?.racers.length === 2)
  assert.deepEqual(grid.racers.map(d => d.name), ['Ночной хост', 'Ночной гость'])
  await page.locator('#lobby-event').selectOption('4')
  await page.locator('#lobby-bots').selectOption('3')
  await click('lobbymodel.9')
  await until(() => grid?.event === 4 && grid.racers.length === 5 && grid.racers[0].model === 9)
  const focused = page.locator('[data-act="lobbymodel.9"]')
  await focused.focus()
  guest.ready()
  await until(() => grid.racers[1].ready)
  await page.waitForTimeout(100)
  assert.equal(await focused.evaluate((e) => e === document.activeElement), true)
  assert.equal(await page.locator('.pit-model').count(), 10)
  console.log('Host/guest room and controls verified before capture')
  await shot('lobby-desktop')
  await page.setViewportSize({ width: 390, height: 780 })
  await shot('lobby-mobile')
  assert.ok(await page.evaluate(() => document.querySelector('.screen').scrollWidth <= innerWidth + 1))
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.locator('.pit-model[aria-pressed="true"]').focus()
  await page.evaluate(() => {
    window.pilotPad.buttons[12] = { pressed: true, value: 1 }
  })
  await page.waitForTimeout(180)
  await page.evaluate(() => {
    window.pilotPad.buttons[12] = { pressed: false, value: 0 }
  })
  assert.equal(await page.locator(':focus').getAttribute('data-act'), 'lobbymodel.8')
  await page.keyboard.press('Enter')
  await until(() => grid.racers[0].model === 8 && grid.racers[1].ready)
  await page.locator('#lobby-common-car').check()
  await until(()=>grid.commonCar && grid.racers.every(d=>d.model===8))
  assert.deepEqual(grid.racers.map(d=>d.build),[hostTune,guestTune,undefined,undefined,undefined])
  assert.ok(grid.racers.slice(0,2).every(d=>!d.ready))
  guest.ready()
  await until(()=>grid.racers[1].ready)
  await click('lobbymodel.7')
  await until(()=>grid.racers.every(d=>d.model===7))
  assert.ok(grid.racers[1].ready && grid.racers.every(d=>!d.build))
  await click('lobbymodel.8')
  await until(()=>grid.racers.every(d=>d.model===8))
  assert.ok(grid.racers[1].ready)
  assert.deepEqual(grid.racers.map(d=>d.build),[hostTune,guestTune,undefined,undefined,undefined])
  console.log(
    'Lobby OK: 10 models, six slots, three bots, route 4, authority, focus, keyboard, gamepad and mobile width.',
  )
  const trace = []
  page.on('response', (r) => {
    if (r.url().includes('.glb') && !r.url().includes('?import')) trace.push(r.url().split('/').pop())
  })
  // Hold real GLB bytes on a cold tab, not an artificial 'ready' variable.
  let assetAt = 0,
    holdVerified = false
  await page.route(
    (u) => u.pathname.endsWith('.glb') && !u.searchParams.has('import') && !u.searchParams.has('url'),
    async (route) => {
      if (!assetAt) {
        assetAt = Date.now()
        const visible = await page.locator('.grid-loading').isVisible()
        await sleep(1200)
        holdVerified =
          visible &&
          !!guest.latest?.loading &&
          guest.latest.clock === 0 &&
          guest.latest.countdown === 4 &&
          guest.latest.loaded === 0
      }
      await route.continue()
    },
  )
  // Keep the same code and tier during the actual drive; software GL is not
  // a consumer GPU benchmark, so use a small drawing area on the CI machine.
  if (process.env.CHROME_PATH) await page.setViewportSize({ width: 600, height: 400 })
  const entered = Date.now()
  await click('ready')
  await page.waitForSelector('.grid-loading', { state: 'attached' })
  await shot('grid-loading')
  await until(() => guest.latest?.loading && guest.latest.loaded === 1)
  assert.deepEqual(guest.s.player.build,guestTune)
  assert.deepEqual(guest.s.cars[1].build,hostTune)
  assert.equal(guest.latest.countdown, 4)
  assert.equal(guest.latest.clock, 0)
  const stats = await page.evaluate(() => ({
    stage: document.querySelector('.grid-loading')?.dataset.stage,
    models: window.nightTest.view.vehicles.map((v) => v.detailState),
    draws: window.nightTest.view.engine._drawCalls.current,
    lens: window.nightTest.view.lens.ready,
  }))
  assert.ok(
    assetAt && holdVerified,
    'cold GLB was held behind the visible loading screen and stopped host clock',
  )
  assert.equal(stats.stage, 'peers')
  assert.ok(stats.models.every((v) => v === 'ready'))
  assert.ok(stats.draws > 0 && stats.lens)
  await shot('grid-wait')
  console.log(
    'Real graphic barrier held',
    JSON.stringify({
      elapsedMs: Date.now() - entered,
      ...stats,
      loaded: guest.latest.loaded,
      required: guest.latest.required,
      clock: guest.latest.clock,
      countdown: guest.latest.countdown,
      glb: trace,
    }),
  )
  guest.loaded()
  await page.waitForFunction(
    () =>
      !document.querySelector('.grid-loading') &&
      document.querySelector('#signal') &&
      window.nightTest.state === 'driving',
  )
  console.log('Released once; first HUD countdown:', await page.locator('#signal').textContent())
  assert.deepEqual(errors, [])
} finally {
  guest?.leave()
  guest?.s?.dispose()
  await browser.close()
  await http.close()
  await server.gracefullyShutdown(false)
}
