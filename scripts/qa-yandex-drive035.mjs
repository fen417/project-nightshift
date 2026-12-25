// Smoke the actual built archive using a local SDK fixture. No remote hosts,
// soundtrack loads, advertisement requests, player accounts or public deployment.
import { createServer } from 'node:http'
import { createReadStream, statSync, readFileSync } from 'node:fs'
import { resolve, sep, extname } from 'node:path'
import { chromium } from 'playwright-core'
import { confirmPilotName } from './driver-entry.mjs'
import assert from 'node:assert/strict'

const root = resolve(process.argv[2] || 'dist')
const version = readFileSync(resolve(root,'index.html'),'utf8').match(/name="application-version" content="([^"]+)"/)?.[1]
assert.ok(version)
const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css',
  '.json': 'application/json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}
const server = createServer((req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
    const target = resolve(root, '.' + (pathname === '/' ? '/index.html' : pathname))
    if (
      !target.startsWith(root + sep) ||
      !statSync(target).isFile() ||
      /\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(target)
    ) {
      res.writeHead(404).end()
      return
    }
    res.setHeader('Content-Type', mime[extname(target)] || 'application/octet-stream')
    createReadStream(target).pipe(res)
  } catch {
    res.writeHead(404).end()
  }
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const origin = 'http://127.0.0.1:' + server.address().port
let browser
try {
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    args: ['--mute-audio', '--disable-dev-shm-usage', ...(process.env.NS_SOFTWARE_GL==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])],
  })
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } })
  const errors = [],
    blocked = [],
    sdkRequests = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.addInitScript(() => {
    localStorage.setItem(
      'nightshift.settings',
      JSON.stringify({ quality:0,resolution:0,adaptive:false,weather:2,music: 0, police: 0, engine: 0, world: 0, ui: 0 }),
    )
    HTMLMediaElement.prototype.play = async () => {}
    window.qaDraws035=0
    const api=WebGL2RenderingContext.prototype
    for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){
      const fn=api[key];api[key]=function(...a){window.qaDraws035++;return fn.apply(this,a)}
    }
  })
  await page.route('**/*', async (route) => {
    const u = new URL(route.request().url())
    if (u.origin !== origin || /\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)) {
      blocked.push(u.pathname)
      return route.abort()
    }
    if (u.pathname === '/sdk.js') {
      sdkRequests.push(u.pathname)
      return route.fulfill({
        contentType: 'application/javascript',
        body: `globalThis.__SDK = { ready: 0, starts: 0, stops: 0, ads: 0, h: {} };
globalThis.YaGames = { init: async () => ({
  environment: { i18n: { lang: 'ru' } },
  features: { LoadingAPI: { ready(){__SDK.ready++} }, GameplayAPI: { start(){__SDK.starts++}, stop(){__SDK.stops++} } },
  on(e,fn){__SDK.h[e]=fn}, off(e){delete __SDK.h[e]},
  adv: {showFullscreenAdv(){__SDK.ads++}}
}) };`,
      })
    }
    return route.continue()
  })
  await page.goto(origin)
  await page.waitForSelector('#driver-name', {timeout: 60_000})
  await page.waitForFunction(() => window.__SDK?.ready === 1)
  assert.deepEqual(sdkRequests, ['/sdk.js'])
  await confirmPilotName(page, 'Лиора QA')
  assert.equal(await page.locator('.profile-trigger b').textContent(), 'Лиора QA')
  await page.reload()
  await page.waitForSelector('[data-act="free"]', { timeout: 60_000 })
  await page.waitForFunction(() => window.__SDK?.ready === 1)
  const first = await page.evaluate(() => ({
    state: document.documentElement.dataset.yandexSdk,
    lang: document.documentElement.lang,
    version: document.querySelector('meta[name=application-version]').content,
    ready: __SDK.ready,
    ads: __SDK.ads,
  }))
  assert.deepEqual(first, { state: 'ready', lang: 'ru', version, ready: 1, ads: 0 })
  await page.evaluate(() => __SDK.h.game_api_pause())
  assert.equal(await page.locator('#ui').evaluate((e) => e.inert), true)
  await page.evaluate(() => __SDK.h.game_api_resume())
  assert.equal(await page.locator('#ui').evaluate((e) => e.inert), false)
  await page.click('[data-act="net"]')
  const network = await page.locator('#ui').innerText()
  assert.match(network, /сетев|комнат|WebRTC/i)
  // Verify actual gameplay, not merely SDK API in menus.
  await page.locator('[data-act=home]').first().click()
  await page.locator('[data-act=free]').first().click()
  await page.locator('.hud').waitFor({timeout:180000})
  await page.waitForFunction(()=>__SDK.starts===1 && qaDraws035>0,undefined,{timeout:90000})
  const glBefore=await page.locator('#game').evaluate(c=>c.getContext('webgl2').getError())
  assert.equal(glBefore,0)
  await page.evaluate(()=>__SDK.h.game_api_pause())
  const paused=await page.evaluate(()=>({starts:__SDK.starts,stops:__SDK.stops,draws:qaDraws035,inert:document.querySelector('#ui').inert}))
  assert.equal(paused.stops,1);assert.equal(paused.inert,true)
  await page.waitForTimeout(300)
  assert.equal(await page.evaluate(()=>qaDraws035),paused.draws)
  await page.evaluate(()=>__SDK.h.game_api_resume())
  await page.waitForFunction(n=>__SDK.starts===2&&qaDraws035>n,paused.draws)
  await page.keyboard.press('Escape')
  await page.waitForFunction(()=>__SDK.stops===2)
  const userPause=await page.evaluate(()=>({starts:__SDK.starts,stops:__SDK.stops}))
  await page.evaluate(()=>{__SDK.h.game_api_pause();__SDK.h.game_api_resume()})
  assert.deepEqual(await page.evaluate(()=>({starts:__SDK.starts,stops:__SDK.stops})),userPause)
  await page.locator('[data-act=resume]').first().click()
  await page.waitForFunction(()=>__SDK.starts===3)
  const active=await page.evaluate(()=>({starts:__SDK.starts,stops:__SDK.stops,ads:__SDK.ads,draws:qaDraws035,inert:document.querySelector('#ui').inert,devHook:typeof window.nightTest}))
  assert.equal(active.devHook,'undefined')
  assert.equal(active.ads,0)
  assert.deepEqual(errors, [])
  // The explicit reload creates a new document and a new SDK exactly once.
  assert.deepEqual(sdkRequests, ['/sdk.js', '/sdk.js'])
  assert.equal(await page.evaluate(() => __SDK.ads), 0)
  console.log(JSON.stringify({ ...first, networkVisible: true, actualDrive: true, paused, active, errors, blocked, sdkRequests }))
} finally {
  await browser?.close()
  await new Promise((r) => server.close(r))
}
