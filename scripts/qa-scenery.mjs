// A repeatable camera survey. Reposition the chassis on the road, keep the real
// traffic, materials, camera, HUD, audio and simulation ticking. No gameplay claims.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'

const quality = ['Low', 'Medium', 'High', 'Ultra']
const capture = process.env.CAPTURES
const frames = Number(process.env.FRAMES || 125)
const profiles = process.argv.includes('--all') ? [0, 1, 2, 3] : [Number(process.env.QUALITY || 2)]
const viewport = { width: Number(process.env.WIDTH || 1440), height: Number(process.env.HEIGHT || 810) }
const runs = [
  ['boulevard', 0, 0],
  ['meridian', 1, 90],
  ['ridge', 3, 396],
  ['dock', 4, 372],
  ['bridge', 0, 1610],
  ['garden', 5, 311],
  ['tunnel', 0, 673],
  ['market', 6, 12],
]
const server = await createServer({ server: { host: '127.0.0.1', port: 5194, strictPort: true } })
const browser = await chromium.launch({ channel: process.env.CHANNEL || 'chrome', headless: true })
try {
  await server.listen()
  if (capture) await mkdir(capture, { recursive: true })
  const p = await browser.newPage({ viewport })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.stack))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(-420))
  })
  await p.goto('http://127.0.0.1:5194/?qa')
  const start = Date.now()
  await p.click('[data-act="free"]')
  await p.waitForSelector('.hud')
  await p.waitForFunction(
    () => window.nightTest?.view.vehicles[0]?.exterior && window.nightTest.view.scene.getActiveIndices() > 0,
  )
  const ready = Date.now() - start
  const meta = await p.evaluate(async () => {
    const { view: v, session: s } = window.nightTest
    const { roads } = await import('/shared/roads.ts')
    const { facilities } = await import('/shared/curbs.ts')
    const { Weather } = await import('/shared/weather.ts')
    const { settings } = await import('/src/settings.ts')
    settings.adaptive = false
    window.survey = { roads, facilities, Weather, settings }
    return {
      renderer: v.engine.getGlInfo().renderer,
      vertices: v.scene.getTotalVertices(),
      meshes: v.scene.meshes.length,
      cars: s.cars.length,
      sites: facilities.length,
      materials: v.scene.materials.length,
      textures: v.scene.textures.length,
    }
  })
  console.log(meta, { ready, viewport })
  const rows = []
  for (const profile of profiles) {
    const resolution = await p.evaluate((q) => {
      window.survey.settings.quality = q
      const v = window.nightTest.view
      v.quality()
      return [v.engine.getRenderWidth(), v.engine.getRenderHeight()].join('×')
    }, profile)
    for (const [site, ri, from] of runs) {
      const sample = await p.evaluate(
        async ({ ri, from, frames }) => {
          const { view: v, session: s } = window.nightTest
          const { roads, Weather } = window.survey
          const road = roads[ri]
          const next = () => new Promise(requestAnimationFrame)
          s.weather = new Weather(2)
          s.player.reset(road.at(from))
          v.snap(s.player)
          for (let i = 0; i < 16; i++) await next()
          const timings = [],
            calls = [],
            triangles = []
          let t = await next()
          for (let i = 0; i < frames; i++) {
            s.player.reset(road.at(from + (115 * (i + 1)) / frames))
            const now = await next()
            timings.push(now - t)
            t = now
            calls.push(v.engine._drawCalls.current)
            triangles.push(Math.round(v.scene.getActiveIndices() / 3))
          }
          timings.sort((a, b) => a - b)
          return {
            fps: +((frames * 1000) / timings.reduce((a, b) => a + b)).toFixed(1),
            p95: +timings[Math.min(frames - 1, Math.floor(frames * 0.95))].toFixed(1),
            max: +timings.at(-1).toFixed(1),
            calls: Math.max(...calls),
            triangles: Math.max(...triangles),
            jsMB: Math.round((performance.memory?.usedJSHeapSize || 0) / 1e6),
          }
        },
        { ri, from, frames },
      )
      rows.push({ quality: quality[profile], resolution, site, ...sample })
      assert.ok(sample.calls > 0 && sample.triangles > 0)
    }
    console.table(rows.slice(-runs.length))
    if (capture) {
      const points = [
        ...runs,
        ['square', 0, 149],
        ['orbit', 0, 217],
        ['south', 0, 1260],
        ['observatory', 3, 589],
        ['aerial', 3, 429],
        ['shore', 4, 177],
        ['highway', 4, 68],
        ['channel', 8, 86],
        ['avenue', 2, 154],
        ['station', 1, 196],
        ['viaduct', 9, 226],
        ['ferry', 4, 460],
        ['summit', 3, 806],
        ['parking', 5, 599],
      ]
      if (process.argv.includes('--blocks'))
        points.push(
          ['cinema', 0, 6, -0.73],
          ['hotel', 0, 8, 0.78],
          ['lodge', 3, 416, 0.61],
          ['studio', 1, 126, 0.62],
          ['market-inside', 6, 81],
          ['greenhouse', 5, 315, -0.64],
          ['customs', 8, 145],
          ['brick', 9, 197, Math.PI],
          ['terminal', 1, 106, -0.66],
          ['foundry', 4, 320],
          ['start-reverse', 0, 73, Math.PI],
          ['market-reverse', 6, 141, Math.PI],
        )
      if (process.argv.includes('--sites'))
        for (let i = 0; i < meta.sites; i++) points.push(['site' + i, -1, i])
      for (const [name, ri, from, angle = 0] of points)
        for (const mode of [0, 2]) {
          await p.evaluate(
            async ({ from, ri, mode, name, angle }) => {
              const { view: v, session: s } = window.nightTest
              const { roads, facilities, Weather } = window.survey
              const f = facilities[from]
              const a = ri < 0 ? roads[f.ri].at(f.s - 13, -f.side * 4.3) : roads[ri].at(from)
              a.yaw += angle
              if (ri < 0) a.yaw += f.side * 0.87
              if (name === 'station') v.time = 76.9
              if (name === 'ferry' || name === 'parking') a.yaw -= 0.85
              if (name === 'aerial') a.yaw += 0.42
              s.weather = new Weather(mode)
              s.player.reset(a)
              v.snap(s.player)
              for (let i = 0; i < 8; i++) await new Promise(requestAnimationFrame)
            },
            { ri, from, mode, name, angle },
          )
          await p.screenshot({
            path: join(capture, quality[profile] + '-' + name + '-' + mode + '.jpg'),
            quality: 93,
            timeout: 14000,
          })
        }
    }
  }
  assert.deepEqual(errors, [])
  if (capture)
    await writeFile(
      join(capture, 'survey.json'),
      JSON.stringify({ meta, ready, viewport, frames, rows }, null, 2),
    )
} finally {
  await browser.close()
  await server.close()
}
