// Real local game menu / Colyseus server / Chromium. No public signaling or remote endpoints.
import { Client } from '@colyseus/sdk'
import { confirmPilotName } from './driver-entry.mjs'
import { networkVersion, readyIntent } from '../shared/network.ts'
import { matchMaker } from '@colyseus/core'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createServer as netServer } from 'node:net'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
const out = process.env.QA_OUT ?? '/tmp/nightshift-spectator'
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
const peers = []
const lobbies = new Map()
try {
  const page = await browser.newPage({ viewport: { width: 600, height: 360 }, hasTouch: true })
  page.setDefaultTimeout(10000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const wait = (f, arg, timeout = 18000) => page.waitForFunction(f, arg, { polling: 100, timeout })
  const click = (name) =>
    page
      .locator('[data-act="' + name + '"]')
      .first()
      .click()
  const read = () =>
    page.evaluate(() => {
      const g = window.nightTest,
        s = g.session
      const i = g.watcher.target,
        c = s.cars[i],
        a = g.view.camera.position,
        p = s.player
      return {
        own: s.run.done,
        self: g.link.self,
        id: g.link.order[i],
        i,
        text: document.querySelector('.race-watch').innerText,
        pos: s.run.position,
        time: s.run.time,
        clock: s.time,
        seq: g.link.seq,
        focus: g.view.followed,
        eye: Math.hypot(a.x - c.x, a.z - c.z),
        ownDist: Math.hypot(a.x - p.x, a.z - p.z),
        active: g.watcher.count,
      }
    })
  await page.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 0, renderPercent: 65, music: 0 }),
    )
    window.qaButtons = Array.from({ length: 17 }, () => ({ pressed: false, value: 0 }))
    Object.defineProperty(navigator, 'getGamepads', {
      value: () => [
        {
          mapping: 'standard',
          id: 'QA pad',
          index: 0,
          connected: true,
          buttons: window.qaButtons,
          axes: [0, 0, 0, 0],
        },
      ],
    })
  })
  await page.route(/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i, route => route.abort())
  await page.goto('http://127.0.0.1:' + web.httpServer.address().port + '/?qa')
  await confirmPilotName(page)
  await click('net')
  await page.locator('#endpoint').fill('ws://127.0.0.1:' + port)
  await click('create')
  const id = await page.locator('code').innerText(),
    url = 'ws://127.0.0.1:' + port
  for (let i = 0; i < 2; i++) {
    const room = await new Client(url).joinById(id, { model: i + 2, physicsVersion: networkVersion })
    room.onMessage('grid', (lobby) => lobbies.set(room, lobby))
    room.onMessage('frame', () => {})
    room.onMessage('end', () => {})
    room.onMessage('start', (body) => room.send('loaded',body.race))
    peers.push(room)
  }
  await page.locator('#lobby-bots').selectOption('1')
  await wait(() => document.querySelector('.pit-count')?.textContent.includes('4 / 6'))
  for (let i=0; i<200 && !peers.every(r => lobbies.get(r)?.racers.length === 4); i++) await new Promise(r=>setTimeout(r, 20))
  for (const room of peers) {
    assert.equal(lobbies.get(room)?.racers.length, 4)
    room.send('ready', readyIntent(lobbies.get(room), room.sessionId))
  }
  await click('ready')
  await page.locator('.hud').waitFor({ timeout: 90000 })
  await wait(() => window.nightTest.session.time > 0.3)
  assert.equal(await page.locator('.race-watch').isVisible(), false)
  const authority = matchMaker.getLocalRoomById(id).host,
    s = authority.game
  function stageFinal(i) {
    // Accelerate the fixture by staging the authority four metres before the
    // last plane. Neither the client's run nor a wire result is injected.
    const r = s.runs[i],
      c = s.cars[i]
    r.gate = r.gates.length - 1
    r.last = r.gates[r.gate - 1] ?? 0
    const p = r.route.at(r.event.start + r.next - 4)
    c.reset(p)
    c.body.setLinvel({ x: 12 * Math.sin(p.yaw), y: 0, z: 12 * Math.cos(p.yaw) }, true)
  }
  stageFinal(0)
  await wait(() => document.querySelector('.hud.spectating .race-watch:not([hidden])'))
  let first = await read()
  console.log('Real gate crossed:', JSON.stringify(first))
  assert.equal(first.own, true)
  assert.equal(first.pos, 1)
  assert.ok(first.eye < 16 && first.ownDist > 30)
  const seq = first.seq
  // Batch DOM actions inside the page. Waiting for Chromium compositor
  // screenshots between every button on SwiftShader can outlive the real
  // 30-second finish window. Hit-test the same buttons a finger would tap.
  const switched = await page.evaluate(() => {
    const g = window.nightTest,
      first = g.watcher.target
    const key = (code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
    }
    key('ArrowRight')
    const second = g.watcher.target,
      button = document.querySelector('[data-watch="-1"]'),
      rect = button.getBoundingClientRect()
    const at = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2)
    if (at !== button) throw Error('Spectator previous is not touch hit-testable')
    at.click()
    if (g.watcher.target !== first || second === first) throw Error('keyboard / touch target cycle failed')
    Object.assign(window.qaButtons[5], { pressed: true, value: 1 })
    return second
  })
  await wait((i) => window.nightTest.watcher.target === i, switched)
  console.log('Keyboard, hit-tested touch button and virtual RB changed targets')
  const resumed = await page.evaluate(() => {
    Object.assign(window.qaButtons[5], { pressed: false, value: 0 })
    const key = (code) => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code, bubbles: true }))
      window.dispatchEvent(new KeyboardEvent('keyup', { code, bubbles: true }))
    }
    const click = (sel) => {
      const b = document.querySelector(sel)
      if (!b) throw Error('Missing ' + sel)
      b.click()
    }
    for (const code of ['KeyR', 'ShiftLeft', 'KeyW', 'Escape']) key(code)
    click('[data-act=config]')
    if (!document.querySelector('[data-opt=stats]')) throw Error('Settings did not open')
    click('[data-act=pause-menu]')
    click('[data-act=resume]')
    return window.nightTest.state === 'driving'
  })
  assert.ok(resumed, 'online spectator menu, settings and resume')
  await wait(() => document.querySelector('.hud.spectating'))
  let selected = await read()
  if (!peers.some((p) => p.sessionId === selected.id)) {
    await page.evaluate(() => document.querySelector('[data-watch="1"]').click())
    selected = await read()
  }
  const leaving = peers.find((r) => r.sessionId === selected.id)
  assert.ok(leaving)
  await leaving.leave()
  await wait((i) => window.nightTest.watcher.target !== i && window.nightTest.watcher.count === 2, selected.i)
  const after = await read()
  assert.equal(after.seq, seq)
  assert.equal(after.time, first.time)
  assert.equal(after.self, first.self)
  assert.equal(after.focus, after.i)
  assert.ok(after.eye < 16 && after.ownDist > 30)
  assert.ok(after.clock > first.clock)
  console.log(
    'Keyboard, touch, pad, pause/resume, neutral controls, automatic leave retarget:',
    JSON.stringify(after),
  )
  // Deliver another real finish and wait for the normal shared end notice.
  const remaining = peers.find((p) => p !== leaving)
  stageFinal(authority.lobby.racers.findIndex((d) => d.id === remaining.sessionId))
  await wait(() => window.nightTest.watcher.count === 1)
  const bot = await read()
  assert.match(bot.text, /Бот 04/)
  assert.equal(await page.locator('[data-watch="1"]').isDisabled(), true)
  if (process.env.QA_SHOTS) {
    // No need to steal the remaining finish window from the assertions.
    // Capture asynchronously; never stop the render loop or network.
    void page.screenshot({ path: out + '/spectating.png', timeout: 1500 }).catch(() => {})
  }
  stageFinal(3)
  await page.getByRole('heading', { name: 'Результаты' }).waitFor({ timeout: 35000 })
  const points = await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.network')))
  assert.deepEqual(points, { played: 1, wins: 1, sp: 1800 })
  assert.deepEqual(errors, [])
  console.log('Only remaining bot:', JSON.stringify(bot))
  console.log('Shared podium:', JSON.stringify(points))
} catch (error) {
  console.error('Spectator scenario failed:', error)
  throw error
} finally {
  await Promise.allSettled(peers.map((p) => (p.connection.isOpen ? p.leave() : Promise.resolve())))
  await browser.close()
  await web.close()
  await server.gracefullyShutdown(false)
}
