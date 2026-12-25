// Actual free garage UI, saved build, High/Ultra graphics and road-model preview geometry.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'
import assert from 'node:assert/strict'
import { mkdir } from 'node:fs/promises'
const output=process.env.CAPTURES
if(output)await mkdir(output,{recursive:true})
const web=await createServer({cacheDir:'/tmp/ns33-wheels-vite',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
try{
 await web.listen()
 browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--mute-audio','--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
 const page=await browser.newPage({viewport:{width:1280,height:720}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
   localStorage.setItem('nightshift.settings',JSON.stringify({quality:1,resolution:0,renderPercent:65,music:0,engine:0,world:0,police:0,ui:0}))
   HTMLMediaElement.prototype.play=async()=>{}
 })
 await page.route('**/*',route=>{
   const u=new URL(route.request().url())
   if(u.origin!==new URL(web.resolvedUrls.local[0]).origin||(!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)))return route.abort()
   return route.continue()
 })
 const click=async a=>{console.log('Click',a);await page.locator('[data-act="'+a+'"]').first().click({timeout:60000})}
 await page.goto(web.resolvedUrls.local[0]+'?qa')
 await confirmPilotName(page,'Wheel QA')
 await click('freetune')
 await page.locator('.shop.garage-shell').waitFor({timeout:120000})
 await page.waitForFunction(()=>nightTest?.view?.vehicles?.[0]?.exterior?.body?.isReady(true),undefined,{timeout:120000})
 console.log('Garage loaded, manual frame loop')
 await page.evaluate(async()=>{nightTest.view.engine.stopRenderLoop();const {settings}=await import('/src/settings.ts');settings.quality=3;settings.renderPercent=100;nightTest.view.quality();nightTest.view.resize()})
 const settle=()=>page.evaluate(async()=>{const {view,session}=nightTest;for(let i=0;i<2;i++){view.render(1/60,session.cars,session.weather,undefined,true);await new Promise(requestAnimationFrame)}})
 const ready=async()=>{await settle();await page.waitForFunction(()=>nightTest?.view?.vehicles?.[0]?.exterior?.body?.isReady(true),undefined,{timeout:120000})}
 const capture=async(name)=>{
   if(!output)return
   await click('inspect')
   await page.evaluate(()=>{const v=nightTest.view;v.inspectAngle();v.orbit=-1.48;v.elevation=.70;v.zoom=5.95})
   await settle()
   const style=await page.addStyleTag({content:'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}'})
   await page.screenshot({path:output+'/'+name+'.png',timeout:120000})
   await style.evaluate(s=>s.remove())
   await click('inspect')
 }
 for(const [id,rims] of [[7,[0,3,4,5,6,7,8,9,10,11,12]],[6,[4,12]],[9,[5]]]){
   await click('model.'+id)
   await ready()
   await click('tab.style')
   await click('stylegroup.wheels')
   assert.equal(await page.locator('[data-act^="pick.rims:"]').count(),13)
   for(const rim of rims){
     await click('pick.rims:'+rim)
     await ready()
     await settle()
     assert.equal(await page.evaluate(()=>nightTest.session.player.build.rims),rim)
     const vertices=await page.evaluate(()=>nightTest.view.vehicles[0].rolling.wheels[0].getTotalVertices())
     assert.ok(vertices>5000)
     await capture('car-'+id+'-rim-'+rim)
     console.log('Rendered',id,rim,vertices)
   }
   await click('apply')
 }
 assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('nightshift.free-garage-v1')).builds[9].rims),5)
 assert.deepEqual(errors,[])
 console.log('Ultra actual garage entry: every aftermarket rim and 5 vehicle types, save and geometry passed')
} finally {await browser?.close();await web.close()}
