// One private, real entry-point run for the cinematic camera guards. Use this
// after integration, without other active browser benchmarks. Synthetic road
// positions/speeds are explicit QA stimuli, not a racing or physics benchmark.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import assert from 'node:assert/strict'
const grade=+(process.env.NS_CINEMA_GRADE||'1')
const out=process.argv[2]||'/tmp/ns28-cinema-entry'
await mkdir(out,{recursive:true})
const vite=await createServer({cacheDir:'/tmp/ns28-cinema-entry-vite',logLevel:'error',server:{host:'127.0.0.1',port:0,strictPort:true,watch:null,hmr:false}})
let browser
try{
  await vite.listen()
  browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']})
  const page=await browser.newPage({viewport:{width:1120,height:700},deviceScaleFactor:1})
  page.setDefaultTimeout(180000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console',m=>{
    if(/GL_INVALID|shader compilation|framebuffer.*incomplete/i.test(m.text()))errors.push(m.text().slice(-400))
  })
  await page.route('**/*',r=>{
    const u=new URL(r.request().url())
    return (['http:','https:'].includes(u.protocol)&&u.hostname!=='127.0.0.1')||/\.(mp3|wav|ogg|m4a|opus|flac|aac)$/i.test(u.pathname)?r.abort():r.continue()
  })
  await page.addInitScript(q=>{
    localStorage.setItem('nightshift.settings',JSON.stringify({quality:q,adaptive:false,resolution:8,renderPercent:50,music:0,engine:0,world:0,police:0,ui:0,weather:2,guide:false}))
    HTMLMediaElement.prototype.play=async()=>{}
    // Strict silent fixture: never unlock the audio engine, even if an
    // accidental click targets an audio control or a menu track is added.
    AudioContext.prototype.resume=async()=>{}
  },grade)
  await page.goto(vite.resolvedUrls.local[0]+'?qa')
  await page.click('[data-act="sound"]')
  await page.click('[data-act="free"]')
  await page.waitForFunction(()=>window.nightTest?.state==='driving'&&window.nightTest.view.scene.getActiveIndices()>0,{},{timeout:240000})
  await page.evaluate(async()=>{
    const g=window.nightTest
    g.suspend()
    if(!g.muted||g.audio)throw Error('Visual test must not initialize the game audio engine')
    const {roads}=await import('/shared/roads.ts'),{Weather}=await import('/shared/weather.ts'),{PhotoCamera}=await import('/src/rendering/photoCamera.ts')
    const v=g.view,s=g.session,c=s.player
    const sample=()=>{
      const gl=v.engine._gl
      return {camera:v.camera.position.asArray(),fov:v.camera.fov,shutter:v.lens.shutter,gain:v.lens.gain,rear:v.lens.rearRatio,
        history:v.lens.shutterHistory,depth:v.lens.streetEffects,passes:v.lens.passes.map(p=>[p.name,p.width,p.height]),ready:v.lens.ready,draw:v.engine._drawCalls.current,glError:gl.getError()}
    }
    const road=roads[34]
    const next=()=>new Promise(requestAnimationFrame)
    window.cinemaFixture=async (key,frames)=>{
      if(key==='photo'){
        // The same game-owned photo mode uses this shader and native pose.
        const photo=new PhotoCamera(c,false,false);photo.depth=.2;v.setPhoto(photo)
      } else v.setPhoto(undefined)
      v.look=key==='reverse';v.cameraIndex=key==='cabin'?1:0
      s.weather=new Weather(2)
      const speed=['fast','cabin','reverse','photo'].includes(key)?78:0
      c.reset(road.at(410,3.34));v.snap(c)
      let time=performance.now(),elapsed=[]
      for(let i=0;i<frames;i++){
        c.reset(road.at(410+speed*i/60,3.34));c.speed=speed
        const t=await next(); elapsed.push(t-time);time=t
        v.render(1/60,s.cars,s.weather,undefined,false,0)
      }
      return {...sample(),key,speed,softwareWallMs:elapsed.reduce((a,b)=>a+b,0)/elapsed.length}
    }
  })
  const results=[]
  for(const [key,n] of [['idle',8],['fast',18],['cabin',6],['reverse',5],['photo',6]]){
    const r=await page.evaluate(({key,n})=>window.cinemaFixture(key,n),{key,n})
    assert.equal(r.glError,0,JSON.stringify(r))
    assert.ok(r.ready&&r.draw>0,JSON.stringify(r))
    assert.equal(r.shutter>0,key==='fast'&&grade>0,JSON.stringify(r))
    if(key==='cabin')assert.equal(r.rear>0,grade>0)
    if(key==='photo'||key==='reverse')assert.equal(r.rear,0)
    if(key==='fast'){
      assert.ok(r.fov>results[0].fov)
      assert.equal(r.passes.length,results[0].passes.length)
    }
    await page.screenshot({path:join(out,key+'.png')})
    results.push(r)
    console.log(JSON.stringify(r))
  }
  assert.deepEqual(errors,[])
  await writeFile(join(out,'capture.json'),JSON.stringify({grade,renderer:'SwiftShader (software; not hardware FPS)',results},null,2))
} finally {await browser?.close();await vite.close()}
