import { confirmFirstCareer } from './driver-entry.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const errors = []
const web = await createServer({ server: { host: '127.0.0.1', port: 5188, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
const page = await browser.newPage({ viewport: { width: 1380, height: 780 } })
page.on('pageerror', (e) => errors.push(e.message))
page.on('console', (m) => {
  if (m.type() === 'error' || m.text().includes('built-in vehicle LOD')) errors.push(m.text().slice(-220))
})
const click = (key) => page.click('[data-act="' + key + '"]', { timeout: 10000 })
const ready = () =>
  page.waitForFunction(
    () => window.nightTest?.view.scene.getMeshByName('coachwork')?.isEnabled(),
    undefined,
    {
      timeout: 7000,
    },
  )
try {
  await web.listen()
  await page.goto('http://127.0.0.1:5188/?qa')
  await click('garage')
  await ready()
  const counts = () =>
    page.evaluate(() => {
      const { view: v } = nightTest
      return [
        v.scene.meshes.length,
        v.scene.materials.length,
        v.scene.textures.length,
        v.scene.transformNodes.length,
      ]
    })
  const first = await counts()
  const firstId = await page.evaluate(() => nightTest.session.player.build.id)
  const count = await page.evaluate(async () => (await import('/shared/catalog.ts')).models.length)
  assert.equal(count, 10)
  for (let i = 1; i <= count; i++) {
    await click('browse.1')
    await ready()
    assert.equal(await page.evaluate(() => nightTest.session.player.build.id), (firstId + i) % count)
  }
  assert.deepEqual(await counts(), first)
  await click('light')
  assert.equal(await page.evaluate(() => nightTest.view.night), false)
  await click('light')
  for (const id of [7, 8, 9]) {
    await click('model.' + id)
    await ready()
    assert.equal(await page.evaluate(() => nightTest.session.player.build.id), id)
  }
  await click('tab.style')
  await click('kit.2')
  await click('compare')
  assert.equal(await page.evaluate(() => nightTest.session.player.build.body), 0)
  await click('compare')
  assert.equal(await page.evaluate(() => nightTest.session.player.build.body), 1)
  await click('revert')
  await click('stylegroup.graphics')
  await click('stylesection.sticker')
  await click('pick.sticker:2')
  await click('stylesection.vinyl')
  await click('pick.vinyl:1')
  await click('stylegroup.wheels')
  await click('pick.rims:1')
  await click('pick.compound:1')
  await click('stylegroup.body')
  await click('stylesection.front')
  await click('pick.front:1')
  await click('stylesection.rear')
  await click('pick.wing:1')
  await click('stylegroup.lights')
  await click('pick.neon:1')
  await ready()
  await click('apply')
  await click('tab.parts')
  await click('upgrade.engine')
  await click('partgroup.drive')
  await click('up.0')
  await page.reload()
  const profile = await page.evaluate(() => JSON.parse(localStorage.getItem('nightshift.career-v1')))
  const b = profile.cars[0]
  assert.equal(b.sticker, 2)
  assert.equal(b.gearing[0], 1.02)
  assert.equal(b.mods.engine, 1)
  assert.equal(profile.credits, 2450)
  await click('garage')
  await ready()
  await click('inspect')
  await click('angle.side')
  await page.waitForTimeout(620)
  const [photo] = await Promise.all([page.waitForEvent('download', { timeout: 7000 }), click('snapshot')])
  const png = await readFile(await photo.path())
  assert.equal(png.readUInt32BE(0), 0x89504e47)
  assert.ok(png.length > 60000, 'empty workshop capture')
  await page.keyboard.press('Escape')
  await page.setViewportSize({ width: 390, height: 844 })
  await click('tab.style')
  await click('stylesection.front')
  await click('pick.hood:1')
  await click('apply')
  await click('home')
  await page.setViewportSize({ width: 1440, height: 900 })
  await click('career')
  await confirmFirstCareer(page)
  await click('map')
  await click('run.0')
  await page.waitForSelector('.hud')
  await ready()
  const car = await page.evaluate(() => nightTest.session.player.build)
  assert.equal(car.hood, 1)
  assert.equal(car.neon, 1)
  assert.equal(car.sticker, 2)
  assert.equal(car.gearing[0], 1.02)
  await page.keyboard.press('c')
  await page.waitForFunction(() => nightTest.view.scene.customRenderTargets.length === 2)
  await page.keyboard.down('q')
  await page.waitForFunction(() => nightTest.view.scene.customRenderTargets.length === 1)
  await page.keyboard.up('q')
  assert.deepEqual(errors, [])
  console.log(
    'Garage, all GLBs, photo, upgrades, reload and rear camera passed. Stable scene object counts',
    first,
  )
} finally {
  await browser.close()
  await web.close()
  if (errors.length) console.error(errors)
}
