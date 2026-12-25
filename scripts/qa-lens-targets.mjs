// Focused real WebGL postprocess regression test with deterministic lit scene.
// The fixed scene isolates clear and sample behavior from vehicle/weather time.
import { createServer } from 'vite'
import { chromium } from 'playwright-core'
import { writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const source = `
import {Engine} from '@babylonjs/core/Engines/engine';
import {Scene} from '@babylonjs/core/scene';
import {FreeCamera} from '@babylonjs/core/Cameras/freeCamera';
import {Vector3} from '@babylonjs/core/Maths/math.vector';
import {Color3,Color4} from '@babylonjs/core/Maths/math.color';
import {MeshBuilder} from '@babylonjs/core/Meshes/meshBuilder';
import {StandardMaterial} from '@babylonjs/core/Materials/standardMaterial';
import {Lens} from '/src/rendering/lens.ts';
import {settings} from '/src/settings.ts';
import {namedGraphics} from '/src/graphicsProfile.ts';
const canvas=document.querySelector('canvas');
const e=new Engine(canvas,false,{antialias:false,alpha:false,stencil:false,preserveDrawingBuffer:false});
const scene=new Scene(e);scene.clearColor=new Color4(.03,.02,.05,1);
const camera=new FreeCamera('lens lab',new Vector3(0,3,-10),scene);camera.setTarget(new Vector3(0,0,3));camera.minZ=.1;camera.maxZ=180;
const light=(name,color)=>{const m=new StandardMaterial(name,scene);m.disableLighting=true;m.emissiveColor=Color3.FromArray(color);return m};
for(const [i,x,z,color] of [[0,-4,1,[1,.06,.02]],[1,1,3,[.09,1,.85]],[2,4,7,[1,.86,.14]],[3,0,10,[.27,.4,.6]]]){
 const m=MeshBuilder.CreateBox('box'+i,{height:3,width:2,depth:2},scene);m.position.set(x,1.5,z);m.material=light('lit'+i,color);
}
const floor=MeshBuilder.CreateGround('road',{width:30,height:60},scene);floor.position.z=12;floor.material=light('floor',[.12,.15,.2]);
const lens=new Lens(e,camera,null);let clr=0;const gl=e._gl,original=gl.clear.bind(gl);gl.clear=(...a)=>{clr++;return original(...a)};
const paint=()=>{clr=0;scene.render();const w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,a=new Uint8Array(w*h*4);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);return{a,clr,w,h,img:canvas.toDataURL('image/png')}};
window.runLensLab=async (grade,extra,size)=>{
 if (size) e.setSize(size[0],size[1],true);
 Object.assign(settings,{quality:grade,customActive:!!Object.keys(extra).length,customRecipe:{...namedGraphics(grade),...extra}});
 lens.configure(grade);lens.update(0,false,0,0,0,false,0,.2,0);
 for(let i=0;i<40;i++){scene.render();if(i>=2&&lens.ready)break;await new Promise(r=>setTimeout(r,30));}
 if(!lens.ready)throw Error('not ready');
 const viewport={},mons=lens.passes.map(p=>[p,p.onBeforeRenderObservable.add(()=>viewport[p.name]=Array.from(gl.getParameter(gl.VIEWPORT)))]);
 const first=paint(),budget=lens.passBudget;

 const final=lens.passes.find(p=>p.name==='Lens');
 let parity=null,reference=null,optimized=null;
 if(lens.passes.length>1){
  const observers=lens.passes.slice(1).map(p=>[p,p.onActivateObservable.add(()=>p.autoClear=true)]);
  paint();const a=paint();reference=a.img;
  for(const [p,o] of observers)p.onActivateObservable.remove(o);
  paint();const b=paint();optimized=b.img;
  let d=0,max=0,sum=0,visible=0;for(let i=0;i<a.a.length;i++){const q=Math.abs(a.a[i]-b.a[i]);if(q)d++;max=Math.max(q,max);sum+=q;if(i%4!==3&&a.a[i]>8)visible++}
  parity={channels:d,max,mean:sum/a.a.length,referenceClears:a.clr,optimizedClears:b.clr,visible};
 }
 for(const [p,o] of mons)p.onBeforeRenderObservable.remove(o);
 const wanted=extra.msaa===1?2:extra.msaa===2?4:1;
 const format=lens.hdr?gl.RGBA16F:gl.RGBA8;
 const color=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,format,gl.SAMPLES));
 const depth=Array.from(gl.getInternalformatParameter(gl.RENDERBUFFER,gl.DEPTH_COMPONENT24,gl.SAMPLES));
 const expected=lens.streetEffects.depthContact||lens.streetEffects.wetSSR?1:
  ([wanted,...wanted===4?[2]:[],1].find(n=>n===1||color.includes(n)&&depth.includes(n)&&n<=e.getCaps().maxMSAASamples)??1);
 return {grade,extra,budget,viewport,parity,samples:lens.passes[0].samples,expected,error:gl.getError(),reference,optimized,dimensions:[first.w,first.h]};
}
window.labReady=true;
`
const server = await createServer({
  cacheDir: process.env.NS_LENS_CACHE || 'node_modules/.vite-lens-targets',
  logLevel: 'error',
  server: { host: '127.0.0.1', port: 5289, strictPort: true, watch: null, hmr: false },
  plugins: [
    {
      name: 'qa-lab',
      enforce: 'pre',
      resolveId(id) {
        if (id === '/__lens_lab.js') return '\0__lens_lab.js'
      },
      load(id) {
        if (id === '\0__lens_lab.js') return source
      },
      configureServer(s) {
        s.middlewares.use((req, res, next) => {
          if (req.url === '/lenslab') {
            res.setHeader('Content-Type', 'text/html')
            res.end(
              '<canvas width="320" height="180" style="width:320px;height:180px"></canvas><script type="module" src="/__lens_lab.js"></script>',
            )
            return
          }
          next()
        })
      },
    },
  ],
})
let b
try {
  await server.listen()
  b = await chromium.launch({
    ...(process.env.CHROME_PATH
      ? { executablePath: process.env.CHROME_PATH }
      : { channel: process.env.CHANNEL || 'chrome' }),
    headless: true,
    args: [
      '--no-sandbox',
      ...(process.env.NS_SOFTWARE_GL === '1'
        ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        : []),
    ],
  })
  const p = await b.newPage({ viewport: { width: 320, height: 180 } }),
    errs = []
  p.on('pageerror', (e) => {
    errs.push(e.message)
    console.error(e.message)
  })
  p.on('console', (m) => {
    if (m.type() === 'error' || /GL_INVALID|feedback loop/i.test(m.text())) {
      errs.push(m.text())
      console.error(m.text())
    }
  })
  await p.goto('http://127.0.0.1:5289/lenslab')
  await p.waitForFunction(() => window.labReady)
  const all = []
  for (const [g, extra, size] of [
    [0, {}],
    [2, {}],
    [3, {}],
    [2, { bloom: false }],
    [2, { ao: false, ssr: false }],
    [2, { ao: false, ssr: false, msaa: 1 }],
    [2, { ao: false, ssr: false, msaa: 2 }],
    [2, { msaa: 2 }],
    [2, { fxaa: false }],
    [2, {}],
    [3, {}, [400, 224]],
    [0, {}, [320, 180]],
  ]) {
    const r = await p.evaluate(([g, ex, size]) => runLensLab(g, ex, size), [g, extra, size])
    const { reference, optimized, ...row } = r
    console.log(JSON.stringify(row))
    assert.equal(row.error, 0)
    assert.equal(row.samples, row.expected)
    assert.deepEqual(row.viewport.Lens.slice(2), row.dimensions)
    if (row.parity) {
      assert.ok(row.parity.max <= 1, JSON.stringify(row.parity))
      assert.ok(row.parity.visible > 1000)
      assert.ok(row.parity.referenceClears > row.parity.optimizedClears)
    }
    all.push(row)
  }
  assert.deepEqual(errs, [])
  if (process.env.NS_LENS_OUTPUT) {
    mkdirSync(process.env.NS_LENS_OUTPUT, { recursive: true })
    writeFileSync(process.env.NS_LENS_OUTPUT + '/synthetic.json', JSON.stringify(all, null, 2))
  }
} finally {
  await b?.close()
  await server.close()
}
