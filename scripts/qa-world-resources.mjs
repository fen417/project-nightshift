import {preview} from 'vite';
import {chromium} from 'playwright-core';
import {confirmPilotName} from './driver-entry.mjs';
import assert from 'node:assert/strict';
const web=await preview({configFile:false,logLevel:'error',build:{outDir:'dist'},preview:{host:'127.0.0.1',port:Number(process.env.PORT||5368),strictPort:true}})
const browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHANNEL||'chrome'}),args:['--disable-background-networking',...(process.env.NS_SOFTWARE_GL==='1'?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage']:[])]})
try{
const runs=[]
for(const fallback of [false,true]){
 const p=await browser.newPage({viewport:{width:640,height:360},deviceScaleFactor:1});p.setDefaultTimeout(120000)
 const errors=[], requests=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.on('console',m=>{if(/GL_INVALID|Framebuffer is incomplete/i.test(m.text())||m.type()==='error'&&!/ERR_FAILED|ERR_ABORTED|Failed to load resource/.test(m.text()))errors.push(m.text().slice(-250))})
 p.on('request',r=>{if(r.url().includes('/surfaces/'))requests.push(r.url().split('/').pop())})
 if(fallback)await p.route('**/surfaces/**',r=>r.abort())
 await p.addInitScript(()=>{
   localStorage.setItem('nightshift.settings',JSON.stringify({quality:2,resolution:2,adaptive:false,weather:2,music:0,engine:0,world:0,police:0,ui:0}))
   window.mapAudit=[]
   const hash=arr=>{if(!arr)return '';let h=2166136261;for(const v of arr)h=Math.imul(h^v,16777619);return (h>>>0).toString(16)}
   const W=window.Worker;window.Worker=class extends W{constructor(...a){super(...a);this.addEventListener('message',e=>{const d=e.data;if(d.probeSource)window.mapAudit.push({source:d.probeSource,probes:hash(d.probes),skyline:hash(d.skyline),aggregate:hash(d.aggregate),sizes:[d.probes?.length,d.skyline?.length,d.aggregate?.length]})})}}
 })
 await p.goto('http://127.0.0.1:'+(process.env.PORT||5368)+'/',{waitUntil:'domcontentloaded'})
 await confirmPilotName(p,'World proof')
 await p.locator('[data-act=free]').first().click()
 await p.waitForFunction(()=>window.mapAudit.some(x=>x.sizes[0]&&x.sizes[1]&&x.sizes[2]),{}, {timeout:120000});
 await p.locator('.hud').waitFor()
 const observed=await p.evaluate(()=>({maps:mapAudit,gl:document.querySelector('canvas')?.getContext('webgl2')?.getError(),version:document.querySelector('meta[name=application-version]')?.getAttribute('content')}))
 console.log(JSON.stringify({fallback,requests,observed,errors}))
 assert.deepEqual(errors,[])
 assert.equal(observed.gl,0)
 assert.ok(requests.includes('96.nsg'))
 runs.push(observed.maps.at(-1))
 await p.close()
}
assert.equal(runs[0].source,'pack');assert.equal(runs[1].source,'worker')
assert.deepEqual({...runs[0],source:'worker'},runs[1])
console.log('Baked maps and offline procedural fallback are byte-identical in production Chromium')
} finally{await browser.close();await web.close()}
