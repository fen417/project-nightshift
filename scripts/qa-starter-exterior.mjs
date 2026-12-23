// Verify stock starter GLBs through the actual garage, not fallback shells.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const capture = process.env.CAPTURES
const timeout = process.env.NS_SOFTWARE_GL === '1' ? 180000 : 45000
if (capture) await mkdir(capture, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', port: 0, watch: null, hmr: false }, logLevel: 'error' })
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: process.env.CHANNEL || 'chrome' }),
    ...(process.env.NS_SOFTWARE_GL === '1' ? { args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader', '--disable-dev-shm-usage'] } : {}),
  })
  const p = await browser.newPage({ viewport: { width: 720, height: 480 }, deviceScaleFactor: 1 })
  p.setDefaultTimeout(timeout)
  const errors = []
  p.on('pageerror', e => errors.push(e.message))
  p.on('console', m => { if (m.text().includes('built-in vehicle LOD')) errors.push(m.text()) })
  const click = a => p.locator('[data-act="' + a + '"]').first().click()
  await p.goto(server.resolvedUrls.local[0] + '?qa', { waitUntil: 'domcontentloaded' })
  await click('config')
  await p.selectOption('[data-opt=quality]', '0')
  await p.keyboard.press('Escape')
  await click('garage')
  const rows = []
  for (const id of [7, 8, 9]) {
    await click('model.' + id)
    await p.waitForFunction(n => {
      const g = window.nightTest
      const body = g?.view?.vehicles?.[0]?.exterior?.body
      return g?.session?.player?.build.id === n && !!body?.isEnabled() && body.isReady(true) && body.getTotalVertices() > 10000
    }, id, { timeout })
    const data = await p.evaluate(async ({capture}) => {
      const g = nightTest, v = g.view, car = v.vehicles[0], body = car.exterior.body
      const row = { id: g.session.player.build.id, vertices: body.getTotalVertices(), faces: body.getTotalIndices() / 3, glass: car.exterior.glass.isEnabled() }
      if (capture) {
        // Read the game canvas in the same render turn instead of waiting for
        // a software WebGL desktop compositor screenshot.
        await new Promise(requestAnimationFrame)
        const canvas = v.engine.getRenderingCanvas(), shot = document.createElement('canvas')
        shot.width = canvas.width; shot.height = canvas.height
        shot.getContext('2d').drawImage(canvas, 0, 0)
        row.image = shot.toDataURL('image/png').split(',')[1]
      }
      return row
    }, { capture: !!capture })
    assert.equal(data.id, id)
    assert.ok(data.vertices > 10000 && data.faces > 30000 && data.glass)
    if (capture) { await writeFile(join(capture, 'garage-' + id + '.png'), Buffer.from(data.image, 'base64')); delete data.image }
    rows.push(data)
    console.log('Shipped garage coachwork:', JSON.stringify(data))
  }
  assert.deepEqual(errors, [])
  console.log('All three shipped starter GLBs loaded; no LOD fallback or JS error.')
} finally {
  await browser?.close()
  await server.close()
}
