import { build, preview } from 'vite'
import { chromium } from 'playwright-core'
import { resolve,join } from 'node:path'
import { mkdir,writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
const root=resolve(process.env.NS_QA_ROOT||'.'),out=resolve(process.argv[2]||'/tmp/police-showcase')
await mkdir(out,{recursive:true})
const dist=join(out,'.fleet-bundle')
await build({root,logLevel:'warn',build:{outDir:dist,emptyOutDir:true,rollupOptions:{input:join(root,'scripts','qa-police-models.html')}}})
const server=await preview({root,configFile:false,build:{outDir:dist},preview:{host:'127.0.0.1',port:0,strictPort:true},logLevel:'error'})
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_PATH||'/tmp/chromium',args:['--no-sandbox','--mute-audio','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']})
try{
 const page=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1});page.setDefaultTimeout(90000)
 const errors=[];page.on('pageerror',e=>{errors.push(e.message);console.log('PAGEERROR',e.message)});page.on('console',m=>{if(m.type()==='error')console.log('CONSOLE',m.text().slice(0,300))})
 await page.route('**/*',r=>{const u=new URL(r.request().url());return u.hostname!=='127.0.0.1' || /\.(mp3|wav|ogg|m4a|aac|opus)$/i.test(u.pathname)?r.abort():r.continue()})
 await page.goto(server.resolvedUrls.local[0]+'scripts/qa-police-models.html')
 await page.waitForFunction(()=>typeof window.fleetQA==='function',{},{timeout:90000})
 const frames=[]
 for(const tier of (process.env.NS_FLEET_TIERS||'0,1,2,3,4').split(',').map(Number)){
  for(const side of ['front','side']){
   const r=await page.evaluate(({tier,side})=>window.fleetQA(tier,side,2,false),{tier,side});assert.ok(r.glError===0&&r.triangles>0&&r.draws>0,JSON.stringify(r))
   await page.screenshot({path:join(out,`${tier}-${side}.png`)});frames.push(r);console.log(JSON.stringify(r));
  }
 }
 const r=await page.evaluate(()=>window.fleetQA(2,'front',2,true));await page.screenshot({path:join(out,'2-active.png')});frames.push(r)
 const q=await page.evaluate(()=>window.fleetQA(2,'front',0,false));await page.screenshot({path:join(out,'2-proxy.png')});frames.push(q)
 assert.deepEqual(errors,[]);await writeFile(join(out,'frames.json'),JSON.stringify({fixture:'real project mesh and WebGL shaders in isolated studio; not game city or GPU FPS',frames,errors},null,2))
}finally{await browser.close();await server.close()}
