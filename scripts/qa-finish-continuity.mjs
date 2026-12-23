// No capture or QA/debug hooks. A real keyboard driver reads only the public HUD;
// the position sensor passively observes the standard player shader uniform.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { confirmFirstCareer } from './driver-entry.mjs'
const web = await preview({
  configFile: false,
  build: { outDir: resolve(process.env.QA_DIST || 'dist') },
  preview: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})
let browser, page
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: process.env.NS_SOFTWARE_GL
      ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
      : [],
  })
  const p = await browser.newPage({ viewport: { width: 720, height: 450 } })
  page = p
  p.setDefaultTimeout(120000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.on('download', () => errors.push('unexpected download'))
  await p.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, adaptive: false }),
    )
    const sensor = (window.finishSensor = {
      phase: 'idle',
      frames: 0,
      driver: null,
      start: null,
      finish: null,
      city: null,
      peak: 0,
      minRemaining: Infinity,
      shifts: 0,
      seenReplay: false,
      arrival: null,
      result: null,
    })
    const gl = WebGL2RenderingContext.prototype,
      loc = gl.getUniformLocation,
      f = gl.uniform4f,
      vec = gl.uniform4fv,
      seen = new WeakSet()
    gl.getUniformLocation = function (pr, name) {
      const q = loc.call(this, pr, name)
      if (q && name === 'driver') seen.add(q)
      return q
    }
    const note = (v, x, z) => {
      if (!seen.has(v) || !Number.isFinite(x) || !Number.isFinite(z)) return
      sensor.driver = [x, z]
      if (sensor.phase === 'race' && document.querySelector('#shift-panel') && !sensor.start)
        sensor.start = [x, z]
      if (sensor.phase === 'arrival') sensor.finish = [x, z]
      if (
        sensor.phase === 'leaving' &&
        document.querySelector('.hud') &&
        !document.querySelector('#shift-panel') &&
        !sensor.city
      )
        sensor.city = [x, z]
    }
    gl.uniform4f = function (q, x, y, z, w) {
      note(q, x, y)
      return f.call(this, q, x, y, z, w)
    }
    gl.uniform4fv = function (q, v, ...rest) {
      const i = rest[0] || 0
      note(q, v[i], v[i + 1])
      return vec.call(this, q, v, ...rest)
    }
    const key = (code, down) =>
      window.dispatchEvent(
        new KeyboardEvent(down ? 'keydown' : 'keyup', {
          code,
          key: code === 'Escape' ? 'Escape' : code.substring(3).toLowerCase(),
          bubbles: true,
          cancelable: true,
        }),
      )
    sensor.key = key
    let w = false,
      d = false,
      x = false,
      lastGear = '',
      lastPanel = null
    function inputs() {
      sensor.frames++
      const panel = document.getElementById('shift-panel')
      if (sensor.phase === 'race' && panel) {
        if (!w || panel !== lastPanel) {
          key('KeyW', true)
          w = true
          lastPanel = panel
        }
        const lane = [...panel.querySelectorAll('.strip i')].findIndex((el) =>
          el.classList.contains('active-lane'),
        )
        if (lane < 3 && !d) {
          key('KeyD', true)
          d = true
        }
        if (lane === 3 && d) {
          key('KeyD', false)
          d = false
        }
        const speed = Number(document.getElementById('speed')?.textContent) || 0
        sensor.peak = Math.max(speed, sensor.peak)
        const rest = panel.querySelector('.strip>b')?.textContent?.match(/ДО ФИНИША\s*·\s*(\d+)/)
        if (rest) sensor.minRemaining = Math.min(sensor.minRemaining, Number(rest[1]))
        const gear = panel.querySelector('.drag-velocity')?.textContent?.match(/ПЕРЕДАЧА\s+(\d+)/)?.[1]
        if (x) {
          key('KeyX', false)
          x = false
        } else if (
          speed > 8 &&
          gear !== lastGear &&
          (panel.classList.contains('shift-ok') || panel.classList.contains('shift-now'))
        ) {
          key('KeyX', true)
          x = true
          lastGear = gear
          sensor.shifts++
        }
      } else if (w || d || x) {
        key('KeyW', false)
        key('KeyD', false)
        key('KeyX', false)
        w = d = x = false
      }
      requestAnimationFrame(inputs)
    }
    requestAnimationFrame(inputs)
    addEventListener('DOMContentLoaded', () =>
      new MutationObserver(() => {
        if (sensor.phase === 'race' && document.querySelector('.arrival')) {
          sensor.arrival = document.querySelector('.arrival-cut b').textContent
          sensor.finish = sensor.driver?.slice()
          sensor.phase = 'arrival'
          key('KeyW', false)
          key('KeyD', false)
          key('KeyX', false)
        }
        const result = document.querySelector('.results')
        if (sensor.phase === 'arrival' && result) {
          sensor.result = result.querySelector('h1,h2')?.textContent || 'results'
          // Ordinary "Stay" button stops automatic departure, not the game clock.
          result.querySelector('.arrival-return')?.click()
          sensor.phase = 'results'
        }
        if (sensor.phase === 'results' && document.querySelector('.replay')) sensor.seenReplay = true
      }).observe(document.getElementById('ui') || document.body, { subtree: true, childList: true }),
    )
  })
  const go = (act) =>
    p
      .locator('[data-act="' + act + '"]')
      .first()
      .click()
  await p.goto(web.resolvedUrls.local[0])
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  await go('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('.hud')
  await go('map')
  const pier = p.locator('button.spot[title="Неоновый пирс"]')
  const act = await pier.getAttribute('data-act')
  await pier.evaluate((el) => el.click())
  await p.evaluate(() => {
    window.finishSensor.phase = 'race'
    window.finishSensor.start = null
  })
  await go('run.' + act.split('.')[1])
  await p.waitForSelector('#shift-panel')
  console.log('Production smoke: actual drag grid', act)
  const state = () =>
    p.evaluate(() => {
      const q = window.finishSensor
      return {
        phase: q.phase,
        driver: q.driver,
        frames: q.frames,
        peak: q.peak,
        shifts: q.shifts,
        remaining: q.minRemaining,
        signal: document.getElementById('signal')?.textContent,
        lane: [...document.querySelectorAll('.strip i')].findIndex((e) =>
          e.classList.contains('active-lane'),
        ),
        detail: document.querySelector('.strip>b')?.textContent,
      }
    })
  let last
  for (let i = 0; i < 100; i++) {
    await p.waitForTimeout(3500)
    last = await state()
    if (i % 5 === 0) console.log(last)
    if (last.phase === 'results') break
  }
  assert.equal(last.phase, 'results', JSON.stringify(last))
  const report = await p.evaluate(() => {
    const q = window.finishSensor
    return {
      start: q.start,
      finish: q.finish,
      arrival: q.arrival,
      result: q.result,
      peak: q.peak,
      shifts: q.shifts,
      minRemaining: q.minRemaining,
    }
  })
  assert.match(report.arrival, /^(Финиш|Победа)$/)
  assert.ok(
    report.finish && report.start && report.peak > 50 && report.minRemaining < 8,
    JSON.stringify(report),
  )
  console.log('Physical finish', JSON.stringify(report))
  await go('watch')
  await p.waitForSelector('.replay')
  console.log('Replay visible')
  await p.keyboard.press('Escape')
  await p.waitForSelector('.results')
  console.log('Returned to standings')
  assert.ok(await p.evaluate(() => window.finishSensor.seenReplay))
  await p.evaluate(() => {
    window.finishSensor.phase = 'leaving'
  })
  await go('cruise')
  await p.waitForSelector('.hud')
  console.log('City HUD visible')
  // A resting car may reuse exactly the old shader value. A real throttle tap
  // nudges it enough to submit a fresh value; release on the first sample.
  await p.keyboard.down('w')
  await p.waitForFunction(() => !!window.finishSensor.city)
  await p.keyboard.up('w')
  const city = await p.evaluate(() => window.finishSensor.city),
    ex = Math.hypot(city[0] - report.finish[0], city[1] - report.finish[1])
  assert.ok(ex < 1, 'incorrect return pose ' + JSON.stringify({ city, ex, ...report }))
  assert.deepEqual(errors, [])
  console.log(
    'PASS production race → non-DNF → results → replay → results → same street',
    JSON.stringify({ ...report, city, deltaMeters: ex }),
  )
} catch (error) {
  console.error(
    'Final screen',
    await page
      ?.evaluate(() => ({
        hud: !!document.querySelector('.hud'),
        data: document.querySelector('#ui')?.innerText?.slice(0, 250),
        holder: window.finishSensor,
        buttons: [...document.querySelectorAll('[data-act]')].map((e) => e.dataset.act).slice(0, 20),
      }))
      .catch(() => null),
  )
  throw error
} finally {
  await browser?.close()
  await web.close()
}
