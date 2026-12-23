// Exact production page, public profile import, ordinary cockpit camera. This
// samples only the boolean depth/coverage result on real draws, never frames.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
import { resolve, join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const root = resolve(process.env.NS_QA_ROOT || '.'),
  dist = resolve(process.env.NS_QA_DIST || join(root, 'dist'))
const src = (p) => import(pathToFileURL(join(root, p)).href)
const { lumenBlocks } = await src('shared/lumen.ts'),
  { lumenParcels } = await src('shared/lumenParcels.ts')
const { registerLumenArchitecture } = await src('src/rendering/scenery/lumenArchitecture.ts'),
  { Batch } = await src('src/rendering/geometry.ts')
const { lanePose } = await src('shared/roadGraph.ts')
const known = []
const fingerprint = (v) =>
  [v.length, v[0], v[1], v[2], v.at(16), v.at(-1), v.at(-3), v.at(Math.floor(v.length * 0.5))].join('/')
const mark = (b, id) => known.push([fingerprint(Float32Array.from(b.pos)), id])
registerLumenArchitecture(
  {
    far: mark,
    detail: (r) => {
      const b = new Batch()
      r.build(b, new Batch())
      mark(b, r.id)
    },
  },
  lumenParcels(lumenBlocks),
)
const html = await readFile(join(dist, 'index.html'), 'utf8'),
  entry = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1]
assert.ok(entry)
const sha = createHash('sha256')
  .update(await readFile(join(dist, entry)))
  .digest('hex')
const fixture = JSON.parse(await readFile(join(root, 'tests/fixtures/career-020-pilot.json'), 'utf8'))
const srv = await preview({
  root,
  configFile: false,
  build: { outDir: dist },
  preview: { host: '127.0.0.1', port: 0 },
  logLevel: 'error',
})
const url = srv.resolvedUrls.local[0]
let browser
function observe(known) {
  const byKey = new Map(known),
    buffers = new WeakMap(),
    arrays = new WeakMap(),
    programs = new WeakMap()
  const wait = new Map(),
    visible = new Set(),
    bound = new Set(),
    defaultVA = {},
    glp = WebGL2RenderingContext.prototype
  let vao = defaultVA,
    boundArray = null,
    active = false,
    driver = null,
    attempts = 0
  const tap = (k, f) => {
    const orig = glp[k]
    glp[k] = function (...args) {
      const out = orig.apply(this, args)
      f.call(this, args, out)
      return out
    }
  }
  tap('bindBuffer', function ([t, b]) {
    if (t === this.ARRAY_BUFFER) boundArray = b
  })
  tap('bufferData', function ([t, v]) {
    if (t !== this.ARRAY_BUFFER || !boundArray || !(v instanceof Float32Array) || v.length < 18) return
    const sig = [
      v.length,
      v[0],
      v[1],
      v[2],
      v.at(16),
      v.at(-1),
      v.at(-3),
      v.at(Math.floor(v.length * 0.5)),
    ].join('/')
    const id = byKey.get(sig)
    if (id) buffers.set(boundArray, id)
    else buffers.delete(boundArray)
  })
  tap('bindVertexArray', ([v]) => {
    vao = v || defaultVA
  })
  tap('vertexAttribPointer', function ([i, size]) {
    let attrib = arrays.get(vao)
    if (!attrib) arrays.set(vao, (attrib = new Map()))
    if (size === 3 && boundArray && buffers.has(boundArray)) attrib.set(i, buffers.get(boundArray))
    else attrib.delete(i)
  })
  const method = 'drawElements',
    draw = glp[method]
  glp[method] = function (...args) {
    if (!active) return draw.apply(this, args)
    const attrs = arrays.get(vao)
    if (!attrs?.size) return draw.apply(this, args)
    const p = this.getParameter(this.CURRENT_PROGRAM)
    let loc = programs.get(p)
    if (!loc) {
      loc = {
        attrib: this.getAttribLocation(p, 'position'),
        mirror: this.getUniformLocation(p, 'mirrorCut'),
        driver: this.getUniformLocation(p, 'driver'),
        eye: this.getUniformLocation(p, 'eye'),
      }
      programs.set(p, loc)
    }
    const id = attrs.get(loc.attrib)
    if (!id || !loc.mirror || !loc.driver || !loc.eye) return draw.apply(this, args)
    const vp = this.getParameter(this.VIEWPORT),
      mirror = this.getUniform(p, loc.mirror)
    if (
      vp[2] !== this.drawingBufferWidth ||
      vp[3] !== this.drawingBufferHeight ||
      mirror.some((x) => Math.abs(x) > 0.001)
    )
      return draw.apply(this, args)
    const pose = this.getUniform(p, loc.driver),
      eye = this.getUniform(p, loc.eye)
    if (Math.hypot(pose[0] - eye[0], pose[1] - eye[2]) > 2.25) return draw.apply(this, args)
    driver = { x: pose[0], z: pose[1], eye: [...eye] }
    bound.add(id)
    for (const [key, query] of wait)
      if (this.getQueryParameter(query, this.QUERY_RESULT_AVAILABLE)) {
        if (this.getQueryParameter(query, this.QUERY_RESULT)) visible.add(key)
        this.deleteQuery(query)
        wait.delete(key)
      }
    if (
      visible.has(id) ||
      wait.has(id) ||
      wait.size >= 8 ||
      attempts > 360 ||
      this.getQuery(this.ANY_SAMPLES_PASSED, this.CURRENT_QUERY)
    )
      return draw.apply(this, args)
    const q = this.createQuery()
    this.beginQuery(this.ANY_SAMPLES_PASSED, q)
    const res = draw.apply(this, args)
    this.endQuery(this.ANY_SAMPLES_PASSED)
    wait.set(id, q)
    attempts++
    return res
  }
  window.facadesAudit = {
    start() {
      active = true
    },
    read() {
      return { driver, visible: [...visible], drawn: [...bound], attempts }
    },
  }
}
try {
  browser = await chromium.launch({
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
  for (const [tier, street] of [
    [1, { ri: 27, s: 124, dir: 1 }],
    [2, { ri: 23, s: 415, dir: -1 }],
  ]) {
    const page = await browser.newPage({ viewport: { width: 720, height: 430 }, deviceScaleFactor: 1 }),
      errors = []
    try {
      page.setDefaultTimeout(105000)
      const act = (x) =>
        page
          .locator('[data-act="' + x + '"]')
          .first()
          .click()
      page.on('pageerror', (e) => errors.push(e.message))
      page.on('console', (msg) => {
        if (msg.type() === 'error') errors.push(msg.text().slice(0, 280))
      })
      await page.addInitScript(observe, known)
      await page.goto(url, { waitUntil: 'domcontentloaded' })
      assert.equal(await page.evaluate(() => typeof window.nightTest), 'undefined')
      await act('config')
      await page.locator('[data-opt=quality]').selectOption(String(tier))
      await page.locator('[data-opt=resolution]').selectOption('8')
      await page.locator('[data-opt=renderPercent]').focus()
      await page.locator('[data-opt=renderPercent]').press('Home')
      assert.equal(await page.locator('[data-opt=quality]').inputValue(), String(tier))
      await page.keyboard.press('Escape')
      const job = structuredClone(fixture)
      job.profile.name = 'Проверка Люмена'
      job.profile.street = street
      job.profile.wanted = 0
      await act('profiles')
      const choose = page.waitForEvent('filechooser')
      await act('profile.import-1')
      await (
        await choose
      ).setFiles({
        name: 'Lumen-facades.json',
        mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify(job)),
      })
      await act('profile.confirm')
      await act('career')
      await page.waitForSelector('.hud')
      await page.keyboard.press('c')
      await page.waitForFunction(() => document.querySelector('#alert')?.textContent === 'Салон')
      await page.evaluate(() => window.facadesAudit.start())
      try {
        await page.waitForFunction(
          (t) => {
            const s = window.facadesAudit.read()
            return (
              s.visible.filter((x) => x.startsWith('Люмен')).length >= 2 &&
              s.visible.some((x) => x.startsWith('lumen-upper-') && x.endsWith('-' + t))
            )
          },
          tier,
          { timeout: 90000, polling: 200 },
        )
      } catch (err) {
        console.log(
          'incomplete visibility sample',
          JSON.stringify(await page.evaluate(() => window.facadesAudit.read())),
        )
        throw err
      }
      const state = await page.evaluate(() => window.facadesAudit.read()),
        pose = lanePose(street)
      assert.ok(Math.hypot(state.driver.x - pose.x, state.driver.z - pose.z) < 4)
      assert.deepEqual(errors, [])
      assert.ok(!state.drawn.some((id) => id.startsWith('lumen-upper-') && +id.slice(-1) > tier))
      console.log(
        JSON.stringify({
          tier,
          street,
          version: await page.locator('meta[name=application-version]').getAttribute('content'),
          sha,
          driver: state.driver,
          visibleShells: state.visible.filter((x) => x.startsWith('Люмен')).length,
          visibleUpperDetails: state.visible.filter((x) => x.startsWith('lumen-upper-')).length,
          visibleIds: state.visible,
          errors,
        }),
      )
    } finally {
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await srv.close()
}
