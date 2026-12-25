import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright-core'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
const port=Number(process.env.NS_PORT||5293)
const server=await createServer({cacheDir:join(tmpdir(),'nightshift-capture-probe-'+port),logLevel:'error',server:{host:'127.0.0.1',port,strictPort:true,hmr:false,watch:null},plugins:[{name:'capture-fixture',configureServer(s){s.middlewares.use('/capture-fixture',(_q,r)=>{r.setHeader('Content-Type','text/html');r.end('<!doctype html><canvas width="320" height="180" style="width:320px;height:180px"></canvas>')})}}]})
let browser
try{
 await server.listen()
 browser=await chromium.launch({headless:true,...process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:'chrome'},args:process.env.NS_SOFTWARE_GL==='1'?['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']:[]})
 const page=await browser.newPage({viewport:{width:320,height:180}});const errors=[]
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'||/GL_INVALID|Framebuffer is incomplete/i.test(m.text()))errors.push(m.text())})
 await page.goto('http://127.0.0.1:'+port+'/capture-fixture')
 const result=await page.evaluate(async()=>{const {probe}=await import('/scripts/capture-probe035.ts');return await probe()})
 console.log(JSON.stringify({result,errors},null,2))
 assert.equal(result.glError,0);assert.deepEqual(errors,[])
 assert.ok(result.nonzero>0,'shadow texture contained real rendered color')
 assert.equal(result.mismatch,0,'compacted versus original shadow map: exact pixels')
 assert.equal(result.reused,0,'stationary map has no repeated passes')
 assert.ok(result.moved>0,'subsequent pose invalidates target')
 assert.deepEqual(result.roadCases,[true,false,false,true])
 if(result.restored){assert.ok(result.restored.captures>0);assert.equal(result.restored.mismatch,0)}
 assert.deepEqual(result.quay,[true,false,true])
 assert.ok(result.compactTris<result.sourceTris)
}finally{await browser?.close();await server.close()}
