// Real game entry + garage renderer. Fixed camera and colors for stock/tuned
// comparison; direct Build assignment is a QA stimulus, not a simulated purchase.
// No remote services, account saves or media playback.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'
import { confirmPilotName } from './driver-entry.mjs'
const output = process.env.CAPTURES || 'tuning-033-qa'
const grade = Number(process.env.QA_GRADE || 2)
const ids = (process.env.QA_CARS || '7,0,6,4').split(',').map(Number)
const server = await createServer({server:{host:'127.0.0.1',port:0,watch:null,hmr:false},logLevel:'error'})
let browser
try {
  await mkdir(output,{recursive:true})
  await server.listen()
  const origin = new URL(server.resolvedUrls.local[0]).origin
  const sw=process.env.NS_SOFTWARE_GL==='1'
  browser=await chromium.launch({
    ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'}),
    headless:true,
    args:['--mute-audio','--disable-dev-shm-usage',...(sw?['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[])]
  })
  const page=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1})
  page.setDefaultTimeout(120_000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  await page.addInitScript((quality)=>{
    localStorage.setItem('nightshift.settings',JSON.stringify({quality,resolution:0,renderPercent:100,music:0,engine:0,world:0,police:0,ui:0}))
    HTMLMediaElement.prototype.play=async()=>{}
  },grade)
  await page.route('**/*',route=>{
    const u=new URL(route.request().url())
    if (u.origin!==origin || (!u.searchParams.has('import') && /\.(mp3|ogg|wav|m4a|aac|flac|opus)$/i.test(u.pathname))) return route.abort()
    return route.continue()
  })
  await page.goto(origin+'/?qa')
  await confirmPilotName(page,'Тюнинг QA')
  const click=act=>page.locator('[data-act="'+act+'"]').first().click()
  await click('freetune')
  await page.locator('.shop.garage-shell').waitFor()
  await click('inspect')
  const ready=async()=> {
    await page.waitForFunction(()=>{
      const v=nightTest.view?.vehicles?.[0]
      return v?.exterior?.body.isReady(true) && v?.exterior?.glass.isReady(true) && v.exterior.body.isEnabled()
    })
    await page.evaluate(async()=>{for(let n=0;n<5;n++) await new Promise(requestAnimationFrame)})
  }
  const zoom=(shape)=>shape==='yarix'?6.3:shape==='suv'||shape==='fastback'?7.6:6.9
  const palette={7:['#ecf2ee','#075cb1'],0:['#2c333d','#d6a14c'],6:['#483374','#1cd1c8'],4:['#6e7750','#d9a659']}
  const views=[['front',-2.39,1.23],['rear',-.819,1.42],['side',-1.61,1.021],['neon',-1.65,.48],['top',-2.16,3.1]]
  const rows=[]
  const hide=await page.addStyleTag({content:'body *:not(canvas):not(:has(canvas)){visibility:hidden!important}'})
  for(const id of ids){
    const shape=await page.evaluate(async(id)=>(await import('/shared/catalog.ts')).models[id].shape,id)
    for(const tuned of [false,true]){
      const meta=await page.evaluate(async({id,tuned,palette})=>{
        const {stock,models}=await import('/shared/catalog.ts')
        const {variants,neonPresets}=await import('/shared/customization.ts')
        const {marks,newLayer}=await import('/shared/garageStudio.ts')
        const b=stock(id)
        const [paint,accent]=palette[id]||[b.paint,b.accent]
        b.paint=paint;b.accent=accent
        if(tuned){
          // Select distinct newly appended styles, avoiding an extreme all-max
          // build. All catalogue variants receive exhaustive geometry tests.
          const pick=(k,n)=>Math.min(variants(id,k)-1,n)
          b.hood=pick('hood',4);b.wing=pick('wing',id===4?3:5)
          b.front=pick('front',4);b.rear=pick('rear',4);b.skirts=pick('skirts',3)
          b.body=pick('body',3);b.rims=pick('rims',id===7?8:id===6?12:4)
          b.neon=Math.min(neonPresets.length-1,id===7?25:id===6?31:24)
          b.sticker=0; b.vinyl=0
          b.layers=[
            {...newLayer(0),motif:Math.min(marks.length-1,25),color:accent,surface:'both',decal:20,placement:{u:-.2,v:0,scale:1.15,angle:8}},
            {...newLayer(1),motif:Math.min(marks.length-1,28),color:'#ffffff',surface:'right',placement:{u:.18,v:0,scale:.86,angle:-12}},
            {...newLayer(2),motif:Math.min(marks.length-1,31),color:accent,surface:'hood',decal:29,placement:{u:0,v:0,scale:.78,angle:0}},
          ]
        }
        nightTest.preview(b)
        const view=nightTest.view
        view.inspectAngle()
        return {id,shape:models[id].shape,tuned,b}
      },{id,tuned,palette})
      await ready()
      for(const [name,orbit,elevation] of views){
        if(!tuned&&['neon','top'].includes(name))continue
        await page.evaluate(({orbit,elevation,zoom,night})=>{
          const v=nightTest.view
          v.inspectAngle();v.orbit=orbit;v.elevation=elevation;v.zoom=zoom;v.night=night
        },{orbit,elevation,zoom:zoom(shape),night:name==='neon'})
        await ready()
        const data=await page.evaluate(()=>{
          const {view,session}=nightTest, v=view.vehicles[0], b=v.exterior.body
          return {id:session.player.build.id,triangles:b.getTotalIndices()/3,
            vertices:b.getTotalVertices(),glass:v.exterior.glass.isEnabled(),
            glError:view.engine._gl.getError(),mode:nightTest.state}
        })
        assert.equal(data.id,id);assert.equal(data.mode,'garage');assert.ok(data.triangles>1000&&data.glass)
        assert.equal(data.glError,0)
        const nameFile=shape+(tuned?'-tuned-':'-stock-')+name+'.png'
        await page.screenshot({path:join(output,nameFile),timeout:120000});console.log('Saved',nameFile)
        rows.push({...meta,...data,view:name,file:nameFile})
      }
    }
  }
  await hide.evaluate(s=>s.remove())
  assert.deepEqual(errors,[])
  await writeFile(join(output,'report.json'),JSON.stringify({grade,rows,errors},null,2))
  console.log(JSON.stringify({grade,frames:rows.length,models:ids,errors}))
}finally{
  await browser?.close()
  await server.close()
}
