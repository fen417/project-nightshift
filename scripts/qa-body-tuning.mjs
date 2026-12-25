import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
const web = await createServer({cacheDir:'/tmp/ns33-body-vite',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
const captures=process.env.CAPTURES
if(captures)await mkdir(captures,{recursive:true})
let browser
try{
  await web.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,args:['--mute-audio','--no-sandbox','--enable-unsafe-swiftshader','--use-gl=angle','--use-angle=swiftshader','--disable-dev-shm-usage']})
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.setDefaultTimeout(75000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',e=>{if(e.type()==='error')console.log('browser',e.text().slice(0,200))})
  await page.addInitScript(()=>{
    localStorage.setItem('nightshift.settings',JSON.stringify({quality:2,resolution:0,renderPercent:85,music:0,engine:0,world:0,police:0,ui:0}))
    HTMLMediaElement.prototype.play=async()=>{}
  })
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if(u.origin!==new URL(web.resolvedUrls.local[0]).origin|| (!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)))return route.abort()
    return route.continue()
  })
  const click=a=>page.locator('[data-act="'+a+'"]').first().click()
  await page.goto(web.resolvedUrls.local[0]+'?qa')
  await confirmPilotName(page,'Тюнинг QA')
  await click('freetune')
  await page.locator('.shop.garage-shell').waitFor()
  const ready=()=>page.waitForFunction(()=>window.nightTest?.view?.vehicles?.[0]?.exterior?.body.isReady(true))
  const capture=async(name,orbit)=>{
    await ready()
    await page.evaluate(orbit=>{const v=nightTest.view;v.inspectAngle();v.orbit=orbit;v.elevation=1.22;v.zoom=6.35},orbit)
    await page.evaluate(async()=>{for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)})
    if(captures){
      const style=await page.addStyleTag({content:'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}'})
      await page.screenshot({path:join(captures,name+'.jpg'),quality:95})
      await style.evaluate(s=>s.remove())
    }
  }
  for(const [id,style] of [[7,4],[0,7],[5,8]]){
    await click('model.'+id)
    await ready()
    await capture(id+'-stock-front',-2.39)
    await capture(id+'-stock-rear',-.819)
    await click('tab.style')
    await click('stylegroup.body')
    await click('stylesection.front')
    await click('pick.front:'+style)
    await click('pick.hood:'+Math.min(style,7))
    await click('stylesection.rear')
    await click('pick.rear:'+style)
    await click('pick.wing:'+style)
    await click('stylesection.side')
    await click('pick.skirts:'+style)
    await click('pick.body:'+Math.min(style-1,6))
    await click('apply')
    await ready()
    await capture(id+'-kit-front',-2.39)
    await capture(id+'-kit-rear',-.819)
    const data=await page.evaluate(()=>JSON.parse(localStorage.getItem('nightshift.free-garage-v1')).builds[nightTest.session.player.build.id])
    assert.equal(data.front,style); assert.equal(data.wing,style); assert.equal(data.body,Math.min(style-1,6))
    console.log('rendered car',id,'kit',style)
  }
  assert.deepEqual(errors,[])
}finally{await browser?.close();await web.close()}
