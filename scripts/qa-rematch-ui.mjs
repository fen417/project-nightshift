// Actual host UI + actual dedicated WebSocket guest, two normal driven races.
// Input only is supplied by autopilot; no time changes, result injection or teleports.
import assert from 'node:assert/strict'
import { createServer as netServer } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'
import { Link } from '../src/client.ts'
import { autopilot } from '../shared/race.ts'
import { stock } from '../shared/catalog.ts'
const probe=netServer()
await new Promise(r=>probe.listen(0,'127.0.0.1',r))
const port=probe.address().port
await new Promise(r=>probe.close(r))
process.env.HOST='127.0.0.1'; process.env.PORT=String(port); delete process.env.DATABASE_URL
const {server}=await import('../server/index.ts')
const web=await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser, guest, timer
try{
 await web.listen()
 const origin=new URL(web.resolvedUrls.local[0]).origin
 const ws='ws://127.0.0.1:'+port
 browser=await chromium.launch({...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),headless:true,args:['--mute-audio','--disable-dev-shm-usage',...(process.env.NS_SOFTWARE_GL==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]})
 const page=await browser.newPage({viewport:{width:960,height:600}})
 page.setDefaultTimeout(120000)
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 await page.addInitScript(()=>{
  localStorage.setItem('nightshift.settings',JSON.stringify({quality:0,renderPercent:65,resolution:0,adaptive:false,weather:0,music:0,engine:0,world:0,police:0,ui:0}))
  HTMLMediaElement.prototype.play=async()=>{}
 })
 await page.route('**/*',route=>{
  const u=new URL(route.request().url())
  if(![origin,'http://127.0.0.1:'+port].includes(u.origin) || (!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)))return route.abort()
  return route.continue()
 })
 await page.goto(origin+'/?qa');await confirmPilotName(page,'Хост Повтор QA')
 const click=act=>page.locator('[data-act="'+act+'"]').first().click()
 await click('net'); await click('dedicated')
 await page.locator('#endpoint').fill(ws);await page.locator('#venue').selectOption('0')
 await click('create');await page.locator('.pit').waitFor(); console.log('Host room created')
 const code=await page.locator('.pit code').innerText()
 let grid, starts=0, finishes=0, disconnectReason
 const tuned=stock(1);tuned.paint='#20b4df';tuned.mods.engine=2
 guest=new Link({grid:(_,g)=>{grid=g},start:()=>{starts++},finish:()=>{finishes++},disconnected:r=>{disconnectReason=r}})
 await guest.connect({server:ws,code,model:1,event:0,name:'Гость Повтор QA',garage:[tuned],build:tuned})
 const until=async(fn,ms=120000)=>{
  const start=Date.now()
  while(!fn()){if(disconnectReason)throw Error(disconnectReason);if(Date.now()-start>ms)throw Error('Timeout '+fn);await sleep(35)}
 }
 await until(()=>grid?.racers.length===2); console.log('Guest joined',code)
 // Preserve preferences and exact IDs across both races.
 await page.locator('#lobby-bots').selectOption('0')
 await page.locator('#lobby-police').check()
 await until(()=>grid.police===true)
 const ids=grid.racers.map(r=>r.id),selected=grid.racers.map(r=>r.model)
 timer=setInterval(()=>{const s=guest.s;if(s&&!guest.loading)guest.predict(autopilot(s.player,s.run,1,1))},10)
 for(let round=1;round<=2;round++){
  guest.ready();await until(()=>grid.racers[1].ready);await click('ready')
  await until(()=>starts===round);console.log('Race start notice',round)
  guest.loaded()
  await page.waitForFunction(()=>window.nightTest?.state==='driving'&&window.nightTest?.link?.s,{},{timeout:120000});console.log('Host rendered drive',round)
  await page.evaluate(async()=>{const {autopilot}=await import('/shared/race.ts');const game=window.nightTest;game.controls.sample=()=>autopilot(game.session.player,game.session.run,0,1)})
  await page.locator('[data-act="next-race"]').waitFor({timeout:150000})
  await until(()=>finishes===round)
  console.log('Podium',round,code)
  await click('next-race')
  await page.locator('.pit').waitFor()
  await until(()=>grid?.racers.length===2&&grid.racers.every(r=>!r.ready))
  assert.equal(await page.locator('.pit code').innerText(),code)
  assert.deepEqual(grid.racers.map(r=>r.id),ids);assert.deepEqual(grid.racers.map(r=>r.model),selected)
  assert.equal(grid.police,true);assert.deepEqual(grid.racers[1].build,tuned)
  assert.equal(grid.event,0)
 }
 assert.equal(starts,2);assert.equal(finishes,2);assert.deepEqual(errors,[])
 console.log('Two actual UI races, results, return to same room and unchanged settings verified',code)
}finally{clearInterval(timer);guest?.leave();await browser?.close();await web.close();await server.gracefullyShutdown(false)}
