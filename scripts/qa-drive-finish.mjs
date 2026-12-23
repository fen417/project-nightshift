// Production entry. Existing-save QA fixture selects car and an ordinary free-roam street.
// Only observe WebGL uniforms and draws, not screenshots or exposed game state.
import assert from 'node:assert/strict'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
import { stock, models } from '../shared/catalog.ts'
const port = Number(process.env.NS_FINISH_PORT || 5489)
const srv = await preview({ preview: { host: '127.0.0.1', port, strictPort: true }, logLevel: 'error' })
let browser
try {
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      ...(process.env.NS_SOFTWARE_GL
        ? ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
        : []),
    ],
  })
  const scenes = process.env.NS_FINISH_SCENES?.split(',') ?? ['high', 'ultra', 'low', 'off']
  for (const [i, label] of scenes.entries()) {
    const id = Number(label.split(':')[1] ?? i),
      tier = label.split(':')[0],
      off = tier === 'off',
      quality = tier === 'high' ? 2 : tier === 'low' ? 0 : 3
    const weather = id % 2 ? 3 : 0
    const p = await browser.newPage({ viewport: { width: 540, height: 350 } })
    const errors = []
    const donor = new RegExp('/' + models[id].shape + '-[^/]+\\.glb$')
    let ready = false
    p.on('response', (r) => {
      if (donor.test(new URL(r.url()).pathname) && r.ok()) ready = true
    })
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(-350))
    })
    p.setDefaultTimeout(120000)
    const sample = {
      profile: {
        name: 'Визуальная проверка',
        difficulty: 1,
        car: id,
        cars: [stock(id)],
        credits: 6500,
        wins: [],
        street: { ri: [0, 17, 15, 10][i % 4], s: 300, dir: 1 },
      },
      weather,
      quality,
      off,
    }
    await p.addInitScript(({ profile, weather, quality, off }) => {
      localStorage.setItem('nightshift.career-v1', JSON.stringify(profile))
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({
          quality,
          adaptive: false,
          resolution: 8,
          renderPercent: 50,
          weather,
          ...(off
            ? {
                customActive: true,
                customSaved: true,
                customRecipe: {
                  base: 3,
                  districtPracticals: false,
                  coachworkFilm: false,
                  mechanicalFx: false,
                },
              }
            : {}),
        }),
      )
      const a = WebGL2RenderingContext.prototype,
        get = a.getUniformLocation,
        v = a.uniform4f,
        labels = new WeakMap(),
        finishes = new WeakSet(),
        draw = a.drawElements
      window.driveFinishQA = { draws: 0, last: {}, max: {}, min: {}, submissions: 0 }
      a.getUniformLocation = function (program, key) {
        const out = get.call(this, program, key)
        if (out && key === 'roadResidue') finishes.add(program)
        if (
          out &&
          ['roadResidue', 'spray', 'areaPractical', 'tailActivity', 'detailBlend', 'climate'].includes(key)
        )
          labels.set(out, { key, program })
        return out
      }
      a.uniform4f = function (l, ...values) {
        const mark = labels.get(l),
          k = mark && (mark.key !== 'climate' || finishes.has(mark.program)) ? mark.key : null,
          q = window.driveFinishQA
        if (k) {
          q.submissions++
          q.last[k] = values
          q.max[k] = values.map((n, i) => Math.max(n, q.max[k]?.[i] ?? -Infinity))
          q.min[k] = values.map((n, i) => Math.min(n, q.min[k]?.[i] ?? Infinity))
        }
        return v.call(this, l, ...values)
      }
      a.drawElements = function (...args) {
        window.driveFinishQA.draws++
        return draw.apply(this, args)
      }
    }, sample)
    await p.goto(srv.resolvedUrls.local[0])
    assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
    await p.locator('[data-act=career]').first().click()
    try {
      const enabled = quality >= 2 && !off
      await p.waitForFunction(() => window.driveFinishQA.draws > 100)

      await p.waitForFunction(
        ({ enabled, quality, weather }) => {
          const g = window.driveFinishQA
          return (
            g.draws > 25 &&
            g.max.detailBlend?.[0] > 0.9 &&
            g.max.detailBlend?.[2] === quality &&
            g.max.areaPractical?.[3] === +enabled &&
            g.max.climate?.[1] === +(weather === 3) &&
            (enabled
              ? g.max.spray?.[3] > 0.001 &&
                g.max.roadResidue?.[0] >= 0 &&
                (weather === 0 || g.max.roadResidue[0] > 0.003)
              : g.max.spray?.[3] === 0 && g.min.roadResidue?.[0] === -1)
          )
        },
        { enabled, quality, weather },
      )
      if (enabled && process.env.NS_FINISH_DRIVE === String(id)) {
        await p.waitForSelector('#speed')
        await p.locator('#game').focus()
        await p.keyboard.down('w')
        await p.waitForFunction(() => Number(document.querySelector('#speed')?.textContent) > 34)
        await p.keyboard.up('w')
        await p.keyboard.down('s')
        await p.waitForFunction(
          () =>
            window.driveFinishQA.max.tailActivity?.[0] === 1 &&
            window.driveFinishQA.max.roadResidue?.[2] > 0.01,
        )
        await p.keyboard.up('s')
        assert.ok(
          await p.evaluate(() => window.driveFinishQA.max.roadResidue[1] > 0),
          'road film reaches the draw uniform',
        )
      }
      const out = await p.evaluate(() => {
        const gl = document.querySelector('#game').getContext('webgl2')
        return {
          ...window.driveFinishQA,
          gl: gl.getError(),
          renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
        }
      })
      assert.ok(ready, 'selected model GLB fetched: ' + models[id].shape)
      assert.equal(out.gl, 0)
      assert.deepEqual(errors, [])
      console.log(JSON.stringify({ tier, id, model: models[id].shape, weather, ...out }))
    } catch (e) {
      console.log(
        'failed',
        tier,
        id,
        errors,
        await p.evaluate(() =>
          JSON.stringify({ state: window.driveFinishQA, ui: document.body.innerText.slice(-400) }),
        ),
      )
      throw e
    } finally {
      await p.close()
    }
  }
} finally {
  await browser?.close()
  await new Promise((resolve) => srv.httpServer.close(resolve))
}
