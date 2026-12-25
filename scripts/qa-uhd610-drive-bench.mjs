// Real NIGHTSHIFT dev entry, actual rendered world/physics. Only test controls
// are substituted by a deterministic analog route follower. No teleports.
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { confirmPilotName } from './driver-entry.mjs'
const source=resolve(process.env.BENCH_ROOT||'.')
const label=process.env.BENCH_LABEL||'preopt'
const duration=Number(process.env.BENCH_SECONDS||18)
const web=await createServer({root:source,cacheDir:resolve('.uhd610-vite-cache-'+label),server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
const median=a=>{const s=a.slice().sort((a,b)=>a-b),i=Math.floor(s.length/2);return s.length%2?s[i]:(s[i-1]+s[i])/2}
const p95=a=>a.slice().sort((a,b)=>a-b)[Math.min(a.length-1,Math.ceil(a.length*.95)-1)]
try {
 await web.listen(); browser=await chromium.launch({executablePath:process.env.CHROME_PATH,headless:true,args:['--enable-gpu','--mute-audio']})
 const p=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});p.setDefaultTimeout(120_000)
 const errors=[];p.on('pageerror',e=>errors.push(e.message));p.on('console',e=>{if(e.type()==='error')console.log('CONSOLE',e.text().slice(0,240))})
 await p.addInitScript(()=>{
  let seed=417033; Math.random=()=>{seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return(seed>>>0)/4294967296}
  localStorage.setItem('nightshift.settings',JSON.stringify({quality:1,resolution:0,renderPercent:100,adaptive:false,weather:0,music:0,world:0,engine:0,police:0,ui:0,stats:false,customActive:false}))
  HTMLMediaElement.prototype.play=async()=>{}
  let n=0,tri=0,size,renderer='',prev=performance.now(),armed=false,records=[],wallStart=0,wallEnd=0,from=6,to=24,startPose,endPose,done=false,sp=[]
  for(const [name,count,inst] of [['drawArrays',2],['drawElements',1],['drawArraysInstanced',2,3],['drawElementsInstanced',1,4]]){
   const native=WebGL2RenderingContext.prototype[name];WebGL2RenderingContext.prototype[name]=function(...a){if(!renderer){const d=this.getExtension('WEBGL_debug_renderer_info');renderer=d?this.getParameter(d.UNMASKED_RENDERER_WEBGL):this.getParameter(this.RENDERER)}size=[this.drawingBufferWidth,this.drawingBufferHeight];n++;if(a[0]===this.TRIANGLES)tri+=Math.floor(a[count]/3)*(inst===undefined?1:a[inst]);return native.apply(this,a)}
  }
  const pose=s=>({x:+s.player.x.toFixed(2),z:+s.player.z.toFixed(2),yaw:+s.player.yaw.toFixed(3),speed:+s.player.speed.toFixed(2),distance:+s.distance.toFixed(2),sim:+s.time.toFixed(3)})
  window.benchProbe={arm(start,end){armed=true;from=start;to=end},read(){return{renderer,size,records,wallStart,wallEnd,startPose,endPose,done,speeds:sp}}}
  function tick(t){ const s=window.nightTest?.session;
   if(armed&&!done&&s&&s.time>=from){if(!wallStart){wallStart=t;startPose=pose(s)}else if(n){records.push({dt:t-prev,calls:n,tri});sp.push(s.player.groundSpeed*3.6)}if(s.time>=to){wallEnd=t;endPose=pose(s);done=true}}
   if(n||!armed)prev=t;n=0;tri=0;requestAnimationFrame(tick)
  };requestAnimationFrame(tick)
 })
 await p.route('**/*',route=>{const u=new URL(route.request().url());if(u.origin!==new URL(web.resolvedUrls.local[0]).origin||(!u.searchParams.has('import')&&/\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname)))return route.abort();return route.continue()})
 await p.goto(web.resolvedUrls.local[0]+'?qa');await confirmPilotName(p,'Benchmark');await p.locator('[data-act="free"]').first().click();await p.locator('.hud').waitFor({timeout:180000})
 const setup=await p.evaluate(async(duration)=>{const game=window.nightTest,s=game.session,{ring,angle,clamp}=await import('/shared/roads.ts'),{idle}=await import('/shared/physics.ts'),{settings}=await import('/src/settings.ts');assertDummy();function assertDummy(){if(s.time>3.5)throw new Error('Too late to establish matched start: '+s.time)}
  const drive=()=>{if(s.time<4)return {...idle};const c=s.player,v=Math.max(0,c.speed),near=ring.nearest(c),aim=ring.at(near.s+clamp(6+v*.42,7,20),2.4),err=angle(Math.atan2(aim.x-c.x,aim.z-c.z)-c.yaw),steer=clamp((err-(c.lateral/Math.max(10,v))*.22)*(.9+.00165*v*v),-1,1);let goal=18;
   const curve=Math.abs(angle(ring.at(near.s+27).yaw-ring.at(near.s+4).yaw))/23;goal=Math.min(goal,Math.sqrt(5.4/Math.max(.001,curve)));
   for(const other of s.cars){if(other===c)continue;const x=other.x-c.x,z=other.z-c.z,forward=x*Math.sin(c.yaw)+z*Math.cos(c.yaw),side=x*Math.cos(c.yaw)-z*Math.sin(c.yaw);if(forward>3&&forward<26&&Math.abs(side)<2.2)goal=Math.min(goal,Math.max(1,other.groundSpeed+(forward-10)*.45))}
   return {...idle,gas:clamp((goal-v)*.35)*.8,brake:clamp((v-goal)*.28),steer}}
  game.controls.sample=drive;game.controls.steeringTick=drive;game.controls.consumed=()=>false;window.benchProbe.arm(6,6+duration);return {initialTime:s.time,car:s.player.build.id,camera:game.view.cameraIndex,settings:{quality:settings.quality,renderPercent:settings.renderPercent,adaptive:settings.adaptive,weather:settings.weather},traffic:s.cars.length};
 },duration)
 console.log('BENCH START',label,JSON.stringify(setup));assert.equal(setup.settings.quality,1);assert.equal(setup.settings.renderPercent,100);assert.equal(setup.settings.adaptive,false)
 await p.waitForFunction(()=>window.benchProbe.read().done,undefined,{timeout:300000,polling:500});const data=await p.evaluate(()=>window.benchProbe.read());assert.deepEqual(errors,[]);assert.ok(data.records.length>20);assert.ok(data.endPose.distance>data.startPose.distance+40);
 const result={label,setup,renderer:data.renderer,renderSize:data.size,frames:data.records.length,wallSec:+((data.wallEnd-data.wallStart)/1000).toFixed(2),medianMs:+median(data.records.map(x=>x.dt)).toFixed(2),p95Ms:+p95(data.records.map(x=>x.dt)).toFixed(2),meanFPS:+(data.records.length*1000/(data.wallEnd-data.wallStart)).toFixed(2),medianCalls:median(data.records.map(x=>x.calls)),medianTriangles:median(data.records.map(x=>x.tri)),medianSpeedKmh:+median(data.speeds).toFixed(1),start:data.startPose,end:data.endPose,distance:+(data.endPose.distance-data.startPose.distance).toFixed(1),errors};console.log('BENCH_RESULT',JSON.stringify(result))
} finally{await browser?.close();await web.close()}
