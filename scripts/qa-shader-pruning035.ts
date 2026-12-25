// Synthetic WebGL2 pixel parity against an independently checked-out 0.34.0.
// No timing claims: SwiftShader mode is appropriate for correctness only.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'
import { asphalt, city, vehicle, sky } from '../src/rendering/shaders'
const reference = process.env.SHADER_REFERENCE
if (!reference) throw Error('Set SHADER_REFERENCE to the accepted reference checkout path')
const before = await import(pathToFileURL(resolve(reference, 'src/rendering/shaders.ts')).href)
const after = { asphalt, city, vehicle, sky }
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: 'chrome' }),
  args: ['--mute-audio', ...(process.env.NS_SOFTWARE_GL === '1' ?
    ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'] : [])],
})
try {
  const p = await browser.newPage()
  await p.evaluate('globalThis.__name=(target)=>target')
  const result = await p.evaluate(({ before, after }) => {
    const canvas = document.createElement('canvas'), width = 200, height = 128
    canvas.width = width; canvas.height = height
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true })!
    if (!gl) throw Error('No WebGL2')
    const vertex = `#version 300 es
    precision highp float;
    in vec2 pos;
    uniform vec4 geom; // x centre, world height, z centre, extent
    uniform vec4 tags;
    uniform int surface;
    out vec3 P,N,localPoint,sheetNormal;
    out vec4 C,clip;
    out vec2 U;
    out float detailRadius,detailLevel;
    void main(){
      gl_Position=clip=vec4(pos,0.,1.);
      C=tags;
      detailRadius=0.; detailLevel=1.;
      if(surface==0){
        P=vec3(geom.x+pos.x*12.,geom.y,geom.z+pos.y*geom.w);
        N=normalize(vec3(.015,1.,-.04));
        U=vec2(pos.x*12.,geom.z+pos.y*geom.w);
      }else if(surface==1){
        P=vec3(geom.x+pos.x*geom.w,geom.y+pos.y*geom.w,geom.z);
        N=vec3(0.,0.,-1.);
        U=pos*geom.w+geom.w;
      }else if(surface==2){
        localPoint=vec3(pos.x,.7+pos.y*.68,1.8);
        P=localPoint+geom.xyz;
        N=normalize(vec3(pos.x*.4,.2,1.));
        U=pos*.5+.5;
      }else{
        P=vec3(geom.x+pos.x*geom.w,geom.y+pos.y*geom.w,geom.z);
        N=vec3(0.,1.,0.); U=pos*.5+.5;
      }
      sheetNormal=N; if(surface!=2)localPoint=P;
    }`
    function program(fragment: string) {
      const compile = (type: number, s: string) => {
        const sh = gl.createShader(type)!
        gl.shaderSource(sh, s)
        gl.compileShader(sh)
        if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(sh)!)
        return sh
      }
      const a = compile(gl.VERTEX_SHADER, vertex)
      const b = compile(gl.FRAGMENT_SHADER, '#version 300 es\nout highp vec4 qaFragColor;\n' + fragment
        .replace(/\bvarying\b/g, 'in').replace(/\btexture2D\b/g, 'texture').replace(/\bgl_FragColor\b/g, 'qaFragColor'))
      const pr = gl.createProgram()!
      gl.attachShader(pr, a); gl.attachShader(pr, b); gl.linkProgram(pr)
      if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr)!)
      gl.deleteShader(a); gl.deleteShader(b)
      return pr
    }
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1,1,-1,-1,1,1,1]), gl.STATIC_DRAW)
    gl.disable(gl.DITHER)
    // Textures intentionally differ, and cover alpha/spatial values vary across
    // the image so wet, covered and planar contributions don't collapse to zero.
    const textures: Record<string, WebGLTexture> = {}
    const names = ['overhangs','groundLight','carShadow','probeTex','reflection','aggregateTex','atlas','district','horizonTex','bayEnv','backView','livery']
    for(const [i,name] of names.entries()){
      const texture=gl.createTexture()!;textures[name]=texture
      const data=new Uint8Array(64*64*4)
      for(let y=0;y<64;y++) for(let x=0;x<64;x++) {
        const j=(y*64+x)*4
        data[j]=(x*21+y*19+i*59)%256
        data[j+1]=(x*7+y*11+i*17)%256
        data[j+2]=(x*13+y*3+i*71)%256
        data[j+3]=(name==='atlas'?180:215)
      }
      gl.bindTexture(gl.TEXTURE_2D,texture)
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,64,64,0,gl.RGBA,gl.UNSIGNED_BYTE,data)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
    }
    type Kind = keyof typeof after
    type Case = { kind: Kind, quality: number, tag: number, geom: number[], wet: number, cars: number, lamps: number, trim: boolean, overcast?: boolean, mirror?: boolean, roof?: boolean }
    const cases: Case[] = []
    for (let q=0;q<=3;q++){
      for(const [tag,geom,wet,cars,lamps,trim] of [
        [128,[0,0,21,18],.95,1,1,true],
        [128,[0,0,115,100],.95,3,2,true],
        [128,[0,0,30,18],0,2,6,false],
        [3,[310,8,150,70],.78,0,0,false],
        [6,[90,1,80,30],.85,1,3,true],
        [4,[1580,0,760,11],.68,1,0,false],
        [133,[0,0,92,35],.95,8,6,true],
      ] as [number,number[],number,number,number,boolean][]) cases.push({kind:'asphalt',quality:q,tag,geom,wet,cars,lamps,trim})
      for(const tag of [1,13,21,22,23,9,10,0]) cases.push({
        kind:'city',quality:q,tag,geom:[0,19,30,12],wet:.82,cars:2,lamps:2,trim:false,
      })
      for(const tag of [1,2,13,24,6]) cases.push({kind:'vehicle',quality:q,tag,geom:[0,.1,1,1],wet:.86,cars:1,lamps:2,trim:true})
      cases.push({kind:'sky',quality:q,tag:0,geom:[0,60,110,95],wet:0,cars:0,lamps:0,trim:false})
      cases.push({...cases.at(-1)!,overcast:true})
    }
    // Far chimney and façade, close roadway mirror-disabled, and all-filled lamp list.
    cases.push({kind:'city',quality:3,tag:10,geom:[0,24,103,14],wet:.82,cars:0,lamps:6,trim:false})
    cases.push({kind:'asphalt',quality:3,tag:128,geom:[0,0,17,14],wet:.9,cars:0,lamps:0,trim:false,mirror:false})
    const cache=new Map<string,WebGLProgram>()
    function draw(version: 'a'|'b', s: Case){
      const { kind, quality: q, tag, geom, wet, cars, lamps, trim }=s
      const key=version+kind+(q===0?'lite':'full')
      let pr=cache.get(key)
      if(!pr){
        const defs=q===0 && kind!=='sky'?'#define LITE_STREET\n'+(kind==='vehicle'?'#define LITE_VEHICLE\n':''):''
        pr=program(defs+(version==='a'?before:after)[kind])
        cache.set(key,pr)
      }
      gl.useProgram(pr)
      const at=gl.getAttribLocation(pr,'pos')
      gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0)
      const set=(n:string,v:number|number[])=>{
        const l=gl.getUniformLocation(pr!,n);if(l===null)return
        if(typeof v==='number')gl.uniform1f(l,v)
        else if(v.length===2)gl.uniform2fv(l,v)
        else if(v.length===3)gl.uniform3fv(l,v)
        else if(v.length===4)gl.uniform4fv(l,v)
        else gl.uniform4fv(l,v)
      }
      gl.uniform1i(gl.getUniformLocation(pr,'surface'),['asphalt','city','vehicle','sky'].indexOf(kind))
      set('geom',geom)
      set('tags',kind==='asphalt'?[100/255,91/255,tag/255,200]:[.38,.57,.65,tag])
      set('eye',kind==='vehicle'?[0,2,8]:[geom[0],2,0])
      set('airGlow',[.19,.23,.31]);set('fillLight',[.43,.48,.56])
      set('climate',[wet,wet*.6,.35,s.overcast?1:.74])
      set('streetLook',[q>1?1:0,q>0?1:0,q>1?1:0,q>1?1:0])
      set('areaPractical',[.33,.38,.46,q>1?1:0])
      set('airTier',q);set('covered',.14);set('time',23.14)
      set('roadTier',q);set('environmentTier',q);set('weatherTier',q)
      set('hasAggregate',q>1?1:0);set('probeCells',q>0?8:0)
      set('mirrors',q>0&&s.mirror!==false?1:0);set('wetSSR',q>1?1:0)
      set('shadowOrigin',[geom[0],geom[2],0,q>0?68:0]);set('streetRange',140)
      set('driver',[geom[0],5,0,1]);set('beamMount',[.72,0,1.91,.69])
      set('beamPeerA',[geom[0]-2,12,.25,.96825]);set('beamPeerB',[geom[0]+2,-12,0,1])
      set('mountPeerA',[.71,.04,1.92,cars>1?.69:0]);set('mountPeerB',[.71,-.03,1.92,cars>2?.69:0])
      set('tailActivity',[.1,.2,.25,.35]);set('trim',trim?[.15,.35,.65]:[0,0,0])
      set('beaconA',[geom[0]+4,12,.46,.67]);set('beaconB',[geom[0]-4,13,.8,.3])
      set('mirrorCut',[0,0,0,0]);set('detailBlend',[1,0,q,1])
      set('signals',[1,.3,.8,0]);set('damage',[.6,.3,.2,.1]);set('unitPaint',[.5,.2,0,0])
      set('finish',1);set('tint',1);set('roadResidue',[.4,.3,.1,.2]);set('axleFrame',[0,0,1,0])
      set('signalMask',[15,16,0,0]);set('spray',[.5,.3,.2,.15])
      const poses=Array.from({length:8},(_,i)=>i<cars?[geom[0]+(i%3-1)*3,7+i*4,0,1]:[-5000,0,0,1]).flat()
      set('cars[0]',poses)
      const bars=Array.from({length:6},(_,i)=>i<lamps?
        [geom[0]+4-i*2,5,geom[2]+i*3,2,1,0,0,.2,.33,.67,.9,i===3?.0:.87-i*.08]:
        [0,0,0,0,0,0,0,0,0,0,0,0]).flat()
      set('lightBars[0]',bars)
      for(const [i,n] of names.entries()){
        gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,textures[n])
        gl.uniform1i(gl.getUniformLocation(pr,n),i)
      }
      gl.viewport(0,0,width,height)
      gl.clearColor(.125,.125,.125,1);gl.clear(gl.COLOR_BUFFER_BIT)
      gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      const image=new Uint8Array(width*height*4)
      gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,image)
      const error=gl.getError();if(error)throw Error('GL error '+error)
      return image
    }
    const summary=cases.map((s)=>{
      const a=draw('a',s),b=draw('b',s)
      let max=0,sum=0,changed=0,mismatch=0,colored=0
      for(let i=0;i<a.length;i++){
        const d=Math.abs(a[i]-b[i]);max=Math.max(max,d);sum+=d;changed+=+(d>0);mismatch+=+(d>1)
        if(i%4!==3) colored+=+(a[i]!==32)
      }
      return { ...s,max,mean:sum/a.length,changed,mismatch,colored }
    })
    const dbg=gl.getExtension('WEBGL_debug_renderer_info')
    for(const pr of cache.values())gl.deleteProgram(pr)
    return { renderer:dbg&&gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL),summary }
  },{before:{asphalt:before.asphalt,city:before.city,vehicle:before.vehicle,sky:before.sky},after})
  const { summary }=result
  console.log(JSON.stringify(result))
  assert.ok(summary.every(s=>s.colored>1000),'a fixture unexpectedly rendered only background')
  assert.ok(summary.every(s=>s.max<=1 || (s.mismatch<8 && s.mean<.0005)),
    JSON.stringify(summary.filter(s=>s.max>1)))
} finally {await browser.close()}
