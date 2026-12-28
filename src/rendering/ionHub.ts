import type { Batch, Point } from './geometry'
import { black, ring, satin } from './dashControls'
import { surface, padded, panel, sweep, type Joint } from './trimGeometry'
import { crimson } from './ionCabin'

const tau = 2 * Math.PI
const steel = 0xb6b7bf, ink = 0xe4e5ea

// Steering buttons rotate with the wheel. Use raised symbols here since
// the switch legend atlas belongs to the stationary dashboard.
export function ionHub(m: Batch, hide: number) {
  const hex = [[-0.93,0.319],[-0.724,0.787],[-0.584,0.94],[-0.41,1],
    [0.41,1],[0.584,0.94],[0.724,0.787],[0.93,0.319],[1,0.084],
    [0.988,-0.153],[0.676,-0.779],[0.513,-0.926],[0.356,-0.989],
    [-0.356,-0.989],[-0.513,-0.926],[-0.676,-0.779],[-0.988,-0.153],[-1,0.084]]
  function shell(rows:number[][],color:number,mode:number) {
    surface(m,hex.length,rows.length-1,(u,v)=>{
      const [x,y]=hex[Math.round(u*hex.length)%hex.length]
      const [k,z]=rows[Math.round(v*(rows.length-1))]
      return [0.078*x*k,-0.002+0.069*y*k,z]
    },color,mode,true)
  }
  shell([[0.57,0.047],[0.846,0.033],[1.044,-0.012],[1.025,-0.033],[0.908,-0.041],[0.005,-0.04]],black,23)
  shell([[0.889,-0.039],[0.861,-0.045],[0.807,-0.049],[0.652,-0.051],[0.005,-0.053]],0x28272d,30)
  for(const i of [-1,1])for(const j of [-1,1]) {
    const corner: Point=[0.016*i,0,-0.055]
    m.quad(corner,[0,0.018*j,-0.055],[0,0.011*j,-0.056],[0.01*i,0,-0.056],i===j?0x95989f:ink,29)
    m.beam(corner,[0,0.018*j,-0.055],0.0015,steel,13)
  }

  for (const s of [-1,1]) {
    // Perforated thumb rests are kept clear of the driver's hand rig.
    padded(m,[s*0.113,0.001,-0.005],[0.068,0.031,0.022],hide,23,0.45,
      ([x,y,z],u)=>[x,y+0.003*u*s,z+0.006*u*s])
    const outline=[ [0.064,0.029],[0.129,0.018],[0.146,0.002],[0.15,-0.016],
                    [0.137,-0.022],[0.067,-0.029],[0.064,0.029] ]
    const bezel = outline.map(([x,y]):Joint=>[s*x,y,-0.033+0.11*(x-0.09),0.003])
    sweep(m,bezel,satin,29,7,[0,0,1])
    panel(m,[s*0.105,-0.001,-0.032],0.068,0.038,0.022,0.011,black)
    for (const j of [-1,1]) {
      const x=s*(0.106+j*0.021)
      panel(m,[x,0,-0.035],0.014,0.022,0.006,0.003,0x2b2d35)
      const a=s*j
      for(const k of [-1,1])
        m.beam([x+a*0.003,0,-0.036],[x-a*0.001,k*0.003,-0.036],0.00086,ink,3)
    }
    padded(m,[s*0.106,0,-0.036],[0.012,0.008,0.006],0x52555c,29,0.47,undefined,12)
    for(let j=-2;j<=2;j++)
      m.beam([s*0.097,0.002*j,-0.042],[s*0.115,0.002*j,-0.042],0.0007,0x16171c,23)
    const spoke: Joint[] = [
      [s*0.054,-0.042,-0.016,0.017,0.016],[s*0.029,-0.088,-0.012,0.01,0.013],
      [s*0.016,-0.134,-0.009,0.009,0.011],[s*0.013,-0.141,-0.007,0.012,0.009],
    ]
    sweep(m,spoke,hide,23,10,[1,0,0],0.461)
    sweep(m,spoke.map(([x,y,z]):Joint=>[x,y,z-0.011,0.006,0.003]),steel,29,8,[1,0,0],0.46)
    m.beam([s*0.015,-0.139,-0.018],[0,-0.139,-0.018],0.0056,steel,29)
    // A tall brushed paddle behind each spoke, with machined + / −.
    padded(m,[s*0.126,0.02,0.044],[0.015,0.064,0.007],satin,29,0.496,
      ([x,y,z],_,t)=>[x-s*0.012*t*t,y,z-0.009*t*t],20)
    m.box([s*0.12,0.063,0.031],0.013,0.0025,0.002,black)
    if (s>0) m.box([s*0.12,0.063,0.031],0.0025,0.013,0.002,black)
    m.box([s*0.091,0.018,0.041],0.078,0.023,0.012,0x24262b,23)
    const x=s*0.084, y=-0.053
    m.beam([x,y,0.002],[x,-0.017,0.005],0.012,black)
    ring(m,x,y,-0.036,0.019,[[0.636,0.041],[1.12,0.027],[1,0.003],[0.902,0],[0.08,0]],black)
    ring(m,x,y,-0.036,0.019,[[0.94,0.001],[0.885,-0.002],[0.79,-0.002],[0.784,0]],steel,29,20)
    ring(m,x,y,-0.036,0.015,[[1,0],[0.915,-0.002],[0.006,-0.003]],s>0?crimson:0x252933,23,24)
    if(s>0) {
      sweep(m, Array.from({length: 21}, (_, i): Joint => {
        const a = 0.646 + (tau - 1.292) * i / 20
        return [x+0.0068*Math.sin(a), y+0.0068*Math.cos(a), -0.04,0.00089]
      }),ink,3,5,[0,0,1])
    } else {
      for(let i=0;i<9;i++) {
        const a=-2.42+4.84*i/8
        m.beam([x+0.006*Math.sin(a),y+0.006*Math.cos(a),-0.04],
          [x+0.0084*Math.sin(a),y+0.0084*Math.cos(a),-0.04],0.00078,ink,3)
      }
    }
    m.beam([x,y+(s>0?0.001:0.002),-0.04],[x,y+0.009,-0.04],0.001,ink,3)
  }
}
