// Actual HUD in Chromium; fixture exercises snapshot-style rows without
// teleporting the camera. --entry also uses the real career menu/start flow.
// Media is always blocked; this is presentation/physics QA, not audio QA.
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const out = process.env.QA_OUT || '/tmp/ns32-race-standings'
await mkdir(out, { recursive: true })
const web = await createServer({
  cacheDir: out + '/cache',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
})
let browser
try {
  await web.listen()
  const origin = web.resolvedUrls.local[0]
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      '--enable-unsafe-swiftshader',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--disable-dev-shm-usage',
      '--disable-renderer-backgrounding',
    ],
  })
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(90000)
  await page.route('**/*', (route) => {
    if (
      route.request().resourceType() === 'media' ||
      (route.request().resourceType() !== 'script' &&
        /\.(mp3|ogg|opus|wav|m4a|aac|flac)(\?|$)/i.test(route.request().url())) ||
      !route.request().url().startsWith(origin)
    )
      return route.abort()
    return route.continue()
  })
  await page.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0, guide: false }),
    ),
  )
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  const summary = () =>
    page.evaluate(() => ({
      mode: document.querySelector('.race-standings').dataset.unit,
      rows: [...document.querySelectorAll('.race-standings-list > li')].map((li) => ({
        name: li.querySelector('.race-name').textContent,
        place: li.querySelector('.race-place').textContent,
        gap: li.querySelector('.race-gap').textContent,
        detail: li.querySelector('.race-detail').textContent,
        own: li.classList.contains('own'),
      })),
    }))
  if (process.argv.includes('--entry')) {
    await page.goto(origin + '?qa')
    await page.waitForSelector('#driver-name,[data-act=career]')
    const newcomer = page.locator('#driver-name')
    if (await newcomer.count()) {
      await newcomer.fill('Гончик')
      await page.locator('#driver-name-confirm').click()
    }
    const click = (act) =>
      page
        .locator('[data-act="' + act + '"]')
        .first()
        .click()
    await click('career')
    console.log('Career entry opened')
    const name = page.locator('#driver')
    if (await name.count()) await name.fill('Гончик')
    if (await page.locator('[data-act="setup.confirm"]').count()) await click('setup.confirm')
    await page.waitForFunction(() => window.nightTest?.state === 'driving' && nightTest.roam?.phone)
    console.log('Career city loaded')
    await page.evaluate(() => document.querySelector('[data-act=map]').click())
    await click('event.0')
    await click('run.0')
    await page.waitForFunction(() => window.nightTest?.state === 'driving' && nightTest.session?.run)
    console.log('Race loaded')
    assert.equal(await page.locator('.race-standings-list > li').count(), 4)
    await page.evaluate(async () => {
      const g = window.nightTest,
        s = g.session,
        { idle } = await import('/shared/physics.ts')
      g.view.engine.stopRenderLoop()
      // Actually tick the racing world with a held throttle. The same live
      // menu-started session, bots, Run.tick and HUD.update remain in use.
      while (s.countdown > 0 || s.time < 1.5) s.tick({ ...idle, gas: 1 })
      g.hud.update(s, undefined, undefined, performance.now() + 200)
      g.view.snap(s.player)
      g.view.render(0.016, s.cars, s.weather, s.run, false, s.time)
    })
    const time = await summary()
    assert.equal(time.mode, 'time')
    assert.ok(time.rows.find((r) => r.own)?.name)
    if (process.env.QA_SHOTS) await page.screenshot({ path: out + '/career-time.png' })
    await page.evaluate(async () => {
      const g = window.nightTest,
        s = g.session,
        { idle } = await import('/shared/physics.ts')
      while (s.time < 3.3) s.tick({ ...idle, gas: 1 })
      g.hud.update(s, undefined, undefined, performance.now() + 400)
      g.view.snap(s.player)
      g.view.render(0.016, s.cars, s.weather, s.run, false, s.time)
    })
    const dist = await summary()
    assert.equal(dist.mode, 'distance')
    assert.ok(dist.rows.filter((r) => !r.own).every((r) => /м$/.test(r.gap)))
    if (process.env.QA_SHOTS) await page.screenshot({ path: out + '/career-distance.png' })
    console.log('Actual career start + physics + HUD:', JSON.stringify({ time, dist }))
  } else {
    await page.route(origin + 'field-fixture', (route) =>
      route.fulfill({
        contentType: 'text/html',
        body: '<!doctype html><meta charset="utf-8"><main id="ui"></main>',
      }),
    )
    await page.goto(origin + 'field-fixture')
    await page.evaluate(async () => {
      await import('/src/style.css')
      const { HUD } = await import('/src/ui/hud.ts'),
        { Session } = await import('/shared/session.ts'),
        { Spectator } = await import('/src/multiplayer/spectator.ts')
      const names = ['Юрий', 'Александр Супердлинный', 'Мика', 'Раф', 'Сэм', 'Ида']
      const racers = names.map((name, i) => ({ id: 'driver-' + i, model: i, ready: true, name }))
      const s = Session.grid(0, racers)
      const order = racers.map((d) => d.id)
      const watcher = new Spectator({ owner: order[0], courseVersion: 14, event: 0, racers }, order)
      const hud = new HUD(
        document.querySelector('#ui'),
        s,
        undefined,
        undefined,
        true,
        undefined,
        watcher.seats.map((d) => d.label),
      )
      s.countdown = 0
      s.time = 12
      s.runs.forEach((r, i) => {
        r.position = ((i + 2) % 6) + 1
        r.progress = 420 + (3 - r.position) * 37
        r.time = s.time
      })
      hud.update(s, undefined, undefined, 200)
      window.field = { s, hud, watcher }
    })
    const time = await summary()
    assert.equal(time.mode, 'time')
    assert.equal(time.rows.length, 6)
    assert.equal(time.rows.find((r) => r.own).name, 'Юрий')
    assert.deepEqual(
      time.rows.map((r) => r.place),
      ['01', '02', '03', '04', '05', '06'],
    )
    assert.ok(time.rows.filter((r) => !r.own).every((r) => /с$/.test(r.gap)))
    await page.evaluate(() => {
      const { s, hud } = window.field
      s.time = 15
      hud.update(s, undefined, undefined, 400)
    })
    const dist = await summary()
    assert.equal(dist.mode, 'distance')
    assert.equal(dist.rows.find((r) => r.name === 'Александр Супердлинный').gap, '−37 м')
    for (const [width, height] of [
      [1280, 720],
      [640, 360],
      [390, 844],
    ]) {
      await page.setViewportSize({ width, height })
      const layout = await page.evaluate(() => {
        const board = document.querySelector('.race-standings').getBoundingClientRect()
        const rank = document.querySelector('#position').getBoundingClientRect()
        const radar = document.querySelector('.radar').getBoundingClientRect()
        return {
          width: board.width,
          top: board.top,
          bottom: board.bottom,
          rankBottom: rank.bottom,
          radarTop: radar.top,
          rowCount: document.querySelectorAll('.race-standings li').length,
          viewport: innerWidth,
        }
      })
      assert.equal(layout.rowCount, 6)
      assert.ok(layout.width < width / 2 && layout.top >= layout.rankBottom - 1)
      assert.ok(layout.bottom < layout.radarTop, JSON.stringify(layout))
      if (process.env.QA_SHOTS)
        await page.screenshot({ path: out + '/field-' + width + 'x' + height + '.png' })
    }
    await page.evaluate(() => {
      const { s, hud, watcher } = window.field
      s.run.done = s.run.failed = true
      watcher.update(s.runs)
      hud.update(s, undefined, undefined, 600, watcher)
    })
    assert.ok(await page.locator('.race-standings').isVisible())
    assert.equal((await summary()).rows.find((r) => r.own).detail, 'Сход')
    assert.equal(await page.locator('.race-watch').isVisible(), true)
    console.log('Actual responsive HUD + network-style field:', JSON.stringify({ time, dist }))
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await web.close()
}
