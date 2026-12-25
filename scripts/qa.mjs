import { confirmFirstCareer, confirmPilotName } from './driver-entry.mjs'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { events, Run } from '../shared/race.ts'
const web = await createServer({ server: { port: 5183, strictPort: true } })
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: process.env.CHANNEL || 'chrome', headless: true })
const errors = []
async function tab() {
  const page = await browser.newPage({ viewport: { width: 1380, height: 780 } })
  if (process.argv.includes('--reconnect'))
    await page.addInitScript(() => {
      const NativeSocket = window.WebSocket
      window.WebSocket = class extends NativeSocket {
        constructor(url, protocols) {
          super(url, protocols)
          if (new URL(url).host === '127.0.0.1:2567') window.raceSocket = this
        }
      }
    })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-280))
  })
  await page.goto('http://localhost:5183/?qa')
  await confirmPilotName(page)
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
  if (process.argv.includes('--network') || process.argv.includes('--direct')) {
    process.env.HOST = '127.0.0.1'
    process.env.PORT = '2567'
    const db = process.argv.includes('--database')
    if (db) {
      assert.ok(
        process.env.NIGHTSHIFT_TEST_DATABASE_URL,
        'Set NIGHTSHIFT_TEST_DATABASE_URL for a dedicated test database',
      )
      process.env.DATABASE_URL = process.env.NIGHTSHIFT_TEST_DATABASE_URL
    } else delete process.env.DATABASE_URL
    const server = process.argv.includes('--direct') ? undefined : (await import('../server/index.ts')).server
    try {
      const q = await tab(),
        both = (fn) => Promise.all([p, q].map(fn))
      await both((t) => click(t, 'net'))
      if (process.argv.includes('--direct')) await both((t) => click(t, 'direct'))
      await click(p, 'create')
      const roomId = await p.locator('code').innerText()
      await q.fill('#code', roomId)
      await q.selectOption('#model', '1')
      await click(q, 'join')
      await both((t) => click(t, 'ready'))
      await both((t) => t.waitForSelector('.hud'))
      await both((t) => drive(t, true))
      if (process.argv.includes('--reconnect')) {
        await p.waitForFunction(() => window.nightTest.session.time > 1.2)
        const seat = await p.evaluate(() => {
          window.raceSocket.close()
          return window.nightTest.link.self
        })
        await p.waitForFunction(
          () =>
            window.nightTest.link.reconnecting &&
            document.querySelector('#signal').textContent.includes('ПОДКЛЮЧЕНИЕ'),
          undefined,
          { timeout: 4000 },
        )
        await p.waitForFunction(
          () => !window.nightTest.link.reconnecting && window.nightTest.link.latest.clock > 1.2,
          undefined,
          { timeout: 7800 },
        )
        assert.equal(await p.evaluate(() => window.nightTest.link.self), seat)
        console.log('Seat recovered, fresh snapshot received')
        await p.waitForTimeout(2400)
      } else await p.waitForTimeout(8000)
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
      if (db) {
        const { Client } = await import('pg')
        const { record } = await import('../server/store.ts')
        const client = new Client({ connectionString: process.env.DATABASE_URL })
        await client.connect()
        try {
          const stored = async () =>
            (await client.query('SELECT event_id,podium FROM nightshift_results WHERE race_id=$1', [roomId]))
              .rows
          let rows = await stored()
          for (let n = 0; !rows.length && n < 20; n++) {
            await p.waitForTimeout(100)
            rows = await stored()
          }
          assert.equal(rows.length, 1)
          const [{ event_id, podium }] = rows
          assert.equal(event_id, 0)
          assert.deepEqual(
            podium.map((d) => d.prize),
            [1800, 1200],
          )
          assert.ok(podium.every((d, i) => !d.failed && d.pos === i + 1 && d.time > 10))
          await record(roomId, 4, [])
          assert.deepEqual(await stored(), rows)
          console.log(
            'PostgreSQL stored podium once',
            podium.map((d) => [d.pos, d.time, d.prize]),
          )
        } finally {
          await client.end()
        }
      }
    } finally {
      await server?.gracefullyShutdown(false)
      if (db) await (await import('../server/store.ts')).closeStore()
    }
  } else {
    await click(p, 'garage')
    await click(p, 'tab.style')
    await click(p, 'stylegroup.lights')
    await click(p, 'pick.neon:1')
    await click(p, 'apply')
    await click(p, 'tab.parts')
    await click(p, 'upgrade.engine')
    await click(p, 'home')
    await p.reload()
    await click(p, 'career')
    await confirmFirstCareer(p)
    await click(p, 'map')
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
    assert.ok(profile.distance > 700 && profile.topSpeed > 110)
    assert.equal(profile.sections[0].length, new Run(events[0]).gates.length)
    assert.equal(profile.races, 1)
    assert.deepEqual(profile.wins, [0])
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
}
