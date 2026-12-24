// Private integration test of the real app entry point; Yandex is mocked.
// All external and audio/media requests are blocked. No ads/network services,
// publication, audio graph playback or protected music are exercised.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
const create = (mode) =>
  createServer({
    mode,
    cacheDir: '/tmp/ns29-sdk-qa-' + mode,
    logLevel: 'error',
    server: { host: '127.0.0.1', port: 0, strictPort: true, watch: null, hmr: false },
  })
const sdkSource = `
window.sdkTest={
  events:[], listeners:{},
  emit(name){for(const fn of this.listeners[name] || [])fn()},
};
const m=window.sdkTest;
window.YaGames={init:async()=>{
  m.events.push('init');
  return {
    environment:{i18n:{get lang(){m.events.push('locale');return 'en'}}},
    features:{LoadingAPI:{ready(){m.events.push('ready')}},GameplayAPI:{
      start(){m.events.push('start')},stop(){m.events.push('stop')}
    }},
    on(name,fn){(m.listeners[name] ||= []).push(fn); if(name==='game_api_pause')fn()},
    off(name,fn){m.listeners[name]=(m.listeners[name] || []).filter(x=>x!==fn)},
    adv:{showFullscreenAdv(){m.events.push('UNEXPECTED_AD');throw Error('Ads must be off')}}
  }
}};
`
const servers = []
let browser
try {
  const yandex = await create('yandex')
  servers.push(yandex)
  await yandex.listen()
  const pages = await create('development')
  servers.push(pages)
  await pages.listen()
  browser = await chromium.launch({
    headless: true,
    executablePath: process.env.CHROME_PATH || '/tmp/chromium',
    args: [
      '--no-sandbox',
      '--mute-audio',
      '--disable-dev-shm-usage',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
    ],
  })
  const make = async (sdkMode) => {
    const page = await browser.newPage({ viewport: { width: 920, height: 580 }, deviceScaleFactor: 1 })
    page.setDefaultTimeout(180000)
    const errors = [],
      calls = []
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url())
      if (u.pathname === '/sdk.js') {
        calls.push(u.pathname)
        if (sdkMode === 'ok')
          return r.fulfill({ status: 200, contentType: 'application/javascript', body: sdkSource })
        return r.abort()
      }
      if (
        (['http:', 'https:', 'ws:', 'wss:'].includes(u.protocol) && u.hostname !== '127.0.0.1') ||
        /\.(mp3|ogg|opus|wav|flac|aac|m4a)$/i.test(u.pathname)
      )
        return r.abort()
      return r.continue()
    })
    await page.addInitScript(() => {
      localStorage.setItem(
        'nightshift.settings',
        JSON.stringify({
          quality: 0,
          resolution: 8,
          renderPercent: 50,
          adaptive: false,
          music: 0,
          engine: 0,
          world: 0,
          police: 0,
          ui: 0,
        }),
      )
      HTMLMediaElement.prototype.play = async () => {}
      AudioContext.prototype.resume = async () => {}
    })
    return { page, errors, calls }
  }
  if (process.env.NS_YANDEX_QA_MENU_ONLY !== '1') {
    const { page, errors, calls } = await make('ok')
    console.log('Mocked Yandex launch')
    await page.goto(yandex.resolvedUrls.local[0] + '?qa')
    await page.waitForFunction(() => window.sdkTest?.events.includes('ready'), {}, { timeout: 45000 })
    console.log('Ready emitted')
    const state = () =>
      page.evaluate(() => ({
        log: window.sdkTest.events.slice(),
        status: document.documentElement.dataset.yandexSdk,
        detected: document.documentElement.dataset.yandexLanguage,
        lang: document.documentElement.lang,
        inert: document.querySelector('#ui').inert,
        state: window.nightTest?.state,
        t: window.nightTest?.session?.time ?? 0,
        muted: window.nightTest?.muted,
        hasAudio: !!window.nightTest?.audio,
      }))
    let info = await state()
    assert.deepEqual(info.log, ['init', 'locale', 'ready'])
    assert.equal(info.inert, true)
    assert.equal(info.lang, 'ru')
    assert.equal(info.detected, 'en')
    assert.equal(info.status, 'ready')
    await page.evaluate(() => window.sdkTest.emit('game_api_resume'))
    await page.click('[data-act="sound"]')
    await page.click('[data-act="free"]')
    console.log('Free drive requested')
    await page.waitForFunction(
      () => window.nightTest?.state === 'driving' && window.nightTest.view.scene.getActiveIndices() > 0,
      {},
      { timeout: 240000 },
    )
    console.log('3D ready')
    await page.waitForFunction(() => window.nightTest.session.time > 0.12)
    info = await state()
    assert.equal(info.muted, true)
    assert.equal(info.hasAudio, false)
    assert.equal(info.log.at(-1), 'start')
    await page.evaluate(() => window.sdkTest.emit('game_api_pause'))
    const frozen = await state()
    console.log('SDK pause', JSON.stringify(frozen))
    assert.equal(frozen.state, 'driving')
    assert.equal(frozen.inert, true)
    assert.equal(frozen.log.at(-1), 'stop')
    await page.waitForTimeout(300)
    assert.equal((await state()).t, frozen.t)
    await page.evaluate(() => {
      window.dispatchEvent(new Event('blur'))
      window.sdkTest.emit('game_api_resume')
    })
    info = await state()
    assert.equal(info.inert, true)
    assert.equal(info.t, frozen.t)
    assert.equal(info.log.at(-1), 'stop')
    await page.evaluate(() => window.dispatchEvent(new Event('focus')))
    await page.waitForFunction((t) => window.nightTest.session.time > t, frozen.t)
    console.log('Focus release resumes')
    info = await state()
    assert.equal(info.inert, false)
    assert.equal(info.log.at(-1), 'start')
    await page.keyboard.press('Escape')
    await page.waitForFunction(() => window.nightTest?.state === 'pause')
    const userPause = await state()
    assert.equal(userPause.log.at(-1), 'stop')
    await page.evaluate(() => {
      window.sdkTest.emit('game_api_pause')
      window.sdkTest.emit('game_api_resume')
    })
    info = await state()
    assert.equal(info.state, 'pause')
    assert.deepEqual(info.log, userPause.log)
    await page.click('[data-act="resume"]')
    assert.equal((await state()).log.at(-1), 'start')
    await page.keyboard.press('Escape')
    await page.click('[data-act="home"]')
    info = await state()
    assert.equal(info.state, 'stopped')
    assert.equal(info.log.at(-1), 'stop')
    assert.deepEqual(info.log, ['init', 'locale', 'ready', 'start', 'stop', 'start', 'stop', 'start', 'stop'])
    assert.deepEqual(errors, [])
    assert.deepEqual(calls, ['/sdk.js'])
    console.log('ENTRY', JSON.stringify(info))
    await page.close()
  }

  const failed = await make('fail')
  await failed.page.goto(yandex.resolvedUrls.local[0] + '?qa')
  await failed.page.waitForSelector('[data-act="free"]')
  assert.equal(await failed.page.locator('html').getAttribute('data-yandex-sdk'), 'unavailable')
  assert.match(await failed.page.locator('#alert').textContent(), /недоступны/)
  assert.deepEqual(failed.errors, [])
  console.log('SDK_FALLBACK', JSON.stringify(failed.calls))
  await failed.page.close()

  const normal = await make('fail')
  await normal.page.goto(pages.resolvedUrls.local[0])
  await normal.page.waitForSelector('[data-act="free"]')
  assert.equal(await normal.page.locator('html').getAttribute('data-yandex-sdk'), null)
  assert.deepEqual(normal.calls, [])
  assert.deepEqual(normal.errors, [])
  console.log('PAGES_NO_SDK_REQUEST', JSON.stringify(normal.calls))
  await normal.page.close()
} finally {
  await browser?.close()
  for (const s of servers) await s.close()
}
