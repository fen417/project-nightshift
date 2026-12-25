// Real menu -> View; matched render-only workload after menu entry. No physics speed claim.
// Run the same script on baseline and candidate in sequential, isolated Chrome instances.
// NS_SOURCE=path NS_LABEL=before|after NS_OUTPUT=dir NS_SOFTWARE_GL=1 (correctness only).
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { resolve,join } from 'node:path'
import assert from 'node:assert/strict'
import { confirmPilotName } from './driver-entry.mjs'

const src=resolve(process.env.NS_SOURCE||'.'), label=process.env.NS_LABEL||'current'
const dest=resolve(process.env.NS_OUTPUT||'../qa-graphics035'), [width,height]=(process.env.NS_SIZE||'1280x720').split('x').map(Number)
const software=process.env.NS_SOFTWARE_GL==='1', frames=Number(process.env.NS_FRAMES||60), warmup=Number(process.env.NS_WARM||45)
const shots=process.env.NS_SHOTS!=='0'
assert.ok(/^[a-zA-Z0-9_-]+$/.test(label)&&width>0&&height>0&&frames>0&&warmup>0)
const matrix=[
 {name:'liora-low',q:0,road:0,start:140,weather:2,model:7},
 {name:'liora-high',q:2,road:0,start:140,weather:2,model:7},
 {name:'liora-ultra',q:3,road:0,start:140,weather:2,model:7},
 {name:'liora-moving-low',q:0,road:0,start:140,weather:2,model:7,speed:75},
 {name:'liora-moving-high',q:2,road:0,start:140,weather:2,model:7,speed:75},
 {name:'northrail-high',q:2,road:9,start:220,weather:2,model:0,speed:75},
 {name:'mirage-high',q:2,road:14,start:1325,weather:2,model:0},
 {name:'cape-high',q:2,road:18,start:318,weather:2,model:5},
 {name:'vector-dry-high',q:2,road:16,start:2118,weather:0,model:5},
 {name:'cockpit-high',q:2,road:0,start:140,weather:2,model:7,camera:1},
 {name:'cockpit-ultra',q:3,road:0,start:140,weather:2,model:7,camera:1},
 {name:'garage-high',q:2,road:0,start:0,weather:0,model:7,garage:true},
 {name:'garage-ultra',q:3,road:0,start:0,weather:0,model:5,garage:true},
 {name:'high-ao-ssr-off',q:2,road:0,start:140,weather:2,model:7,extra:{ao:false,ssr:false}},
 {name:'high-bloom-off',q:2,road:0,start:140,weather:2,model:7,extra:{bloom:false}},
].filter(x=>!process.env.NS_SCENES||process.env.NS_SCENES.split(',').includes(x.name))
assert.ok(matrix.length)
const summary=(values)=>{
 const v=values.filter(Number.isFinite).sort((a,b)=>a-b)
 if(!v.length)return null
 return {n:v.length,mean:v.reduce((a,b)=>a+b,0)/v.length,median:v[Math.floor(v.length/2)],p95:v[Math.min(v.length-1,Math.ceil(v.length*.95)-1)],max:v[v.length-1]}
}
await mkdir(join(dest,label),{recursive:true})
const web=await createServer({root:src,cacheDir:join(dest,label,'vite'),server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
const results=[]
try {
 await web.listen()
 const url=web.resolvedUrls.local[0]
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHANNEL||'chrome'}),args:['--mute-audio','--disable-background-networking','--disable-dev-shm-usage','--enable-precise-memory-info',...(software?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--enable-gpu'])]})
 // 4 quality groups allow the city shader/material assets to warm once per group.
 let page, activeGrade=-1, initial, errors=[], failedResources=[]
 for(const c of matrix){
  if(activeGrade!==c.q || !page){
   await page?.close(); activeGrade=c.q; errors=[];failedResources=[]
   page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1}); page.setDefaultTimeout(180000)
   page.on('pageerror',e=>errors.push(e.message))
   page.on('console',m=>{if(/GL_INVALID|Framebuffer is incomplete|Error compiling|Unable to compile|Unable to link/i.test(m.text()))errors.push(m.text().slice(-600))})
   page.on('response',r=>{if(!r.ok()&&/\.(glb|nsg|png|webp)$/i.test(new URL(r.url()).pathname))failedResources.push(r.status()+' '+new URL(r.url()).pathname)})
   await page.addInitScript(q=>{
    let seed=417035; Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296}
    localStorage.setItem('nightshift.settings',JSON.stringify({quality:q,resolution:0,renderPercent:100,adaptive:false,weather:2,music:0,world:0,engine:0,police:0,ui:0,stats:false,customActive:false}))
    HTMLMediaElement.prototype.play=async()=>{}
   },c.q)
   await page.route('**/*',route=>{const u=new URL(route.request().url());return u.origin!==new URL(url).origin||(!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname))?route.abort():route.continue()})
   await page.goto(url+'?qa',{waitUntil:'domcontentloaded'});await confirmPilotName(page,'Graphics QA')
   let t=performance.now()
   await page.locator('[data-act="free"]').first().click();await page.locator('.hud').waitFor({timeout:180000})
   initial=await page.evaluate(async()=>{
    const g=nightTest,v=g.view;v.engine.stopRenderLoop()
    const {settings}=await import('/src/settings.ts'),{namedGraphics}=await import('/src/graphicsProfile.ts'),{Session}=await import('/shared/session.ts'),{stock}=await import('/shared/catalog.ts'),{roads}=await import('/shared/roads.ts'),{Weather}=await import('/shared/weather.ts')
    const gl=v.engine._gl,ext=gl.getExtension('EXT_disjoint_timer_query_webgl2')
    const d=gl.getExtension('WEBGL_debug_renderer_info')
    const renderer=d?gl.getParameter(d.UNMASKED_RENDERER_WEBGL):v.engine.getGlInfo().renderer
    const meter={calls:0,tri:0}
    for(const [name,count,inst] of [['drawArrays',2],['drawElements',1],['drawArraysInstanced',2,3],['drawElementsInstanced',1,4]]){
     const native=gl[name];gl[name]=function(...a){meter.calls++;if(a[0]===gl.TRIANGLES)meter.tri+=Math.floor(a[count]/3)*(inst===undefined?1:a[inst]);return native.apply(this,a)}
    }
    window.audit035={g,v,settings,namedGraphics,Session,stock,roads,Weather,gl,ext,meter,session:null}
    return {renderer,webgl:v.engine.webGLVersion,gpuTimer:!!ext,device:v.engine.getGlInfo(),userAgent:navigator.userAgent,version:document.querySelector('meta[name=application-version]').content}
   })
   initial.menuMs=performance.now()-t
   console.log('DEVICE '+JSON.stringify(initial))
  }
  const r=await page.evaluate(async ({c,frames,warmup,shots})=>{
   const a=window.audit035,{v,settings,namedGraphics,Session,stock,roads,Weather,gl,ext,meter}=a
   const next=()=>new Promise(requestAnimationFrame)
   const p=roads[c.road].at(c.start), garage=!!c.garage
   if(a.session)a.session.dispose()
   const s=a.session=new Session(stock(c.model),settings.mode,c.weather,undefined,!garage,p)
   // Fixed reference on each case; camera yaw/tilt, rain and city clock follow
   // a known frame count. Full traffic is generated deterministically in Session.
   Object.assign(settings,{quality:c.q,customActive:!!c.extra,customRecipe:{...namedGraphics(c.q),...(c.extra||{})},resolution:0,renderPercent:100,adaptive:false,weather:c.weather})
   v.quality();v.resize();v.cameraIndex=c.camera||0;v.inspect(false);v.stream.reset();v.use(s.cars,garage,s.pursuit,s.runs.length,s)
   v.cutTo(s.player,s.weather);v.endReplay(12)
   const w=new Weather(c.weather), fixed=1/60
   const render=(dt=fixed)=>{
    v.engine.beginFrame();try{v.render(dt,s.cars,w,undefined,garage,12+v.clock,undefined,undefined,undefined)}finally{v.engine.endFrame()}
   }
   // Wait for actual visible car and scene shaders; static warmup increments a
   // synthetic fixed clock, never uses wall delta.
   for(let i=0;i<warmup;i++){await next();render()}
   const before=v.scene.getActiveMeshes()
   if(!before.length||!v.lens.ready||!v.vehicles[0]?.exterior)throw Error('Scene not ready: '+JSON.stringify({active:before.length,lens:v.lens.ready,exterior:!!v.vehicles[0]?.exterior}))
   const rows=[],gpu=[],pending=[];let invalidQueries=0,last=await next()
   const poll=()=>{
    if(!ext)return
    const invalid=gl.getParameter(ext.GPU_DISJOINT_EXT)
    while(pending.length&&(invalid||gl.getQueryParameter(pending[0].q,gl.QUERY_RESULT_AVAILABLE))){
     const {q,index}=pending.shift()
     if(!invalid)gpu.push({index,ms:gl.getQueryParameter(q,gl.QUERY_RESULT)/1e6})
     else invalidQueries++
     gl.deleteQuery(q)
    }
   }
   for(let i=0;i<frames;i++){
    const now=await next(), delta=now-last;last=now
    if(c.speed){s.player.reset(roads[c.road].at(c.start+c.speed*i*fixed));v.capture(s.cars)}
    poll();meter.calls=meter.tri=0
    let q=null;if(ext&&pending.length<8){q=gl.createQuery();gl.beginQuery(ext.TIME_ELAPSED_EXT,q)}
    const t=performance.now()
    try{render()}finally{if(q){gl.endQuery(ext.TIME_ELAPSED_EXT);pending.push({q,index:i})}}
    const cpu=performance.now()-t,st=v.stream.stats()
    rows.push({dt:delta,cpu,draw:meter.calls,tri:meter.tri,active:v.scene.getActiveMeshes().length,candidates:v.scene.getActiveMeshCandidates().length,queued:st.queued,upload:st.lastUploadMs,resident:st.resident})
   }
   // Resolve only available queries, bounded drain, never block on incomplete
   // QUERY_RESULT and never synchronize the GPU inside the performance loop.
   for(let i=0;i<20&&pending.length;i++){await next();poll()}
   for(const {q} of pending)gl.deleteQuery(q)
   const meshes=v.scene.getActiveMeshes(), meshGroups={}
   for(let i=0;i<meshes.length;i++){const m=meshes.data[i];meshGroups[m.name]=(meshGroups[m.name]||0)+(m.getTotalIndices?.()||0)/3}
   const pose={x:s.player.x,z:s.player.z,y:s.player.y,yaw:s.player.yaw,camera:[v.camera.position.x,v.camera.position.y,v.camera.position.z],rotation:[v.camera.rotation.x,v.camera.rotation.y,v.camera.rotation.z]}
   const result={c,pose,render:[v.engine.getRenderWidth(),v.engine.getRenderHeight()],settings:{quality:settings.quality,adaptive:settings.adaptive,customActive:settings.customActive,customRecipe:settings.customRecipe},cars:s.cars.length,rows,gpu,invalidQueries,pendingQueries:pending.length,meshGroups,heapMB:performance.memory?Math.round(performance.memory.usedJSHeapSize/1048576):null,allMeshes:v.scene.meshes.length,resident:v.stream.stats(),materials:v.scene.materials.length,textures:v.scene.textures.length,targets:v.scene.customRenderTargets.map(t=>({name:t.name,size:t.getSize(),refresh:t.refreshRate,eligible:t.renderList?.length})),passes:v.lens.passes.map(p=>({name:p.name,w:p.width,h:p.height,samples:p.samples})),glError:gl.getError()}
   // Readback explicitly AFTER perf sampling. Use a render on the same pose
   // without advancing simulation so screenshot geometry matches.
   if(shots){render(0);result.png=v.engine.getRenderingCanvas().toDataURL('image/png')}
   return result
  },{c,frames,warmup,shots})
  const {png,rows,gpu,...meta}=r
  if(shots){assert.ok(png.startsWith('data:image/png;base64,'));const bytes=Buffer.from(png.split(',')[1],'base64');assert.ok(bytes.length>5000);await writeFile(join(dest,label,c.name+'.png'),bytes)}
  const rec={...meta,frame:summary(rows.map(x=>x.dt)),cpu:summary(rows.map(x=>x.cpu)),gpu:summary(gpu.map(x=>x.ms)),draw:summary(rows.map(x=>x.draw)),triangles:summary(rows.map(x=>x.tri)),active:summary(rows.map(x=>x.active)),raw:rows,gpuRaw:gpu,errors:[...errors],failedResources:[...failedResources]}
  results.push(rec)
  const {raw,gpuRaw,meshGroups,...brief}=rec;console.log('SAMPLE '+JSON.stringify(brief))
  await writeFile(join(dest,label,'results.json'),JSON.stringify({label,source:src,width,height,softwareRequested:software,device:initial,frames,warmup,results},null,2))
  assert.deepEqual(errors,[]);assert.deepEqual(failedResources,[]);assert.equal(r.glError,0);assert.equal(r.rows.length,frames);assert.ok(r.rows.every(x=>x.draw>0&&x.tri>0));assert.deepEqual(r.render,[width,height])
 }
 await page?.close()
}finally{await browser?.close();await web.close()}
