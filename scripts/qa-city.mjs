import { confirmFirstCareer } from './driver-entry.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5193, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await server.listen()
  const page = await browser.newPage({ viewport: { width: 1380, height: 780 } })
  const errors = []
  page.setDefaultTimeout(10000)
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-250))
  })
  const click = (k) => page.click('[data-act="' + k + '"]')
  const press = (k) => page.keyboard.press(k)
  const profile = () => page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  await page.goto('http://127.0.0.1:5193/?qa')
  await click('free')
  await page.waitForSelector('.hud')
  // This trip is driven entirely through keyboard input on the street.
  await press('m')
  await page.waitForSelector('#street-map')
  const [depot, shop, order] = await page.evaluate(async () => {
    const { depots, jobs, numberOf } = await import('/src/world/venues.ts')
    return [depots[0], depots[1], jobs[0]].map(numberOf)
  })
  await click('spot.' + depot)
  await click('route')
  await page.waitForSelector('#route-beacon')
  await page.keyboard.down('w')
  await page.waitForFunction(() => nightTest.session.player.z > 47)
  await page.keyboard.up('w')
  await page.keyboard.down('s')
  await page.waitForFunction(() => nightTest.session.player.speed < 1)
  await page.keyboard.up('s')
  await page.waitForFunction(() => nightTest.roam.pending?.label === 'Неон' && nightTest.roam.stopped)
  await page.waitForSelector('.street-prompt')
  const separation = await page.evaluate(() => {
    const prompt = document.querySelector('.street-prompt').getBoundingClientRect()
    const toast = document.querySelector('#alert').getBoundingClientRect()
    return prompt.top > toast.bottom || prompt.bottom < toast.top
  })
  assert.ok(separation)
  await press('e')
  await page.waitForSelector('[data-act="service"]')
  await click('resume')
  await press('Escape')
  await click('home')
  await click('free')
  await page.waitForSelector('.hud')
  await press('m')
  await page.waitForSelector('#street-map')
  await click('spot.11')
  assert.ok(await page.isDisabled('[data-act="route"]'))
  await page.locator('#street-map').click({ position: { x: 70, y: 52 } })
  await page.waitForFunction(
    () => document.querySelector('.atlas-grid article h2')?.textContent === 'Моя отметка',
  )
  await click('route')
  await page.waitForFunction(() => nightTest.roam.gps.guide?.remaining > 50)
  await click('map')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('spot.' + order)
  assert.ok(
    await page.evaluate(() => {
      const el = document.querySelector('.screen')
      return el.scrollWidth === el.clientWidth
    }),
  )
  await click('route')
  await page.setViewportSize({ width: 1380, height: 780 })
  await page.waitForFunction(() => nightTest.roam.gps.guide?.turns.length === 1)
  // Relocate between sites here to exercise UI actions independently of
  // traffic and frame rate. The full drives are covered by deliveries.ts.
  const at = async (n) => {
    const name = await page.evaluate(async (id) => {
      const { places } = await import('/src/world/venues.ts')
      const g = window.nightTest
      g.session.player.reset(places[id].point)
      g.view.snap(g.session.player)
      return places[id].label
    }, n)
    // A hint for the previous position can still be visible until the
    // next proximity tick after relocation.
    await page.waitForFunction(
      (name) =>
        window.nightTest.roam.pending?.label === name &&
        document.querySelector('.street-prompt').textContent.includes(name),
      name,
    )
  }
  await at(order)
  await press('e')
  await page.waitForFunction(() => !!nightTest.roam.delivery)
  await press('m')
  await page.waitForSelector('[data-act="abandon"]')
  await press('Escape')
  await at(shop)
  await click('use')
  await page.waitForFunction(() => nightTest.roam.pending?.kind === 'shop' && !nightTest.roam.delivery)
  const coords = () => page.evaluate(() => [nightTest.session.player.x, nightTest.session.player.z])
  const initial = await coords()
  await press('e')
  await click('workshop')
  await click('tab.parts')
  await click('partgroup.chassis')
  await click('upgrade.brakes')
  await click('street')
  await page.waitForSelector('.hud')
  const exit = await coords()
  assert.ok(Math.hypot(exit[0] - initial[0], exit[1] - initial[1]) < 2)
  await press('Escape')
  await click('home')
  await page.reload()
  const saved = await profile()
  assert.deepEqual(saved.jobs, ['delivery-0'])
  assert.equal(saved.credits, 6800)
  assert.equal(saved.cars[0].mods.brakes, 1)
  await click('career')
  await confirmFirstCareer(page)
  await click('map')
  await click('event.0')
  await click('route')
  await at(0)
  await page.waitForSelector('.street-prompt')
  await press('e')
  await page.waitForFunction(() => nightTest.session?.runs.length === 4 && nightTest.session.countdown > 0)
  assert.deepEqual(errors, [])
  console.log(
    'Keyboard drive to Neón, map, pin, race lock, 390 × 844, delivery, workshop and race transition',
    saved.credits,
    saved.discovered,
    initial,
    exit,
  )
} finally {
  await browser.close()
  await server.close()
}
