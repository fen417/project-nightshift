import {confirmFirstCareer} from './driver-entry.mjs'
// No screen or audio capture. All changes are confined to a temporary browser profile.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const web = await createServer({
  server: { host: '127.0.0.1', port: 5214, strictPort: true, watch: null, hmr: false },
})
const software = process.env.QA_SOFTWARE_GL === '1'
const browser = await chromium.launch({
  ...(process.env.CHROME_PATH
    ? { executablePath: process.env.CHROME_PATH }
    : { channel: process.env.CHANNEL || 'chrome' }),
  ...(software ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {}),
})
const errors = []
try {
  await web.listen()
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  p.setDefaultTimeout(software ? 90000 : 22000)
  if (software)
    await p.addInitScript(() => {
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50 }),
      )
    })
  p.on('pageerror', (e) => {
    errors.push(e.stack)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete/i.test(m.text()))
      errors.push(m.text().slice(-350))
  })
  p.on('request', (r) => {
    if (r.url().includes('api.elevenlabs.io')) errors.push('external synthesis')
  })
  p.on('download', () => errors.push('unexpected download'))
  const go = (k) =>
    p
      .locator('[data-act="' + k + '"]')
      .first()
      .click()
  const key = (k) => p.keyboard.press(k)
  const saved = () => p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  await p.goto('http://127.0.0.1:5214/?qa')
  // Probe the pixels painted by the real HUD, not only the detector helper.
  // World coordinates are metres; stay away from the antialiased boundary.
  const sensor = await p.evaluate(async () => {
    const { drawPatrol } = await import('/src/ui/pursuit.ts')
    const { inPatrolField } = await import('/shared/police/unit.ts')
    const car = { x: 110, z: 110, yaw: 0.55 }
    const u = { car, duty: 'patrol', siren: false, id: 0 }
    const ctx = new OffscreenCanvas(220, 220).getContext('2d')
    drawPatrol(ctx, { player: car, units: [u], phase: 'quiet', now: 0 }, 1)
    const sample = (metres, degrees) => {
      const yaw = car.yaw + (degrees * Math.PI) / 180
      const q = { x: car.x + metres * Math.sin(yaw), z: car.z + metres * Math.cos(yaw), yaw }
      const pixel = ctx.getImageData(Math.floor(q.x), Math.floor(q.z), 1, 1).data
      return [!!pixel[3], inPatrolField(car, q)]
    }
    return [
      [50, 70],
      [50, 95],
      [24, 180],
      [36, 180],
      [84, 0],
      [92, 0],
    ].map(([d, theta]) => sample(d, theta))
  })
  assert.deepEqual(sensor, [
    [true, true],
    [false, false],
    [true, true],
    [false, false],
    [true, true],
    [false, false],
  ])
  console.log('Patrol HUD and actual field: 6/6 painted samples agree')
  await go('career')
  await confirmFirstCareer(p)
  if (software) {
    await p.waitForSelector('.hud')
    // Advance fixed steps behind the rendered HUD on a software GPU instead
    // of making the timing assertion depend on sustaining a hardware FPS.
    await p.evaluate(async () => {
      const { idle } = await import('/shared/physics.ts')
      const s = nightTest.session
      for (let i = 0; i < 250 && s.time < 2.15; i++) s.tick(idle)
    })
  }
  await p.waitForSelector('#incoming')
  await key('t')
  await p.waitForSelector('.handset')
  assert.match(await p.locator('.sms-history').innerText(), /шесть разных заездов/)
  for (const [width, height] of [
    [390, 844],
    [844, 390],
    [1366, 768],
  ]) {
    await p.setViewportSize({ width, height })
    const ok = await p.evaluate(() =>
      ['.handset', '[data-act=acceptsms]'].every((q) => {
        const b = document.querySelector(q).getBoundingClientRect()
        return b.top >= 0 && b.left >= 0 && b.bottom <= innerHeight + 1 && b.right <= innerWidth + 1
      }),
    )
    assert.ok(ok, 'phone bounds at ' + width)
  }
  await go('acceptsms')
  assert.deepEqual((await saved()).smsRoutes, ['call-0'])
  await p.waitForFunction(() => nightTest.audio?.response?.audio?.duration > 400)
  await p.waitForFunction(
    () => nightTest.audio.playlist.title && nightTest.audio.playlist.pursuit.buffers.has('contact'),
  )
  const original = await p.evaluate(() => nightTest.audio.playlist.title)
  const playing = async (name) =>
    p.waitForFunction((name) => {
      const a = nightTest.audio,
        cue = a.playlist.pursuit.current
      return (
        cue?.name === name &&
        a.ctx.currentTime >= cue.at &&
        cue.source.buffer.duration > 7 &&
        cue.source.loop === (name !== 'finish') &&
        a.playlist.media.paused &&
        a.playlist.title === 'Maximum Heat Pursuit'
      )
    }, name)
  const status = await p.evaluate(async () => {
    const g = nightTest,
      s = g.session,
      police = s.pursuit,
      c = s.player
    const { offset } = await import('/shared/roads.ts')
    const { idle } = await import('/shared/physics.ts')
    const u = police.units.find((unit) => unit.duty === 'patrol')
    const pose = offset(u.car, 1.7, 41)
    pose.yaw += Math.PI
    c.reset(pose)
    c.speed = 26
    c.freeRoll(0)
    c.body.setLinvel({ x: 26 * Math.sin(pose.yaw), y: 0, z: 26 * Math.cos(pose.yaw) }, true)
    for (let i = 0; i < 49; i++) s.tick(idle)
    g.view.snap(c)
    return [police.active, u.duty, police.observed, g.audio.response.audio.numberOfChannels]
  })
  assert.deepEqual(status, [true, 'chase', true, 1])
  await p.waitForSelector('#pursuit')
  await p.waitForFunction(() => nightTest.audio.duck && nightTest.audio.response.sources.size > 0)
  assert.match(await p.locator('#police-caption').textContent(), /Yarix SCP-10.+Цвет красный/)
  await playing('contact')
  assert.equal(await p.locator('.now-playing strong').textContent(), 'Maximum Heat Pursuit')
  const position = await p.evaluate(() => nightTest.audio.playlist.media.currentTime)
  assert.ok(position > 0)
  assert.ok(
    await p.evaluate(() => {
      const title = document.querySelector('.now-playing').getBoundingClientRect()
      const caption = document.querySelector('#police-caption').getBoundingClientRect()
      return caption.bottom <= title.top || caption.left >= title.right
    }),
    'dispatch and title overlap',
  )
  await key('n')
  await key('m')
  await p.waitForSelector('#street-map')
  assert.equal(await p.locator('.spot').count(), 35)
  assert.ok((await saved()).wanted > 0)
  await go('spot.0')
  assert.equal(await p.locator('[data-act="run.0"]').count(), 0)
  const yard = await p.evaluate(async () => {
    const { yards, numberOf } = await import('/src/world/venues.ts')
    return numberOf(yards[0])
  })
  await go('spot.' + yard)
  await go('route')
  await p.waitForFunction(() => nightTest.roam?.destination?.kind === 'hideout')
  await p.evaluate(async () => {
    const s = nightTest.session,
      q = s.pursuit
    const { structures } = await import('/shared/police/sites.ts')
    const { offset } = await import('/shared/roads.ts')
    const { idle } = await import('/shared/physics.ts')
    const site = structures[5]
    const u = q.units.find((u) => u.siren || u.duty === 'reserve')
    u.place(site.point, 0, s.time, 'chase')
    const player = s.player,
      pose = offset(site.feet[1], 0, -2.27)
    player.reset(pose)
    player.speed = 14
    player.freeRoll(0)
    player.body.setLinvel({ x: 14 * Math.sin(pose.yaw), y: 0, z: 14 * Math.cos(pose.yaw) }, true)
    s.tick(idle)
    nightTest.view.snap(player)
  })
  await p.waitForSelector('.hud.collapse')
  await p.waitForFunction(() => nightTest.session.pursuit.disabled >= 1)
  await key('Space')
  await p.waitForFunction(() => !nightTest.session.pursuit.cut)
  await p.evaluate(async () => {
    const { hideouts } = await import('/shared/curbs.ts')
    const { idle } = await import('/shared/physics.ts')
    const g = nightTest,
      s = g.session
    s.player.reset(hideouts[3].point)
    for (let i = 0; i < 2350 && s.pursuit.phase !== 'search'; i++) s.tick(idle)
    g.view.snap(s.player)
  })
  await p.waitForSelector('#pursuit[data-mode="search"]')
  await p.waitForFunction(() => nightTest.session.pursuit.hiding)
  await playing('search')
  assert.ok(
    await p.evaluate((t) => Math.abs(nightTest.audio.playlist.media.currentTime - t) < 0.025, position),
  )
  if (software)
    await p.evaluate(async () => {
      const { idle } = await import('/shared/physics.ts')
      const s = nightTest.session
      for (let i = 0; i < 1200 && s.pursuit.phase === 'search'; i++) s.tick(idle)
    })
  await p.waitForFunction(() => nightTest.roam.career.p.escapes > 0)
  await playing('finish')
  await p.waitForFunction(
    ({ title, t }) => {
      const playlist = nightTest.audio.playlist
      return playlist.title === title && !playlist.media.paused && playlist.media.currentTime > t + 0.05
    },
    { title: original, t: position },
  )
  assert.ok(await p.evaluate((t) => nightTest.audio.playlist.media.currentTime < t + 2, position))
  const result = await saved()
  assert.equal(result.wanted, 0)
  assert.ok(result.credits > 6500 && result.takedowns >= 1)
  assert.equal(await p.evaluate(() => nightTest.view.engine._gl.getError()), 0)
  await key('Escape')
  await go('home')
  await p.reload()
  await go('career')
  await confirmFirstCareer(p)
  await p.waitForSelector('.hud')
  assert.equal(await p.evaluate(() => nightTest.roam.phone.unread), false)
  await key('t')
  await p.waitForSelector('.bubble.mine')
  await key('Escape')
  await key('Escape')
  await go('home')
  await go('free')
  await p.waitForSelector('.hud')
  assert.equal(await p.locator('.sms-key').count(), 0)
  assert.equal(
    await p.evaluate(() => nightTest.session.pursuit.units.filter((u) => u.duty === 'patrol').length),
    8,
  )
  // Use the same mixer on a stationary free-drive fixture to exercise
  // the longer handovers without depending on a specific police AI route.
  await p.evaluate(() => {
    const q = nightTest.session.pursuit
    q.phase = 'pursuit'
    q.started = q.now
    q.heat = 20
    q.unseen = -120
    q.sight = undefined
    q.observeAt = q.dispatchAt = q.barrierAt = Infinity
  })
  await playing('contact')
  await playing('chase')
  await p.evaluate(() => {
    nightTest.session.pursuit.heat = 175
  })
  await playing('intercept')
  await p.evaluate(() => {
    nightTest.session.pursuit.heat = 430
  })
  await playing('maximum')
  await p.evaluate(() => {
    nightTest.session.pursuit.phase = 'search'
  })
  await playing('search')
  await p.evaluate(() => {
    nightTest.session.pursuit.phase = 'pursuit'
  })
  await playing('maximum')
  await p.waitForFunction(() => nightTest.audio.playlist.pursuit.voices.size === 1)
  assert.deepEqual(errors, [])
  console.log(
    'Career SMS, GPS, patrol detection, model + paint call, dispatch audio, collapse, evasion, profile, pursuit music, five phases + ending, playlist resume',
  )
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
  await web.close()
}
