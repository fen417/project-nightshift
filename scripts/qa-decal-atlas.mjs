import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { confirmPilotName, confirmFirstCareer } from './driver-entry.mjs'
import { mkdir } from 'node:fs/promises'
const web = await createServer({ server: { host: '127.0.0.1', port: 5193, strictPort: true } })
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
  headless: true,
  args: ['--no-sandbox', '--enable-unsafe-swiftshader'],
})
const page = await browser.newPage({ viewport: { width: 1340, height: 840 } })
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await web.listen()
  // Test the same authoring canvases consumed by the real GPU texture and UI.
  await page.goto('http://127.0.0.1:5193/?qa')
  await page.evaluate(() => document.fonts.ready)
  const report = await page.evaluate(async () => {
    const { stickerThumbnail } = await import('/src/rendering/livery.ts')
    const { stickerCount } = await import('/shared/stickerAtlas.ts')
    const ids = Array.from({ length: stickerCount - 1 }, (_, i) => i + 1)
    const rows = []
    const grid = document.createElement('div')
    grid.id = 'atlas-sheet'
    Object.assign(grid.style, {
      position: 'absolute',
      zIndex: 999999,
      inset: '0',
      background: '#27313b',
      display: 'grid',
      gridTemplateColumns: 'repeat(5,1fr)',
      gap: '8px',
      padding: '16px',
    })
    for (const id of ids) {
      const src = stickerThumbnail(id)
      const img = new Image()
      img.src = src
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const g = c.getContext('2d')
      g.drawImage(img, 0, 0)
      const p = g.getImageData(0, 0, c.width, c.height).data
      let opaque = 0,
        transparent = 0
      for (let i = 3; i < p.length; i += 4) {
        if (p[i] > 127) opaque++
        if (p[i] === 0) transparent++
      }
      rows.push({ id, opaque, transparent, src })
      const cell = document.createElement('div')
      cell.append(img)
      img.style.width = '100%'
      const label = document.createElement('span')
      label.textContent = String(id)
      label.style.color = 'white'
      cell.append(label)
      grid.append(cell)
    }
    document.body.append(grid)
    return {
      count: rows.length,
      unique: new Set(rows.map((r) => r.src)).size,
      minOpaque: Math.min(...rows.map((r) => r.opaque)),
      minTransparent: Math.min(...rows.map((r) => r.transparent)),
    }
  })
  assert.equal(report.count, 36)
  assert.equal(report.unique, 36)
  assert.ok(report.minOpaque > 800, JSON.stringify(report))
  assert.ok(report.minTransparent > 100, JSON.stringify(report))
  await mkdir('/tmp/ns33-decals-art', { recursive: true })
  await page.locator('#atlas-sheet').screenshot({ path: '/tmp/ns33-decals-art/atlas.png' })
  await page.evaluate(() => document.querySelector('#atlas-sheet').remove())
  const click = (key) => page.click('[data-act="' + key + '"]', { timeout: 10000 })
  await confirmPilotName(page)
  await click('garage')
  await confirmFirstCareer(page)
  await page.waitForFunction(
    () => window.nightTest?.view.scene.getMeshByName('coachwork')?.isEnabled(),
    undefined,
    { timeout: 25000 },
  )
  await click('tab.style')
  await click('stylegroup.graphics')
  await click('stylesection.sticker')
  for (const id of [1, 4, 15, 16, 23, 35, 36]) {
    await click('pick.sticker:' + id)
    assert.equal(await page.evaluate(() => nightTest.session.player.build.sticker), id)
  }
  await click('inspect')
  await click('angle.side')
  await page.waitForTimeout(1200)
  await page.screenshot({ path: '/tmp/ns33-decals-art/sticker36-garage.png' })
  assert.deepEqual(errors, [])
  console.log(JSON.stringify(report), 'real garage highest preset OK')
} finally {
  await browser.close()
  await web.close()
}
