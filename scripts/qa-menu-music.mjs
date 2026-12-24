// Real game entry, real streamed Ogg/Opus tracks and post-fader Web Audio meters.
// No synthetic media, autoplay overrides or fabricated profile required.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer, preview } from 'vite'
const dist = process.argv.includes('--dist')
const server = dist
  ? await preview({
      build: { outDir: process.env.QA_DIST_DIR || 'dist' },
      preview: { host: '127.0.0.1', port: 0 },
      logLevel: 'error',
    })
  : await createServer({ server: { host: '127.0.0.1', port: 0, watch: null, hmr: false }, logLevel: 'error' })
let browser, p
try {
  if (!dist) await server.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: process.env.QA_SOFTWARE_GL
      ? [
          '--enable-unsafe-swiftshader',
          '--use-gl=angle',
          '--use-angle=swiftshader',
          '--disable-dev-shm-usage',
        ]
      : [],
  })
  p = await browser.newPage({ viewport: { width: 1024, height: 640 } })
  p.setDefaultTimeout(process.env.QA_SOFTWARE_GL ? 360_000 : 90_000)
  const requests = [],
    errors = []
  p.on('request', (r) => {
    if (r.resourceType() === 'media') requests.push(r.url())
  })
  p.on('pageerror', (e) => {
    errors.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text())
  })
  await p.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality: 0, resolution: 8, renderPercent: 50, music: 0.5 }),
    )
    const decks = []
    window.mediaMeters = () =>
      decks.map(({ media, gain, analyser, loads }) => {
        const data = new Float32Array(analyser.fftSize)
        analyser.getFloatTimeDomainData(data)
        return {
          src: media.currentSrc || media.src,
          paused: media.paused,
          context: gain.context.state,
          loop: media.loop,
          time: media.currentTime,
          loads: loads.count,
          duration: media.duration,
          gain: gain.gain.value,
          rms: Math.sqrt(data.reduce((sum, x) => sum + x * x, 0) / data.length),
        }
      })
    const connect = MediaElementAudioSourceNode.prototype.connect
    MediaElementAudioSourceNode.prototype.connect = function (to, ...args) {
      const result = connect.call(this, to, ...args)
      if (to instanceof GainNode) {
        const analyser = this.context.createAnalyser()
        analyser.fftSize = 1024
        to.connect(analyser)
        const loads = { count: 0 }
        this.mediaElement.addEventListener('loadstart', () => {
          ++loads.count
        })
        decks.push({ media: this.mediaElement, gain: to, analyser, loads })
      }
      return result
    }
  })
  const click = (act) =>
    p
      .locator('[data-act="' + act + '"]')
      .first()
      .click()
  const started = async (fragment) => {
    await p.waitForFunction(
      (f) =>
        window
          .mediaMeters()
          .some((m) => m.src.includes(f) && !m.paused && m.time > 0 && m.rms > 0.0002 && m.gain > 0.02),
      fragment,
    )
    return p.evaluate((f) => window.mediaMeters().find((m) => m.src.includes(f)), fragment)
  }
  await p.goto(server.resolvedUrls.local[0], { waitUntil: 'domcontentloaded' })
  await p.locator('[data-act=history]').waitFor()
  assert.equal(await p.evaluate(() => window.mediaMeters().length), 0)
  assert.deepEqual(requests, [])
  console.log('No media or audio graph before first gesture')
  await click('history')
  const menu = await started('nocturnal-air')
  console.log('Menu playing:', menu)
  assert.ok(menu.loop && menu.duration > 223 && menu.duration < 227)
  await click('home')
  await click('sound')
  await p.waitForFunction(() => window.mediaMeters().every((m) => m.paused))
  await click('sound')
  await started('nocturnal-air')
  await click('config')
  const volume = p.locator('[data-opt=music]')
  console.log('Testing volume controls')
  await volume.press('Home')
  await p.waitForFunction(() => window.mediaMeters().every((m) => m.paused))
  await volume.press('End')
  await started('nocturnal-air')
  await click('home')
  await click('garage')
  const garage = await started('tuner-culture')
  console.log('Garage playing:', garage)
  assert.ok(garage.loop && garage.duration > 188 && garage.duration < 191)
  const tabs = []
  for (const id of ['style', 'parts', 'shop']) {
    await click('tab.' + id)
    const m = await started('tuner-culture')
    assert.equal(m.loads, garage.loads)
    tabs.push([id, m.time])
  }
  assert.equal(await p.evaluate(() => window.mediaMeters().length), 1)
  console.log('Tabs, same stream:', tabs)
  await click('home')
  await started('nocturnal-air')
  console.log('Checking silence on handoff to driving')
  await click('free')
  await p.locator('#nitro').waitFor()
  await p.waitForFunction(() => {
    const tracks = window.mediaMeters()
    return (
      tracks.some(
        (m) =>
          m.src &&
          !m.src.includes('nocturnal-air') &&
          !m.src.includes('tuner-culture') &&
          !m.paused &&
          m.rms > 0.00002,
      ) &&
      tracks.some(
        (m) => m.src.includes('nocturnal-air') && m.paused && (!m.gain || m.context === 'suspended'),
      )
    )
  })
  // A suspended context outputs silence even if AudioParam.value retains the
  // last rendered quantum. Don't confuse a frozen analyser with live audio.
  const driving = await p.evaluate(() =>
    window
      .mediaMeters()
      .filter((m) => m.src)
      .map(({ src, paused, gain, context }) => ({ file: src.split('/').at(-1), paused, gain, context })),
  )
  assert.deepEqual(errors, [])
  console.log(JSON.stringify({ menu, garage, tabs, driving, errors }, null, 2))
} catch (error) {
  console.error(
    'Media state:',
    await p
      ?.evaluate(() => ({ tracks: window.mediaMeters?.(), text: document.body.innerText.slice(0, 320) }))
      .catch(() => null),
  )
  throw error
} finally {
  await browser?.close()
  await server.close()
}
