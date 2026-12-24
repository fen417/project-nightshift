// Exercise the actual player through the HUD. Only dev uses seeks to
// approach the natural 'ended' boundary without waiting through whole songs.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const live = process.argv.includes('--public')
const site = live ? 'https://fen417.github.io/project-nightshift/' : 'http://127.0.0.1:5224/?qa'
const shots = process.env.CAPTURES
const browser = await chromium.launch({ headless: true, channel: process.env.CHANNEL || 'chrome' })
const names = [
  'After Dark',
  'Break The Law',
  'Full Throttle',
  'Redline Fever',
  'Neon Rebellion',
  'Outrun the Night',
  'Static Overdrive',
  'Noise Complaint',
]
const stems = names.map((name) => '/' + name.toLowerCase().replaceAll(' ', '-'))
const problems = []
let server
async function open(width, height, hasTouch = false) {
  const p = await browser.newPage({ viewport: { width, height }, hasTouch })
  p.on('pageerror', (e) => problems.push(e.message))
  p.on('console', (m) => {
    if (m.type() === 'error') problems.push(m.text().slice(-240))
  })
  const music = new Set()
  p.on('response', (r) => {
    if (r.status() >= 400) problems.push(r.status() + ' ' + r.url())
    const path = new URL(r.url()).pathname
    if (path.endsWith('.ogg') && stems.some((stem) => path.includes(stem))) music.add(r.url())
  })
  const click = (act) => p.click('[data-act="' + act + '"]', { timeout: 16000 })
  const snap = async (name) => {
    if (shots) await p.screenshot({ path: join(shots, name + '.jpg'), quality: 94 })
  }
  const notice = async (old) => {
    await p.waitForFunction(
      (old) => {
        const el = document.querySelector('.now-playing')
        return (
          el && el.querySelector('strong')?.textContent !== old && Number(getComputedStyle(el).opacity) > 0.95
        )
      },
      old || '',
      { timeout: 20000 },
    )
    const title = await p.locator('.now-playing strong').innerText()
    assert(names.includes(title), title)
    return title
  }
  const check = async (name) => {
    const issues = await p.evaluate(() => {
      const r = document.querySelector('.now-playing').getBoundingClientRect()
      const bad = []
      if (r.x < 0 || r.y < innerHeight * 0.48 || r.right > innerWidth || r.bottom > innerHeight)
        bad.push('viewport')
      for (const el of document.querySelectorAll('.radar,.street-prompt,.dial,#keys,.touch button')) {
        if (getComputedStyle(el).visibility === 'hidden') continue
        const b = el.getBoundingClientRect()
        if (b.width && b.height && b.right > r.x && b.x < r.right && b.bottom > r.y && b.y < r.bottom)
          bad.push(el.id || el.className || el.textContent)
      }
      return bad
    })
    await snap(name)
    assert.deepEqual(issues, [], name + ' overlaps ' + issues.join(' '))
  }
  await p.goto(site)
  await p.waitForSelector('.menu')
  assert.equal(music.size, 0)
  return { p, click, snap, notice, music, check }
}
try {
  if (!live) {
    server = await createServer({ server: { host: '127.0.0.1', port: 5224, strictPort: true } })
    await server.listen()
  }
  if (shots) await mkdir(shots, { recursive: true })
  const { p, click, snap, notice, music, check } = await open(1536, 864)
  await click('free')
  await p.waitForSelector('.hud')
  const first = await notice()
  await check('track')
  assert.equal(music.size, 1)
  if (!live) {
    await p.waitForFunction(() => nightTest.audio.playlist.media.currentTime > 0.55)
    await p.evaluate(() => {
      const a = nightTest.audio
      const m = a.ctx.createAnalyser()
      m.fftSize = 8192
      a.buses.music.connect(m)
      window.musicLevel = () => {
        const data = new Float32Array(m.fftSize)
        m.getFloatTimeDomainData(data)
        return data.reduce((sum, x) => sum + x * x, 0) / data.length
      }
    })
    await p.waitForFunction(() => window.musicLevel() > 0.0000001)
  }
  await p.waitForSelector('.now-playing', { state: 'detached', timeout: 6500 })
  await snap('hidden')
  await p.keyboard.press('Escape')
  await p.waitForSelector('[data-act="resume"]')
  if (!live) {
    const time = () => p.evaluate(() => nightTest.audio.playlist.media.currentTime)
    const t = await time()
    await p.waitForTimeout(350)
    assert.ok(Math.abs(t - (await time())) < 0.025)
    assert(await p.evaluate(() => nightTest.audio.playlist.media.paused))
    await click('resume')
    await p.waitForFunction((t) => nightTest.audio.playlist.media.currentTime > t + 0.23, t)
  } else await click('resume')
  await p.waitForSelector('.hud')
  assert.equal(await p.locator('.now-playing').count(), 0)
  if (!live) {
    await p.evaluate(() => {
      const v = nightTest.view
      v.cameraIndex = 1
      const paint = v.vehicles[0].instruments.texture.getContext()
      const draw = paint.fillText.bind(paint)
      window.radioMessages = []
      paint.fillText = (label, ...args) => {
        if (v.radio && label === v.radio.toUpperCase()) window.radioMessages.push(v.radio)
        draw(label, ...args)
      }
    })
    await p.waitForFunction((track) => window.radioMessages.includes(track), first)
  }
  const order = [first]
  for (let i = 1; i <= names.length; i++) {
    if (live || i === 1) await p.keyboard.press('n')
    else {
      await p.waitForFunction(
        () => window.musicLevel() > 0.0000001 && nightTest.audio.playlist.media.currentTime > 0.65,
      )
      await p.evaluate(() => {
        const m = nightTest.audio.playlist.media
        if (m.duration < 208) throw Error('Short track')
        m.currentTime = m.duration - 0.47
      })
    }
    const title = await notice(order.at(-1))
    assert.equal(title, names[(names.indexOf(first) + i) % names.length])
    if (!live) await p.waitForFunction((track) => window.radioMessages.at(-1) === track, title)
    order.push(title)
    assert.equal(await p.locator('.now-playing').count(), 1)
    if (i < 4) {
      const [width, height] = [
        [1280, 720],
        [1024, 650],
        [1366, 768],
      ][i - 1]
      await p.setViewportSize({ width, height })
      await p.waitForTimeout(220)
      await check('desktop-' + width)
    }
  }
  assert.equal(music.size, names.length)
  console.log(order.join(' / '), 'pause, resume, title expiry, cycle')
  await p.keyboard.press('Escape')
  await click('home')
  await click('config')
  const toggle = p.locator('[data-opt="districtMusic"]')
  await toggle.check()
  await snap('options')
  await click('home')
  await click('free')
  await p.waitForSelector('.hud')
  if (!live)
    await p.waitForFunction(() => nightTest.audio.score.beat >= 4 && nightTest.audio.playlist.media.paused)
  await p.waitForTimeout(500)
  assert.equal(await p.locator('.now-playing').count(), 0)
  await p.context().close()
  const phone = await open(390, 844, true)
  await phone.click('free')
  await phone.p.waitForSelector('.hud')
  const name = await phone.notice()
  await phone.check('portrait')
  await phone.p.setViewportSize({ width: 844, height: 390 })
  await phone.p.keyboard.press('n')
  await phone.notice(name)
  await phone.check('landscape')
  await phone.p.context().close()
  const quiet = await open(1216, 700)
  await quiet.click('config')
  await quiet.p.locator('[data-opt="music"]').focus()
  await quiet.p.keyboard.press('Home')
  assert.equal(await quiet.p.locator('[data-opt="music"]').inputValue(), '0')
  await quiet.click('home')
  await quiet.click('free')
  await quiet.p.waitForSelector('.hud')
  await quiet.p.waitForTimeout(800)
  assert.equal(quiet.music.size, 0)
  assert.equal(await quiet.p.locator('.now-playing').count(), 0)
  await quiet.p.context().close()
  console.log('District score, silent music, no prefetch, portrait and landscape touch layouts passed.')
  assert.deepEqual(problems, [])
} finally {
  if (problems.length) console.error(problems)
  await browser.close()
  await server?.close()
}
