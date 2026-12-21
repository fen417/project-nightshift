import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const web = await createServer({ server: { port: 5183, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const errors = []
async function tab() {
  const page = await browser.newPage({ viewport: { width: 1380, height: 780 } })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-280))
  })
  await page.goto('http://localhost:5183/?qa')
  return page
}
const click = (p, k) => p.click('[data-act="' + k + '"]', { timeout: 10000 })
const drive = (p, network) =>
  p.evaluate(async (network) => {
    const { autopilot } = await import('/shared/race.ts')
    const game = window.nightTest
    const id = network ? (game.session.player.x < 0 ? 0 : 1) : 3
    game.controls.sample = () => autopilot(game.session.player, game.session.run, id, network ? 1 : 1.1)
  }, network)
try {
  await web.listen()
  const p = await tab()
  if (process.argv.includes('--network')) {
    process.env.HOST = '127.0.0.1'
    process.env.PORT = '2567'
    delete process.env.DATABASE_URL
    const { server } = await import('../server/index.ts')
    try {
      const q = await tab(),
        both = (fn) => Promise.all([p, q].map(fn))
      await both((t) => click(t, 'net'))
      await click(p, 'create')
      await q.fill('#code', await p.locator('code').innerText())
      await q.selectOption('#model', '1')
      await click(q, 'join')
      await both((t) => click(t, 'ready'))
      await both((t) => t.waitForSelector('.hud'))
      await both((t) => drive(t, true))
      await p.waitForTimeout(8000)
      const positions = await both((t) =>
        t.evaluate(() => window.nightTest.session.cars.map((c) => [c.x, c.z])),
      )
      console.log('Client positions', positions)
      for (const [i, pos] of positions[0].entries()) {
        const other = positions[1][1 - i]
        assert.ok(pos[1] > 8 && Math.hypot(pos[0] - other[0], pos[1] - other[1]) < 7)
      }
      await both((t) => t.waitForSelector('.screen', { timeout: 75000 }))
      const standings = await both((t) => t.locator('.screen .line span').allTextContents())
      console.log('Server results', standings)
      assert.deepEqual(standings[0], standings[1])
      assert.ok(standings[0].length === 2 && standings[0].every((t) => t.includes(':')))
    } finally {
      await server.gracefullyShutdown(false)
    }
  } else {
    await click(p, 'garage')
    await click(p, 'tab.style')
    await click(p, 'style.neon')
    await click(p, 'apply')
    await click(p, 'tab.parts')
    await click(p, 'upgrade.engine')
    await click(p, 'home')
    await p.reload()
    await click(p, 'career')
    await click(p, 'run.0')
    await p.waitForSelector('.hud')
    await p.keyboard.down('w')
    await p.waitForFunction(() => window.nightTest.session.player.speed > 9)
    await p.keyboard.up('w')
    for (let i = 1; i <= 4; i++) {
      await p.keyboard.press('c')
      await p.waitForTimeout(185)
      assert.equal(await p.evaluate(() => window.nightTest.view.cameraIndex), i % 4)
    }
    await p.keyboard.press('Escape')
    await click(p, 'resume')
    await drive(p, false)
    await p.waitForSelector('.screen', { timeout: 70000 })
    console.log(await p.locator('.screen').innerText())
    await click(p, 'retry')
    await p.waitForSelector('.hud')
    await p.reload()
    const profile = await p.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
    assert.equal(profile.cars[0].neon, 1)
    assert.equal(profile.cars[0].mods.engine, 1)
    assert.ok(profile.credits >= 5100)
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
}
