import {confirmFirstCareer} from './driver-entry.mjs'
// Simulation samples only. No capture, pixel readback or file export.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({
  server: { host: '127.0.0.1', port: 5274, strictPort: true, hmr: false, watch: null },
})
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(45000)
  const errors = []
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message.slice(0, 220))
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete/i.test(m.text()))
      errors.push(m.text().slice(-300))
  })
  p.on('download', () => errors.push('unexpected download'))
  await p.goto('http://127.0.0.1:5274/?qa')
  const go = (act) =>
    p
      .locator('[data-act="' + act + '"]')
      .first()
      .click()
  await go('career')
  await confirmFirstCareer(p)
  const ready = () => p.waitForFunction(() => window.nightTest?.roam?.phone && nightTest.state === 'driving')
  await ready()
  const start = async () => {
    await p.keyboard.press('m')
    await go('event.0')
    await go('run.0')
    await p.waitForFunction(() => nightTest.state === 'driving' && nightTest.session?.run)
  }
  const race = async () => {
    const last = await p.evaluate(async () => {
      const { autopilot } = await import('/shared/race.ts')
      const s = nightTest.session
      for (let i = 0; i < 18000 && !s.run.done; i++) {
        const u = autopilot(s.player, s.run, 3, 1.065)
        s.tick(u)
        nightTest.tape.record(s, u)
      }
      const { x, z, yaw } = s.player
      return { x, z, yaw, wet: s.weather.wet, time: s.time }
    })
    await p.waitForSelector('.arrival')
    const check = async () =>
      p.evaluate(() => {
        const { session: s, view: v } = nightTest
        const { x, z, yaw } = s.player,
          position = v.camera.position
        const rects = ['.arrival-time', '.arrival-cut', '.arrival-event', '.arrival button'].map((k) =>
          document.querySelector(k).getBoundingClientRect(),
        )
        const intersect = (a, b) =>
          a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top
        return {
          x,
          z,
          yaw,
          t: s.time,
          eye: [position.x, position.y, position.z],
          fov: v.camera.fov,
          fit:
            rects.every(
              (b) => b.right <= innerWidth + 1 && b.left >= -1 && b.bottom <= innerHeight && b.top >= 0,
            ) &&
            !intersect(rects[0], rects[3]) &&
            !intersect(rects[1], rects[3]),
          error: v.engine._gl.getError(),
        }
      })
    await p.waitForTimeout(750)
    const a = await check()
    assert.ok(a.fit, JSON.stringify(a))
    assert.ok(a.fov > 0.33 && a.fov < 2.75 && a.eye.every(Number.isFinite))
    assert.equal(a.error, 0)
    await p.waitForTimeout(80)
    assert.deepEqual(a, await check())
    assert.equal(a.t, last.time)
    return last
  }
  const verify = async (last) => {
    await ready()
    const pose = await p.evaluate(() => {
      const { session: s, roam: r, view: v } = nightTest
      const { x, z, yaw } = s.player
      return {
        x,
        z,
        yaw,
        t: s.weatherStart,
        wet: s.weather.wet,
        earned: r.career.p.wins.length,
        traffic: !!s.traffic,
        police: !!s.pursuit,
        renderError: v.engine._gl.getError(),
      }
    })
    const error = Math.hypot(pose.x - last.x, pose.z - last.z)
    assert.ok(error < 0.1 && Math.abs(Math.sin(last.yaw - pose.yaw)) < 0.01, JSON.stringify({ last, pose }))
    assert.equal(pose.earned, 1)
    assert.ok(pose.traffic && pose.police && pose.t === last.time && Math.abs(pose.wet - last.wet) < 0.05)
    assert.equal(pose.renderError, 0)
    console.log(
      'Street continuity',
      JSON.stringify({ errorMeters: error, yawDelta: pose.yaw - last.yaw, weatherTime: pose.t }),
    )
  }
  await start()
  const first = await race()
  await p.waitForSelector('.arrival-return')
  await verify(first)
  await start()
  await p.setViewportSize({ width: 390, height: 844 })
  const second = await race()
  await p.keyboard.press('Enter')
  await p.click('.arrival-return')
  await p.waitForSelector('.arrival-return', { state: 'detached' })
  await go('watch')
  await p.waitForFunction(() => !!nightTest.film)
  await p.keyboard.press('Escape')
  await p.waitForSelector('.results')
  await p.keyboard.press('Escape')
  await verify(second)
  await p.setViewportSize({ width: 844, height: 390 })
  await start()
  const third = await race()
  await go('standings')
  await go('cruise')
  await verify(third)
  assert.deepEqual(errors, [])
  console.log('Three finishes including automatic return, manual departure and replay passed')
} finally {
  await browser?.close()
  await server.close()
}
