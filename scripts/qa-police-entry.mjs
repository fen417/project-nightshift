// Actual game entry, local packaged build, controlled opening pose. No audio
// or external traffic. Poses are QA stimuli, not a claim of a driven pursuit.
import {chromium} from 'playwright-core'
import {build,preview} from 'vite'
import {resolve,join} from 'node:path'
import {mkdir,cp,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=resolve('.'),out=resolve(process.argv[2]||'/tmp/police-entry'),dist=join(out,'.qa-bundle')
await mkdir(out,{recursive:true})
const plugin={name:'local-police-entry-fixture',enforce:'pre',transform(code,id){
 if(id.split('?')[0]!==join(root,'src/main.ts'))return
 return "import {roads as qaRoads} from '../shared/roads';import {Weather as qaWeather} from '../shared/weather';"+code.replaceAll("import.meta.env.DEV && location.search === '?qa'","location.search === '?qa'")+"\nObject.assign(window,{policeQA:{roads:qaRoads,Weather:qaWeather}});"
}}
await build({root,plugins:[plugin],logLevel:'warn',build:{outDir:dist,emptyOutDir:true}})
await cp(join(root,'dist','districts'),join(dist,'districts'),{recursive:true})
const server=await preview({root,configFile:false,build:{outDir:dist},preview:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:1120,height:700},deviceScaleFactor:1});page.setDefaultTimeout(180000)
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)})
 page.on('console',m=>{if(/GL_INVALID|shader compilation|framebuffer.*incomplete/i.test(m.text()))errors.push(m.text().slice(0,300))})
 await page.route('**/*',r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1'||/\.(mp3|wav|ogg|m4a|opus|aac)$/i.test(u.pathname)?r.abort():r.continue()})
 await page.addInitScript(()=>{localStorage.setItem('nightshift.settings',JSON.stringify({quality:1,adaptive:false,resolution:8,renderPercent:50,music:0,engine:0,world:0,police:0,ui:0,weather:0,guide:false}));HTMLMediaElement.prototype.play=async()=>{};AudioContext.prototype.resume=async()=>{}})
 await page.goto(server.resolvedUrls.local[0]+'?qa');await page.locator('[data-act="free"]').waitFor({state:'attached'})
 await page.evaluate(()=>{document.querySelector('[data-act="sound"]').click();document.querySelector('[data-act="free"]').click()})
 await page.waitForFunction(()=>window.nightTest?.state==='driving'&&window.nightTest.view.scene.getActiveIndices()>0,{},{timeout:240000})
 console.log('Actual free drive, Medium startup')
 const result=await page.evaluate(async()=>{
  const g=window.nightTest,v=g.view,s=g.session,sim=s.pursuit,{roads,Weather}=window.policeQA
  g.suspend();if(!g.muted||g.audio)throw Error('Expected silent game')
  const r=roads[24]; s.player.reset(r.at(240,0));v.snap(s.player)
  s.weather=new Weather(0); // reproducible clear night
  for(const c of s.cars.slice(1))c.body.setEnabled(false)
  const u=sim.units.find(u=>u.tier===0);const heavy=sim.units.find(u=>u.tier===2)
  const p=r.at(249,3.3);p.yaw+=Math.PI;u.place(p,0,1,'chase')
  const q=r.at(253,-3.3);q.yaw+=Math.PI;heavy.place(q,0,1,'chase')
  sim.phase='pursuit';sim.heat=215;sim.now=1.4
  const frame=()=>{v.render(1/60,s.cars,s.weather,undefined,false,s.time,undefined,undefined,g.roam)}
  frame();frame();const i=s.cars.indexOf(u.car),j=s.cars.indexOf(heavy.car)
  const batchGeos=sim.units.filter(u=>u.tier===0).map(u=>v.vehicles[s.cars.indexOf(u.car)].frame.getChildMeshes().find(m=>m.name==='unit equipment')?.geometry);const until=performance.now()+30000
  while(performance.now()<until){
    await new Promise(r=>setTimeout(r,160));frame()
    const car=v.vehicles[i];if(car.detailState==='ready'&&car.policeExteriorReady&&car.exterior?.body.isEnabled())break
  }
  frame();v.engine._gl.finish()
  return {state:g.state,grade:v.gfx.traffic,policeSlots:[i,j],selected:[...v.closeTraffic],states:[v.vehicles[i].detailState,v.vehicles[j].detailState],triangles:v.scene.getActiveIndices()/3,glError:v.engine._gl.getError(),renderer:v.engine.getGlInfo().renderer,sharedPoliceBodyGeometries:new Set(batchGeos).size,patrolInstances:batchGeos.length,drawable:v.vehicles[i].policeExteriorReady,bodyEnabled:v.vehicles[i].exterior?.body.isEnabled(),bodyActive:v.scene.getActiveMeshes().data.slice(0,v.scene.getActiveMeshes().length).includes(v.vehicles[i].exterior?.body)}
 })
 console.log(JSON.stringify(result));assert.equal(result.glError,0);assert.equal(result.grade,1);assert.equal(result.selected.length,1);assert.ok(result.selected[0]===result.policeSlots[0]);assert.equal(result.states[0],'ready');assert.equal(result.drawable,true);assert.equal(result.bodyEnabled,true);assert.equal(result.bodyActive,true);assert.ok(result.triangles>0);assert.equal(result.sharedPoliceBodyGeometries,1);assert.ok(result.patrolInstances>1)
 await page.screenshot({path:join(out,'medium-pursuit.png')});assert.deepEqual(errors,[])
 await writeFile(join(out,'entry.json'),JSON.stringify({result,errors,label:'real scene entry, staged units for deterministic QA; not gameplay performance'},null,2))
}finally{await browser.close();await server.close()}
