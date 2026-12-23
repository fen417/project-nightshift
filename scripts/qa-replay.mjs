import { confirmFirstCareer } from './driver-entry.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 5198, strictPort: true } })
const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
const capture = process.env.CAPTURES
if (capture) await mkdir(capture, { recursive: true })
const errors = []
page.on('pageerror', (e) => {
  errors.push(e.message)
  console.error(e.message)
})
page.on('console', (m) => {
  if (m.type() === 'error' || /GL_INVALID|INVALID_OPERATION/.test(m.text())) errors.push(m.text().slice(-350))
})
const click = (key) => page.click('[data-act="' + key + '"]', { timeout: 6500 })
const shot = async (name) => {
  if (capture) await page.screenshot({ path: join(capture, name + '.jpg'), quality: 94 })
}
const save = () => page.evaluate(() => localStorage.getItem('nightshift.career-v1'))
const seek = async (time) =>
  page.locator('.record input').evaluate(async (a, t) => {
    a.value = String(t)
    a.dispatchEvent(new Event('input', { bubbles: true }))
    for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame)
  }, time)
try {
  await server.listen()
  await page.goto('http://127.0.0.1:5198/?qa')
  await click('career')
  await confirmFirstCareer(page)
  await click('map')
  await click('run.0')
  await page.waitForSelector('.hud')
  // Accelerate only the fixed-step simulation. Use the normal input recorder.
  const last = await page.evaluate(async () => {
    const { autopilot } = await import('/shared/race.ts')
    const g = nightTest,
      s = g.session,
      c = s.player,
      r = s.run
    for (let i = 0; i < 9000 && !r.done; i++) {
      const input = autopilot(c, r, 3, 1.065)
      s.tick(input)
      g.tape.record(s, input)
    }
    return {
      x: c.x,
      z: c.z,
      time: s.time,
      first: g.tape.first,
      end: g.tape.end,
      bytes: g.tape.bytes,
      samples: g.tape.size,
    }
  })
  console.log(last)
  assert.ok(last.end > 19 && last.end === last.time && last.bytes < 8000000)
  await page.waitForSelector('.results')
  const saved = await save()
  await page.waitForTimeout(300)
  await shot('results')
  await click('watch')
  await page.waitForSelector('.replay')
  await page.waitForFunction(() => nightTest.film.position > 0.25, undefined, { timeout: 3500 })
  await page.keyboard.press('Space')
  const at = await page.innerText('#film-clock')
  await page.waitForTimeout(120)
  assert.equal(await page.innerText('#film-clock'), at)
  assert.equal(await page.evaluate(() => nightTest.film.shot), 7)
  await seek(12)
  assert.equal(await page.evaluate(() => nightTest.view.cameraIndex), 1)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => Math.abs(nightTest.view.camera.rotation.z) > 0.01, undefined, {
    timeout: 3500,
  })
  await page.keyboard.press('Space')
  for (const t of [14.05, 15.6, 17.7, 19.9, 22.5, 26]) {
    await seek(t)
    // Test the actual view basis. Euler roll can be zero while the up
    // vector retains the tilt of the previous shot.
    const bank = await page.evaluate(() => Math.abs(nightTest.view.camera.getViewMatrix().m[4]))
    assert.ok(bank < 0.001, 'tilted horizon at ' + t + ': ' + bank)
  }
  await seek(17)
  assert.equal(await page.evaluate(() => nightTest.view.cameraIndex), 3)
  await page.keyboard.press('c')
  for (const t of [1.2, 4.3, 6.5, 7.2, 11.85, 14.7, 16.27, 20.15, 22.2, 25.5]) {
    await seek(t)
    await shot('road-' + t)
  }
  await seek(8.72)
  for (let i = 1; i <= 7; i++) {
    await click('film.angle')
    await page.waitForTimeout(80)
    assert.equal(await page.evaluate(() => nightTest.film.shot), i)
    await page.waitForFunction(
      () => nightTest.view.vehicles[0].driver.hands.isEnabled() === (nightTest.view.cameraIndex === 1),
    )
    if (i < 7)
      assert.equal(await page.evaluate(() => nightTest.view.vehicles[0].driver.hands.isEnabled()), i === 4)
    await shot('shot-' + i)
  }
  await page.keyboard.press('c')
  const [photo] = await Promise.all([page.waitForEvent('download', { timeout: 6500 }), click('film.photo')])
  const png = await readFile(await photo.path())
  assert.equal(png.readUInt32BE(0), 0x89504e47)
  assert.ok(png.length > 100000)
  // Inspect the actual MediaRecorder download through the browser decoder.
  // Keep it local and fail on a black/empty stream as well as a missing file.
  await page.evaluate(() => {
    const make = URL.createObjectURL.bind(URL)
    URL.createObjectURL = (b) => {
      const url = make(b)
      if (b instanceof Blob && b.type.startsWith('video/')) window.movieSource = url
      return url
    }
  })
  await seek(5.75)
  await page.keyboard.press('v')
  await page.waitForSelector('button.recording', { timeout: 3500 })
  await page.waitForFunction(() => nightTest.film.position > 7, undefined, { timeout: 4500 })
  await shot('recording')
  await page.keyboard.press('c')
  await page.waitForFunction(() => nightTest.film.position > 8.2, undefined, { timeout: 4500 })
  const [movie] = await Promise.all([page.waitForEvent('download', { timeout: 8500 }), click('film.video')])
  await page.keyboard.press('Space')
  const file = await readFile(await movie.path())
  assert.ok(file.length > 55000)
  const ext = movie.suggestedFilename().split('.').pop()
  assert.ok(['webm', 'mp4'].includes(ext))
  if (capture) await movie.saveAs(join(capture, 'recording.' + ext))
  const report = await page.evaluate(async () => {
    const v = document.createElement('video')
    v.src = window.movieSource
    v.muted = true
    v.playsInline = true
    await v.play()
    const image = document.createElement('canvas')
    image.width = 64
    image.height = 36
    const ctx = image.getContext('2d', { willReadFrequently: true })
    const sample = async () => {
      await new Promise((resolve) => v.requestVideoFrameCallback(resolve))
      ctx.drawImage(v, 0, 0, image.width, image.height)
      return ctx.getImageData(0, 0, image.width, image.height).data
    }
    const a = await sample()
    await new Promise((r) => setTimeout(r, 500))
    const b = await sample()
    v.pause()
    const change = a.reduce((sum, n, i) => sum + Math.abs(n - b[i]), 0) / a.length
    return {
      w: v.videoWidth,
      h: v.videoHeight,
      change,
      audio: v.webkitAudioDecodedByteCount,
      active: nightTest.film.clip.active,
      playing: nightTest.film.playing,
    }
  })
  console.log('Saved video', ext, file.length, report)
  assert.ok(
    report.change > 1 &&
      report.w >= 720 &&
      report.h >= 400 &&
      report.audio > 0 &&
      !report.active &&
      !report.playing,
  )
  await seek(8.72)
  await page.keyboard.press('ArrowRight')
  await page.waitForFunction(() => Math.abs(nightTest.film.position - 13.72) < 0.02)
  await page.keyboard.press('ArrowLeft')
  await page.waitForFunction(() => Math.abs(nightTest.film.position - 8.72) < 0.02)
  await click('film.rate')
  await seek(last.end - 0.18)
  await click('film.toggle')
  await page.waitForFunction(() => !nightTest.film.playing, undefined, { timeout: 3500 })
  const finish = await page.evaluate(() => {
    const { film: f, session: s } = nightTest
    return [f.scene.player.x, f.scene.player.z, s.player.x, s.player.z, f.position, f.scene.run.gate]
  })
  assert.ok(Math.abs(finish[0] - last.x) + Math.abs(finish[1] - last.z) < 0.001)
  assert.deepEqual(finish.slice(2), [last.x, last.z, last.end, 10])
  assert.equal(await save(), saved)
  await page.keyboard.press('Space')
  await page.waitForFunction(() => nightTest.film.position < 2)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.results')
  const baseline = await page.evaluate(() => nightTest.view.scene.meshes.length)
  for (const [w, h] of [
    [390, 844],
    [844, 390],
    [1440, 810],
  ]) {
    await page.setViewportSize({ width: w, height: h })
    await click('watch')
    await seek(10.85)
    await click('film.angle')
    await click('film.angle')
    await shot('screen-' + w)
    const clipped = await page.evaluate(() =>
      [...document.querySelectorAll('.replay button,.record')]
        .filter((b) => {
          const r = b.getBoundingClientRect()
          return r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight
        })
        .map((b) => b.outerHTML.slice(0, 72)),
    )
    assert.deepEqual(clipped, [])
    await click('film.exit')
    assert.equal(await page.evaluate(() => nightTest.view.scene.meshes.length), baseline)
    assert.equal(await save(), saved)
  }
  if (capture && process.argv.includes('--demo')) {
    await click('watch')
    await seek(0)
    await page.evaluate(() => {
      window.maxTilt = 0
      const { view: v } = nightTest
      v.scene.onAfterRenderObservable.add(() => {
        if (nightTest.film && v.cameraIndex !== 1)
          window.maxTilt = Math.max(window.maxTilt, Math.abs(v.camera.getViewMatrix().m[4]))
      })
    })
    const [demo] = await Promise.all([page.waitForEvent('download', { timeout: 57000 }), click('film.video')])
    const ext = demo.suggestedFilename().split('.').pop()
    await demo.saveAs(join(capture, 'sprint.' + ext))
    assert.equal(await page.evaluate(() => nightTest.film.position), last.end)
    const tilt = await page.evaluate(() => window.maxTilt)
    console.log('Max external camera tilt', tilt)
    assert.ok(tilt < 0.001)
    await click('film.exit')
    assert.equal(await save(), saved)
  }
  await click('retry')
  await page.waitForSelector('.hud')
  assert.equal(await page.evaluate(() => nightTest.tape.end), 0)
  assert.deepEqual(errors, [])
  console.log(
    'Finish, 7 cameras, PNG, video, seek, pause, end, restart, exit, profile isolation and 3 sizes passed',
  )
} finally {
  await browser.close()
  await server.close()
  if (errors.length) console.error(errors.slice(0, 3))
}
