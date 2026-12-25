import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import {createServer} from 'vite'
const web=await createServer({cacheDir:'/tmp/ns33-resize-vite',server:{host:'127.0.0.1',port:0,watch:null,hmr:false},plugins:[{name:'empty-resize-qa',configureServer(server){server.middlewares.use('/framebuffer-resize-qa',(_req,res)=>{res.setHeader('Content-Type','text/html');res.end('<!DOCTYPE html><title>Framebuffer resize QA</title>')})}}]})
let browser
try{
  await web.listen()
  browser=await chromium.launch({...process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'},args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--disable-dev-shm-usage','--mute-audio']})
  const page=await browser.newPage()
  await page.goto(web.resolvedUrls.local[0]+'framebuffer-resize-qa')
  const proof=await page.evaluate(async()=> (await import('/scripts/qa-render-resize-fixture.ts')).framebufferResizeProof())
  assert.notDeepEqual(proof.start,proof.resized,'hardware scale actually resizes canvas')
  assert.ok(proof.before[0]>170&&proof.before[1]>40,'visible prior framebuffer')
  assert.deepEqual(proof.lost.slice(0,3),[0,0,0],'old render→resize ordering blanks entire screen')
  assert.deepEqual(proof.preserved,proof.before,'resize→render retains visible frame')
  assert.equal(proof.glError,0)
  console.log(JSON.stringify(proof))
}finally{await browser?.close();await web.close()}
