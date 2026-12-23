import { browseModel } from './driver-entry.mjs'
// Actual production garage, isolated browser storage, explicit opt-in artifact destination.
// Usage: node scripts/qa-vehicle-finish.mjs before|after <external-folder> [dist-directory]
import { chromium } from 'playwright-core'
import { createServer } from 'node:http'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import { extname, join, resolve } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
const [phase, destination, dist='dist'] = process.argv.slice(2)
if(!['before','after'].includes(phase)||!destination)throw Error('Expected before|after, destination, optional dist.')
const files=new Map()
async function load(base=''){
  for(const dirent of await readdir(join(dist,base),{withFileTypes:true})){
    const name=base+dirent.name
    if(dirent.isDirectory()) await load(name+'/')
    else files.set('/'+name,await readFile(join(dist,name)))
  }
}
await load()
const html=files.get('/index.html')?.toString()??''
const version=html.match(/name="application-version" content="([^"]+)"/)?.[1]
assert.ok(version,'No production release HTML')
const mime={'.js':'text/javascript','.css':'text/css','.html':'text/html','.wasm':'application/wasm','.glb':'model/gltf-binary','.png':'image/png','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.ogg':'audio/ogg'}
const web=createServer((req,res)=>{
  const pathname=new URL(req.url,'http://127.0.0.1').pathname
  const key=pathname==='/'?'/index.html':pathname
  const bytes=files.get(key)
  if(!bytes){res.writeHead(404).end();return}
  res.setHeader('Content-Type',mime[extname(key)]||'application/octet-stream');res.end(bytes)
})
web.listen(0,'127.0.0.1');await once(web,'listening')
let browser
try{
  browser=await chromium.launch({channel:'chrome',headless:true})
  const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1,acceptDownloads:true})
  const errors=[],loads=new Set()
  page.on('pageerror',e=>errors.push(e.message))
  page.on('console', m=>{if(/unable to compile|using built-in vehicle lod|unable to link|fragment shader.*error|error compiling/i.test(m.text()))errors.push(m.text())})
  page.on('response',r=>{if(r.url().includes('.glb')&&r.ok()) loads.add(r.url().split('/').pop())})
  await page.addInitScript(()=>localStorage.setItem('nightshift.settings',JSON.stringify({quality:3,adaptive:false,weather:0,carShadows:true,contactShade:true,wetReflection:true,music:0})))
  await page.goto('http://127.0.0.1:'+web.address().port+'/',{waitUntil:'domcontentloaded',timeout:60000})
  const click=key=>page.locator('[data-act="'+key+'"]').click({timeout:30000})
  const settle=async()=>{await page.waitForTimeout(1900);await page.evaluate(async()=>{for(let i=0;i<8;i++)await new Promise(requestAnimationFrame)})}
  await click('garage')
  const output=resolve(destination,phase);await mkdir(output,{recursive:true})
  const manifest=[]
  for(const entry of [
    {shape:'coupe',id:0,poses:[['front','front',0],['rear','rear',-155]]},
    {shape:'yarix',id:7,poses:[['front','front',0],['front-close','front',-298]]},
    {shape:'volf',id:8,poses:[['front','front',0],['rear','rear',0]]},
    {shape:'verto',id:9,poses:[['front','front',0],['front-close','front',-286]]}
  ]){
    await browseModel(page,entry.id)
    await click('inspect')
    const light=page.locator('[data-act="light"]')
    if((await light.innerText()).includes('Цех'))await light.click()
    for(let spin=0;spin<160 && ![...loads].some(k=>k.startsWith(entry.shape+'-')||k===entry.shape+'.glb');spin++)await page.waitForTimeout(80)
    assert.ok([...loads].some(k=>k.startsWith(entry.shape+'-')||k===entry.shape+'.glb'),'No production GLB for '+entry.shape)
    for(const [name,angle,zoom] of entry.poses){
      await click('angle.'+angle);await settle()
      if(zoom){await page.mouse.move(822,422);await page.mouse.wheel(0,zoom);await settle()}
      const [download]=await Promise.all([page.waitForEvent('download',{timeout:20000}),click('snapshot')])
      const path=join(output,entry.shape+'-'+name+'.png')
      await download.saveAs(path)
      const png=await readFile(path)
      assert.equal(png.readUInt32BE(0),0x89504e47);assert.ok(png.length>100000)
      manifest.push({model:entry.shape,id:entry.id,angle:name,cameraPreset:angle,wheel:zoom,file:path,width:png.readUInt32BE(16),height:png.readUInt32BE(20),bytes:png.length})
      console.log(phase,entry.shape,name,png.length)
    }
    await page.keyboard.press('Escape')
  }
  assert.deepEqual(errors,[])
  await writeFile(join(output,'manifest.json'),JSON.stringify({phase,version,viewport:[1600,900],quality:'Ultra',lighting:'garage-night-bay',profile:'ephemeral',glbs:[...loads],manifest},null,2))
}finally{await browser?.close();web.close()}
