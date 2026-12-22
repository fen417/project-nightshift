// Synthetic **camera path**, not a claim of playtesting or a HUD/physics racing speed.
// Metadata only: never invokes a screenshot, screen recording, downloads, or public signaling.
import { routeSurvey } from './route-survey.mjs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { spawnSync } from 'node:child_process'
import { relative } from 'node:path'
import assert from 'node:assert/strict'
const baseline = process.env.NS_BASELINE
const root = process.cwd()
const git = (args) => {
  const r = spawnSync('git', ['-c', 'safe.directory=' + root.replaceAll('\\', '/'), ...args], {
    encoding: 'utf8',
    maxBuffer: 12 * 1024 * 1024,
  })
  if (r.status !== 0) throw Error(String(r.stderr))
  return r.stdout
}
let sourcePlugin = []
if (baseline) {
  if (!/^[0-9a-f]{40}$/.test(baseline)) throw Error('NS_BASELINE must be a full commit id')
  const paths = git(['diff', '--name-only', baseline, '--', 'src', 'shared'])
    .trim()
    .split('\n')
    .filter(Boolean)
  const old = new Map(
    paths
      .filter((f) => /\.(?:[cm]?[jt]s|css)$/.test(f) && git(['ls-tree', baseline, '--', f]).trim())
      .map((f) => [f, git(['show', baseline + ':' + f])]),
  )
  sourcePlugin = [
    {
      name: 'pinned-pre-remaster-source',
      enforce: 'pre',
      load(id) {
        const f = relative(root, id.split('?')[0]).replaceAll('\\', '/')
        return old.get(f)
      },
    },
  ]
}
const ports = baseline ? 5261 : 5262
const server = await createServer({
  plugins: sourcePlugin,
  cacheDir: 'node_modules/.vite-graphic-qa-' + (baseline ? 'baseline' : 'work'),
  logLevel: 'error',
  server: { host: '127.0.0.1', port: ports, strictPort: true, hmr: false, watch: null },
})
const profiles = (process.env.NS_PROFILES || '0,3').split(',').map(Number)
const frames = Number(process.env.NS_FRAMES || 120)
const warmup = Number(process.env.NS_WARMUP || 22)
const laps = Number(process.env.NS_LAPS || 0)
const speed = Number(process.env.NS_KMH || 300)
assert.ok(Number.isInteger(laps) && laps >= 0 && laps <= 4 && speed >= 100 && speed <= 320 && warmup > 0)
const scenes = [
  ['Liora', 0, 140],
  ['NorthRail', 9, 220],
  ['Mirage', 14, 1325],
  ['PineRidge', 15, 1285],
  ['Vector', 16, 2118],
  ['Foundry', 17, 1864],
  ['Onyx', 4, 418],
  ['Cape', 18, 318],
  ['Highway', 19, 140],
  ['Quarry', 21, 151],
].filter((x) => !process.env.NS_SCENES || process.env.NS_SCENES.split(',').includes(x[0]))
let browser
try {
  await server.listen()
  browser = await chromium.launch({
    channel: process.env.CHANNEL || 'chrome',
    headless: true,
    args: ['--enable-precise-memory-info'],
  })
  for (const grade of profiles) {
    const dims = process.env.NS_SIZE
      ? process.env.NS_SIZE.split('x').map(Number)
      : [
          [1280, 720],
          [1600, 900],
          [1920, 1080],
          [2560, 1440],
        ][grade]
    const page = await browser.newPage({ viewport: { width: dims[0], height: dims[1] } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error' || /GL_INVALID|WebGL: INVALID|Framebuffer is incomplete/i.test(m.text()))
        errors.push(m.text().slice(-520))
    })
    await page.addInitScript(
      (q) => localStorage.setItem('nightshift.settings', JSON.stringify({ quality: q, adaptive: false })),
      grade,
    )
    await page.goto('http://127.0.0.1:' + ports + '/?qa')
    const start = Date.now()
    await page.click('[data-act="free"]')
    await page.waitForFunction(
      () =>
        window.nightTest?.state === 'driving' &&
        window.nightTest.view.vehicles[0]?.exterior &&
        window.nightTest.view.scene.getActiveIndices() > 0,
      {},
      { timeout: 120000 },
    )
    const readyMs = Date.now() - start
    if (process.env.NS_NATIVE === '1')
      await page.evaluate((q) => {
        const v = window.nightTest.view
        v.engine.setHardwareScalingLevel(1)
        v.engine.resize()
        v.lens.configure(q)
      }, grade)
    const meta = await page.evaluate(async () => {
      const v = window.nightTest.view,
        gl = v.engine.getGlInfo()
      const { roads } = await import('/shared/roads.ts'),
        { Weather } = await import('/shared/weather.ts')
      const gl2 = v.engine.getRenderingCanvas().getContext('webgl2')
      const ext = gl2.getExtension('EXT_disjoint_timer_query_webgl2')
      const perf = { gpu: [], cpu: [], pending: [], open: null, start: 0 }
      v.scene.onBeforeRenderObservable.add(() => {
        if (ext && !perf.open && perf.pending.length < 6) {
          const q = gl2.createQuery()
          if (q) {
            gl2.beginQuery(ext.TIME_ELAPSED_EXT, q)
            perf.open = q
          }
        }
        perf.start = performance.now()
      })
      v.scene.onAfterRenderObservable.add(() => {
        perf.cpu.push(performance.now() - perf.start)
        if (perf.open) {
          gl2.endQuery(ext.TIME_ELAPSED_EXT)
          perf.pending.push(perf.open)
          perf.open = null
        }
        if (ext && perf.pending.length) {
          const invalid = gl2.getParameter(ext.GPU_DISJOINT_EXT)
          while (
            perf.pending.length &&
            (invalid || gl2.getQueryParameter(perf.pending[0], gl2.QUERY_RESULT_AVAILABLE))
          ) {
            const q = perf.pending.shift()
            if (!invalid) perf.gpu.push(gl2.getQueryParameter(q, gl2.QUERY_RESULT) / 1e6)
            gl2.deleteQuery(q)
          }
        }
      })
      window.graphicSurvey = { roads, Weather, perf }
      return {
        renderer: gl.renderer,
        vendor: gl.vendor,
        gl: gl.version,
        webgl: v.engine.webGLVersion,
        viewport: [innerWidth, innerHeight],
        render: [v.engine.getRenderWidth(), v.engine.getRenderHeight()],
        gpuTimerAvailable: !!ext,
        maxTextureSize: v.engine.getCaps().maxTextureSize,
        maxAnisotropy: v.engine.getCaps().maxAnisotropy,
        floatRender: !!v.engine.getCaps().textureHalfFloatRender,
        groundLight: v.groundLight.getSize().width,
        roofMap: v.cover?.getSize().width,
        chrome: navigator.userAgent,
        programs: v.engine._compiledEffects ? Object.keys(v.engine._compiledEffects).length : null,
        passes: v.lens.streetEffects || null,
      }
    })
    console.log(
      'DEVICE ' +
        JSON.stringify({
          revision: baseline || 'work',
          quality: grade,
          normalizedNative: process.env.NS_NATIVE === '1',
          readyMs,
          ...meta,
        }),
    )
    if (laps) {
      const network = await page.evaluate(routeSurvey, { laps, speed, warmup })
      assert.equal(network.runs.length, laps)
      for (const lap of network.runs) {
        assert.equal(lap.segments.length, 22)
        assert.ok(lap.meanFps > 0 && lap.maxDraw > 0 && lap.maxActiveTriangles > 0)
        if (grade === 0) assert.equal(lap.peakObservedDetailBytes, 0)
      }
      console.log('NETWORK ' + JSON.stringify({ quality: grade, ...network }))
      if (errors.length) throw Error(JSON.stringify(errors.slice(0, 6)))
    }
    for (const [name, ri, s] of laps ? [] : scenes) {
      const result = await page.evaluate(
        async ({ ri, s, frames, warmup }) => {
          const { view: v, session: game } = window.nightTest,
            { roads, Weather } = window.graphicSurvey
          game.weather = new Weather(2)
          const road = roads[ri],
            car = game.player
          const next = () => new Promise(requestAnimationFrame)
          let station = s,
            time = await next()
          car.reset(road.at(station))
          v.snap(car)
          for (let i = 0; i < warmup; i++) time = await next()
          const intervals = [],
            draw = [],
            tri = []
          const perf = window.graphicSurvey.perf
          perf.gpu.length = perf.cpu.length = 0
          for (let i = 0; i < frames; i++) {
            const now = await next(),
              dt = now - time
            time = now
            // A controlled 75 m/s (270 km/h) streaming stimulus; no changes to simulation constants.
            station += (75 * Math.min(dt, 150)) / 1000
            car.reset(road.at(station))
            intervals.push(dt)
            draw.push(v.engine._drawCalls.current)
            tri.push(Math.round(v.scene.getActiveIndices() / 3))
          }
          intervals.sort((a, b) => a - b)
          const mean = (a) => a.reduce((v, w) => v + w, 0) / a.length
          const f = (x) => +x.toFixed(2)
          const n = intervals.length
          const slow = mean(intervals.slice(-Math.max(1, Math.ceil(n * 0.01))))
          const stats = v.stream.stats?.()
          return {
            meanFps: f(1000 / mean(intervals)),
            meanDraw: f(mean(draw)),
            meanActiveTriangles: Math.round(mean(tri)),
            aggregate: v.surfaceMaps?.gravel?.getSize().width || 0,
            probes: v.surfaceMaps?.lighting?.getSize().width || 0,
            glError: v.engine._gl.getError(),
            onePercentLowFps: f(1000 / slow),
            meanMs: f(mean(intervals)),
            p95Ms: f(intervals[Math.ceil(0.95 * n) - 1]),
            maxMs: f(intervals[n - 1]),
            sceneSubmissionMs: perf.cpu.length ? f(mean(perf.cpu)) : null,
            gpuSceneMs: perf.gpu.length ? f(mean(perf.gpu)) : null,
            gpuSamples: perf.gpu.length,
            maxDraw: Math.max(...draw),
            maxActiveTriangles: Math.max(...tri),
            jsHeapUsedMB: performance.memory ? f(performance.memory.usedJSHeapSize / 1048576) : null,
            meshes: v.scene.meshes.length,
            textures: v.scene.textures.length,
            render: [v.engine.getRenderWidth(), v.engine.getRenderHeight()],
            resident: stats || null,
          }
        },
        { ri, s, frames, warmup },
      )
      assert.ok(result.meanFps > 0 && result.maxDraw > 0 && result.maxActiveTriangles > 0)
      assert.equal(result.glError, 0)
      if (!baseline) {
        assert.equal(result.aggregate, [0, 256, 512, 1024][grade])
        assert.equal(result.probes, [0, 48, 96, 192][grade])
      }
      if (grade === 0 && result.resident)
        assert.equal(result.resident.resident, 0, 'Low allocated district detail')
      console.log('SAMPLE ' + JSON.stringify({ quality: grade, name, frames, ...result }))
      if (errors.length) throw Error(JSON.stringify(errors.slice(0, 6)))
    }
    await page.close()
  }
} finally {
  await browser?.close()
  await server.close()
}
