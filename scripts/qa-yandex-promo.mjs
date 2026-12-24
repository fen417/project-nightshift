// Local-only silent captures from the real game, with deterministic scenic
// starting poses. The video advances the normal race session via driver input.
import { mkdir, writeFile, readFile } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
const out=resolve(process.argv[2]||'../ns29-promo-artifacts')
const raw=join(out,'.raw'),screens=join(out,'screenshots')
await mkdir(raw,{recursive:true});await mkdir(screens,{recursive:true})
const web=await createServer({cacheDir:'/tmp/ns29-promo-vite',logLevel:'warn',server:{host:'127.0.0.1',port:0,hmr:false,watch:null}})
await web.listen()
let browser
const proofs=[]
try {
  browser=await chromium.launch({executablePath:process.env.CHROME_PATH||'/tmp/chromium',headless:true,args:['--mute-audio','--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
  const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1})
  p.setDefaultTimeout(180000)
  p.on('pageerror',e=>console.log('PAGE',e.message))
  p.on('requestfailed',r=>{if(!/\.(mp3|wav|ogg|m4a|opus|aac|flac|webm)(?:\?|$)/i.test(r.url()))console.log('REQFAIL',r.url().slice(-160),r.failure()?.errorText)})
  await p.route('**/*',r=>{
    const u=new URL(r.request().url())
    if(u.hostname!=='127.0.0.1'||/\.(mp3|wav|ogg|m4a|opus|aac|flac|webm)(?:$)/i.test(u.pathname))return r.abort()
    return r.continue()
  })
  const profile=JSON.parse(await readFile('tests/fixtures/career-0234-pilot.json','utf8')).profile
  await p.addInitScript(profile=>{
    HTMLMediaElement.prototype.play=async()=>{}
    AudioContext.prototype.resume=async()=>{}
    if(window.webkitAudioContext)window.webkitAudioContext.prototype.resume=async()=>{}
    localStorage.setItem('nightshift.settings',JSON.stringify({quality:2,guide:false,adaptive:false,resolution:0,renderPercent:100,music:0,engine:0,world:0,police:0,ui:0,radioText:false,weather:2}))
    localStorage.setItem('nightshift.career-v1',JSON.stringify(profile))
  },profile)
  console.log('browser opened',web.resolvedUrls.local[0]); await p.goto(web.resolvedUrls.local[0]+'?qa',{waitUntil:'domcontentloaded'});console.log('dom ready')
  await p.waitForSelector('[data-act="free"]')
  await p.evaluate(()=>document.querySelector('[data-act="sound"]').click())
  const ready=()=>p.waitForFunction(()=>window.nightTest?.session&&window.nightTest.view.scene.getActiveIndices()>0,{}, {timeout:240000})
  const snap=async(name, info)=>{
    const result=await p.evaluate(()=>({state:nightTest.state,mode:nightTest.session.event?.title||'roam',speed:Math.round(nightTest.session.player.speed*3.6),view:[nightTest.view.engine.getRenderWidth(),nightTest.view.engine.getRenderHeight()],muted:nightTest.muted,hasAudio:!!nightTest.audio,calls:nightTest.view.engine._drawCalls.current}))
    assert.ok(result.muted&&!result.hasAudio&&result.calls>0,JSON.stringify(result))
    await p.screenshot({path:join(screens,name+'.png')})
    proofs.push({name,...info,...result})
    await writeFile(join(raw,'capture-proof.json'),JSON.stringify(proofs,null,2));console.log(name,result)
  }
  console.log('menu ready; launching free drive')
  await p.evaluate(()=>document.querySelector('[data-act="free"]').click())
  await ready();await p.waitForFunction(()=>nightTest.state==='driving')
  console.log('free drive ready')
  await p.evaluate(async()=>{
    const g=nightTest,{roads,angle}=await import('/shared/roads.ts'),{Weather}=await import('/shared/weather.ts')
    const {stock}=await import('/shared/catalog.ts'),{events,autopilot}=await import('/shared/race.ts')
    const {settings}=await import('/src/settings.ts')
    g.suspend()
    if(!g.muted||g.audio)throw Error('Audio must remain entirely disabled')
    const draw=()=>{
      const s=g.session,v=g.view
      g.roam?.update(s.player,s.time,false,s.distance)
      g.hud?.update(s,v)
      v.render(.1,s.cars,s.weather,s.run,false,s.time,g.roam?.gps.guide,undefined,g.roam)
      if(g.roam)g.hud?.locate(s,v)
      v.engine._gl.finish()
    }
    window.promo={
      async roam(ri,station,lane,wet,camera=0){
        const s=g.session,r=roads[ri],c=s.player
        s.weather=new Weather(wet)
        c.reset(r.at(station,lane));g.view.cameraIndex=camera;g.view.look=false;g.view.snap(c)
        for(let i=0;i<160;i++){
          const a=r.nearest(c).s,target=r.at(a+11,lane)
          const delta=angle(Math.atan2(target.x-c.x,target.z-c.z)-c.yaw)
          s.tick({gas:.84,brake:0,steer:Math.max(-1,Math.min(1,delta*1.4)),hand:false})
        }
        for(let i=0;i<3;i++)draw()
      },
      async race(){
        const evt=events.find(e=>e.title==='До закрытия биржи')??events[0]
        await g.start(stock(7),evt)
        g.suspend();g.view.cameraIndex=0
        g.session.weather=new Weather(2)
        for(let i=0;i<560;i++)g.session.tick(autopilot(g.session.player,g.session.run,3,1))
        for(let i=0;i<3;i++)draw()
      },
      async pursuit(){
        // This is the real pre-existing open-world pursuit. A resumed heat
        // state is seeded at the address; the units and tactics then run normally.
        const s=g.session
        if(!s.pursuit)throw Error('no roaming police')
        s.pursuit.gateReport(s.time,175,'Розыск возобновлён')
        for(let i=0;i<220;i++){
          s.tick({gas:.89,brake:0,steer:0,hand:false})
        }
        for(let i=0;i<3;i++)draw()
        return {active:s.pursuit.active,units:s.pursuit.unitCount}
      },
      async videoSize(){
        settings.quality=2;settings.renderPercent=100;g.view.quality();g.view.resize()
      },
      frame(ticks=10){
        const s=g.session
        for(let i=0;i<ticks;i++)s.tick(autopilot(s.player,s.run,3,1))
        draw()
        return {time:s.time,speed:s.player.speed,gate:s.run.gate}
      }
    }
  })
  console.log('capturing Lumen');await p.evaluate(()=>promo.roam(24,245,3.1,2))
  await snap('01-lumen-rain',{road:24,station:245})
  await p.evaluate(()=>promo.roam(14,1325,3.1,0))
  await snap('02-mirage-coast',{road:14,station:1325})
  await p.evaluate(()=>promo.roam(34,410,2.8,2))
  const pd=await p.evaluate(()=>promo.pursuit())
  if(pd.active)await snap('04-pursuit',{police:pd})
  await p.evaluate(()=>promo.race())
  await snap('05-race',{mode:'active event'})
  // No audio, no external content. At every frame game time is advanced by
  // ten real 100 Hz simulation ticks. Playback timing = 10 genuine frames/sec.
  await p.setViewportSize({width:960,height:540})
  await p.evaluate(()=>promo.videoSize())
  const frames=Number(process.env.PROMO_FRAMES||72)
  for(let i=0;i<frames;i++){
    const m=await p.evaluate(()=>promo.frame(10))
    await p.screenshot({path:join(raw,'frame-'+String(i).padStart(4,'0')+'.jpg'),type:'jpeg',quality:90})
    if(i%10===0)console.log('video frame',i,m)
  }
  console.log('Complete silent real simulation frames:',frames)
  await p.setViewportSize({width:1280,height:720})
  await p.evaluate(async()=>{const {stock}=await import('/shared/catalog.ts'); await nightTest.start(stock(7),undefined,true);nightTest.view.inspect(true)})
  await p.waitForTimeout(1000);await snap('03-garage',{mode:'real inspection renderer'})
}finally{
  await browser?.close();await web.close()
}
