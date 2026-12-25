// Real production menu + WebGL command stream. No dev hooks or altered sim.
// Run sequentially on 0.34 and 0.35 with the same machine and parameters.
import {preview} from 'vite'
import {chromium} from 'playwright-core'
import {confirmPilotName} from './driver-entry.mjs'
import {writeFile,mkdir} from 'node:fs/promises'
import {resolve,join} from 'node:path'
import assert from 'node:assert/strict'
const dist=resolve(process.argv[2]||'dist'),label=process.env.NS_LABEL||'current'
const output=resolve(process.env.NS_OUTPUT||'../qa-graphics035',label)
const [width,height]=(process.env.NS_SIZE||'1280x720').split('x').map(Number)
const frames=Number(process.env.NS_FRAMES||75),warm=Number(process.env.NS_WARM||25),software=process.env.NS_SOFTWARE_GL==='1'
await mkdir(output,{recursive:true})
const server=await preview({configFile:false,logLevel:'error',build:{outDir:dist},preview:{host:'127.0.0.1',port:0,strictPort:true}})
const url=server.resolvedUrls.local[0],origin=new URL(url).origin
let b;const out=[]
const cases=[[0,'free'],[2,'free'],[0,'garage'],[2,'garage'],[3,'garage']].filter(([grade,scene])=>!process.env.NS_SCENES||process.env.NS_SCENES.split(',').includes(grade+'-'+scene))
try{
 b=await chromium.launch({headless:true,...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:process.env.CHANNEL||'chrome'}),args:['--mute-audio','--disable-background-networking','--disable-dev-shm-usage','--enable-precise-memory-info',...(software?['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:['--enable-gpu'])]})
 for(const [grade,scene] of cases){
  const p=await b.newPage({viewport:{width,height},deviceScaleFactor:1});p.setDefaultTimeout(180000)
  const errors=[],tileResponses=[],tileFailures=[],resourceFailures=[]
  p.on('pageerror',e=>errors.push(e.message));p.on('console',m=>{if(/GL_INVALID|Framebuffer is incomplete|Error compiling|Unable to compile|Unable to link/i.test(m.text()))errors.push(m.text().slice(-600))})
  p.on('response',r=>{const path=new URL(r.url()).pathname;if(path.endsWith('.nsg'))tileResponses.push({status:r.status(),path});if(!r.ok()&&/\.(glb|png|webp)$/i.test(path))resourceFailures.push(r.status()+' '+path)})
  p.on('requestfailed',r=>{const path=new URL(r.url()).pathname;if(path.endsWith('.nsg'))tileFailures.push({path,reason:r.failure()?.errorText})})
  await p.route('**/*',route=>{const u=new URL(route.request().url());return u.origin!==origin||/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)?route.abort():route.continue()})
  await p.addInitScript(q=>{
   let seed=417035;Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296}
   localStorage.setItem('nightshift.settings',JSON.stringify({quality:q,resolution:0,renderPercent:100,adaptive:false,weather:2,music:0,engine:0,world:0,police:0,ui:0,stats:false}))
   HTMLMediaElement.prototype.play=async()=>{}
   const api=WebGL2RenderingContext.prototype;let n=0,tri=0,gpu='',size=[],rec=[],on=false,last=0,readyDraw=0,shotPending=false,shot=null
   for(const [key,count,inst] of [['drawArrays',2,null],['drawElements',1,null],['drawArraysInstanced',2,3],['drawElementsInstanced',1,4]]){const old=api[key];api[key]=function(...a){if(!gpu){const ext=this.getExtension('WEBGL_debug_renderer_info');gpu=ext?this.getParameter(ext.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER)}size=[this.drawingBufferWidth,this.drawingBufferHeight];n++;if(a[0]===this.TRIANGLES)tri+=Math.floor(a[count]/3)*(inst===null?1:a[inst]);const result=old.apply(this,a);if(shotPending&&this.getParameter(this.FRAMEBUFFER_BINDING)===null){shotPending=false;shot=this.canvas.toDataURL('image/png')}return result}}
   window.qaProd035={begin(){rec=[];n=tri=0;on=true;last=performance.now()},get(){return{rec,gpu,size,readyDraw,heap:performance.memory?.usedJSHeapSize}},stop(){on=false},requestShot(){shot=null;shotPending=true},shot(){return shot}}
   const tick=t=>{if(n){readyDraw++;if(on)rec.push({dt:t-last,draw:n,tri});last=t;}else if(!on)last=t;n=tri=0;requestAnimationFrame(tick)};requestAnimationFrame(tick)
  },grade)
  await p.goto(url,{waitUntil:'domcontentloaded'});await confirmPilotName(p,'Graphics QA')
  const started=performance.now()
  await p.locator('[data-act='+scene+']').first().click()
  if(scene==='free')await p.locator('.hud').waitFor();else await p.locator('[data-act="tab.style"]').waitFor()
  await p.waitForFunction(()=>window.qaProd035.get().readyDraw>=5);const readyMs=performance.now()-started
  if(scene==='free')await p.keyboard.down('w')
  await p.evaluate(()=>window.qaProd035.begin());await p.waitForFunction(({n})=>window.qaProd035.get().rec.length>=n,{n:warm+frames})
  if(scene==='free')await p.keyboard.up('w')
  const r=await p.evaluate(()=>{window.qaProd035.stop();return {version:document.querySelector('meta[name=application-version]').content,devHook:typeof window.nightTest,glError:document.querySelector('#game').getContext('webgl2').getError(),...window.qaProd035.get()}})
  const stats=x=>{const z=x.sort((a,b)=>a-b);return{mean:z.reduce((s,t)=>s+t,0)/z.length,median:z[Math.floor(z.length*.5)],p95:z[Math.min(z.length-1,Math.ceil(z.length*.95)-1)],max:z[z.length-1]}}
  const rows=r.rec.slice(warm,warm+frames),{rec,...meta}=r
  const result={grade,scene,readyMs,...meta,frames:rows.length,frame:stats(rows.map(x=>x.dt)),draw:stats(rows.map(x=>x.draw)),tri:stats(rows.map(x=>x.tri)),tileResponses,tileFailures,resourceFailures,errors,rows}
  out.push(result)
  await writeFile(join(output,'production.json'),JSON.stringify({label,dist,softwareRequested:software,width,height,frames,warm,out},null,2))
  const {rows:_,...brief}=result;console.log('PROD '+JSON.stringify(brief))
  assert.equal(r.devHook,'undefined');assert.equal(r.glError,0);assert.deepEqual(resourceFailures,[]);assert.deepEqual(errors,[]);assert.deepEqual(r.size,[width,height]);assert.ok(rows.every(x=>x.draw>0&&x.tri>0))
  // Optional editorial evidence after all performance sampling is finished.
  if(process.env.NS_PROD_SHOTS==='1'){
    try{
      // Screenshot only the actual final WebGL canvas, not the DOM/compositor;
      // capture synchronously after the final framebuffer draw, never while
      // recording performance intervals. Avoid stalled software screenshots.
      await p.evaluate(()=>window.qaProd035.requestShot())
      await p.waitForFunction(()=>!!window.qaProd035.shot(),undefined,{timeout:30000})
      const png=await p.evaluate(()=>window.qaProd035.shot())
      assert.ok(png?.startsWith('data:image/png;base64,'))
      await writeFile(join(output,'production-'+grade+'-'+scene+'.png'),Buffer.from(png.split(',')[1],'base64'))
    }catch(e){console.warn('Optional production screenshot unavailable:',String(e).slice(0,200))}
  }
  await p.close()
 }
}finally{await b?.close();await server.close()}
