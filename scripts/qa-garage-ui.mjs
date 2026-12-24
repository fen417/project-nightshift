import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'

const web = await createServer({server:{host:'127.0.0.1',port:5457,strictPort:true}})
const browser = await chromium.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/chromium',
  headless:true,
  args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio'],
})
const p = await browser.newPage({viewport:{width:1440,height:900}})
await p.addInitScript(() => {
  localStorage.setItem('nightshift.settings',JSON.stringify({quality:1,renderPercent:80,music:0,engine:0,world:0,police:0,ui:0}))
  HTMLMediaElement.prototype.play = () => Promise.resolve()
})
await p.route(/\.(?:mp3|ogg|opus)(?:\?|$)/i, route=>route.fulfill({status:204,body:''}))
const errors=[]
p.on('pageerror',e=>errors.push(e.message))
const loc = key => p.locator('[data-act="' + key + '"]')
const go = async key => {
  await loc(key).click({timeout:60000})
}
const b = () => p.evaluate(() => nightTest.session.player.build)
const checkBounds = async () => {
  const bad = await p.evaluate(() => ['.shop','.garage-camera','.purchase','.garage-style-nav']
    .flatMap(q=>[...document.querySelectorAll(q)].map(el=>({q,r:el.getBoundingClientRect()})))
    .filter(({r})=>r.left<-.5||r.top<-.5||r.right>innerWidth+.5||r.bottom>innerHeight+.5)
    .map(({q})=>q))
  assert.deepEqual(bad,[])
  assert.ok(await p.locator('.shop-body').evaluate(el=>el.clientHeight>50))
}
try {
  await web.listen()
  await p.goto('http://127.0.0.1:5457/?qa')
  await go('garage')
  await p.waitForFunction(()=>window.nightTest?.view.scene.getMeshByName('coachwork')?.isEnabled(),undefined,{timeout:120000})
  await go('tab.style')
  await go('stylegroup.lights')
  assert.equal(await p.locator('.neon-options button').count(),19)
  await loc('pick.neon:17').focus()
  await p.keyboard.press('Enter')
  assert.equal(await loc('pick.neon:17').getAttribute('aria-pressed'),'true')
  assert.equal(await p.evaluate(()=>document.activeElement.dataset.act),'pick.neon:17')
  assert.equal((await b()).neon,17)
  assert.match(await p.locator('.purchase-status strong').innerText(),/350/)
  await p.waitForTimeout(650)
  await mkdir('test-results',{recursive:true})
  await p.screenshot({path:'test-results/garage-neon-desktop.png'})
  await go('compare')
  assert.equal((await b()).neon,0)
  await go('compare')
  assert.equal((await b()).neon,17)
  await go('stylegroup.graphics')
  await go('stylesection.layers')
  await go('addlayer')
  await go('layermotif.12')
  await go('layercolor.10')
  assert.equal((await b()).layers[0].motif,12)
  await p.locator('.motif-grid').scrollIntoViewIfNeeded()
  await p.waitForTimeout(550)
  await p.screenshot({path:'test-results/garage-vinyl-desktop.png'})
  await checkBounds()
  await p.setViewportSize({width:390,height:844})
  await go('stylegroup.lights')
  await checkBounds()
  await p.waitForTimeout(850)
  await p.screenshot({path:'test-results/garage-neon-mobile.png'})
  await go('stylegroup.graphics')
  await go('stylesection.layers')
  await go('addlayer')
  assert.equal((await b()).layers.length,2)
  await go('revert')
  assert.equal((await b()).neon,0)
  await go('stylegroup.lights')
  await go('pick.neon:16')
  await go('apply')
  await p.reload()
  await go('garage')
  await p.waitForFunction(()=>window.nightTest?.view.scene.getMeshByName('coachwork')?.isEnabled(),undefined,{timeout:120000})
  await go('tab.style')
  await go('stylegroup.lights')
  assert.equal((await b()).neon,16)
  assert.match(await loc('pick.neon:16').innerText(),/Установлено/)
  await go('tab.parts')
  await go('partgroup.drive')
  assert.ok(await loc('up.0').isVisible())
  await go('inspect')
  await p.keyboard.press('Escape')
  assert.ok(await loc('partgroup.drive').isVisible())
  assert.deepEqual(errors,[])
  console.log('Garage 0.30: 19 neon choices, keyboard focus, 16 motifs, live build selection, compare, rollback, apply/reload, responsive rail and inspect Esc verified.')
} finally {
 await browser.close()
 await web.close()
}
