import { confirmFirstCareer, confirmPilotName } from './driver-entry.mjs'
import { readFileSync, readdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const live = process.argv.includes('--public')
// Dedicated alternative for CI without ICE interfaces; run with node --import tsx.
const dedicatedBots = process.argv.includes('--dedicated-bots')
assert.ok(!dedicatedBots || !live, '--dedicated-bots uses a loopback-only test server')
const friendsBots = dedicatedBots || process.argv.includes('--friends-bots')
const friends = friendsBots || process.argv.includes('--friends')
const film = process.argv.includes('--film')
const workshop = process.argv.includes('--garage')
// Opt-in CPU fallback for local production smoke tests. Not a hardware benchmark.
const softwareGL = !live && process.env.NS_SOFTWARE_GL === '1'
const readyTimeout = softwareGL ? 120_000 : 30_000
// Include the High/Ultra cold-link budget plus asset loading. Both solo
// flows still require a rendered HUD on the first attempt, without a retry.
const firstStreetTimeout = Math.max(readyTimeout, 55_000)
const expected = readFileSync('dist/index.html', 'utf8').match(/assets\/index-[\w-]+\.js/)[0]
const port = Number(process.env.NS_RELEASE_PORT || 5186)
assert.ok(Number.isInteger(port) && port > 0 && port <= 65535, 'invalid preview port')
const url = live ? 'https://fen417.github.io/project-nightshift/' : 'http://127.0.0.1:' + port + '/'
const launch = () =>
  chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: [
      ...(softwareGL
        ? [
            '--enable-unsafe-swiftshader',
            '--use-gl=angle',
            '--use-angle=swiftshader',
            '--disable-dev-shm-usage',
            '--disable-background-timer-throttling',
            '--disable-renderer-backgrounding',
            '--disable-backgrounding-occluded-windows',
          ]
        : []),
      // This fixture rejects non-loopback requests and supplies zero public ICE servers.
      ...(friends && !live && !dedicatedBots ? ['--allow-loopback-in-peer-connection'] : []),
    ],
    headless: true,
  })
const browser = await launch()
let guestBrowser
let web, raceServer
const ws = 'ws://127.0.0.1:' + (port + 1)
const errors = []
// In a local --friends run only rendezvous is simulated. Both copies still use the
// shipped PeerJS / native WebRTC data channel; no public directory, TURN or STUN.
const peers = new Map()
async function isolatedRendezvous(p) {
  await p.route('**/*', (route) => {
    const host = new URL(route.request().url()).hostname
    if (host && host !== '127.0.0.1') return route.abort()
    return route.continue()
  })
  await p.routeWebSocket('**/*', (ws) => {
    const endpoint = new URL(ws.url())
    const id = endpoint.searchParams.get('id')
    assert.equal(endpoint.hostname, '0.peerjs.com', 'unexpected WebSocket: ' + endpoint.hostname)
    assert.ok(id)
    const send = (message) => ws.send(JSON.stringify(message))
    if (peers.has(id)) return send({ type: 'ID-TAKEN' })
    peers.set(id, send)
    ws.onClose(() => peers.delete(id))
    ws.onMessage((raw) => {
      const msg = JSON.parse(String(raw))
      if (msg.type === 'HEARTBEAT') return
      const dst = peers.get(msg.dst)
      if (dst) dst({ ...msg, src: id })
      else if (msg.type === 'OFFER') send({ type: 'EXPIRE', src: msg.dst })
    })
    send({ type: 'OPEN' })
  })
  await p.addInitScript(() => {
    const RTC = window.RTCPeerConnection
    window.RTCPeerConnection = class extends RTC {
      constructor(options) {
        super({ ...options, iceServers: [] })
      }
    }
  })
}
// The production menu is WebRTC-only. Exercise the optional loopback
// transport from this fixture without shipping a URL switch or endpoint UI.
async function localTransport(page, room = '') {
  const asset = readdirSync('dist/assets').find(name => /^client-[\w-]+\.js$/.test(name))
  assert.ok(dedicatedBots && !live && asset)
  await page.evaluate(async ({ asset, ws, room }) => {
    const { Link } = await import('./assets/' + asset)
    const connect = Link.prototype.connect
    Link.prototype.connect = function (request) {
      return connect.call(this, { ...request, server: ws, code: room, publish: undefined })
    }
  }, { asset, ws, room })
}
const click = (p, act) => p.click('[data-act="' + act + '"]', { timeout: softwareGL ? readyTimeout : 12000 })
async function tab(hash = '', instance = browser) {
  const p = await instance.newPage({
    viewport: softwareGL ? { width: 640, height: 360 } : { width: 1440, height: 860 },
  })
  p.setDefaultTimeout(readyTimeout)
  if (friends && !live && !dedicatedBots) await isolatedRendezvous(p)
  if (softwareGL && friends)
    await p.addInitScript(() => {
      localStorage.setItem('nightshift.settings', JSON.stringify({ quality: 0, renderPercent: 65, music: 0 }))
    })
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  p.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.url() + ' ' + r.status())
  })
  const res = await p.goto(url + '?revision=' + Date.now() + hash, { timeout: 25000 })
  assert.ok(res.ok())
  assert.ok(
    (await p.locator('script[type=module]').first().getAttribute('src')).includes(expected),
    'Wrong build on ' + url + ' (expected ' + expected + ')',
  )
  await confirmPilotName(p)
  if (!hash) {
    const last = p.locator('.menu [data-act=history]')
    await last.waitFor()
    assert.ok(
      await last.evaluate(async (button) => {
        await document.fonts.ready
        return button.getBoundingClientRect().bottom < document.querySelector('#ui > footer').getBoundingClientRect().top
      }),
      'Home menu overlaps the footer',
    )
  }
  return p
}
async function drive(p) {
  // A cold pair of High/Ultra clients shares one GPU. Allow the same
  // pre-race loading window as the room, without relaxing driving checks.
  await p.waitForSelector('.hud', { timeout: friends ? Math.max(readyTimeout, 75_000) : readyTimeout })
  // Keep the shipping controls and 55 km/h pass condition unchanged.
  const hud = () =>
    p.evaluate(() =>
      ['speed', 'signal', 'time', 'position'].map((id) => [id, document.getElementById(id)?.textContent]),
    )
  if (softwareGL) console.log('Before throttle', await hud())
  if (friends && softwareGL)
    await p.waitForFunction(
      () =>
        /ВРЕМЯ/i.test(document.querySelector('#time')?.textContent || '') &&
        /[1-9]/.test(document.querySelector('#time')?.textContent || ''),
    )
  await p.keyboard.down('w')
  try {
    await p.waitForFunction(() => Number(document.getElementById('speed')?.textContent) >= 55)
  } catch (error) {
    console.error(
      'Drive timeout; last actual HUD:',
      await hud(),
      (await p.locator('body').innerText()).slice(-1000),
      errors,
    )
    throw error
  } finally {
    await p.keyboard.up('w')
  }
  console.log('Driving', await p.locator('#speed').innerText(), await p.locator('#position').innerText())
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
}
try {
  if (!live) web = await preview({ preview: { port, host: '127.0.0.1', strictPort: true } })
  if (dedicatedBots) {
    process.env.HOST = '127.0.0.1'
    process.env.PORT = String(port + 1)
    delete process.env.DATABASE_URL
    raceServer = (await import('../server/index.ts')).server
  }
  const p = await tab()
  if (softwareGL) {
    console.log('Local production smoke: headless SwiftShader, 640×360, Low (no FPS claims)')
    await click(p, 'config')
    await p.selectOption('[data-opt=quality]', '0')
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=career]')
  }
  if (friends) {
    await click(p, 'net')
    if (dedicatedBots) await localTransport(p)
    await p.selectOption('#visibility', 'private')
    await click(p, 'create')
    const code = await p.locator('code').innerText({ timeout: 26000 })
    // Independent clients must not steal each other's foreground keyboard state.
    guestBrowser = await launch()
    const invitation = dedicatedBots ? 'TESTLAB2' : code
    const q = await tab('#join=' + invitation, guestBrowser)
    if (dedicatedBots) await localTransport(q, code)
    assert.equal(await q.inputValue('#code'), invitation)
    await q.selectOption('#model', '1')
    await click(q, 'join')
    await q.waitForSelector('code', { timeout: 26000 })
    if (workshop) {
      await click(p, 'lobbytune')
      await p.waitForSelector('.tune-track', { timeout: readyTimeout })
      assert.equal(await p.locator('[data-act="tab.shop"]').count(), 0)
      await click(p, 'pick.rims:3')
      await click(p, 'stylegroup.graphics')
      await p.locator('[data-ink-panel]').selectOption('backglass')
      await p.locator('[data-ink="add.t21"]').click()
      await click(p, 'apply')
      await p.waitForSelector('[data-act="apply"]:disabled')
      await click(p, 'home')
      await p.waitForSelector('code')
      assert.equal(await p.locator('code').innerText(), code)
      console.log('Workshop saved and returned to the same lobby')
    }
    if (friendsBots) {
      await p.selectOption('#lobby-bots', '4')
      const roster = (t) =>
        t
          .locator('.pit-field li')
          .evaluateAll((rows) =>
            rows.flatMap((r) =>
              /Бот/.test(r.querySelector('small')?.textContent || '')
                ? [r.querySelector('span').textContent.trim()]
                : [],
            ),
          )
      await Promise.all(
        [p, q].map((t) =>
          t.waitForFunction(() => document.querySelector('.pit-count')?.textContent.trim() === '6 / 6'),
        ),
      )
      const models = await roster(p)
      assert.equal(models.length, 4)
      assert.deepEqual(await roster(q), models)
      console.log('Two players and four authoritative AI seats:', models)
    }
    await Promise.all([p, q].map((t) => click(t, 'ready')))
    await Promise.all([p, q].map(drive))
    if (friendsBots) {
      for (const t of [p, q]) {
        assert.match(await t.locator('#position').innerText(), /\/\s*06\b/)
        assert.equal(
          await t.locator('.grid-skip').count(),
          0,
          'career-only director must not be on either network HUD',
        )
      }
    }
    const raceSeconds = () => {
      const [m, s] = (document.querySelector('#time b')?.textContent || '').split(':')
      return Number(m) * 60 + Number(s)
    }
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=resume]')
    const start = await q.evaluate(raceSeconds)
    assert.ok(Number.isFinite(start))
    await q.waitForFunction((t) => {
      const [m, s] = (document.querySelector('#time b')?.textContent || '').split(':')
      return Number(m) * 60 + Number(s) > t + 1
    }, start)
    const end = await q.evaluate(raceSeconds)
    await p.keyboard.press('Escape')
    await p.waitForSelector('.hud')
    await p.keyboard.press('Escape')
    await p.waitForSelector('[data-act=resume]')
    await click(p, 'home') // only this action closes the host-owned room
    await p.waitForSelector('[data-act=career]', { timeout: 18000 })
    if (dedicatedBots) await q.waitForSelector('.hud')
    else await q.waitForSelector('[data-act=career]', { timeout: 18000 })
    console.log(
      (dedicatedBots ? 'Colyseus' : 'Private WebRTC') + ': host paused and resumed; guest clock',
      start,
      '->',
      end,
      dedicatedBots ? '; explicit host exit left the guest racing' : '; explicit host exit closed the room',
    )
  } else if (film) {
    // A fresh player can enter this timed event. Let the clock expire
    // after driving and recovering. Use only the shipped game controls.
    await click(p, 'career')
    await confirmFirstCareer(p)
    await p.waitForSelector('.hud', { timeout: firstStreetTimeout })
    await p.keyboard.press('m')
    await click(p, 'event.1')
    await click(p, 'run.1')
    await drive(p)
    await p.keyboard.press('r')
    // The first timed course allows 83 seconds. Budget for its full clock
    // and for rendering below real time on software WebGL.
    await p.waitForSelector('.results', { timeout: softwareGL ? 240000 : 125000 })
    assert.match(await p.locator('.results').innerText(), /время вышло/i)
    const saved = () => p.evaluate(() => localStorage.getItem('nightshift.career-v1'))
    const before = await saved()
    assert.equal(JSON.parse(before).races, 1)
    await click(p, 'watch')
    await p.waitForSelector('.replay')
    await p.keyboard.press('Space')
    await p.keyboard.press('c')
    await p.keyboard.press('ArrowRight')
    const [movie] = await Promise.all([
      p.waitForEvent('download', { timeout: 9500 }),
      (async () => {
        await click(p, 'film.video')
        await p.waitForSelector('button.recording', { timeout: 3000 })
        await p.waitForTimeout(2100)
        await p.keyboard.press('Space')
      })(),
    ])
    const bytes = readFileSync(await movie.path()).length
    assert.ok(bytes > 50000)
    await p.keyboard.press('Escape')
    await p.waitForSelector('.results')
    assert.equal(await saved(), before)
    console.log('Timed result, reset, replay, video and unchanged career', movie.suggestedFilename(), bytes)
  } else {
    await click(p, 'career')
    await confirmFirstCareer(p)
    await p.waitForSelector('.hud', { timeout: firstStreetTimeout })
    await p.keyboard.press('m')
    console.log('Career loaded; starting first sprint')
    await click(p, 'run.0')
    await drive(p)
    await p.keyboard.press('c')
    await p.keyboard.press('Escape')
    await click(p, 'home')
    await click(p, 'garage')
    await click(p, 'tab.style')
    if (workshop) {
      await click(p, 'stylegroup.wheels')
      assert.equal(await p.locator('.tune-track .garage-option').count(), 13)
      const credits = () => p.locator('.bench-balance').innerText()
      const before = await credits()
      await click(p, 'pick.rims:4')
      await click(p, 'compare')
      assert.equal(await p.locator('[data-act="apply"]').isDisabled(), true)
      assert.equal(await credits(), before)
      await click(p, 'compare')
      await click(p, 'apply')
      assert.notEqual(await credits(), before)
      await click(p, 'tab.parts')
      await click(p, 'tab.style')
      assert.equal(await p.locator('.tune-track .chosen').getAttribute('data-act'), 'pick.rims:4')
      await click(p, 'stylegroup.body')
      await click(p, 'stylesection.kits')
      assert.equal(await p.locator('[data-act="aero.2"]').isDisabled(), true)
      console.log('Garage comparison, purchase, retained selection and career locks verified')
      await click(p, 'stylegroup.graphics')
      const print = key => p.locator(`[data-ink="${key}"]`).click()
      const panel = p.locator('[data-ink-panel]')
      assert.equal(await panel.locator('option').count(), 10)
      await panel.selectOption('leftGlass')
      await print('add.t0')
      await print('pair')
      await panel.selectOption('rightGlass')
      assert.equal(await p.locator('[data-ink="pair"]').getAttribute('aria-pressed'), 'true')
      await p.locator('[data-ink-move]').selectOption('windshield')
      await print('undo')
      assert.equal(await panel.inputValue(), 'rightGlass')
      await print('redo')
      assert.equal(await panel.inputValue(), 'windshield')
      await click(p, 'apply')
      const pilot = await p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
      assert.ok(pilot.cars.find(car => car.id === pilot.car).graphics.some(([surface, art]) =>
        surface === 'windshield' && art === 't0'))
      console.log('Side windows, transfer to windscreen, undo, redo and saved artwork verified')
    }
  }
  assert.deepEqual(errors, [])
  console.log('Verified', url, expected)
} catch (error) {
  // The dedicated server installs an uncaught-exception shutdown handler; report
  // an unsuccessful acceptance check explicitly rather than letting it exit 0.
  console.error(error)
  process.exitCode = 1
} finally {
  await guestBrowser?.close()
  await browser.close()
  if (raceServer) await raceServer.gracefullyShutdown(false)
  await web?.close()
  if (errors.length) console.error(errors)
}
