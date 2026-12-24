// Actual game HUD/StreetUI/map rendering with deterministic model/controller fixture;
// no 3D world or audio playback. Not a driving screenshot.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve, join, basename } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const out=resolve(process.argv[2]),root=resolve(process.env.NS_QA_ROOT||'.')
await mkdir(out,{recursive:true})
const server=await createServer({root,cacheDir:'/tmp/ns-atlas-ui-'+basename(root),server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
try{
  await server.listen()
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,timeout:120000,
    args:['--mute-audio','--disable-dev-shm-usage','--disable-gpu'],env:{...process.env,XDG_CACHE_HOME:'/tmp/ns-qa-fonts'}})
  const p=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1})
  p.setDefaultTimeout(120000)
  const errors=[]
  p.on('pageerror',e=>errors.push(e.message))
  await p.route('**/*',route=>{
    const u=new URL(route.request().url())
    if((['http:','https:'].includes(u.protocol)&&u.hostname!=='127.0.0.1')||/\.(mp3|wav|ogg|m4a|opus)$/i.test(u.pathname))return route.abort()
    if(u.pathname==='/atlas-fixture')return route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="utf-8"><main id="ui"></main>'})
    return route.continue()
  })
  await p.addInitScript(()=>localStorage.setItem('nightshift.settings',JSON.stringify({quality:0,music:0,world:0,engine:0,ui:0,police:0})))
  await p.goto(server.resolvedUrls.local[0]+'atlas-fixture')
  await p.evaluate(async()=>{
    await import('/src/style.css')
    const [{HUD},{Session},{stock},{Roam},{Career},{StreetUI},{lumenSquare}]=await Promise.all([
      import('/src/ui/hud.ts'),import('/shared/session.ts'),import('/shared/catalog.ts'),import('/src/world/roam.ts'),import('/src/career.ts'),
      import('/src/ui/street.ts'),import('/src/world/venues.ts')])
    const session=new Session(stock(),'Balanced',0,undefined,true)
    const roam=new Roam(new Career(),()=>{},()=>{})
    const root=document.querySelector('#ui')
    new HUD(root,session,undefined,roam)
    const ui=new StreetUI(html=>root.innerHTML='<div class="screen">'+html+'</div>',()=>{},()=>{},()=>{})
    const game={session,roam,suspend(){}}
    ui.show(game,lumenSquare)
    window.atlasAudit={ui,game}
  })
  await p.locator('#street-map').waitFor()
  await p.screenshot({path:join(out,'atlas-ui-overview.png')})
  await p.locator('[data-scale="start"]').click()
  await p.waitForFunction(()=>document.querySelector('[data-ratio]').textContent==='420%')
  await p.screenshot({path:join(out,'atlas-ui-lumen.png')})
  await p.locator('#street-map').screenshot({path:join(out,'atlas-ui-lumen-map.png')})
  assert.equal(errors.length,0,errors.join('\n'))
  await writeFile(join(out,'atlas-ui-audit.json'),JSON.stringify({resolution:[1440,900],actualMapCanvas:true,lumenZoom:'420%',errors,note:'Production StreetUI and atlas source in an isolated deterministic UI fixture; not a 3D gameplay run.'},null,2))
}finally{await browser?.close();await server.close()}
