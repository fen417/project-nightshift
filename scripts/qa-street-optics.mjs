// Production Pages build; observe actual WebGL calls only. No pixel readbacks, recordings
// or development hooks. Environment-selectable Chrome for licensed local software testing.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const server = await preview({
  preview: { host: '127.0.0.1', port: Number(process.env.OPTICS_PORT || 5438), strictPort: true },
  logLevel: 'error',
})
let browser
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: process.env.NS_SOFTWARE_GL
      ? ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader']
      : [],
  })
  for (const test of (process.env.OPTICS_SCENES || 'low,ultra,off,garage').split(',')) {
    const errors = []
    const ctx = await browser.newContext({ viewport: { width: 640, height: 400 } }),
      p = await ctx.newPage()
    p.setDefaultTimeout(180000)
    p.on('console', (m) => {
      if (m.type() === 'error') {
        console.log('console', m.text().slice(-600))
        errors.push(m.text().slice(-500))
      }
    })
    p.on('pageerror', (e) => {
      console.log('error', e.message)
      errors.push(e.message)
    })
    await p.addInitScript(
      ({ test }) => {
        const q = test === 'low' ? 0 : test === 'medium' ? 1 : 3
        const rec = {
          base: q,
          surfacePbr: false,
          nightGrade: false,
          wetFinish: false,
          fixtureLight: false,
          lightHaze: false,
          coatProbes: false,
          speedFov: false,
          roadShake: false,
          tyreSpray: false,
          speedBlur: false,
        }
        localStorage.setItem(
          'nightshift.settings',
          JSON.stringify({
            quality: q,
            adaptive: false,
            resolution: 8,
            renderPercent: 50,
            weather: 2,
            ...(test === 'off' ? { customRecipe: rec, customActive: true, customSaved: true } : {}),
          }),
        )
        const a = WebGL2RenderingContext.prototype,
          loc = a.getUniformLocation,
          src = a.shaderSource,
          attach = a.attachShader,
          label = new WeakMap(),
          tags = new WeakMap(),
          sh = new WeakMap()
        window.qaOpt = { u: {}, peak: {}, draw: 0 }
        a.shaderSource = function (s, text) {
          if (text.includes('vfCoachwork(')) sh.set(s, 'car')
          else if (text.includes('wetTag=')) sh.set(s, 'road')
          else if (text.includes('nightOptics;')) sh.set(s, 'lens')
          else if (text.includes('vec3 shopWindow(')) sh.set(s, 'walls')
          return src.call(this, s, text)
        }
        a.attachShader = function (p, s) {
          if (sh.has(s)) tags.set(p, sh.get(s))
          return attach.call(this, p, s)
        }
        a.getUniformLocation = function (p, n) {
          const l = loc.call(this, p, n)
          if (
            l &&
            tags.has(p) &&
            [
              'bayProbeOn',
              'probeCells',
              'streetLook',
              'beamMount',
              'nightOptics',
              'shutterTime',
              'roadTier',
              'indoor',
            ].includes(n)
          )
            label.set(l, tags.get(p) + '.' + n)
          return l
        }
        for (const key of ['uniform1f', 'uniform2f', 'uniform4f', 'uniform4fv']) {
          const orig = a[key]
          a[key] = function (l, ...vals) {
            if (l && label.has(l)) {
              const name = label.get(l),
                vv = key === 'uniform4fv' ? Array.from(vals[0]) : vals
              qaOpt.u[name] = vv
              qaOpt.peak[name] = vv.map((x, j) => Math.max(x, qaOpt.peak[name]?.[j] ?? -Infinity))
            }
            return orig.call(this, l, ...vals)
          }
        }
        const posting = Worker.prototype.postMessage
        Worker.prototype.postMessage = function (job, ...rest) {
          if (job && typeof job.cells === 'number' && job.lamps instanceof Float32Array) {
            qaOpt.bake = { cells: job.cells, facades: (job.walls?.length || 0) / 6 }
            this.addEventListener(
              'message',
              (ev) => {
                if (ev.data?.skyline) qaOpt.bake.skylineBytes = ev.data.skyline.byteLength
              },
              { once: true },
            )
          }
          return posting.call(this, job, ...rest)
        }
        const draw = a.drawElements
        a.drawElements = function (...args) {
          qaOpt.draw++
          return draw.apply(this, args)
        }
      },
      { test },
    )
    await p.goto(server.resolvedUrls.local[0])
    assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
    await p
      .locator('[data-act="' + (test === 'garage' ? 'garage' : 'free') + '"]')
      .first()
      .click()
    try {
      if (test === 'garage') {
        await p.locator('[data-act="light"]').click()
        await p.waitForFunction(
          () => qaOpt.peak['car.bayProbeOn']?.[0] === 1 && qaOpt.u['car.indoor']?.[0] === 1,
        )
      } else {
        await p.waitForFunction(
          (q) => qaOpt.draw > 10 && qaOpt.u['road.roadTier']?.[0] === q,
          test === 'low' ? 0 : test === 'medium' ? 1 : 3,
        )
        if (test === 'ultra' || test === 'medium') {
          if (test === 'ultra') await p.waitForFunction(() => qaOpt.peak['car.probeCells']?.[0] === 192)
          await p.locator('#speed').waitFor()
          await p.locator('#game').focus()
          // A driver can be still in the asynchronous first spawn while shaders are already
          // drawing. Re-apply the physical key if the loading transition cleared held inputs.
          const deadline = Date.now() + 320000
          let speed = 0,
            shutter = 0
          while (Date.now() < deadline && shutter <= 0.012) {
            await p.keyboard.up('w')
            await p.keyboard.down('w')
            await p.waitForTimeout(4500)
            ;[speed, shutter] = await p.evaluate(() => [
              Number(document.querySelector('#speed')?.textContent) || 0,
              qaOpt.peak['lens.nightOptics']?.[1] || 0,
            ])
            console.log('drive', speed, shutter)
          }
          await p.keyboard.up('w')
          assert.ok(shutter > 0.012, 'Driver did not cross the real post-process sampling threshold')
        } else await p.waitForFunction(() => qaOpt.u['car.probeCells']?.[0] === 0)
      }
      await p.waitForFunction(() => Array.isArray(qaOpt.u['lens.nightOptics']))
      const data = await p.evaluate(() => {
        const gl = document.querySelector('#game').getContext('webgl2')
        return {
          ...qaOpt,
          gl: gl.getError(),
          renderer: gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL),
          size: [gl.drawingBufferWidth, gl.drawingBufferHeight],
        }
      })
      console.log(test, JSON.stringify(data))
      assert.equal(data.gl, 0)
      if (test === 'ultra') {
        assert.ok(data.bake.facades > 100)
        assert.equal(data.bake.skylineBytes, 192 * 192 * 8 * 4)
        assert.ok(data.peak['lens.nightOptics'][1] > 0.012)
        assert.ok(data.peak['lens.shutterTime']?.[0] > 0, 'No depth-reprojected exposure')
      }
      if (test === 'medium') {
        assert.ok(data.peak['lens.nightOptics']?.[1] > 0.012)
        assert.equal(
          data.peak['lens.shutterTime']?.[0] || 0,
          0,
          'named Medium uses radial colour taps, not depth reprojection',
        )
      }
      if (test === 'low') assert.ok(!data.bake?.skylineBytes)
      if (test !== 'garage') {
        assert.deepEqual(
          data.u['road.streetLook'],
          test === 'ultra' ? [1, 1, 1, 1] : test === 'medium' ? [0, 1, 0, 0] : [0, 0, 0, 0],
        )
        assert.equal(data.u['lens.nightOptics'][0], Number(test === 'ultra' || test === 'medium'))
      }
      assert.deepEqual(errors, [])
    } catch (e) {
      console.log(
        'failed',
        test,
        await p.evaluate(() => ({ recorded: qaOpt, body: document.body.innerText.slice(-400) })),
      )
      throw e
    } finally {
      await ctx.close()
    }
  }
} finally {
  await browser?.close()
  await new Promise((r) => server.httpServer.close(r))
}
