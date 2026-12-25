// Real production menu: legacy settings, mixed overrides, persistence and
// independent spatial/adaptive resolution. No development hooks.
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'
import {confirmPilotName} from './driver-entry.mjs'
const web=await preview({configFile:false,logLevel:'error',build:{outDir:resolve(process.argv[2]||'dist')},preview:{host:'127.0.0.1',port:0,strictPort:true}})
let browser
try{
 browser=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHANNEL||'chrome'}),args:['--mute-audio','--disable-background-networking','--disable-dev-shm-usage',...(process.env.NS_SOFTWARE_GL==='1'?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]})
 const p=await browser.newPage({viewport:{width:960,height:540},deviceScaleFactor:1})
 p.setDefaultTimeout(120000)
 const errors=[],origin=new URL(web.resolvedUrls.local[0]).origin
 p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/GL_INVALID|Framebuffer is incomplete|Error compiling|Unable to compile|Unable to link/i.test(m.text()))errors.push(m.text().slice(-500))})
 await p.route('**/*',r=>{const u=new URL(r.request().url());return u.origin!==origin||/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)?r.abort():r.continue()})
 await p.addInitScript(()=>{
  if(!localStorage.getItem('nightshift.settings'))localStorage.setItem('nightshift.settings',JSON.stringify({quality:0,resolution:0,adaptive:true,contactShade:true,wetReflection:true,carShadows:true,music:0,engine:0,world:0,police:0,ui:0}))
  HTMLMediaElement.prototype.play=async()=>{}
  // Validate actual uniforms submitted to the WebGL context.
  const api=WebGL2RenderingContext.prototype,get=api.getUniformLocation,send=api.uniform1f,labels=new WeakMap()
  window.qa35Uniforms={}
  api.getUniformLocation=function(program,name){const loc=get.call(this,program,name);if(loc&&['roadTier','weatherTier','wetSSR'].includes(name))labels.set(loc,name);return loc}
  api.uniform1f=function(loc,v){if(loc&&labels.has(loc))window.qa35Uniforms[labels.get(loc)]=v;return send.call(this,loc,v)}
 })
 const click=id=>p.locator('[data-act="'+id+'"]').first().click(), detail=k=>p.locator('[data-detail="'+k+'"]'),opt=k=>p.locator('[data-opt="'+k+'"]')
 const config=async()=>{await p.keyboard.press('Escape');await click('config');await p.locator('summary').filter({hasText:'Детальные настройки'}).click()}
 const enter=async()=>{await click('free');await p.locator('.hud').waitFor({timeout:180000})}
 await p.goto(web.resolvedUrls.local[0]);await confirmPilotName(p,'Graphics QA');await enter();await config()
 assert.equal(await opt('quality').inputValue(),'0')
 assert.equal(await opt('adaptive').isDisabled(),false)
 for(const q of [0,1,2,3]){await opt('quality').selectOption(String(q));assert.equal(await detail('environment').inputValue(),String(q));assert.equal(await detail('ao').isChecked(),q>=2)}
 const independentMSAA=!!await detail('msaa').count()
 if(independentMSAA){
  await opt('quality').selectOption('2')
  assert.equal(await detail('msaa').inputValue(),'0')
  await detail('ao').uncheck();await detail('ssr').uncheck()
  assert.equal(await detail('msaa').inputValue(),'0')
  await detail('msaa').selectOption('1')
  await detail('ao').check();await detail('ao').uncheck()
  assert.equal(await detail('msaa').inputValue(),'1')
 }
 await opt('quality').selectOption('0')
 await detail('ssr').check();await detail('shadow').selectOption('2');await detail('asphalt').selectOption('2');await detail('particles').selectOption('1')
 await detail('fxaa').uncheck();await detail('bloom').check();await detail('ao').check()
 assert.equal(await opt('quality').inputValue(),'4');assert.equal(await detail('environment').inputValue(),'0')
 const verify=async(w,h)=>{
  await p.waitForFunction(([w,h])=>{const c=document.querySelector('#game');return Math.abs(c.width-w)<=1&&Math.abs(c.height-h)<=1},[w,h])
  const s=await p.locator('#game').evaluate(c=>({w:c.width,h:c.height,gl:c.getContext('webgl2').getError()}));assert.equal(s.gl,0);return s
 }
 await opt('resolution').selectOption('2');await verify(960,540);assert.equal(await opt('adaptive').isDisabled(),true)
 await opt('resolution').selectOption('3');await verify(1280,720)
 await opt('resolution').selectOption('8');await opt('renderPercent').fill('75');await verify(720,405)
 await p.keyboard.press('Escape');await click('resume');await p.locator('.hud').waitFor();await verify(720,405)
 await p.waitForFunction(()=>{const x=window.qa35Uniforms;return x.roadTier===2&&x.weatherTier===1&&x.wetSSR===1})
 const uniforms=await p.evaluate(()=>window.qa35Uniforms)
 await p.setViewportSize({width:800,height:600});await verify(600,450)
 await p.reload();await p.locator('[data-act="free"]').waitFor();await enter();await config()
 assert.equal(await opt('quality').inputValue(),'4');assert.equal(await opt('resolution').inputValue(),'8')
 assert.equal(await detail('fxaa').isChecked(),false);assert.equal(await detail('ssr').isChecked(),true)
 assert.equal(await detail('environment').inputValue(),'0');assert.equal(await detail('shadow').inputValue(),'2')
 await verify(600,450)
 await opt('quality').selectOption('0');await opt('resolution').selectOption('0');assert.equal(await opt('adaptive').isDisabled(),false)
 const version=await p.locator('meta[name=application-version]').getAttribute('content')
 assert.deepEqual(errors,[])
 console.log(JSON.stringify({version,legacy:true,independentMSAA,uniforms,customPersisted:true,resolutionModes:['540p','720p','75%','75% resize'],adaptiveDisabledWhenFixed:true,errors}))
}finally{await browser?.close();await web.close()}
