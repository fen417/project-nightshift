import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const server = await createServer({ server: { host: '127.0.0.1', port: 5189, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await server.listen()
  const context = await browser.newContext({ viewport: { width: 1380, height: 780 } })
  const p = await context.newPage()
  const errors = []
  context.on('weberror', (e) => errors.push(e.error().message))
  await p.goto('http://127.0.0.1:5189/?qa')
  const click = async (k) => {
    await p.click('[data-act="' + k + '"]', { timeout: 9000 })
    await p.waitForTimeout(160)
  }

  await p.evaluate(() =>
    localStorage.setItem(
      'nightshift.career-v1',
      JSON.stringify({
        credits: 10500,
        rep: 100,
        car: 0,
        cars: [{ id: 0, paint: '#e77420', mods: { engine: 1 } }],
        wins: [0],
      }),
    ),
  )
  await p.reload()

  await click('profiles')

  await click('profile.rename-0')
  await p.fill('#driver', 'Первый')

  await click('profile.confirm')
  await click('profiles')
  await click('profile.new-1')
  await p.fill('#driver', 'Второй')
  await click('setup.confirm')
  await p.reload()
  await click('profiles')

  const [save] = await Promise.all([p.waitForEvent('download', { timeout: 3800 }), click('profile.export-0')])
  const [importer] = await Promise.all([
    p.waitForEvent('filechooser', { timeout: 3000 }),
    click('profile.import-2'),
  ])
  await importer.setFiles(await save.path())
  await p.fill('#driver', 'Копия')
  await click('profile.confirm')
  await click('profiles')
  await click('profile.open-0')
  await p.reload()
  assert.equal(await p.locator('.profile-trigger b').textContent(), 'Первый')
  const q = await p.context().newPage()
  await q.goto(p.url())
  await q.waitForSelector('.profile-trigger')
  await click('garage')
  await click('tab.parts')
  await q.click('[data-act=garage]')
  await q.click('[data-act="tab.parts"]')
  await q.click('[data-act="partgroup.chassis"]')
  await q.click('[data-act="upgrade.brakes"]')
  await p.waitForFunction(() => document.querySelector('#alert')?.textContent.includes('другой вкладке'))
  await click('upgrade.engine')
  await click('home')
  await click('profiles')
  await click('profile.copy-1')
  await p.fill('#driver', 'Третий')
  await click('profile.confirm')
  await p.setViewportSize({ width: 390, height: 844 })

  await click('profiles')
  const rows = await p.evaluate(() =>
    ['', '.2', '.3']
      .map((k) => JSON.parse(localStorage.getItem('nightshift.career-v1' + k)))
      .map((p) => [p.name, p.credits, p.cars[0].mods.engine, p.cars[0].mods.brakes]),
  )
  console.log(rows)
  assert.deepEqual(rows, [
    ['Первый', 9450, 1, 1],
    ['Третий', 8050, 2, 0],
    ['Копия', 10500, 1, 0],
  ])
  await click('profile.backup-1')
  await click('profile.confirm')
  assert.equal(await p.locator('.profile-trigger b').textContent(), 'Второй')
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  await server.close()
}
