// One rendered client, five host bots. Isolates the six-car renderer, NOT a four-client network test.
// Drive via the same create/ready/HUD screens. No audio requests or public services.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
const root = resolve(process.env.NS_GRAPHICS_ROOT || '.')
const port = Number(process.env.NS_GRAPHICS_PORT || 26555)
process.env.PORT = String(port)
process.env.HOST = '127.0.0.1'
delete process.env.DATABASE_URL
const { server } = await import(pathToFileURL(resolve(root, 'server/index.ts')).href)
const vite = await createServer({
  root,
  cacheDir: '/tmp/nightshift-grid-render-cache-' + port,
  server: { host: '127.0.0.1', port: 0, hmr: false, watch: null },
  logLevel: 'error',
})
let browser, page
try {
  await vite.listen()
  console.log('Graphics QA: local game and race server ready')
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: [
      '--mute-audio',
      '--disable-dev-shm-usage',
      ...(process.env.NS_SOFTWARE_GL === '1'
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : []),
    ],
  })
  const p = (page = await browser.newPage({ viewport: { width: 640, height: 360 } }))
  p.setDefaultTimeout(160000)
  p.on('pageerror', (e) => console.error('PAGE', e.message))
  p.on('console', (m) => {
    if (m.type() === 'warning' && m.text().includes('график')) console.error(m.text())
  })
  await p.route(/\.(?:mp3|ogg|wav|opus)(?:$|\?)/i, (r) => r.abort())
  await p.addInitScript(
    (grade) => {
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({ quality: grade, adaptive: false, music: 0, world: 0, engine: 0 }),
      )
      // No audible playback, including synthesized fallback for excluded audio.
      Object.defineProperty(window, 'AudioContext', {
        value: class {
          constructor() {
            throw new Error('Silent graphics QA')
          }
        },
      })
      HTMLMediaElement.prototype.play = async () => {}
      window.probe = { records: [], uploads: 0, last: 0 }
      const gl = WebGL2RenderingContext.prototype,
        sub = gl.bufferSubData
      gl.bufferSubData = function (...args) {
        if (args[0] === this.ARRAY_BUFFER) window.probe.uploads += args[2]?.byteLength || 0
        return sub.apply(this, args)
      }
      let armed = false
      function tick(t) {
        const s = window.nightTest,
          probe = window.probe
        if (s?.state === 'driving' && s.session && s.view) {
          if (!armed) {
            armed = true
            probe.start = t
            probe.prepared = s.view.stream.stats()
          }
          if (probe.last && probe.records.length < 1200) {
            const v = s.view
            probe.records.push({
              dt: t - probe.last,
              calls: v.engine._drawCalls.current,
              meshes: v.scene.getActiveMeshes().length,
              tri: v.scene.getActiveIndices() / 3,
              upload: probe.uploads,
              queued: v.stream.stats().queued,
              clock: s.session.time,
              elapsed: t - probe.start,
            })
          }
          probe.last = t
          probe.uploads = 0
        }
        requestAnimationFrame(tick)
      }
      requestAnimationFrame(tick)
    },
    Number(process.env.NS_GRADE || 1),
  )
  await p.goto(vite.resolvedUrls.local[0] + '?qa', {waitUntil:'domcontentloaded'})
  console.log('Graphics QA: menu loaded')
  const click = (a) => p.click('[data-act="' + a + '"]')
  await click('net')
  await p.fill('#endpoint', 'ws://127.0.0.1:' + port)
  await click('create')
  await p.selectOption('#lobby-bots', '5')
  console.log('Graphics QA: requested five bots')
  await p.waitForFunction(() => document.querySelector('.pit-count')?.textContent === '6 / 6')
  const started = Date.now()
  await click('ready')
  console.log('Graphics QA: ready; waiting for the six-car grid')
  await p.waitForFunction(() => window.nightTest?.state === 'driving', null, { timeout: 160000 })
  const loaded = Date.now() - started
  console.log('Graphics QA: drawing HUD; sampling 15 s')
  await p.keyboard.down('ArrowUp')
  await p.waitForFunction(() => window.probe.records.at(-1)?.elapsed >= 15000, null, {
    timeout: 180000,
    polling: 300,
  })
  await p.keyboard.up('ArrowUp')
  const out = await p.evaluate(() => {
    const { records, prepared } = window.probe,
      v = window.nightTest.view,
      e = v.engine
    const r = records.filter((x) => x.elapsed <= 15000),
      metric = (k) => r.map((x) => x[k]).sort((a, b) => a - b),
      mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
    const q = (a, p) => a[Math.ceil(p * a.length) - 1],
      dt = metric('dt')
    return {
      renderer: e.getGlInfo().renderer,
      size: [e.getRenderWidth(), e.getRenderHeight()],
      cars: window.nightTest.session.runs.length,
      civilians: window.nightTest.session.street?.cars.length ?? 0,
      sceneBodies: window.nightTest.session.cars.length,
      samples: r.length,
      models:window.nightTest.session.cars.slice(0,window.nightTest.session.runs.length).map(c=>c.build.id),
      materials:v.scene.materials.length,
      linkedPrograms:Object.keys(e._compiledEffects??{}).length,
      clockSec: r.at(-1)?.clock,
      meanFps: 1000 / mean(dt),
      low1: 1000 / mean(dt.slice(-Math.ceil(0.01 * dt.length))),
      p95: q(dt, 0.95),
      p99: q(dt, 0.99),
      over33: dt.filter((t) => t > 33).length,
      over50: dt.filter((t) => t > 50).length,
      meanDraw: mean(metric('calls')),
      meanMeshes: mean(metric('meshes')),
      meanTri: mean(metric('tri')),
      heapMB: performance.memory?.usedJSHeapSize / 1048576,
      vertexTransfers: metric('upload').reduce((a, b) => a + b, 0),
      prepared,
    }
  })
  assert.ok(out.cars === 6 && out.samples > 0 && out.meanDraw > 0)
  console.log('RESULT ' + JSON.stringify({ readyMs: loaded, ...out }))
} catch (err) {
  if(page)console.error('Graphics QA failed:',await page.locator('#ui').innerText({timeout:2000}).catch(()=>'(UI unavailable)'))
  throw err
} finally {
  await browser?.close()
  await vite.close()
  await server.gracefullyShutdown(false)
}
