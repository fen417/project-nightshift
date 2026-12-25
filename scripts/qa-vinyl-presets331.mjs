import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { confirmPilotName } from './driver-entry.mjs'

const out=process.env.CAPTURES||'test-results/vinyl-presets331'
await mkdir(out,{recursive:true})
const web=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
try {
 await web.listen()
 browser=await chromium.launch({
  ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
  headless:true,args:['--mute-audio','--disable-dev-shm-usage',...(process.env.NS_SOFTWARE_GL==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]
 })
 const p=await browser.newPage({viewport:{width:1280,height:800}})
 p.setDefaultTimeout(120000)
 await p.addInitScript(()=>{
  localStorage.setItem('nightshift.settings',JSON.stringify({quality:1,renderPercent:75,resolution:0,adaptive:false,music:0,engine:0,world:0,police:0,ui:0}))
  HTMLMediaElement.prototype.play=async()=>{}
 })
 const origin=new URL(web.resolvedUrls.local[0]).origin, errors=[]
 await p.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(u.origin!==origin || (!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)))return route.abort()
  return route.continue()
 })
 p.on('pageerror',e=>errors.push(e.message))
 const loc=act=>p.locator('[data-act="'+act+'"]').first(), go=act=>loc(act).click()
 const build=()=>p.evaluate(()=>nightTest.session.player.build)
 const ready=async()=>{
  await p.waitForFunction(()=>{const v=nightTest?.view?.vehicles?.[0];return v?.exterior?.body.isReady(true)&&v.exterior.body.isEnabled()&&v.exterior.glass.isReady(true)})
  await p.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)})
 }
 await p.goto(origin+'/?qa')
 await confirmPilotName(p,'Винил QA')
 await go('freetune');await p.locator('.shop.garage-shell').waitFor()
 await go('tab.style');await go('stylegroup.graphics');await go('stylesection.vinyl');await go('pick.vinyl:4')
 assert.equal((await build()).vinyl,4)
 await ready()
 await loc('unpackvinyl').scrollIntoViewIfNeeded()
 await p.screenshot({path:join(out,'01-ready-vinyl.png')})
 await go('unpackvinyl')
 await p.locator('[data-placement-map]').waitFor()
 assert.equal((await build()).vinyl,0)
 assert.equal((await build()).layers.length,2)
 await go('layersurface.left');await go('layercolor.0')
 const map=p.locator('[data-placement-map]')
 await map.scrollIntoViewIfNeeded();await ready();await p.screenshot({path:join(out,'02-before-drag.png')}); const r=await map.boundingBox()
 await p.mouse.move(r.x+r.width*.5,r.y+r.height*.5)
 await p.mouse.down();await p.mouse.move(r.x+r.width*.67,r.y+r.height*.39,{steps:5});await p.mouse.up()
 const num=key=>p.locator('input[type=number][data-layer-coordinate="'+key+'"]')
 await num('scale').fill('174');await num('scale').press('Tab')
 await num('angle').fill('39');await num('angle').press('Tab')
 await p.waitForFunction(()=>nightTest.session.player.build.layers[0].placement?.angle===39)
 const moved=(await build()).layers[0]
 assert.equal(moved.surface,'left');assert.equal(moved.placement.scale,1.74);assert.ok(moved.placement.u<-.1)
 await ready()
 await map.scrollIntoViewIfNeeded();await p.screenshot({path:join(out,'03-moved-vinyl.png')})
 await go('apply')
 assert.deepEqual((await build()).layers[0],moved)
 await p.reload();await go('freetune')
 await p.waitForFunction(()=>window.nightTest?.session?.player?.build?.layers?.[0]?.placement?.angle===39)
 assert.equal((await build()).layers[0].surface,'left')
 assert.deepEqual(errors,[])
 console.log('Ready preset unpack, drag, scale, angle and saved free workshop reload verified',JSON.stringify(moved))
}finally{await browser?.close();await web.close()}
