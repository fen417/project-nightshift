// Real Babylon engine with the same framebuffer settings as View, no game
// scene or assets. Present a known color, then reproduce the old ordering.
import {Engine} from '@babylonjs/core/Engines/engine'
import {Color4} from '@babylonjs/core/Maths/math.color'
import {AdaptiveScaleClock} from '../src/rendering/renderBudget'
export function framebufferResizeProof(){
  const canvas=document.createElement('canvas')
  canvas.style.cssText='width:160px;height:100px;display:block'
  document.body.append(canvas)
  const engine=new Engine(canvas,false,{antialias:false,alpha:false,stencil:false,preserveDrawingBuffer:false})
  const gl=canvas.getContext('webgl2')!
  const pixel=()=>{
    const c=new Uint8Array(4)
    gl.readPixels(canvas.width>>1,canvas.height>>1,1,1,gl.RGBA,gl.UNSIGNED_BYTE,c)
    return Array.from(c)
  }
  const draw=()=>engine.clear(new Color4(.75,.25,.12,1),true,true,false)
  const dimensions=()=>[canvas.width,canvas.height]
  try{
    engine.setHardwareScalingLevel(1)
    draw()
    const before=pixel(),start=dimensions()
    engine.setHardwareScalingLevel(1.21) // old ordering: reset just-drawn canvas
    const lost=pixel(),resized=dimensions()
    engine.setHardwareScalingLevel(1)
    const controller=new AdaptiveScaleClock()
    let scale=1
    for(let i=0;i<5;i++)scale=controller.sample({quality:0,base:1,current:scale,clock:i*.12,dt:.12,wall:i*420,visible:true,enabled:true,stable:true})
    engine.setHardwareScalingLevel(scale) // new ordering: canvas resized first
    draw()
    const preserved=pixel()
    return {before,lost,preserved,start,resized,scale,glError:gl.getError()}
  }finally{engine.dispose();canvas.remove()}
}
