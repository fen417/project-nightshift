import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const capture = process.env.CAPTURES
if (capture) await mkdir(capture, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: process.env.CHANNEL || 'chrome' })
const vite = await createServer({ server: { host: '127.0.0.1', port: 5196, strictPort: true } })
const p = await browser.newPage({ viewport: { width: 1440, height: 810 } })
const errors = []
p.on('pageerror', (e) => errors.push(e.stack))
p.on('console', (m) => {
  if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION/.test(m.text())) errors.push(m.text().slice(-450))
})
try {
  await vite.listen()
  await p.goto('http://127.0.0.1:5196/?qa')
  await p.click('[data-act=free]')
  await p.waitForSelector('.hud')
  await p.evaluate(async () => {
    const { stock } = await import('/shared/catalog.ts')
    const { settings } = await import('/src/settings.ts')
    const { autopilot, events } = await import('/shared/race.ts')
    const g = window.nightTest
    g.suspend()
    settings.adaptive = false
    settings.mode = 'Simulation'
    window.round = async (mode) => {
      settings.weather = mode
      await g.start(stock(2), events[5])
      g.suspend()
      const s = g.session,
        r = s.run,
        v = g.view,
        c = s.player
      const draw = async (dt) => {
        await new Promise(requestAnimationFrame)
        g.hud.update(s, v)
        v.render(dt, s.cars, s.weather, r, false, s.time)
      }
      for (let j = 0; !v.vehicles[0].exterior && j < 100; j++) await draw(0.01)
      for (let j = 0; j < 12; j++) await draw(0.01)
      let i = 0
      window.drive = async (n) => {
        for (let k = 0; k < n && !r.done; k++) {
          for (let h = 0; h < 5 && !r.done; h++) {
            const input = autopilot(c, r, 3, 1.065)
            // Release the rear axle once the car is sliding. On dry asphalt
            // a locked rear axle with full front grip otherwise spins it out.
            const sliding = Math.abs(c.lateral) >= 4 + 2 * s.weather.wet
            if (!sliding && Math.abs(input.steer) > 0.22 && i % 200 < 65 && c.speed > 12) {
              input.hand = true
              input.steer *= 1.4
            }
            s.tick(input)
            i++
          }
          await draw(0.05)
        }
        const track = v.trails.track,
          cloud = v.trails.cloud
        return {
          time: +r.time.toFixed(2),
          speed: Math.round(3.6 * c.speed),
          slip: +c.slip.toFixed(2),
          angle: +Math.atan2(c.lateral, c.speed).toFixed(2),
          distance: Math.round(r.progress),
          marks: track.count,
          plumes: cloud.count,
          cap: track.mesh.subMeshes[0].indexCount,
          done: r.done,
          failed: r.failed,
          hits: r.hits,
          resets: r.resets,
          score: Math.round(r.score),
        }
      }
      window.fade = async () => {
        const old = v.time
        v.time += 35
        c.reset(r.route.at(r.event.start))
        v.snap(c)
        await draw(0.01)
        const result = [v.trails.track.mesh.isEnabled(), v.trails.cloud.mesh.isEnabled()]
        v.time = old
        return result
      }
    }
  })
  const results = []
  for (const mode of [0, 3, 5]) {
    await p.evaluate((mode) => window.round(mode), mode)
    let rows = [],
      lastShot = 0,
      no = 0
    for (let j = 0; j < 155; j++) {
      const row = await p.evaluate(() => window.drive(6))
      rows.push(row)
      if (
        capture &&
        row.time - lastShot > 0.78 &&
        no < 15 &&
        ((Math.abs(row.angle) > 0.19 && row.speed > 36) || (no === 0 && row.speed > 80))
      ) {
        lastShot = row.time
        const name = 'road-' + mode + '-' + no++
        row.name = name
        await p.screenshot({ path: join(capture, name + '.jpg'), quality: 94 })
      }
      if (row.done) break
    }
    results.push({ mode, rows })
    const end = rows.at(-1)
    console.log(mode, JSON.stringify(end))
    assert.ok(end.marks > 0 && end.plumes > 0)
    assert.ok(end.done && !end.failed && !end.resets && !end.hits && end.score >= 850)
    assert.ok(rows.every((row) => row.cap <= 1280 * 6))
    assert.deepEqual(await p.evaluate(() => window.fade()), [false, false])
  }
  if (capture) await writeFile(join(capture, 'trails.json'), JSON.stringify(results))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await vite.close()
  if (errors.length) console.error(errors.slice(0, 4))
}
