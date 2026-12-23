// Stable, capture-free, browser-side workload. Real built entry, no development hooks.
import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const sources = process.argv.slice(2).length ? process.argv.slice(2) : ['dist']
const frames = Number(process.env.NS_SEASON_FRAMES ?? 24)
const warmup = Number(process.env.NS_SEASON_WARM ?? 12)
const grades = (process.env.NS_SEASON_GRADES || '0,3').split(',').map(Number)
const scenes = (process.env.NS_SEASON_SCENES || 'garage,free').split(',')
const mid = (a) => a.slice().sort((a, b) => a - b)[Math.floor(a.length / 2)]
const p95 = (a) => a.slice().sort((a, b) => a - b)[Math.min(a.length - 1, Math.floor(a.length * 0.95))]
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args:
    process.env.NS_SOFTWARE_GL === '1'
      ? [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--disable-dev-shm-usage',
        ]
      : [],
})
try {
  for (const dest of sources) {
    const server = await preview({
      configFile: false,
      logLevel: 'error',
      build: { outDir: resolve(dest) },
      preview: { host: '127.0.0.1', port: 0 },
    })
    try {
      const url = server.resolvedUrls.local[0]
      for (const grade of grades)
        for (const scene of scenes) {
          const p = await browser.newPage({ viewport: { width: 640, height: 360 }, deviceScaleFactor: 1 })
          p.setDefaultTimeout(130000)
          const errors = []
          p.on('pageerror', (e) => errors.push(e.message))
          try {
            await p.addInitScript((q) => {
              localStorage.setItem(
                'nightshift.settings',
                JSON.stringify({ quality: q, adaptive: false, weather: 0, music: 0, world: 0, engine: 0 }),
              )
              let n = 0,
                tri = 0,
                sampling = false,
                renderer = '',
                size,
                tprev = performance.now()
              const prot = WebGL2RenderingContext.prototype
              for (const [name, count, inst] of [
                ['drawArrays', 2],
                ['drawElements', 1],
                ['drawArraysInstanced', 2, 3],
                ['drawElementsInstanced', 1, 4],
              ]) {
                const fn = prot[name]
                prot[name] = function (...a) {
                  if (!renderer) {
                    const d = this.getExtension('WEBGL_debug_renderer_info')
                    renderer = d
                      ? this.getParameter(d.UNMASKED_RENDERER_WEBGL)
                      : this.getParameter(this.RENDERER)
                  }
                  size = [this.drawingBufferWidth, this.drawingBufferHeight]
                  n++
                  if (a[0] === this.TRIANGLES)
                    tri += Math.floor(a[count] / 3) * (inst === undefined ? 1 : a[inst])
                  return fn.apply(this, a)
                }
              }
              let records = []
              window.seasonProbe = {
                begin() {
                  sampling = true
                  records = []
                  tprev = performance.now()
                  n = 0
                  tri = 0
                },
                read() {
                  return { renderer, size, records }
                },
              }
              const tick = (t) => {
                if (sampling && n) records.push({ dt: t - tprev, calls: n, tri })
                if (n || !sampling) tprev = t
                n = 0
                tri = 0
                requestAnimationFrame(tick)
              }
              requestAnimationFrame(tick)
            }, grade)
            await p.goto(url, { waitUntil: 'domcontentloaded' })
            const version = await p.locator('meta[name=application-version]').getAttribute('content')
            assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
            await p
              .locator('[data-act="' + scene + '"]')
              .first()
              .click()
            if (scene === 'garage') await p.waitForSelector('[data-act="tab.style"]')
            else await p.waitForSelector('.hud')
            await p.evaluate(() => window.seasonProbe.begin())
            await p.waitForFunction(
              ({ frames, warmup }) => window.seasonProbe.read().records.length >= frames + warmup,
              { frames, warmup },
              { timeout: 200000, polling: 500 },
            )
            const { renderer, size, records } = await p.evaluate(() => window.seasonProbe.read())
            const sample = records.slice(warmup, warmup + frames)
            assert.equal(sample.length, frames)
            assert.deepEqual(errors, [])
            const result = {
              version,
              grade,
              scene,
              renderer,
              renderSize: size,
              samples: frames,
              medianMs: mid(sample.map((x) => x.dt)),
              p95Ms: p95(sample.map((x) => x.dt)),
              draws: mid(sample.map((x) => x.calls)),
              triangles: mid(sample.map((x) => x.tri)),
            }
            assert.ok(result.draws > 0 && result.triangles > 1000)
            console.log(JSON.stringify(result))
          } finally {
            await p.close()
          }
        }
    } finally {
      await server.close()
    }
  }
} finally {
  await browser.close()
}
