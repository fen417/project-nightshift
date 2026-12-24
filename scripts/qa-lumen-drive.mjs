// Production-only black-box drive. No ?qa, module imports in the browser, screenshots or video.
// NS_QA_ROOT may point at the final integrated source/dist; run with node --import tsx.
import assert from 'node:assert/strict'
import { readFile, readdir } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { createHash } from 'node:crypto'
import { gunzipSync } from 'node:zlib'
import { chromium } from 'playwright-core'
import { preview } from 'vite'
const root = resolve(process.env.NS_QA_ROOT || '.'),
  dist = resolve(process.env.NS_QA_DIST || join(root, 'dist'))
const moduleOf = (name) => import(pathToFileURL(join(root, name)).href)
const { roads, roadNames } = await moduleOf('shared/roads.ts')
const { directions, lanePose } = await moduleOf('shared/roadGraph.ts')
const { registerLumen } = await moduleOf('src/rendering/scenery/lumenQuarter.ts')
const { unpackTile } = await moduleOf('src/rendering/detailPack.ts')
const version = JSON.parse(await readFile(join(root, 'package.json'), 'utf8')).version
const expected = 'Люмен · Биржевая площадь',
  target = { ri: 24, s: 346 },
  square = roads[target.ri].at(target.s)
assert.match(version, /^0\.26\./)
assert.ok(Math.hypot(square.x + 1090, square.z + 1278) < 1)
const html = await readFile(join(dist, 'index.html'), 'utf8')
const entry = html.match(/<script[^>]+src="([^"]+\.js)"/)?.[1]
assert.ok(entry)
const sha = createHash('sha256')
  .update(await readFile(join(dist, entry)))
  .digest('hex')
const fingerprint = (a) => {
  const i = a.length >> 1
  return [a.length, a[0], a[1], a[2], a[15], a[16], a[17], a[i], a[i + 1], a.at(-3), a.at(-1)].join('/')
}
const selected = new Map()
function addSig(arr, kind, name) {
  if (!arr?.length) return
  const sig = fingerprint(arr)
  const old = selected.get(sig)
  assert.ok(!old || old.kind === kind, 'ambiguous cross-category geometry fingerprint')
  selected.set(sig, { kind, name })
}
registerLumen({
  detail() {},
  far(batch, id) {
    addSig(Float32Array.from(batch.pos), id.includes('витрины') ? 'store' : 'shell', id)
  },
})
const dir = join(dist, 'districts', version)
for (const f of await readdir(dir))
  if (f.endsWith('.nsg')) {
    const raw = gunzipSync(await readFile(join(dir, f))),
      tile = unpackTile(Uint8Array.from(raw).buffer)
    for (const [id, pair] of tile) {
      if (!id.startsWith('lumen-')) continue
      let kind = id.startsWith('lumen-retail-') ? 'fittings' : id.startsWith('lumen-upper-') ? 'upper' : null
      if (kind) for (const c of pair) if (c) addSig(c.pos, kind, id)
    }
  }
for (const kind of ['store', 'shell', 'fittings', 'upper'])
  assert.ok(
    [...selected.values()].some((x) => x.kind === kind),
    'missing oracle ' + kind,
  )
const fixture = JSON.parse(await readFile(join(root, 'tests/fixtures/career-020-pilot.json'), 'utf8'))
const server = await preview({
  root,
  configFile: false,
  build: { outDir: dist },
  preview: { host: '127.0.0.1', port: Number(process.env.NS_QA_PORT || 0), strictPort: true },
  logLevel: 'error',
})
const url = server.resolvedUrls.local[0]
const cli = await chromium.launch({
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
function observeGL(known) {
  // Passive observation only: forward every call unaltered. Track submitted position buffers via
  // the active vertex array, not geometry merely fetched, uploaded or sitting in the scene graph.
  const labels = new Map(known),
    names = new WeakMap(),
    driver = new WeakSet(),
    attribs = new WeakMap()
  const defaultVA = {},
    boundSamples = new Set(),
    submissions = new Map()
  let vao = defaultVA,
    array = null,
    pose
  let mapGPS = 0,
    frame = 0
  const gl = WebGL2RenderingContext.prototype
  const wrap = (obj, k, pre) => {
    const orig = obj[k]
    if (!orig) return
    obj[k] = function (...args) {
      const out = orig.apply(this, args)
      pre.call(this, args, out)
      return out
    }
  }
  wrap(gl, 'bindBuffer', function ([target, b]) {
    if (target === this.ARRAY_BUFFER) array = b
  })
  wrap(gl, 'bufferData', function ([target, a]) {
    if (target !== this.ARRAY_BUFFER || !array || !(a instanceof Float32Array) || a.length <= 18) return
    const i = a.length >> 1
    const v = labels.get(
      [a.length, a[0], a[1], a[2], a[15], a[16], a[17], a[i], a[i + 1], a.at(-3), a.at(-1)].join('/'),
    )
    if (v) {
      names.set(array, v)
      boundSamples.add(v.name)
    } else names.delete(array)
  })
  wrap(gl, 'bindVertexArray', ([v]) => {
    vao = v || defaultVA
  })
  wrap(gl, 'vertexAttribPointer', ([index, size]) => {
    let attrs = attribs.get(vao)
    if (!attrs) attribs.set(vao, (attrs = new Map()))
    if (size === 3 && array && names.has(array)) attrs.set(index, names.get(array))
    else attrs.delete(index)
  })
  for (const k of [
    'drawElements',
    'drawArrays',
    'drawElementsInstanced',
    'drawArraysInstanced',
    'drawRangeElements',
  ]) {
    wrap(gl, k, () => {
      for (const v of attribs.get(vao)?.values() || []) submissions.set(v.name, v.kind)
    })
  }
  wrap(gl, 'getUniformLocation', ([_p, n], u) => {
    if (u && n === 'driver') driver.add(u)
  })
  wrap(gl, 'uniform4f', ([u, x, z, s, c]) => {
    if (driver.has(u) && Math.abs(s * s + c * c - 1) < 0.002) {
      if (!pose || pose.x !== x || pose.z !== z) frame++
      pose = { x, z, yaw: Math.atan2(s, c) }
    }
  })
  const ctx = CanvasRenderingContext2D.prototype
  wrap(ctx, 'stroke', function () {
    if (
      this.canvas.id === 'street-map' &&
      document.querySelector('.atlas-detail h2')?.textContent === 'Люмен · Биржевая площадь' &&
      this.strokeStyle.toLowerCase() === '#45ffe1' &&
      this.getLineDash().length === 2
    )
      mapGPS++
  })
  let arrived = false
  new MutationObserver(() => {
    if (document.querySelector('#alert')?.textContent.includes('Вы на месте · Люмен · Биржевая площадь'))
      arrived = true
  }).observe(document, { childList: true, subtree: true, characterData: true })
  window.lumenProbe = {
    state: () => ({
      pose,
      frame,
      mapGPS,
      arrived,
      draws: [...submissions],
      uploads: boundSamples.size,
      nav: document.querySelector('#nav')?.textContent || '',
      way: document.querySelector('#nav .way')?.textContent || '',
      street: document.querySelector('#position .district')?.textContent || '',
      v: Number(document.querySelector('#speed')?.textContent || 0),
    }),
  }
}
async function journey(tier) {
  const page = await cli.newPage({ viewport: { width: 720, height: 430 }, deviceScaleFactor: 1 })
  page.setDefaultTimeout(95000)
  const origin = new URL(url).origin
  const errors = [],
    assets = new Set(),
    tileResponses = []
  await page.route('**/*', (route) => {
    const u = new URL(route.request().url())
    return u.origin === origin || u.protocol === 'data:' || u.protocol === 'blob:'
      ? route.continue()
      : route.abort()
  })
  page.on('response', (res) => {
    const u = new URL(res.url())
    if (u.origin !== origin) return
    if (res.status() >= 400) errors.push('HTTP ' + res.status() + ' ' + u.pathname)
    if (u.pathname.endsWith('.js')) assets.add(u.pathname)
    if (u.pathname.endsWith('.nsg')) tileResponses.push(u.pathname)
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 300))
  })
  await page.addInitScript(observeGL, [...selected])
  const act = (a) =>
    page
      .locator('[data-act="' + a + '"]')
      .first()
      .click()
  const state = () => page.evaluate(() => window.lumenProbe.state())
  const wait = async (f, ms = 45000) => page.waitForFunction(f, undefined, { timeout: ms, polling: 100 })
  const note = (s) => console.error('[lumen QA ' + tier + '] ' + s)
  try {
    note('opening official entry')
    await page.goto(url, { waitUntil: 'domcontentloaded' })
    assert.equal(await page.locator('meta[name="application-version"]').getAttribute('content'), version)
    assert.ok(assets.has(new URL(entry, url).pathname), 'HTML entry not requested')
    assert.equal(await page.evaluate(() => typeof window.nightTest), 'undefined')
    await act('config')
    await page.locator('[data-opt=quality]').selectOption(String(tier))
    // Fixed 50%-of-window display size lets the cloud's CPU renderer run without changing the scene preset.
    await page.locator('[data-opt=resolution]').selectOption('8')
    const percent = page.locator('[data-opt=renderPercent]')
    await percent.focus()
    await percent.press('Home')
    assert.equal(await percent.inputValue(), '50')
    assert.equal(await page.locator('[data-opt=quality]').inputValue(), String(tier))
    await page.keyboard.press('Escape')
    // Use a **public import format through the shipped import dialog**. Never edit browser storage,
    // access a dev game instance, force a car position, or move it from JS.
    const start = tier === 0 ? { ri: 21, s: roads[21].knots[3] + 38, dir: -1 } : { ri: 24, s: 254, dir: 1 }
    const fixtureCopy = structuredClone(fixture)
    fixtureCopy.profile.name = 'Lumen QA'
    fixtureCopy.profile.street = start
    fixtureCopy.profile.wanted = 0
    note('importing sandbox career via menu')
    await act('profiles')
    const chooser = page.waitForEvent('filechooser')
    await act('profile.import-1')
    await (
      await chooser
    ).setFiles({
      name: 'Lumen-QA.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(fixtureCopy)),
    })
    assert.equal(await page.locator('#driver').inputValue(), 'Lumen QA')
    await act('profile.confirm')
    await act('career')
    await page.waitForSelector('.hud')
    await wait(() => !!window.lumenProbe.state().pose)
    const first = await state(),
      startPoint = lanePose(start)
    assert.ok(
      Math.hypot(first.pose.x - startPoint.x, first.pose.z - startPoint.z) < 3,
      'imported street spawn ' + JSON.stringify(first.pose),
    )
    note('spawn verified; selecting landmark from map')
    await page.keyboard.press('m')
    await page.waitForSelector('#street-map')
    await page.getByRole('button', { name: 'Ориентиры', exact: true }).click()
    const pin = page.locator('button.spot[aria-label="Люмен · Биржевая площадь"]')
    await pin.waitFor()
    assert.equal(await pin.getAttribute('aria-pressed'), 'true')
    await page
      .getByRole('button', { name: expected + ' Люмен', exact: true })
      .or(page.locator('.street-scroll button').filter({ hasText: expected }))
      .first()
      .click()
    assert.equal(await page.locator('.atlas-detail h2').textContent(), expected)
    const listDist = await page.locator('#walk-distance').textContent()
    assert.ok(/\d/.test(listDist || ''), 'no actual travel distance')
    await wait(() => window.lumenProbe.state().mapGPS > 0)
    await act('route')
    await wait(() => window.lumenProbe.state().way === 'Люмен · Биржевая площадь')
    note('GPS active; driving ' + listDist)
    const initial = await state()
    const plan = directions(start, target),
      route = plan.path
    const keyset = new Set(),
      setKeys = async (next) => {
        for (const k of [...keyset])
          if (!next.includes(k)) {
            await page.keyboard.up(k)
            keyset.delete(k)
          }
        for (const k of next)
          if (!keyset.has(k)) {
            await page.keyboard.down(k)
            keyset.add(k)
          }
      }
    const streets = new Set(),
      hints = new Set(),
      actual = [],
      t0 = Date.now()
    let vMax = 0,
      worst = 0,
      travelled = 0
    let last = initial.pose,
      bestS = 0,
      lastAdvance = Date.now(),
      reached = false,
      reportProgress = t0
    const maxMs = Number(process.env.NS_QA_DRIVE_TIMEOUT || 210000)
    while (Date.now() - t0 < maxMs) {
      const q = await state(),
        p = q.pose,
        loc = route.nearest(p),
        dist = Math.hypot(p.x - square.x, p.z - square.z)
      if (Date.now() - reportProgress > 20000) {
        note(
          'travel ' +
            Math.round(loc.s) +
            '/' +
            Math.round(route.length) +
            ' m; ' +
            q.street +
            '; ' +
            q.v +
            ' km/h',
        )
        reportProgress = Date.now()
      }
      if (q.street) streets.add(q.street)
      if (q.nav && q.way === expected) hints.add(q.nav.match(/↰|↱|↑|РАЗВОРОТ/)?.[0] || 'arrival')
      vMax = Math.max(vMax, q.v)
      worst = Math.max(worst, loc.d)
      travelled += Math.hypot(p.x - last.x, p.z - last.z)
      last = p
      if (loc.s > bestS + 1.5) {
        bestS = loc.s
        lastAdvance = Date.now()
      }
      if (actual.length === 0 || Math.hypot(actual.at(-1).x - p.x, actual.at(-1).z - p.z) > 28) actual.push(p)
      if (q.arrived && (dist < 20 || loc.s > route.length - 20)) {
        reached = true
        break
      }
      if (Date.now() - lastAdvance > 33000)
        throw Error(
          'no drive progress: ' +
            JSON.stringify({ tier, loc, street: q.street, p, nav: q.nav, v: q.v, seen: [...streets] }),
        )
      const ahead = route.at(Math.min(route.length, loc.s + Math.max(6, Math.min(14, q.v * 0.19 + 4)))),
        d = Math.atan2(
          Math.sin(Math.atan2(ahead.x - p.x, ahead.z - p.z) - p.yaw),
          Math.cos(Math.atan2(ahead.x - p.x, ahead.z - p.z) - p.yaw),
        ),
        bend = route.at(Math.min(route.length, loc.s + 20)).yaw - p.yaw,
        targetV = dist < 22 ? 24 : Math.abs(Math.atan2(Math.sin(bend), Math.cos(bend))) > 0.38 ? 29 : 47
      const next = []
      if (q.v < targetV - 2) next.push('w')
      else if (q.v > targetV + 5) next.push('s')
      if (Math.abs(d) > 0.065) next.push(d > 0 ? 'd' : 'a')
      await setKeys(next)
      await page.waitForTimeout(65)
    }
    await setKeys([])
    assert.ok(
      reached,
      'No proper arrival: ' +
        JSON.stringify({ tier, bestS, initial, travelled, streets: [...streets], p: last }),
    )
    await page.keyboard.down('s')
    try {
      await wait(() => window.lumenProbe.state().v < 4, 25000)
    } finally {
      await page.keyboard.up('s')
    }
    note('arrived via keyboard; checking render submissions')
    const at = await state()
    assert.ok(vMax >= 20 && travelled > 60 && worst < 16, JSON.stringify({ tier, vMax, travelled, worst }))
    assert.ok(!at.way, 'GPS should clear at the landmark')
    assert.ok(streets.has(roadNames[24]))
    if (tier === 0)
      for (const id of [21, 31, 28, 24])
        assert.ok(streets.has(roadNames[id]), 'old-to-new route did not physically visit ' + roadNames[id])
    assert.ok(!tier || hints.has('↑'))
    await wait(() => {
      const k = new Set(window.lumenProbe.state().draws.map(([, kind]) => kind))
      return k.has('store') && k.has('shell')
    })
    if (tier === 3)
      await wait(() => {
        const k = new Set(
          window.lumenProbe
            .state()
            .draws.filter(([id]) => id.endsWith('-3'))
            .map(([, kind]) => kind),
        )
        return k.has('upper') && k.has('fittings')
      }, 60000)
    const draws = (await state()).draws,
      counts = Object.fromEntries(
        ['shell', 'store', 'upper', 'fittings'].map((k) => [
          k,
          draws.filter(([, kind]) => kind === k).length,
        ]),
      )
    const tier3 = Object.fromEntries(
      ['upper', 'fittings'].map((k) => [k, draws.filter(([id, t]) => t === k && id.endsWith('-3')).length]),
    )
    if (tier === 0) {
      assert.equal(counts.upper + counts.fittings, 0)
      assert.equal(tileResponses.length, 0)
    } else assert.ok(tileResponses.length > 0)
    // Save through normal menu entry and reload the tab. No second artificial spawn.
    await page.keyboard.press('Escape')
    await page.locator('[data-act=resume]').waitFor()
    await act('home')
    const saved = await page.evaluate(
      () => JSON.parse(localStorage.getItem('nightshift.career-v1.2'))?.street,
    )
    assert.equal(saved?.ri, 24)
    assert.ok(Math.abs(saved.s - target.s) < 32, JSON.stringify(saved))
    note('saved on new street; reloading')
    await page.reload({ waitUntil: 'domcontentloaded' })
    await act('career')
    await page.waitForSelector('.hud')
    await wait(
      () => window.lumenProbe.state().street === 'Биржевой бульвар' && !!window.lumenProbe.state().pose,
    )
    const restored = await state(),
      expectedReload = lanePose(saved)
    assert.ok(Math.hypot(restored.pose.x - expectedReload.x, restored.pose.z - expectedReload.z) < 3)
    assert.deepEqual(errors, [])
    console.log(
      JSON.stringify({
        version,
        entry,
        sha,
        tier,
        stagedStart: start,
        route: listDist,
        roadLabels: [...streets],
        hints: [...hints],
        continuousMetres: Math.round(travelled),
        maxKmh: vMax,
        maxRouteOffset: +worst.toFixed(1),
        arrivalToast: reached,
        checkpoint: saved,
        restored: true,
        realGPUdrawnGroups: counts,
        tier3Draws: tier3,
        uniqueTileRequests: new Set(tileResponses).size,
        runtimeErrors: errors.length,
      }),
    )
  } catch (e) {
    const q = await state().catch(() => null)
    console.error(
      'QA failure',
      JSON.stringify({
        tier,
        errors,
        pose: q?.pose,
        street: q?.street,
        nav: q?.nav,
        arrived: q?.arrived,
        draws: q?.draws?.length,
        uploads: q?.uploads,
        mapGPS: q?.mapGPS,
        alerts: await page
          .locator('#alert')
          .textContent({ timeout: 1500 })
          .catch(() => null),
      }),
    )
    throw e
  } finally {
    await page.close()
  }
}
try {
  for (const n of (process.env.NS_QA_TIERS || '0,3').split(',').map(Number)) await journey(n)
} finally {
  await cli.close()
  await server.close()
}
