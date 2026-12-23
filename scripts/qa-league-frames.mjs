// Capture-free production A/B. The same game's three-line save-free start, car, road,
// lane, shifts and distance are used for both legs; retry warms the app/cache.
// Numbers are browser presentation intervals, NOT promises for the whole city.
// Usage: node scripts/qa-league-frames.mjs /path/to/dist [another/dist]
// NS_GRADE=0 NS_WIDTH=1280 NS_HEIGHT=720 NS_REMAINING=495; CHROME_PATH is optional.
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { createReadStream, statSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { chromium } from 'playwright-core'
const grade = +(process.env.NS_GRADE || 0),
  width = +(process.env.NS_WIDTH || 1280),
  height = +(process.env.NS_HEIGHT || 720),
  remainingAtEnd = +(process.env.NS_REMAINING || 495)
assert.ok(
  grade >= 0 && grade <= 3 && width >= 320 && height >= 180 && remainingAtEnd >= 100 && remainingAtEnd <= 680,
)
const folders = process.argv.slice(2)
if (!folders.length) folders.push('dist')
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.wasm': 'application/wasm',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
}
const pct = (a, f) => a.slice().sort((a, b) => a - b)[Math.min(a.length - 1, Math.ceil(f * a.length) - 1)]
const rnd = (n) => +n.toFixed(2)
const sum = (a) => a.reduce((s, v) => s + v, 0)
const actions = (p) => async (a) =>
  p
    .locator('[data-act="' + a + '"]')
    .first()
    .click()
function install({ grade, remainingAtEnd }) {
  localStorage.setItem(
    'nightshift.settings',
    JSON.stringify({
      quality: grade,
      adaptive: false,
      resolution: 0,
      renderPercent: 100,
      weather: 3,
      music: 0,
      world: 0,
      engine: 0,
    }),
  )
  const s = (window.framesProbe = {
    renderer: '',
    size: [],
    xy: null,
    records: [],
    armed: false,
    active: false,
    done: false,
    peak: 0,
    first: null,
    last: null,
    shifts: 0,
    lane: 0,
    longTasks: [],
    raf: null,
    unloadAt: 0,
    roadStart: 675,
  })
  let newBytes = 0,
    uploadCalls = 0,
    uploadMs = 0,
    gearSeen = '',
    gas = false,
    steering = false,
    shift = false
  const gl = WebGL2RenderingContext.prototype,
    loc = gl.getUniformLocation,
    v4 = gl.uniform4f,
    v4a = gl.uniform4fv,
    driver = new WeakSet()
  gl.getUniformLocation = function (pr, name) {
    const q = loc.call(this, pr, name)
    if (q && name === 'driver') driver.add(q)
    if (!s.renderer) {
      const d = this.getExtension('WEBGL_debug_renderer_info')
      s.renderer = d ? this.getParameter(d.UNMASKED_RENDERER_WEBGL) : this.getParameter(this.RENDERER)
    }
    s.size = [this.drawingBufferWidth, this.drawingBufferHeight]
    return q
  }
  gl.uniform4f = function (q, x, y, z, w) {
    if (driver.has(q)) s.xy = [x, y]
    return v4.call(this, q, x, y, z, w)
  }
  gl.uniform4fv = function (q, v, ...args) {
    const j = args[0] || 0
    if (driver.has(q)) s.xy = [v[j], v[j + 1]]
    return v4a.call(this, q, v, ...args)
  }
  for (const [key, index] of [
    ['bufferData', 1],
    ['bufferSubData', 2],
  ]) {
    const orig = gl[key]
    gl[key] = function (...args) {
      if (!s.active) return orig.apply(this, args)
      const t = performance.now(),
        ret = orig.apply(this, args),
        v = args[index]
      uploadMs += performance.now() - t
      uploadCalls++
      const off = args[3] || 0,
        bpe = v?.BYTES_PER_ELEMENT || 1
      newBytes +=
        typeof v === 'number' ? v : args[4] ? args[4] * bpe : Math.max(0, (v?.byteLength || 0) - off * bpe)
      return ret
    }
  }
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) if (s.active) s.longTasks.push(e.duration)
    }).observe({ type: 'longtask', buffered: false })
  } catch {}
  s.reset = () => {
    Object.assign(s, {
      records: [],
      armed: true,
      active: false,
      done: false,
      peak: 0,
      first: null,
      last: null,
      shifts: 0,
      lane: 0,
      longTasks: [],
      raf: null,
      roadStart: 675,
    })
    gearSeen = ''
    newBytes = uploadCalls = uploadMs = 0
    gas = steering = shift = false
  }
  const key = (code, down) =>
    window.dispatchEvent(
      new KeyboardEvent(down ? 'keydown' : 'keyup', {
        code,
        key: code.slice(3).toLowerCase(),
        bubbles: true,
        cancelable: true,
      }),
    )
  function tick(t) {
    if (s.armed) {
      const panel = document.getElementById('shift-panel')
      if (panel) {
        const speed = Number(document.getElementById('speed')?.textContent) || 0,
          m = panel.querySelector('.strip>b')?.textContent?.match(/ДО ФИНИША\s*·\s*(\d+)/)
        const remaining = m ? Number(m[1]) : undefined
        if (!gas) {
          key('KeyW', true)
          gas = true
        }
        const lane = [...panel.querySelectorAll('.strip i')].findIndex((el) =>
          el.classList.contains('active-lane'),
        )
        if (lane >= 0 && lane < 3 && !steering) {
          key('KeyD', true)
          steering = true
        }
        if (lane === 3 && steering) {
          key('KeyD', false)
          steering = false
        }
        const gear = panel.querySelector('.drag-velocity')?.textContent?.match(/ПЕРЕДАЧА\s+(\d+)/)?.[1]
        if (shift) {
          key('KeyX', false)
          shift = false
        } else if (
          speed > 8 &&
          gear &&
          gear !== gearSeen &&
          (panel.classList.contains('shift-ok') || panel.classList.contains('shift-now'))
        ) {
          key('KeyX', true)
          shift = true
          gearSeen = gear
          s.shifts++
        }
        if (!s.active && remaining !== undefined && speed >= 3 && s.xy) {
          s.active = true
          s.raf = t
          s.first = s.xy.slice()
          s.roadStart = remaining
        }
        if (s.active && s.raf !== null) {
          if (t > s.raf) s.records.push({ dt: t - s.raf, uploadMs, newBytes, uploadCalls })
          s.raf = t
          s.peak = Math.max(speed, s.peak)
          newBytes = uploadCalls = uploadMs = 0
          if (remaining !== undefined && remaining <= remainingAtEnd) {
            s.last = s.xy?.slice()
            s.lane = lane + 1
            s.remaining = remaining
            s.endSpeed = speed
            s.done = true
            s.active = s.armed = false
            key('KeyD', false)
            key('KeyX', false)
            key('KeyW', false)
          }
        }
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
for (const folder of folders) {
  const path = resolve(folder)
  const web = createServer((req, res) => {
    let file
    try {
      const url = new URL(req.url, 'http://localhost'),
        part = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'
      if (part.split(/[\\/]/).some((s) => s.startsWith('.'))) throw 0
      file = resolve(path, part)
      if (!file.startsWith(path + sep) || !statSync(file).isFile()) throw 0
    } catch {
      res.writeHead(404)
      res.end()
      return
    }
    res.writeHead(200, {
      'Content-Type': mime[extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': extname(file) === '.html' ? 'no-cache' : 'public,max-age=3600',
    })
    createReadStream(file).pipe(res)
  })
  await new Promise((ok, fail) => web.once('error', fail).listen(0, '127.0.0.1', ok))
  let browser, page
  try {
    browser = await chromium.launch({
      headless: true,
      ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
      args: [
        '--enable-gpu',
        '--mute-audio',
        ...(process.env.NS_SOFTWARE_GL === '1'
          ? [
              '--use-gl=angle',
              '--use-angle=swiftshader',
              '--enable-unsafe-swiftshader',
              '--disable-dev-shm-usage',
            ]
          : []),
      ],
    })
    page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 })
    const p = page,
      go = actions(p),
      errors = []
    p.setDefaultTimeout(60000)
    p.on('pageerror', (e) => errors.push(e.message))
    p.on('response', (r) => {
      if (r.status() >= 400 && !r.url().endsWith('/favicon.ico')) errors.push(r.status() + ' ' + r.url())
    })
    await p.addInitScript(install, { grade, remainingAtEnd })
    await p.goto('http://127.0.0.1:' + web.address().port + '/', { waitUntil: 'domcontentloaded' })
    const version = await p.locator('meta[name=application-version]').getAttribute('content')
    assert.equal(await p.evaluate(() => typeof window.nightTest), 'undefined')
    await go('garage')
    await p.waitForSelector('[data-act="tab.style"]')
    const info = await p.evaluate(() => [framesProbe.renderer, framesProbe.size])
    if (process.env.NS_EXPECT_GPU) assert.match(info[0], new RegExp(process.env.NS_EXPECT_GPU, 'i'))
    await go('home')
    await go('career')
    const setup = p.locator('[data-act="setup.confirm"]')
    if (await setup.count()) await setup.click()
    await p.waitForSelector('.hud')
    await go('map')
    const pier = p.locator('button.spot[title="Неоновый пирс"]'),
      act = await pier.getAttribute('data-act')
    await pier.evaluate((el) => el.click())
    for (const leg of ['cold', 'warm']) {
      if (leg === 'warm') {
        await p.keyboard.press('Escape')
        await p.waitForSelector('[data-act="retry"]')
      }
      await p.evaluate(() => framesProbe.reset())
      const start = Date.now()
      await go(leg === 'cold' ? 'run.' + act.split('.')[1] : 'retry')
      await p.waitForSelector('#shift-panel')
      console.log('grid', version, leg, 'ms', Date.now() - start)
      await p.waitForFunction(() => framesProbe.done, null, {
        timeout: +(process.env.NS_TIMEOUT || 120000),
        polling: 250,
      })
      const s = await p.evaluate(() => ({ ...framesProbe, reset: undefined }))
      const dt = s.records.map((v) => v.dt),
        up = s.records.map((v) => v.uploadMs)
      assert.ok(
        dt.length >= 30 && s.first && s.last && s.peak > 35 && s.lane === 4,
        JSON.stringify({ n: dt.length, s: s.peak, l: s.lane }),
      )
      const result = {
        version,
        preset: ['Low', 'Medium', 'High', 'Ultra'][grade],
        leg,
        weather: 'downpour (3)',
        renderer: s.renderer,
        pixels: s.size,
        frames: dt.length,
        FPS: rnd((1000 * dt.length) / sum(dt)),
        medianMs: rnd(pct(dt, 0.5)),
        p95Ms: rnd(pct(dt, 0.95)),
        p99Ms: rnd(pct(dt, 0.99)),
        worstMs: rnd(Math.max(...dt)),
        over50: dt.filter((n) => n > 50.1).length,
        over100: dt.filter((n) => n > 100.1).length,
        mainLongTasks: s.longTasks.length,
        maxUploadCpuMs: rnd(Math.max(...up)),
        submittedBufferCalls: sum(s.records.map((v) => v.uploadCalls)),
        submittedBufferMiB: rnd(sum(s.records.map((v) => v.newBytes)) / 1048576),
        metres: s.roadStart - s.remaining,
        startXY: s.first.map(rnd),
        endXY: s.last.map(rnd),
        peakKph: s.peak,
        shifts: s.shifts,
        lane: s.lane,
      }
      assert.ok(result.metres >= 80)
      assert.deepEqual(errors, [])
      console.log('FRAME_RESULT', JSON.stringify(result))
    }
  } catch (e) {
    console.error(
      await page
        ?.evaluate(() => ({
          ui: document.querySelector('#ui')?.innerText?.slice(0, 300),
          s: window.framesProbe && [
            framesProbe.size,
            framesProbe.active,
            framesProbe.peak,
            framesProbe.xy,
            framesProbe.shifts,
            framesProbe.records.length,
          ],
        }))
        .catch(() => null),
    )
    throw e
  } finally {
    await browser?.close()
    await new Promise((ok) => web.close(ok))
  }
}
