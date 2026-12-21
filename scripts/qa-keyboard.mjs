import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const web = await createServer({ server: { host: '127.0.0.1', port: 5191, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await web.listen()
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  const click = (k) => page.click('[data-act="' + k + '"]', { timeout: 8000 })
  await page.goto('http://127.0.0.1:5191/?qa')
  await click('career')
  await click('run.0')
  await page.waitForSelector('.hud')
  const held = new Set()
  const input = async (keys) => {
    for (const old of held)
      if (!keys.includes(old)) {
        await page.keyboard.up(old)
        held.delete(old)
      }
    for (const k of keys)
      if (!held.has(k)) {
        await page.keyboard.down(k)
        held.add(k)
      }
  }
  await input('w')
  await page.waitForFunction(() => window.nightTest.session.player.speed > 7)
  // Driver reads development telemetry only. All user commands go through the keyboard.
  let gate = -1,
    last = 0,
    low = 0,
    turns = 0,
    brake = 0,
    previous = 0,
    dither = 0
  const started = Date.now()
  while (Date.now() - started < 75000) {
    const { t, done, speed, aim, gas, stop, g, dist, rank, impacts, progress } = await page.evaluate(
      async () => {
        const { autopilot } = await import('/shared/race.ts')
        const { session: s } = window.nightTest
        const r = s.run,
          c = s.player
        const target = autopilot(c, r, 3, 1)
        return {
          t: s.time,
          done: r.done,
          speed: c.speed,
          aim: target.steer,
          gas: target.gas,
          stop: target.brake,
          g: r.gate,
          dist: r.route.nearest(c).d,
          rank: r.position,
          impacts: r.hits,
          progress: r.progress,
        }
      },
    )
    if (g !== gate) {
      gate = g
      console.log(g, t.toFixed(2), Math.round(speed * 3.6), dist.toFixed(1), rank, impacts)
    }
    if (done) break
    low = speed < 1 ? low + t - last : 0
    if (low > 1.6) {
      await page.keyboard.press('r')
      low = 0
    }
    const acc = gas > 0.13 ? 'w' : stop > 0.16 ? 's' : ''
    if (previous * aim < 0) dither = 0
    dither += aim
    const steer = dither > 0.48 ? 'd' : dither < -0.48 ? 'a' : ''
    dither -= steer === 'd' ? 1 : steer === 'a' ? -1 : 0
    previous = aim
    if (steer) turns++
    if (acc === 's') brake++
    await input(acc + steer)
    last = t
    await page.waitForTimeout(56)
  }
  await input('')
  console.log('keys active', turns, brake)
  await page.waitForSelector('.results', { timeout: 3500 })
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  console.log(await page.locator('.finish-title').innerText(), profile.credits, profile.topSpeed)
  assert.ok(profile.wins.includes(0))
  assert.ok(turns > 10 && brake > 1)
  await page.click('[data-act="watch"]', { timeout: 3000 })
  await page.waitForSelector('.replay')
  const tape = await page.evaluate(() => {
    const { tape, session } = window.nightTest
    return { end: tape.end, time: session.time, frames: tape.size }
  })
  assert.equal(tape.end, tape.time)
  assert.equal(tape.frames, 1 + Math.ceil(tape.end * 25 - 1e-6))
  await page.keyboard.press('Escape')
  await page.waitForSelector('.results')
  assert.deepEqual(
    await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1'))),
    profile,
  )
  console.log('Live replay', tape)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
}
