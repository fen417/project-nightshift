import {chromium} from 'playwright-core'
import {createServer} from 'vite'
import {confirmPilotName} from './driver-entry.mjs'
import {mkdirSync,writeFileSync} from 'node:fs'
const dir=process.argv[2], perf=process.argv.includes('--perf')
mkdirSync(dir,{recursive:true})
const web=await createServer({server:{host:'127.0.0.1',port:5198,strictPort:true,watch:null,hmr:false},logLevel:'error'})
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--enable-gpu','--use-angle=d3d11','--disable-background-timer-throttling']})
try{
 await web.listen()
 const page=await browser.newPage({viewport:{width:perf?1280:960,height:perf?720:540},deviceScaleFactor:1})
 page.setDefaultTimeout(150000)
 page.on('pageerror',e=>console.error('page',e.message))
 page.on('console',m=>{if(m.type()==='error')console.error('console',m.text().slice(0,200))})
 await page.addInitScript(()=>localStorage.setItem('nightshift.settings',JSON.stringify({quality:2,adaptive:false,weather:0,mode:'Balanced',music:0})))
 await page.goto('http://127.0.0.1:5198/?qa')
 await confirmPilotName(page)
 console.log('pilot')
 await page.click('[data-act="garage"]')
 await page.waitForFunction(()=>window.nightTest?.state==='garage')
 const gpu=await page.evaluate(async()=>{
   const g=window.nightTest
   g.view.engine.stopRenderLoop()
   g.muted=true
   const {stock}=await import('/shared/catalog.ts')
   const {roads,offset,ground}=await import('/shared/roads.ts')
   const {idle}=await import('/shared/physics.ts')
   const {lanePose}=await import('/shared/roadGraph.ts')
   const {laneCentre}=await import('/shared/traffic/paths.ts')
   const {settings}=await import('/src/settings.ts')
   window.config={stock,roads,offset,ground,idle,lanePose,laneCentre,settings}
   return [g.view.engine.getGlInfo(),settings.quality,settings.renderPercent]
 })
 console.log('ready',gpu)
 if(perf){
   const data=await page.evaluate(async()=>{
     const g=window.nightTest,{stock,roads,idle}=window.config
     const point=roads[16].at(1950)
     await g.start(stock(6),undefined,false,undefined,undefined,point)
     const s=g.session
     g.controls.sample=()=>({...idle,gas:1})
     const engine=g.view.engine
     const frames=[],speeds=[]
     let last=0,elapsed=0
     const sample=()=>{const t=performance.now();g.frame();if(last){frames.push(t-last);speeds.push(s.player.groundSpeed)}last=t;elapsed++}
     engine.runRenderLoop(sample)
     await new Promise(resolve=>{const timer=setInterval(()=>{if(elapsed>=170){clearInterval(timer);resolve()}},25)})
     engine.stopRenderLoop()
     return {frames:frames.slice(35),speeds:speeds.slice(35),time:s.time,cars:s.cars.length,size:[g.canvas.width,g.canvas.height],quality:window.config.settings.quality}
   })
   const times=data.frames.slice().sort((a,b)=>a-b)
   const result={gpu,...data,fps:1000*times.length/times.reduce((s,v)=>s+v,0),p95:times[Math.ceil(.95*times.length)-1]}
   writeFileSync(dir+'/perf.json',JSON.stringify(result,null,2))
   console.log(result.fps,result.p95,result.size,data.time)
 }else{
 for(const scene of ['slope','flat','steer','traffic']){
  const meta=await page.evaluate(async scene=>{
    const g=window.nightTest,{stock,roads,offset,ground,idle,lanePose,laneCentre}=window.config
    const hill=scene==='slope',traffic=scene==='traffic',steer=scene==='steer'
    const road=hill?18:16
    const station=hill?610:2500
    const p=roads[road].at(station,hill?-3.2:traffic?laneCentre(16):0)
    if(hill)p.yaw+=Math.PI
    const place=offset(p,0,hill?-7:-17)
    await g.start(stock(6),undefined,false,undefined,undefined,place)
    const s=g.session,a=s.player
    const driver=s.traffic.drivers.find(d=>d.c.build.id===(traffic?4:0)&&d.c.build.service===undefined)??s.traffic.drivers.find(d=>d.c.build.id===(traffic?4:0))
    const b=driver.c
    const pair=!steer&&!traffic
    if(pair){s.traffic.dispatch(b);b.reset({...offset(p,0,hill?7:12),yaw:p.yaw+Math.PI})}
    if(traffic){
      Object.assign(driver,{ri:16,road:roads[16],s:station+10,dir:1,lane:laneCentre(16),next:undefined,crossing:undefined,pass:undefined,approach:undefined,cruise:.68})
      b.reset(lanePose(driver,driver.lane))
      b.speed=40/3.6
    }
    const launch=(c,k)=>{
      const v=k/3.6,h=d=>{const pt=offset(c,0,d);return ground(pt.x,pt.z)}
      c.speed=v;c.tires.forEach(t=>t.speed=v)
      c.body.setLinvel({x:v*Math.sin(c.yaw),y:v*(h(.5)-h(-.5)),z:v*Math.cos(c.yaw)},true)
    }
    if(!traffic)for(let t=0;t<70;t++){
      if(pair)b.before(idle,0)
      s.tick(idle)
      if(pair)b.after()
    }
    launch(a,hill?100:200)
    if(pair)launch(b,hill?100:40)
    g.view.snap(a);g.acc=0
    g.controls.sample=()=>idle
    const tick=s.tick.bind(s)
    let k=0
    const track=[]
    s.tick=()=>{
      if(pair)b.before(idle,0)
      tick(steer?{...idle,steer:k>=8&&k<23?.95:k>=66&&k<81?-.95:0}:idle)
      if(pair)b.after()
      track.push([k,a.x,a.y,a.z,a.speed,a.collision,b.x,b.y,b.z,b.speed])
      k++
    }
    window.takeFrame=(steps)=>{
      const e=g.view.engine
      g.previous=performance.now()-steps*10-.05;g.acc=0
      e.beginFrame();g.frame();e.endFrame()
      return k
    }
    window.track=track
    return [a.spec.name,b.spec.name,a.x,a.z,b.x,b.z]
  },scene)
  console.log(scene,meta)
  const step=scene==='slope'?2:scene==='steer'?4:3
  const n=scene==='slope'?42:scene==='steer'?44:46
  for(let i=0;i<n;i++){
    const k=await page.evaluate(x=>window.takeFrame(x),step)
    if(k!==(i+1)*step)console.warn('ticks',k,i)
    await page.screenshot({path:dir+'/'+scene+'-'+String(i).padStart(3,'0')+'.jpg',type:'jpeg',quality:92})
  }
  const track=await page.evaluate(()=>window.track)
  console.log('max hit',Math.max(...track.map(t=>t[5])),track.at(-1))
  writeFileSync(dir+'/'+scene+'.json',JSON.stringify({meta,track,gpu}))
 }
 }
}finally{await browser.close();await web.close()}
