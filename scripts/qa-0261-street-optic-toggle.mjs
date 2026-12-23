// Production UI smoke, localhost only: no dev hook, storage injection, pixels or media.
// Observe the shader that actually draws the final street lens as the player toggles the option.
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { preview } from 'vite'
import { chromium } from 'playwright-core'
const root = resolve(process.env.NS_QA_ROOT || '.'),
  dist = resolve(process.env.NS_QA_DIST || root + '/dist')
const { roads } = await import(pathToFileURL(root + '/shared/roads.ts').href)
const fixture = JSON.parse(await readFile(root + '/tests/fixtures/career-020-pilot.json', 'utf8'))
fixture.profile.street = { ri: 16, s: roads[16].knots[11] + 35, dir: 1 }
fixture.profile.name = 'Optics QA'
fixture.profile.wanted = 0
const server = await preview({
  root,
  configFile: false,
  build: { outDir: dist },
  preview: { host: '127.0.0.1', port: 0, strictPort: true },
  logLevel: 'error',
})
let browser
try {
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
    args: process.env.NS_SOFTWARE_GL
      ? [
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--enable-unsafe-swiftshader',
          '--disable-dev-shm-usage',
        ]
      : [],
  })
  const p = await browser.newPage({ viewport: { width: 560, height: 360 } }),
    base = server.resolvedUrls.local[0],
    origin = new URL(base).origin
  p.setDefaultTimeout(100000)
  const errors = [],
    records = []
  await p.route('**/*', (route) => {
    const u = new URL(route.request().url())
    return u.origin === origin || u.protocol === 'data:' || u.protocol === 'blob:'
      ? route.continue()
      : route.abort()
  })
  p.on('pageerror', (e) => errors.push(String(e)))
  p.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await p.addInitScript(() => {
    const gl = WebGL2RenderingContext.prototype,
      loc = gl.getUniformLocation,
      send = gl.uniform2f,
      use = gl.useProgram,
      lens = new WeakMap(),
      current = new WeakMap(),
      programs = new WeakMap()
    let armed = false,
      frames = []
    gl.getUniformLocation = function (program, name) {
      const l = loc.call(this, program, name)
      if (l && name === 'nightOptics') lens.set(l, program)
      return l
    }
    gl.uniform2f = function (l, a, b) {
      const prog = l && lens.get(l)
      if (prog) programs.set(prog, b)
      return send.call(this, l, a, b)
    }
    gl.useProgram = function (prog) {
      current.set(this, prog)
      return use.call(this, prog)
    }
    for (const k of ['drawArrays', 'drawElements']) {
      const fn = gl[k]
      gl[k] = function (...args) {
        const prog = current.get(this),
          v = prog && programs.get(prog)
        if (armed && Number.isFinite(v)) {
          const speed = Number(document.querySelector('#speed')?.textContent || 0)
          if (speed >= 70) {
            frames.push({ v, speed })
            if (frames.length > 80) frames.shift()
          }
        }
        return fn.apply(this, args)
      }
    }
    window.nsOpt = {
      start() {
        frames = []
        armed = true
      },
      stop() {
        armed = false
      },
      read() {
        return frames
      },
    }
  })
  await p.goto(base)
  assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
  const ck = (s) =>
      p
        .locator('[data-act="' + s + '"]')
        .first()
        .click(),
    q = (s) => p.locator(s)
  await ck('config')
  await q('[data-opt=quality]').selectOption('1')
  await q('[data-opt=resolution]').selectOption('8')
  await q('[data-opt=renderPercent]').focus()
  await q('[data-opt=renderPercent]').press('Home')
  const expected = process.env.NS_QA_BASELINE !== '1'
  assert.equal(await q('[data-detail=speedBlur]').isChecked(), expected)
  assert.equal(await q('[data-detail=speedFov]').isChecked(), true)
  await p.keyboard.press('Escape')
  await ck('profiles')
  const choose = p.waitForEvent('filechooser')
  await ck('profile.import-1')
  await (
    await choose
  ).setFiles({
    name: 'optics.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(fixture)),
  })
  await ck('profile.confirm')
  await ck('career')
  await p.waitForSelector('.hud')
  const measure = async (label, enabled) => {
    await p.evaluate(() => window.nsOpt.start())
    await p.keyboard.down('w')
    try {
      await p.waitForFunction(() => window.nsOpt.read().length >= 7, null, { timeout: 140000, polling: 80 })
    } finally {
      await p.keyboard.up('w')
    }
    const r = await p.evaluate(() => {
      window.nsOpt.stop()
      return window.nsOpt.read()
    })
    assert.ok(r.some((x) => x.speed >= 70))
    const min = Math.min(...r.map((x) => x.v)),
      max = Math.max(...r.map((x) => x.v))
    records.push({
      label,
      drawnLensFrames: r.length,
      kmh: [Math.min(...r.map((x) => x.speed)), Math.max(...r.map((x) => x.speed))],
      shutter: [min, max],
    })
    console.log(JSON.stringify(records.at(-1)))
    assert.ok(enabled ? min > 0.001 : max === 0, label + ' shader ' + min + ' / ' + max)
    await p.keyboard.press('Escape')
    await ck('config')
  }
  const detail = async () => {
    const pane = q('details:has([data-detail=speedBlur])')
    if (!(await pane.evaluate((el) => el.open))) await pane.locator('summary').click()
  }
  const resume = async () => {
    await p.keyboard.press('Escape')
    await ck('resume')
    await p.waitForSelector('#speed')
  }
  await measure('named Medium', expected)
  if (expected) {
    await detail()
    await q('[data-detail=speedBlur]').uncheck()
    assert.equal(await q('[data-opt=quality]').inputValue(), '4')
    assert.ok(await q('[data-detail=speedFov]').isChecked())
    await resume()
    await measure('Medium custom disabled; FOV remains enabled', false)
    await detail()
    await q('[data-detail=speedBlur]').check()
    await resume()
    await measure('Medium custom re-enabled', true)
  }
  await q('[data-opt=quality]').selectOption('0')
  assert.equal(await q('[data-detail=speedBlur]').isChecked(), false)
  await resume()
  await measure('named Low', false)
  assert.deepEqual(errors, [])
  console.log(
    'production entry',
    await p.locator('script[type=module][src]').first().getAttribute('src'),
    'passed',
    records.length,
  )
} finally {
  await browser?.close()
  await server.close()
}
