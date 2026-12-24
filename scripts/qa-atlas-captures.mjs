// QA-only non-public fixture. Real menu, HUD, atlas, camera and renderer; controlled road
// poses for repeatable A/B, not evidence that a human drove between the poses.
import assert from 'node:assert/strict'
import { mkdir, writeFile, cp, stat, readFile } from 'node:fs/promises'
import { join, resolve, basename } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer, build, preview } from 'vite'
const out=process.argv[2]
if(!out)throw Error('node scripts/qa-atlas-captures.mjs OUTPUT_DIRECTORY')
const grade=Number(process.env.NS_CAPTURE_GRADE ?? 1), frames=Number(process.env.NS_CAPTURE_FRAMES ?? 32), warmup=Number(process.env.NS_CAPTURE_WARMUP??8)
assert.ok([0,1,2,3].includes(grade)&&frames>0&&warmup>=0)
await mkdir(out,{recursive:true})
const checkout=resolve(process.env.NS_QA_ROOT||'.'), packaged=process.env.NS_QA_PACKAGED==='1'
let server
if(packaged){
  // A temporary bundle uses the normal production transform, with a minimal
  // test-only pose hook enabling exact composition. This bundle is never published.
  const dist=resolve(process.env.NS_QA_BUNDLE||join(out,'.qa-local-bundle'))
  const plugin={name:'nightshift-visual-acceptance-fixture',enforce:'pre',transform(code,id){
    if(id.split('?')[0]!==join(checkout,'src/main.ts'))return
    return "import {roads as qaRoads} from '../shared/roads';import {Weather as qaWeather} from '../shared/weather';"+
      code.replaceAll("import.meta.env.DEV && location.search === '?qa'","location.search === '?qa'")+
      "\nObject.assign(window,{nightQAData:{roads:qaRoads,Weather:qaWeather}});"
  }}
  if(process.env.NS_QA_REUSE!=='1')await build({root:checkout,plugins:[plugin],logLevel:'warn',build:{outDir:dist,emptyOutDir:true}})
  try{
    await stat(join(checkout,'dist','districts'))
    await cp(join(checkout,'dist','districts'),join(dist,'districts'),{recursive:true})
  }catch(e){console.log('Packed detail unavailable in this local fixture; normal procedural fallback',e.message)}
  server=await preview({root:checkout,configFile:false,build:{outDir:dist},preview:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'})
}else{
  server=await createServer({root:checkout,cacheDir:'/tmp/ns-qa-visual-'+basename(checkout),logLevel:'error',
    server:{host:'127.0.0.1',port:0,strictPort:true,hmr:false,watch:null}})
}
let browser
try{
  if(!packaged)await server.listen()
  browser=await chromium.launch({headless:true,
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{}),
    timeout:120000,
    env:{...process.env,XDG_CACHE_HOME:'/tmp/ns-qa-fonts'},
    args:['--mute-audio','--disable-dev-shm-usage','--enable-precise-memory-info',...(process.env.NS_SOFTWARE_GL==='1'?['--ignore-gpu-blocklist','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]})
  const p=await browser.newPage({viewport:{width:1120,height:700},deviceScaleFactor:1})
  p.setDefaultTimeout(180000)
  const errors=[]
  p.on('pageerror',err=>{errors.push(err.message);console.error('PAGEERROR',err.message)})
  p.on('console',m=>{if(m.type()==='error')console.error('CONSOLE',m.text().slice(0,250))})
  await p.route('**/*',route=>{
    const u=new URL(route.request().url())
    if((['http:','https:'].includes(u.protocol)&&u.hostname!=='127.0.0.1')||/\.(mp3|wav|ogg|m4a|opus)$/i.test(u.pathname))return route.abort()
    return route.continue()
  })
  await p.addInitScript(grade=>{localStorage.setItem('nightshift.settings',JSON.stringify({quality:grade,guide:false,adaptive:false,resolution:8,renderPercent:50,music:0,ui:0,engine:0,world:0,police:0,weather:0}));},grade)
  if(process.env.NS_CAPTURE_POLICE==='1'){
    const raw=JSON.parse(await readFile(join(checkout,'tests/fixtures/career-0234-pilot.json'),'utf8')).profile
    Object.assign(raw,{car:0,wanted:0,police:{0:{heat:365,bounty:5130,escapes:3,arrests:1,highest:4,streak:2,milestones:['heat2','heat4']}},policeMilestones:['heat2','heat4']})
    await p.addInitScript(profile=>{localStorage.setItem('nightshift.career-v1',JSON.stringify(profile));HTMLMediaElement.prototype.play=async()=>{};AudioContext.prototype.resume=async()=>{}},raw)
  }
  await p.goto(server.resolvedUrls.local[0]+'?qa')
  await p.locator('[data-act="dossier"]').waitFor({state:'attached'})
  if(process.env.NS_CAPTURE_POLICE==='1'){
    const result=await p.evaluate(()=>{
      const click=action=>{const b=document.querySelector('[data-act="'+action+'"]');if(!b)throw Error('Missing '+action);b.click()}
      const status=()=>({tier:document.querySelector('.police-dossier')?.dataset.tier,claimed:document.querySelectorAll('.police-milestone.claimed').length})
      click('dossier');click('dossier-car.0');const first=status();click('dossier-car.3');const second=status();click('dossier-car.0');
      return {first,second}
    })
    assert.deepEqual(result,{first:{tier:'4',claimed:2},second:{tier:'0',claimed:2}})
    console.log('Police dossier verified on two cars',JSON.stringify(result))
    await p.evaluate(()=>document.querySelector('[data-act="dossier-back"]').click())
  }
  await p.evaluate(()=>{document.querySelector('[data-act="sound"]').click();document.querySelector('[data-act="free"]').click()})
  console.log('Free drive requested')
  try{
    await p.waitForFunction(()=>window.nightTest?.state==='driving' && window.nightTest.view.scene.getActiveIndices()>0,{}, {timeout:240000})
  }catch(error){
    console.error('DRIVE_FAILURE',await p.evaluate(()=>({state:window.nightTest?.state,ui:document.body.innerText.slice(0,700)})))
    await p.screenshot({path:join(out,'startup-failure.png')}).catch(()=>{})
    throw error
  }
  if(process.env.NS_CAPTURE_SKIP_ATLAS!=='1'){
  await p.keyboard.press('m')
  await p.locator('#street-map').waitFor()
  await p.screenshot({path:join(out,'01-atlas.png')})
  try{
    await p.getByRole('button',{name:'Ориентиры',exact:true}).click({timeout:12000})
    const landmark=p.locator('button.spot[aria-label="Люмен · Биржевая площадь"]')
    await landmark.click({timeout:12000})
    await p.locator('[data-scale="start"]').click({timeout:12000})
    await p.screenshot({path:join(out,'01b-lumen-map.png')})
  }catch(e){console.log('Lumen map zoom failed',String(e).slice(0,220))}
  await p.keyboard.press('Escape')
  console.log('Real atlas captured')
  }
  if(process.env.NS_CAPTURE_MANUAL==='1')await p.evaluate(()=>window.nightTest.suspend())
  let scenarios=[
    ['02-lumen-bourse',24,245,0],['03-lumen-rain',24,245,2],['04-lumen-entry',31,83,0],
    ['05-city',0,144,0],['06-port',4,418,0],['07-radiomountain',15,1260,0],['08-airfield',16,2118,0],['09-mirage',14,1325,0]]
  if(process.env.NS_CAPTURE_ONLY)scenarios=scenarios.filter(([name])=>process.env.NS_CAPTURE_ONLY.split(',').includes(name))
  if(process.env.NS_CAPTURE_EXTRA)scenarios.push(...JSON.parse(process.env.NS_CAPTURE_EXTRA))
  const measurements=[]
  for(const [name,ri,s,wet,angle=0] of scenarios){
    console.log('Sampling '+name)
    const result=await p.evaluate(async({ri,s,wet,angle,frames,warmup,manual})=>{
      const {roads,Weather}=window.nightQAData??{...await import('/shared/roads.ts'),...await import('/shared/weather.ts')}
      const g=window.nightTest,v=g.view,sim=g.session,car=sim.player
      if(!roads[ri])throw Error('Unavailable capture road '+ri)
      const pose=roads[ri].at(s)
      pose.yaw+=angle
      sim.weather=new Weather(wet)
      car.reset(pose)
      v.snap(car)
      const next=async()=>{if(manual){v.render(1/60,sim.cars,sim.weather,undefined,false,sim.time,undefined,undefined,g.roam);v.engine._gl.finish();return performance.now()}return new Promise(requestAnimationFrame)}
      for(let k=0;k<warmup;k++)await next()
      const delta=[],calls=[],tris=[],meshes=[]
      let last=await next()
      for(let k=0;k<frames;k++){
        const now=await next();delta.push(now-last);last=now
        calls.push(v.engine._drawCalls.current);tris.push(v.scene.getActiveIndices()/3);meshes.push(v.scene.getActiveMeshes().length)
      }
      const gl=v.engine.getRenderingCanvas().getContext('webgl2'), ext=gl.getExtension('WEBGL_debug_renderer_info')
      const sorted=delta.slice().sort((a,b)=>a-b),avg=xs=>xs.reduce((a,b)=>a+b,0)/xs.length
      return {ri,s,wet,angle,pose:{x:pose.x,z:pose.z,yaw:pose.yaw},renderer:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),
        resolution:[v.engine.getRenderWidth(),v.engine.getRenderHeight()], glError:gl.getError(),
        sampleFrames:frames,meanFps:1000/avg(delta),onePctLowFps:1000/avg(sorted.slice(-Math.ceil(frames*.01))),
        p95ms:sorted[Math.ceil(frames*.95)-1],p99ms:sorted[Math.ceil(frames*.99)-1],over33:delta.filter(t=>t>33).length,over50:delta.filter(t=>t>50).length,
        drawCalls:avg(calls),activeMeshes:avg(meshes),triangles:Math.round(avg(tris)),heapBytes:performance.memory?.usedJSHeapSize??null,
        resident:v.stream.stats(), vehiclePosition:{x:car.x,z:car.z}}
    },{ri,s,wet,angle,frames,warmup,manual:process.env.NS_CAPTURE_MANUAL==='1'})
    assert.ok(result.triangles>0&&result.drawCalls>0&&result.glError===0,JSON.stringify(result))
    await p.screenshot({path:join(out,name+'.png')})
    console.log(name,result.renderer,result.triangles,result.meanFps)
    measurements.push({name,...result})
    await writeFile(join(out,'capture.json'),JSON.stringify({grade,frames,viewport:[1120,700],warmup,fixture:packaged?'packaged-QA-local':'Vite-development',label:'Fixed QA poses from live game; software GL is not hardware FPS; concurrent load is not controlled',measurements,errors},null,2))
  }
  assert.equal(errors.length,0,errors.join('\n'))
} finally {await browser?.close();await server.close()}
