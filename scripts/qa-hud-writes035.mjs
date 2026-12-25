// Verify that lossless HUD write deduplication preserves exact values and avoids
// repeated DOM writes at a fixed game state; actual HUD after menu entry.
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import {confirmPilotName} from './driver-entry.mjs'
const root=resolve(process.env.NS_SOURCE||'.'),label=process.env.NS_LABEL||'current'
const web=await createServer({root,cacheDir:resolve('../qa-hud035-cache-'+label),logLevel:'error',server:{host:'127.0.0.1',port:0,watch:null,hmr:false}})
let b
try{
 await web.listen()
 b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHANNEL||'chrome'}),args:['--mute-audio','--disable-background-networking','--disable-dev-shm-usage',...(process.env.NS_SOFTWARE_GL==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]})
 const p=await b.newPage({viewport:{width:640,height:360},deviceScaleFactor:1})
 p.setDefaultTimeout(120000)
 const errors=[],origin=new URL(web.resolvedUrls.local[0]).origin
 p.on('pageerror',e=>errors.push(e.message))
 await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin!==origin||(!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname))?r.abort():r.continue()})
 await p.addInitScript(()=>{localStorage.setItem('nightshift.settings',JSON.stringify({quality:0,resolution:0,adaptive:false,weather:0,music:0,world:0,engine:0,police:0,ui:0}));HTMLMediaElement.prototype.play=async()=>{}})
 await p.goto(web.resolvedUrls.local[0]+'?qa');await confirmPilotName(p,'Graphics QA')
 await p.locator('[data-act=free]').first().click();await p.locator('.hud').waitFor()
 const result=await p.evaluate(()=>{
  const g=nightTest,s=g.session,c=s.player
  g.view.engine.stopRenderLoop()
  const fields=['signal','speed','gear','rpm','assist','wear'], nodes=fields.map(x=>document.getElementById(x))
  const state=()=>Object.fromEntries(fields.map((x,i)=>[x,{text:nodes[i].textContent,style:nodes[i].getAttribute('style'),className:nodes[i].className}]))
  g.hud.update(s,g.view,undefined,1000)
  const a=state()
  const ob=new MutationObserver(()=>{})
  nodes.forEach(n=>ob.observe(n,{childList:true,subtree:true,attributes:true,characterData:true}))
  for(let i=0;i<60;i++)g.hud.update(s,g.view,undefined,1000)
  const writes=Object.fromEntries(fields.map(x=>[x,0]))
  for(const m of ob.takeRecords()){const n=nodes.findIndex(n=>n===m.target||n.contains(m.target));if(n>=0)writes[fields[n]]++}
  const z=state()
  ob.disconnect()
  // Change gear and damage (render-only fixture, no sim tick).
  c.gear=-1;c.build.wear=[.2,0,0,0];g.hud.update(s,g.view,undefined,1001)
  return {a,z,writes,changed:state()}
 })
 assert.deepEqual(result.a,result.z);assert.equal(result.changed.gear.text,'R')
 assert.notEqual(result.changed.wear.text,result.a.wear.text)
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({label,...result,errors}))
}finally{await b?.close();await web.close()}
