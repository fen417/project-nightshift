// Launch a real career race from the same menus a player uses. Stage the
// vehicle just inside the expanded outside edge of gate 1 to get a reproducible gate crossing on any GPU.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { confirmFirstCareer } from './driver-entry.mjs'
const out = process.env.QA_OUT ?? '/tmp/nightshift-race-bearing'
await mkdir(out, { recursive: true })
const web = await createServer({
  cacheDir: out + '/cache',
  server: { host: '127.0.0.1', port: 0, watch: null, hmr: false },
})
await web.listen()
const browser = await chromium.launch(
  process.env.CHROME_PATH
    ? {
        executablePath: process.env.CHROME_PATH,
        args: [
          '--enable-unsafe-swiftshader',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--disable-dev-shm-usage',
        ],
      }
    : { channel: 'chrome' },
)
try {
  const p = await browser.newPage({ viewport: { width: 800, height: 500 } })
  p.setDefaultTimeout(60000)
  p.on('pageerror', (error) => console.log('Page error', String(error)))
  await p.addInitScript(() =>
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0 }),
    ),
  )
  const click = (act) =>
    p
      .locator('[data-act="' + act + '"]')
      .first()
      .click()
  await p.goto(web.resolvedUrls.local[0] + '?qa')
  await click('career')
  await confirmFirstCareer(p)
  await p.waitForFunction(() => window.nightTest?.state === 'driving' && nightTest.roam?.phone)
  await p.evaluate(() => document.querySelector('[data-act=map]').click())
  await click('event.0')
  await click('run.0')
  await p.waitForFunction(() => window.nightTest?.state === 'driving' && nightTest.session?.run)
  const sweep = await p.evaluate(async () => {
    const g = nightTest,
      s = g.session,
      r = s.run,
      c = s.player,
      before = r.gates[0]
    const { idle } = await import('/shared/physics.ts')
    g.view.engine.stopRenderLoop()
    s.countdown = 0
    while (s.time < 1.5) s.tick(idle)
    r.gate = 0
    r.last = 0
    r.progress = before - 5
    const gate = r.checkpoint()
    // Outside the old ±9.53m; inside the western recessed asphalt.
    const lane = gate.left + 1.65
    if (lane >= -11.5) throw Error('Regression fixture lost the wide asymmetrical road')
    const pos = r.route.at(r.event.start + before - 3, lane)
    c.reset(pos)
    c.body.setLinvel({ x: 12 * Math.sin(pos.yaw), y: 0, z: 12 * Math.cos(pos.yaw) }, true)
    const a = []
    let best = Infinity
    for (let i = 0; i < 46; i++) {
      s.tick({ ...idle, gas: 0.2 })
      g.hud.update(s)
      const b =
        (Number(document.querySelector('#nav i').style.transform.match(/rotate\((.*?)rad\)/)[1]) * 180) /
        Math.PI
      const d = Math.hypot(c.x - pos.x, c.z - pos.z)
      a.push({ gate: r.gate, b, d, signal: document.querySelector('#signal').textContent })
      if (Math.abs(3 - d) < best) {
        best = Math.abs(3 - d)
        if (r.gate === 1) {
          g.view.snap(c)
          g.view.render(0.016, s.cars, s.weather, r)
          break
        }
      }
    }
    if (r.gate < 1) throw Error('The car did not physically pass the gate')
    g.view.snap(c)
    g.view.render(0.016, s.cars, s.weather, r)
    return a
  })
  const jump = Math.max(...sweep.slice(1).map((d, i) => Math.abs(d.b - sweep[i].b)))
  assert.ok(jump < 25)
  assert.ok(sweep.every((d) => d.signal !== 'РАЗВОРОТ'))
  assert.equal(sweep.at(-1).gate, 1)
  console.log(
    'Live HUD, career race:',
    JSON.stringify({ samples: sweep.length, first: sweep[0], last: sweep.at(-1), maxJump: jump }),
  )
  await writeFile(out + '/hud-gate-samples.json', JSON.stringify(sweep, null, 2))
  if (process.env.QA_SHOTS) {
    try {
      await p.screenshot({ path: out + '/race-gate-hud.png', timeout: 5000 })
      console.log('Screenshot:', out + '/race-gate-hud.png')
    } catch (error) {
      console.warn('Optional compositor capture unavailable:', String(error).slice(0, 140))
    }
  }
} finally {
  await browser.close()
  await web.close()
}
