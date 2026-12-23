import { browseModel, confirmFirstCareer } from './driver-entry.mjs'
import { driveKeyboard } from './keyboard-driver.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'

// The real Session runs at 100 Hz. Skip most draws for a repeatable full campaign.
// Playwright controls menus and purchases. The driver only generates input and resets.
const web = await createServer({ server: { host: '127.0.0.1', port: 5190, strictPort: true } })
const browser = await chromium.launch(process.env.CHROME_PATH
  ? { executablePath: process.env.CHROME_PATH }
  : { channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await web.listen()
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-300))
  })
  const click = (k) => page.click('[data-act="' + k + '"]', { timeout: 9000 })
  const profile = () => page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  // This checks purchases and progression. Competitive results run in qa:rivals.
  await page.addInitScript(() => {
    if (!localStorage.getItem('nightshift.settings')) localStorage.setItem('nightshift.settings', JSON.stringify({ difficulty: 0 }))
  })
  await page.goto('http://127.0.0.1:5190/?qa')
  await click('career')
  await confirmFirstCareer(page)
  await click('map')
  await click('radio')
  await page.waitForSelector('.broadcast')
  await click('career')
  await confirmFirstCareer(page)
  const order = await page.evaluate(async () => {
    const { rounds } = await import('/src/ui/career.ts')
    const { districts } = await import('/shared/race.ts')
    return districts.flatMap((_, area) =>
      rounds(area).map((id, index, events) => ({ id, area, last: index === events.length - 1 })),
    )
  })
  for (const { id: i, area, last } of order) {
    await click('spot.' + i)
    await click('run.' + i)
    await page.waitForSelector('.hud')
    const duel = i === 11 && process.argv.includes('--duel')
    if (duel) await driveKeyboard(page, 200000)
    const run = await page.evaluate(async () => {
      const { raceDriver } = await import('/scripts/raceDriver.ts')
      const s = window.nightTest.session
      const r = s.run
      for (
        let j = Math.round((s.time + (3 - s.countdown)) * 100);
        !r.done && j < Math.max(24000, r.event.length * 9);
        j++
      ) {
        const c = s.player
        const input = raceDriver(c, r, j)
        s.tick(input)
        if (r.stall > 2) s.reset()
      }
      return [r.event.kind, r.position, r.failed, r.gate, Math.round(r.time), r.resets]
    })
    await page.waitForSelector('.results', { timeout: 8000 })
    const p = await profile()
    console.log(i, run, p.car, p.credits, p.rep, Math.round(p.distance), p.bonuses.length)
    assert.ok(p.wins.includes(i), 'event ' + i)
    assert.equal(p.sections[i].length, run[3])
    assert.equal(p.car, area ? 2 * area : 7)
    assert.ok((await page.locator('.finish-title').innerText()).includes('ПОБЕДА'))
    if (i === 11) break
    if (last) {
      // A qualified district now hands over only after its real match. Drive both mountain legs.
      await click('career')
      await click('crown.' + area)
      await page.waitForSelector('.hud')
      await page.evaluate(async () => {
        const {raceDriver}=await import('/scripts/raceDriver.ts')
        const s=window.nightTest.session
        for(let j=0;j<80000 && !s.complete;j++) s.tick(raceDriver(s.player,s.run,j))
        if(!s.complete || s.run.failed || s.run.position!==1) throw Error('District duel did not finish first')
      })
      await page.waitForSelector('.results', {timeout:9000})
      assert.ok((await profile()).crowns.some(q=>q.area===area))
      await click('garage')
      await browseModel(page, 2 * (area + 1))
      await click('buy')
      await click('home')
      await page.reload()
    }
    await click('career')
    await confirmFirstCareer(page)
    if (last) await click('map')
  }
  await click('radio.11')
  assert.equal(await page.locator('.broadcast nav button').count(), order.length + 4)
  assert.match(await page.locator('article').innerText(), /перв(ая|ую) песн/)
  await page.reload()
  const saved = await profile()
  assert.equal(saved.wins.length, order.length)
  assert.ok(saved.distance > 78000 && saved.distance < 102000)
  assert.equal(saved.rep, 4160)
  assert.equal(saved.cars.length, 4)
  assert.equal(saved.badges.at(-1), 'Свободный эфир')
  assert.ok(saved.bonuses.length >= 4)
  assert.ok(saved.inbox.includes('win.11'))
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await web.close()
}
