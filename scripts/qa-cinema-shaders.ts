// Lightweight shader-link and pixel-curve check. This is not a game/FPS test:
// it draws a 160x96 synthetic colour strip, with no world, music or audio.
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { chromium } from 'playwright-core'
import { Effect } from '@babylonjs/core/Materials/effect'
import '../src/rendering/lens'
import { sky, lib } from '../src/rendering/shaders'
import { fallingRainVertex, fallingRainFragment } from '../src/rendering/rain'
import { fieldVertex, fieldFragment } from '../src/rendering/weatherField'
const fragment = Effect.ShadersStore.lioraLensFragmentShader
const extract = Effect.ShadersStore.lioraExtractFragmentShader
const vertex = 'attribute vec2 position; varying vec2 vUV; void main(){vUV=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
const atmosphericVertex = 'attribute vec2 position; varying vec3 P,N; varying vec4 C,clip; varying vec2 U; void main(){P=vec3(position*45.,75.);N=vec3(0.,1.,0.);C=clip=vec4(1.);U=position*.5+.5;gl_Position=vec4(position,0.,1.);}'
const baseline = spawnSync('git', ['show','104b06d515b69c2572401e8ded27f9d10c7eca48:src/rendering/lens.ts'], {encoding:'utf8'})
// Evaluate only the exact original shader string with mock ShaderStore assignment,
// preserving byte-for-byte concatenated imported shader libraries in the original.
const oldText = baseline.stdout?.match(/Effect\.ShadersStore\['lioraLensFragmentShader'\] =([\s\S]+?)\nexport class Lens/)
const store:Record<string,string>={}
if(oldText){
  const { rearGlass }=await import('../src/rendering/rearView')
  const { screenSurface }=await import('../src/rendering/screenSurface')
  const start='precision highp float; varying vec2 vUV; uniform sampler2D textureSampler; uniform vec2 pixel;'
  // trusted, pinned local game source; the captured expression contains only GLSL strings.
  Function('Effect','start','rearGlass','screenSurface', "Effect.ShadersStore['legacy']=" + oldText[1])({ShadersStore:store},start,rearGlass,screenSurface)
}
const browser=await chromium.launch({headless:true, executablePath:process.env.CHROME||'/tmp/chromium',args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--mute-audio']})
try {
  const p=await browser.newPage({viewport:{width:320,height:200}})
  await p.evaluate('globalThis.__name=(target)=>target')
  const result=await p.evaluate(({fragment,extract,vertex,atmosphericVertex,sky,lib,rainVertex,rainFrag,fieldVertex,fieldFragment,old})=>{
    const canvas=document.createElement('canvas')
    canvas.width=160;canvas.height=96
    const gl=canvas.getContext('webgl2',{antialias:false,preserveDrawingBuffer:true})!
    function source(code:string,isVertex:boolean){
      return '#version 300 es\nprecision highp float;\n'+(isVertex?'':'out vec4 colour;\n')+code
        .replace(/\battribute\b/g,'in')
        .replace(/\bvarying\b/g,isVertex?'out':'in')
        .replace(/\btexture2D\b/g,'texture')
        .replace(/\bgl_FragColor\b/g,'colour')
    }
    function compile(v:string,f:string,defs=''){
      function shader(s:string,type:number){
        const sh=gl.createShader(type)!
        gl.shaderSource(sh,source(defs+s,type===gl.VERTEX_SHADER))
        gl.compileShader(sh)
        if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh)!)
        return sh
      }
      const program=gl.createProgram()!
      const a=shader(v,gl.VERTEX_SHADER),b=shader(f,gl.FRAGMENT_SHADER)
      gl.attachShader(program,a);gl.attachShader(program,b);gl.linkProgram(program)
      if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program)!)
      gl.deleteShader(a);gl.deleteShader(b)
      return program
    }
    const variants=['','#define BLOOM\n','#define BLOOM\n#define STREET_DEPTH\n#define STREET_OCCLUSION\n#define STREET_REFLECTION\n','#define BLOOM\n#define STREET_DEPTH\n#define STREET_ULTRA\n#define STREET_OCCLUSION\n#define STREET_REFLECTION\n','#define BLOOM\n#define PHOTO\n','#define BLOOM\n#define PHOTO\n#define STREET_DEPTH\n#define STREET_REFLECTION\n']
    let linked=0
    for(const d of variants){gl.deleteProgram(compile(vertex,fragment,d));linked++}
    for(const [v,f] of [[vertex,extract],[atmosphericVertex,sky],[atmosphericVertex,lib+'void main(){gl_FragColor=vec4(mist(C.rgb,length(P-eye)),1.); }'],[rainVertex,rainFrag],[fieldVertex,fieldFragment]]){
      gl.deleteProgram(compile(v,f));linked++
    }
    // One texture, output read only. We simulate a reference neutral exposure
    // ramp including HDR lamp values. The real shader then maps it to 8-bit.
    const values=[0,.012,.035,.075,.14,.22,.34,.50,.70,1,1.5,2.3,3,4,6,8]
    const w=canvas.width,h=canvas.height
    const input=new Float32Array(w*h*4)
    for(let y=0;y<h;y++)for(let x=0;x<w;x++){
      const value=values[Math.floor(x/10)]
      input.set([value,value,value,1],(y*w+x)*4)
    }
    const tex=gl.createTexture()
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,tex)
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA32F,w,h,0,gl.RGBA,gl.FLOAT,input)
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST)
    const buf=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buf)
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW)
    function sample(code:string,film:boolean,gain:number){
      const program=compile(vertex,code)
      gl.useProgram(program)
      const at=gl.getAttribLocation(program,'position')
      gl.enableVertexAttribArray(at);gl.vertexAttribPointer(at,2,gl.FLOAT,false,0,0)
      gl.uniform1i(gl.getUniformLocation(program,'textureSampler'),0)
      gl.uniform2f(gl.getUniformLocation(program,'pixel'),1/w,1/h)
      gl.uniform2f(gl.getUniformLocation(program,'nightOptics'),1,0)
      gl.uniform2f(gl.getUniformLocation(program,'filmAir'),+film,0)
      gl.uniform4f(gl.getUniformLocation(program,'optics'),0,gain,0,0)
      gl.uniform1f(gl.getUniformLocation(program,'rearRatio'),0)
      gl.viewport(0,0,w,h);gl.drawArrays(gl.TRIANGLE_STRIP,0,4)
      const pixels=new Uint8Array(w*h*4)
      gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
      const means=values.map((value,i)=>{
        let sum=0
        for(let y=44;y<52;y++)for(let x=i*10+2;x<i*10+8;x++)sum+=pixels[(y*w+x)*4]
        return +(sum/48).toFixed(2)
      })
      gl.deleteProgram(program);return means
    }
    const previous=sample(old||fragment,false,1.04), current=sample(fragment,true,1.075)
    const debug=gl.getExtension('WEBGL_debug_renderer_info')
    return {renderer:debug&&gl.getParameter(debug.UNMASKED_RENDERER_WEBGL),variants:linked,values,previous,current,glError:gl.getError()}
  },{fragment,extract,vertex,atmosphericVertex,sky,lib,rainVertex:fallingRainVertex,rainFrag:fallingRainFragment,fieldVertex,fieldFragment,old:store.legacy})
  assert.equal(result.glError,0)
  assert.equal(result.variants,11)
  assert.ok(result.current[0]<1)
  assert.ok(result.current[2]>result.previous[2]-1)
  assert.ok(result.current.at(-1)!<253)
  for(let i=1;i<result.current.length;i++)assert.ok(result.current[i]>result.current[i-1], 'non-monotone color curve')
  console.log(JSON.stringify(result))
} finally {await browser.close()}
