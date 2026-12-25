// Actual menu and 3D garage. No edited career, no network/music or physics hooks.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'
const web = await createServer({ cacheDir:'/tmp/ns32-free-tune-vite', server: { host:'127.0.0.1', port:0, watch:null, hmr:false }, logLevel:'error' })
let browser
try {
  await web.listen()
  browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {channel: 'chrome'}),
    args: ['--mute-audio','--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage'],
  })
  const page = await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(30_000)
  const errors = []
  page.on('console',e=>{if(e.type()==='error') console.log('browser',e.text().slice(0,260))})

  page.on('pageerror', e=>errors.push(e.message))
  await page.addInitScript(() => {
    if (!localStorage.getItem('nightshift.settings'))
      localStorage.setItem('nightshift.settings',JSON.stringify({quality:0,resolution:0,renderPercent:65,music:0,engine:0,world:0,police:0,ui:0}))
    HTMLMediaElement.prototype.play = async ()=>{}
  })
  await page.route('**/*',route=>{
    const u = new URL(route.request().url())
    if (u.origin !== new URL(web.resolvedUrls.local[0]).origin || (!u.searchParams.has('import') && /\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname))) return route.abort()
    return route.continue()
  })
  const click = (a)=>page.locator('[data-act="'+a+'"]').click()
  const profile = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('nightshift.career-v1')))
  const read = ()=>page.evaluate(()=>JSON.parse(localStorage.getItem('nightshift.free-garage-v1')))
  await page.goto(web.resolvedUrls.local[0]+'?qa')
  try { await confirmPilotName(page,'Свободный пилот') } catch (e) { console.log('boot',page.url(),errors,await page.locator('body').innerText()); throw e }
  const before = await profile()
  for (const [width,height] of [[390,844],[1280,720]]) {
    await page.setViewportSize({width,height})
    const history = await page.locator('[data-act="history"]').boundingBox()
    assert.ok(history.y+history.height <= height-10)
  }
  await click('freetune')
  await page.locator('.shop.garage-shell').waitFor({timeout:100000})
  assert.match(await page.locator('.garage-head').innerText(),/СВОБОДНЫЙ ТЮНИНГ/)
  assert.equal(await page.locator('.garage-model').count(),10)
  await click('model.6')
  assert.equal(await page.evaluate(()=>window.nightTest.session.player.build.id),6)
  await click('tab.parts')
  await click('freelevel.engine:3')
  await click('freelevel.turbo:2')
  await click('tab.style')
  await click('aero.5')
  await click('stylegroup.lights')
  await click('pick.neon:4')
  await click('apply')
  const saved = (await read()).builds[6]
  assert.equal(saved.mods.engine,3)
  assert.equal(saved.mods.turbo,2)
  assert.equal(saved.aero,5)
  assert.equal(saved.neon,4)
  await click('tab.parts')
  await click('freelevel.engine:1')
  await click('revert')
  assert.equal(await page.evaluate(()=>window.nightTest.session.player.build.mods.engine),3)
  await click('home')
  assert.deepEqual(await profile(),before)
  await page.reload()
  await page.locator('[data-act="freetune"]').waitFor()
  await click('freetune')
  await page.locator('.shop.garage-shell').waitFor({timeout:100000})
  assert.equal(await page.evaluate(()=>window.nightTest.session.player.build.id),6)
  assert.equal(await page.evaluate(()=>window.nightTest.session.player.build.mods.engine),3)
  assert.deepEqual(await profile(),before)
  assert.deepEqual(errors,[])
  console.log('Free garage: locked model 6, engine/turbo, reward kit, neon, save/revert, reload, and unchanged career passed.')
} finally { await browser?.close(); await web.close() }
