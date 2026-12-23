import { confirmFirstCareer } from './driver-entry.mjs'
import { readFileSync } from 'node:fs'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { preview } from 'vite'

const live = process.argv.includes('--public')
const friends = process.argv.includes('--friends')
const film = process.argv.includes('--film')
// Opt-in CPU fallback for local production smoke tests. Not a hardware benchmark.
const softwareGL = !live && process.env.NS_SOFTWARE_GL === '1'
const readyTimeout = softwareGL ? 120_000 : 30_000
const expected = readFileSync('dist/index.html', 'utf8').match(/assets\/index-[\w-]+\.js/)[0]
const url = live ? 'https://fen417.github.io/project-nightshift/' : 'http://127.0.0.1:5186/'
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: process.env.CHANNEL || 'chrome' }),
  ...(softwareGL
    ? { args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] }
    : {}),
  headless: true,
})
let web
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
const click = (p, act) => p.click('[data-act="' + act + '"]', { timeout: softwareGL ? readyTimeout : 12000 })
async function tab(hash = '') {
  const p = await browser.newPage({
    viewport: softwareGL ? { width: 640, height: 360 } : { width: 1440, height: 860 },
  })
  p.setDefaultTimeout(readyTimeout)
  if (friends && !live) await isolatedRendezvous(p)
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
  return p
}
async function drive(p) {
  await p.waitForSelector('.hud', { timeout: readyTimeout })
  // Keep the shipping controls and 55 km/h pass condition unchanged.
  const hud = () =>
    p.evaluate(() =>
      ['speed', 'signal', 'time', 'position'].map((id) => [id, document.getElementById(id)?.textContent]),
    )
  if (softwareGL) console.log('Before throttle', await hud())
  await p.keyboard.down('w')
  try {
    await p.waitForFunction(() => Number(document.getElementById('speed')?.textContent) >= 55)
  } catch (error) {
    console.error('Drive timeout; last actual HUD:', await hud())
    throw error
  } finally {
    await p.keyboard.up('w')
  }
  console.log('Driving', await p.locator('#speed').innerText(), await p.locator('#position').innerText())
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
}
try {
  if (!live) web = await preview({ preview: { port: 5186, host: '127.0.0.1', strictPort: true } })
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
    if (!live) await click(p, 'direct')
    await p.selectOption('#visibility', 'private')
    await click(p, 'create')
    const code = await p.locator('code').innerText({ timeout: 26000 })
    const q = await tab('#join=' + code)
    assert.equal(await q.inputValue('#code'), code)
    await q.selectOption('#model', '1')
    await click(q, 'join')
    await q.waitForSelector('code', { timeout: 26000 })
    await Promise.all([p, q].map((t) => click(t, 'ready')))
    await Promise.all([p, q].map(drive))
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
    await Promise.all([p, q].map((t) => t.waitForSelector('[data-act=career]', { timeout: 18000 })))
    console.log(
      'Private WebRTC: host paused and resumed; guest clock',
      start,
      '->',
      end,
      '; explicit host exit closed the room',
    )
  } else if (film) {
    // A fresh player can enter this timed event. Let the clock expire
    // after driving and recovering. Use only the shipped game controls.
    await click(p, 'career')
    await confirmFirstCareer(p)
    await p.waitForSelector('.hud')
    await p.keyboard.press('m')
    await click(p, 'event.1')
    await click(p, 'run.1')
    await drive(p)
    await p.keyboard.press('r')
    await p.waitForSelector('.results', { timeout: 70000 })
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
    await p.waitForSelector('.hud')
    await p.keyboard.press('m')
    console.log('Career loaded; starting first sprint')
    await click(p, 'run.0')
    await drive(p)
    await p.keyboard.press('c')
    await p.keyboard.press('Escape')
    await click(p, 'home')
    await click(p, 'garage')
    await click(p, 'tab.style')
  }
  assert.deepEqual(errors, [])
  console.log('Verified', url, expected)
} finally {
  await browser.close()
  await web?.close()
  if (errors.length) console.error(errors)
}
