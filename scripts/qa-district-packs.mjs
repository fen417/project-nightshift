// Production entry, no engine access, no screenshots. Match real GL uploads to the actual tile
// member's Float32 vertex fingerprint, rather than treating an HTTP request as proof of use.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { gunzipSync } from 'node:zlib'
import { unpackTile } from '../src/rendering/detailPack.ts'
const s = await preview({ configFile: false, logLevel: 'error', preview: { host: '127.0.0.1', port: 0 } })
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args:
    process.env.NS_SOFTWARE_GL === '1'
      ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage']
      : [],
})
try {
  for (const grade of [0, 2]) {
    const p = await browser.newPage({ viewport: { width: 640, height: 360 } })
    const errors = [],
      responses = []
    p.on('pageerror', (e) => errors.push(String(e)))
    p.on('response', async (res) => {
      if (res.url().endsWith('.nsg')) responses.push(res)
    })
    await p.addInitScript((grade) => {
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({ quality: grade, adaptive: false, weather: 3, master: 0, music: 0 }),
      )
      const seen = [],
        proto = WebGL2RenderingContext.prototype,
        raw = proto.bufferData
      proto.bufferData = function (...args) {
        const a = args[1]
        if (
          args[0] === this.ARRAY_BUFFER &&
          a instanceof Float32Array &&
          a.length > 18 &&
          seen.length < 12000
        )
          seen.push([a.length, a[0], a[1], a[2], a[15], a[16], a[17]].join('/'))
        return raw.apply(this, args)
      }
      window.districtSamples = seen
    }, grade)
    await p.goto(s.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
    await p.locator('[data-act="free"]').first().click({ timeout: 90000 })
    await p.locator('.hud').first().waitFor({ timeout: 150000 })
    await p.waitForFunction(
      () => typeof window.nightTest === 'undefined' && window.districtSamples.length > 60,
      null,
      { timeout: 45000 },
    )
    if (grade) {
      await p.waitForResponse((r) => r.url().endsWith('.nsg') && r.ok(), { timeout: 20000 }).catch(() => {})
      const end = Date.now() + 45000
      let matches = 0
      while (Date.now() < end) {
        const bound = new Set(await p.evaluate(() => window.districtSamples)),
          ids = new Set()
        for (const res of responses) {
          assert.equal(res.status(), 200)
          for (const [id, pair] of unpackTile(Uint8Array.from(gunzipSync(await res.body())).buffer)) {
            for (const c of pair)
              if (
                c &&
                bound.has(
                  [c.pos.length, c.pos[0], c.pos[1], c.pos[2], c.pos[15], c.pos[16], c.pos[17]].join('/'),
                )
              )
                ids.add(id)
          }
        }
        matches = ids.size
        if (matches >= 3) break
        await p.waitForTimeout(250)
      }
      assert.ok(matches >= 3, 'No WebGL uploads correlated to authored tiles: ' + matches)
      console.log(
        'production Medium fetched',
        responses.length,
        'district tiles and matched real VBO data for',
        matches,
        'districts',
      )
    } else {
      assert.equal(responses.length, 0)
      console.log('production Low did not request any extra district geometry')
    }
    assert.deepEqual(errors, [])
    await p.close()
  }
} finally {
  await browser.close()
  await s.close()
}
