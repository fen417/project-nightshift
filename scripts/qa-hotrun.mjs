// Runs the production menus and local fixed-step session in a disposable browser profile.
// Stages the vehicle either side of actual gates to keep the UI check independent of driver skill.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const web = await createServer({
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
  logLevel: 'error',
})
let browser
try {
  await web.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    ...(process.env.QA_SOFTWARE_GL
      ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }
      : {}),
  })
  const p = await browser.newPage({ viewport: { width: 820, height: 560 } })
  p.setDefaultTimeout(90000)
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50 }),
    ),
  )
  await p.goto(web.resolvedUrls.local[0] + '?qa')
  const go = async (k) => p.locator('[data-act="' + k + '"]').first().click()
  await go('sound')
  await go('free')
  await p.waitForSelector('.hud')
  if (process.env.QA_SOFTWARE_GL) {
    // Visual construction and the initial draw run normally. Validate DOM and
    // the real physics, not rendering throughput, during the fixed-step fixture.
    await p.evaluate(() => {
      const view = nightTest.view
      const draw = view.render.bind(view)
      let n = 0
      view.render = (...args) => {
        if (++n % 600 === 0) draw(...args)
      }
    })
  }
  async function select() {
    await go('map')
    await go('spot.12')
    assert.ok(await p.locator('[data-act="run.12"]').count())
    await go('hotrun.12')
    await p.waitForSelector('.hud')
    await p.waitForFunction(() => nightTest.session?.hotRun?.phase === 'grid')
  }
  async function cross(all) {
    return p.evaluate(async (all) => {
      const { idle } = await import('/shared/physics.ts'),
        { offset } = await import('/shared/roads.ts')
      const s = nightTest.session,
        r = s.run,
        c = s.player
      while (s.countdown > 0) s.tick(idle)
      for (let k = 0; k < 80 && (all ? !r.done : s.hotRun.phase === 'grid'); k++) {
        const pos = r.checkpoint(),
          start = r.gate
        for (const delta of [-1.8, 0.15]) {
          const q = offset(pos, 0, delta)
          c.reset(q)
          c.speed = 12
          c.freeRoll(0)
          c.body.setLinvel({ x: 12 * Math.sin(q.yaw), y: 0, z: 12 * Math.cos(q.yaw) }, true)
          s.tick(idle)
        }
        if (r.gate !== start + 1) throw Error('missed fixture gate ' + start)
      }
      return { phase: s.hotRun.phase, time: r.time, police: s.pursuit.unitCount }
    }, all)
  }
  const credits = async () =>
    p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1'))?.credits ?? 6500)
  await select()
  console.log('Career map: ordinary race and optional hot contract coexist')
  const first = await cross(false)
  assert.equal(first.phase, 'race')
  assert.ok(first.police > 0)
  await go('pause')
  const before = await p.evaluate(() => nightTest.session.time)
  await p.waitForTimeout(250)
  assert.equal(await p.evaluate(() => nightTest.session.time), before)
  assert.equal(await p.locator('[data-act="retry"]').count(), 0)
  const balance = await credits()
  await go('cruise')
  await p.waitForSelector('.hud')
  await p.waitForFunction(() => !nightTest.session?.hotRun && !!nightTest.roam)
  assert.equal(await credits(), balance)
  console.log('Live police, pause and abandon: no credits or race result')
  await select()
  const crossed = await cross(true)
  assert.equal(crossed.phase, 'escape')
  await p.waitForFunction(() =>
    document.querySelector('#position')?.textContent.includes('ФИНИШ ЗАФИКСИРОВАН'),
  )
  assert.equal(await p.locator('.results').count(), 0)
  await p.evaluate(async () => {
    const s = nightTest.session,
      { hideouts } = await import('/shared/curbs.ts'),
      { idle } = await import('/shared/physics.ts')
    s.player.reset(hideouts[2].point)
    for (let i = 0; i < 6300 && !s.complete; i++) s.tick(idle)
    if (!s.complete) throw Error('no mission outcome')
  })
  await p.waitForSelector('.results')
  assert.match(await p.locator('.results').innerText(), /Ушёл от погони/i)
  assert.equal(await credits(), balance + 1450)
  assert.equal(await p.locator('[data-act="watch"]').count(), 0)
  await go('retry')
  await p.waitForFunction(() => nightTest.session?.hotRun?.phase === 'grid')
  assert.equal(await credits(), balance + 1450)
  console.log(
    'Race line stays live; physical hideout, separate payout, no false replay, retry preserves contract',
  )
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await web.close()
}
