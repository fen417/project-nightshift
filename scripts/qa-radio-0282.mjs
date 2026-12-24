// Isolated radio QA: loads only newly recorded speech, never the game music.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
const web = await createServer({
  server: { host: '127.0.0.1', port: 5292, strictPort: true, watch: null, hmr: false },
})
let browser
try {
  await web.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: ['--mute-audio', '--autoplay-policy=no-user-gesture-required'],
  })
  const page = await browser.newPage()
  const unexpected = []
  await page.route('**/*', async (route) => {
    const url = new URL(route.request().url())
    if (
      url.origin !== 'http://127.0.0.1:5292' ||
      (/\/assets\/music\/|\.(?:mp3|ogg|opus)(?:$|\?)/i.test(url.pathname + url.search) &&
        !url.pathname.endsWith('/pursuit-radio.mp3'))
    ) {
      unexpected.push(url.href)
      await route.abort()
    } else if (url.pathname === '/radio-qa') {
      await route.fulfill({ contentType: 'text/html', body: '<html><body>Radio QA</body></html>' })
    } else await route.continue()
  })
  await page.goto('http://127.0.0.1:5292/radio-qa')
  const result = await page.evaluate(async () => {
    const { PoliceAudio } = await import('/src/audio/police.ts')
    const { Mixer } = await import('/src/audio/mixer.ts')
    const { settings } = await import('/src/settings.ts')
    const { default: clips } = await import('/assets/sounds/pursuit-radio.json')
    settings.police = 1
    const mixer = new Mixer()
    const radio = new PoliceAudio(mixer)
    const s = {
      now: 100,
      elapsed: 0,
      active: true,
      observed: true,
      signals: ['speed'],
      level: 1,
      street: 0,
      arrest: 0,
      warning: false,
      unitCount: 1,
      nearestDistance: 12,
      units: [],
      lastBreak: -100,
      lastCrash: -100,
      lastFlat: -100,
      player: { speed: 35, build: { id: 0, paint: '#ffffff' } },
    }
    radio.update(s, false)
    await radio.loading
    if (!radio.audio) throw new Error('Invalid radio decoding')
    const buffer = radio.audio
    const pcm = buffer.getChannelData(0)
    let silent = 0,
      smallestRms = 1
    for (const [from, length] of Object.values(clips)) {
      const a = Math.floor(from * buffer.sampleRate),
        b = Math.ceil((from + length) * buffer.sampleRate)
      if (b > pcm.length) throw new Error('Clip extends past audio buffer')
      let power = 0
      for (let i = a; i < b; i++) power += pcm[i] ** 2
      const rms = Math.sqrt(power / (b - a))
      if (rms < 0.015) silent++
      smallestRms = Math.min(smallestRms, rms)
    }
    radio.update(s, false)
    const first = { caption: s.transmission, sources: radio.sources.size, duck: mixer.duck }
    radio.reset()
    if (radio.sources.size) throw new Error('Reset left speech sources')
    s.signals = ['search']
    radio.update(s, false)
    const search = { caption: s.transmission, sources: radio.sources.size }
    radio.reset()
    await mixer.ctx.close()
    return {
      duration: buffer.duration,
      rate: buffer.sampleRate,
      channels: buffer.numberOfChannels,
      clips: Object.keys(clips).length,
      silent,
      smallestRms,
      first,
      search,
    }
  })
  assert.deepEqual(unexpected, [])
  assert.equal(result.clips, 291)
  assert.equal(result.silent, 0)
  assert.equal(result.rate, 16000)
  assert.equal(result.channels, 1)
  assert.ok(result.duration > 665 && result.duration < 667)
  assert.equal(result.first.sources, 3)
  assert.ok(result.first.caption && result.first.duck)
  assert.equal(result.search.sources, 1)
  console.log(JSON.stringify(result))
} finally {
  await browser?.close()
  await web.close()
}
