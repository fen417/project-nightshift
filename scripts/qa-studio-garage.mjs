// Production-only smoke. No dev hooks, stills, movies or helper endpoints.
// We observe real colour-buffer submissions and their bound draw calls (numbers only).
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { stock } from '../shared/catalog.ts'
import { events, rivalCount } from '../shared/race.ts'
const web = await preview({ preview: { host: '127.0.0.1', port: 5352, strictPort: true }, logLevel: 'error' })
let browser
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
  })
  const p = await browser.newPage({ viewport: { width: 870, height: 530 } })
  p.setDefaultTimeout(120000)
  const errors = []
  p.on('pageerror', (err) => errors.push(String(err)))
  p.on('console', (m) => {
    if (m.type() === 'error' || m.text().includes('built-in vehicle LOD')) errors.push(m.text())
  })
  const key = 'nightshift.career-v1',
    base = { name: 'QA studio', car: 0, cars: [stock(0), stock(8)], wins: [], credits: 9999 }
  await p.addInitScript(
    ({ base, key }) => {
      if (!sessionStorage.getItem('booted')) {
        localStorage.setItem(key, JSON.stringify(base))
        sessionStorage.setItem('booted', '1')
      }
      const gl = WebGL2RenderingContext.prototype,
        bind = gl.bindBuffer,
        upload = gl.bufferData,
        draw = gl.drawElements,
        enable = gl.vertexAttribPointer,
        vao = gl.bindVertexArray
      let ab = null,
        active = null
      const known = new WeakMap(),
        attributes = new Map()
      window.studioDraws = 0
      window.aeroDraws = 0
      window.studioMeshes = []
      gl.bindBuffer = function (t, b) {
        if (t === this.ARRAY_BUFFER) ab = b
        return bind.apply(this, arguments)
      }
      gl.bindVertexArray = function (a) {
        active = a
        return vao.apply(this, arguments)
      }
      gl.bufferData = function (t, d) {
        if (
          t === this.ARRAY_BUFFER &&
          ab &&
          d instanceof Float32Array &&
          d.length > 512 &&
          d.length % 4 === 0
        ) {
          let mask = 0
          // Unique printed film, mode 1 + 32; no pixel readback.
          for (let j = 3; j < d.length; j += 4) {
            if (
              d[j] === 33 &&
              Math.abs(d[j - 3] - 240 / 255) < 0.00002 &&
              Math.abs(d[j - 2] - 242 / 255) < 0.00002 &&
              Math.abs(d[j - 1] - 230 / 255) < 0.00002
            )
              mask |= 1
            if (
              d[j] === 46 &&
              Math.abs(d[j - 3] - 40 / 255) < 0.00002 &&
              Math.abs(d[j - 2] - 48 / 255) < 0.00002 &&
              Math.abs(d[j - 1] - 56 / 255) < 0.00002
            )
              mask |= 2
            if (mask === 3) break
          }
          if (mask) {
            known.set(ab, mask)
            window.studioMeshes.push(d.length)
          } else known.delete(ab)
        }
        return upload.apply(this, arguments)
      }
      gl.vertexAttribPointer = function (index) {
        let map = attributes.get(active)
        if (!map) {
          map = new Map()
          attributes.set(active, map)
        }
        map.set(index, ab)
        return enable.apply(this, arguments)
      }
      gl.drawElements = function () {
        for (const b of attributes.get(active)?.values() ?? []) {
          const flags = b && known.get(b)
          if (flags & 1) window.studioDraws++
          if (flags & 2) window.aeroDraws++
        }
        return draw.apply(this, arguments)
      }
    },
    { base, key },
  )
  await p.goto('http://127.0.0.1:5352')
  const loc = (a) => p.locator('[data-act="' + a + '"]').first(),
    click = async (a) => {
      await loc(a).click({ timeout: 120000 })
    }
  const save = () => p.evaluate((k) => JSON.parse(localStorage.getItem(k)), key)
  await click('garage')
  await click('tab.style')
  assert.ok(await loc('aero.2').isDisabled())
  await click('aero.1')
  await click('stylegroup.graphics')
  await click('stylesection.layers')
  await click('addlayer')
  await p.waitForFunction(() => window.studioDraws > 0 && window.aeroDraws > 0, {}, { timeout: 100000 })
  await click('stylegroup.designs')
  await click('savedesign')
  let s = await save()
  assert.equal(s.credits, 9999)
  assert.equal(s.cars[0].aero, undefined)
  assert.equal(s.designs[0][0].layers.length, 1)
  await click('revert')
  await click('loaddesign')
  let price = await p.locator('.purchase-status strong').innerText()
  assert.match(price, /830/)
  await click('apply')
  s = await save()
  assert.equal(s.credits, 9169)
  assert.equal(s.cars[0].aero, 1)
  await click('stylegroup.graphics')
  await click('stylesection.layers')
  await click('addlayer')
  await p.locator('input[type=number][data-layer-coordinate="angle"]').fill('10')
  await p.locator('input[type=number][data-layer-coordinate="angle"]').press('Tab')
  await click('stylegroup.designs')
  await click('designslot.1')
  await click('savedesign')
  await click('revert')
  await click('tab.parts')
  const mod = loc('upgrade.engine')
  assert.match(await mod.locator('..').innerText(), /265 → 284/)
  await click('upgrade.engine')
  s = await save()
  assert.equal(s.cars[0].mods.engine, 1)
  assert.equal(s.credits, 8119)
  await p.reload()
  await click('garage')
  await click('tab.style')
  await click('stylegroup.designs')
  await click('designslot.1')
  await click('loaddesign')
  assert.match(await p.locator('.purchase-status strong').innerText(), /180/)
  await click('apply')
  await click('tab.shop')
  await click('model.8')
  await click('buy')
  await click('tab.style')
  await click('stylegroup.designs')
  assert.ok(await loc('loaddesign').isDisabled())
  await click('stylegroup.graphics')
  await click('stylesection.layers')
  await click('addlayer')
  await click('stylegroup.designs')
  await click('designslot.2')
  await click('savedesign')
  await click('apply')
  s = await save()
  assert.equal(s.car, 8)
  assert.equal(s.credits, 7759)
  assert.ok(s.designs[8][2])
  assert.ok(s.designs[0][1])
  await click('home')
  // Use a legitimate old-profile capture to check retroactive rewards and their installation price.
  const w = events.findIndex((e) => e.area === 0 && rivalCount(e)),
    q = events.findIndex((e, i) => i !== w && e.area === 0)
  await p.evaluate(
    ({ k, q, w }) => {
      const a = JSON.parse(localStorage[k])
      a.wins = [w, q]
      delete a.crowns
      localStorage[k] = JSON.stringify(a)
    },
    { k: key, w, q },
  )
  await p.reload()
  await click('garage')
  await click('tab.style')
  assert.ok(await loc('aero.2').isEnabled())
  assert.ok(await loc('aero.3').isDisabled())
  await click('aero.2')
  assert.match(await p.locator('.purchase-status strong').innerText(), /950/)
  await click('apply')
  s = await save()
  assert.equal(s.credits, 6809)
  assert.equal(s.cars.find((c) => c.id === 8).aero, 2)
  const evidence = await p.evaluate(() => ({
    draws: window.studioDraws,
    aeroDraws: window.aeroDraws,
    bufs: window.studioMeshes.length,
    noTestHook: window.nightTest === undefined,
  }))
  assert.ok(evidence.noTestHook)
  assert.deepEqual(errors, [])
  console.log(
    'Production garage: two vehicles, presets 1–3, credits 9999→6809, fresh locks + old save entitlement, physics comparison, actual vinyl draw(s), no page/console errors.',
    evidence,
  )
} finally {
  await browser?.close()
  await web.close()
}
