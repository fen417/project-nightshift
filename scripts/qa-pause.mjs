import { confirmFirstCareer } from './driver-entry.mjs'
// Use the real Vite production entry point. No debug hooks, screenshots or recording.
// Run after npm run build: node --import tsx scripts/qa-pause.mjs
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const addr = '127.0.0.1',
  webPort = 5277,
  racePort = 5276
const web = await preview({
  build: { outDir: process.env.NS_PAUSE_DIST || 'dist' },
  preview: { host: addr, port: webPort, strictPort: true },
  logLevel: 'error',
})
let browser, server
const errors = []
const frames = (p, n) =>
  p.evaluate(async (n) => {
    for (let i = 0; i < n; i++) await new Promise(requestAnimationFrame)
  }, n)
const click = (p, act) =>
  p
    .locator('[data-act="' + act + '"]')
    .first()
    .click()
const hud = (p) => p.locator('.hud').waitFor()
const overlay = (p) => p.locator('[data-act="resume"]').waitFor()
const seconds = (text) => {
  const [m, s] = text.split(':')
  return 60 * Number(m) + Number(s)
}
const time = async (p) => seconds(await p.locator('#time b').innerText())
const tab = async () => {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 }, hasTouch: true })
  const p = await ctx.newPage()
  p.setDefaultTimeout(40000)
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 250))
  })
  await p.addInitScript(() => {
    localStorage.setItem('nightshift.settings', JSON.stringify({ quality: 0, adaptive: false }))
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
    window.qaPauseButtons = buttons
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [
        { mapping: 'standard', id: 'QA pad', index: 0, connected: true, axes: [0, 0, 0, 0], buttons },
      ],
    })
  })
  await p.goto('http://' + addr + ':' + webPort + '/')
  assert.equal(await p.evaluate(() => window.nightTest), undefined)
  return p
}
const pad = async (p, down) => {
  await p.evaluate((down) => {
    const b = window.qaPauseButtons[9]
    b.pressed = down
    b.value = +down
  }, down)
  await frames(p, 8)
}
try {
  browser = await chromium.launch({
    headless: true,
    channel: process.env.CHANNEL || 'chrome',
    args: ['--disable-background-networking'],
  })
  const offline = await tab()
  await click(offline, 'career')
  await confirmFirstCareer(offline)
  await hud(offline)
  await click(offline, 'map')
  await click(offline, 'run.0')
  await hud(offline)
  await offline.waitForFunction(
    () =>
      /^\d{2}:\d{2}\.\d{2}$/.test(document.querySelector('#time b')?.textContent || '') &&
      parseFloat(document.querySelector('#time b').textContent.split(':')[1]) > 0.3,
  )
  const before = await time(offline)
  await offline.keyboard.down('Escape')
  await overlay(offline)
  await offline.keyboard.down('Escape')
  await overlay(offline)
  await offline.keyboard.up('Escape')
  await click(offline, 'config')
  await offline.locator('[data-opt=quality]').selectOption('1')
  await offline.keyboard.press('Escape')
  await overlay(offline)
  await click(offline, 'config')
  await click(offline, 'pause-menu')
  await overlay(offline)
  await offline.waitForTimeout(2500)
  await offline.keyboard.press('Escape')
  await hud(offline)
  const after = await time(offline)
  assert.ok(
    after >= before - 0.01 && after - before < 1.2,
    'offline timer jumped: ' + before + ' to ' + after,
  )
  await pad(offline, true)
  await overlay(offline)
  await pad(offline, false)
  await pad(offline, true)
  await hud(offline)
  await frames(offline, 8)
  await hud(offline)
  await pad(offline, false)
  await offline.locator('[data-act="pause"]').tap()
  await overlay(offline)
  await click(offline, 'home')
  await offline.locator('.menu').waitFor()
  await click(offline, 'config')
  await offline.keyboard.press('Escape')
  await offline.locator('.menu').waitFor()
  console.log(
    'OFFLINE: Esc/repeat, paused timer ' +
      before +
      ' -> ' +
      after +
      ', settings back, gamepad Start held, touch and explicit exit passed',
  )
  await offline.context().close()
  process.env.HOST = addr
  process.env.PORT = String(racePort)
  delete process.env.DATABASE_URL
  server = (await import('../server/index.ts')).server
  const a = await tab(),
    b = await tab(),
    both = (f) => Promise.all([a, b].map(f))
  await both(async (p) => {
    await click(p, 'net')
    await p.locator('#endpoint').fill('ws://' + addr + ':' + racePort)
  })
  await click(a, 'create')
  const code = await a.locator('code').innerText()
  await b.locator('#code').fill(code)
  await click(b, 'join')
  await both((p) => click(p, 'ready'))
  await both(hud)
  await b.waitForFunction(() => Number(document.querySelector('#time b')?.textContent?.split(':')[1]) > 0.45)
  const t0 = await time(b)
  await a.keyboard.press('Escape')
  await overlay(a)
  assert.equal(await a.locator('[data-act=retry]').count(), 0)
  await click(a, 'config')
  await a.keyboard.press('Escape')
  await overlay(a)
  await b.waitForFunction((t) => {
    const [m, s] = (document.querySelector('#time b')?.textContent || '0:0').split(':')
    return 60 * Number(m) + Number(s) > t + 1.6
  }, t0)
  const t1 = await time(b)
  await a.keyboard.press('Escape')
  await hud(a)
  const resumed = await time(a)
  assert.ok(resumed >= t0 + 1.4)
  await a.locator('[data-act=pause]').tap()
  await overlay(a)
  await click(a, 'home')
  await a.locator('.menu').waitFor()
  await b.locator('.hud').waitFor()
  assert.deepEqual(errors, [])
  console.log(
    'ONLINE: same live session continued from ' +
      t0 +
      ' to ' +
      t1 +
      ' while host menu/settings was open; resumed at ' +
      resumed +
      '; explicit exit left the other driver in race',
  )
} finally {
  await browser?.close()
  if (server) await server.gracefullyShutdown(false)
  await new Promise((resolve) => web.httpServer.close(resolve))
}
