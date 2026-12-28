import type { Batch, Point } from './geometry'
import { displays } from './cabinLayout'
import { printKey } from './keycaps'
import { black, hazard, ring, satin } from './dashControls'
import { surface, padded, sweep, panel, type Joint } from './trimGeometry'
import { closeTrim, crimson } from './ionCabin'
import { mix } from '../../shared/roads'

const skin = 0x25262c, weave = 0x242932, steel = 0x888d96
const tau = 2 * Math.PI
const ease = (u: number) => {
  const x = Math.min(1, Math.max(0,u))
  return x * x * (3 - 2 * x)
}

// A continuous leather pad, rising over the instrument binnacle and the
// twin centre vents. The profile closes against the base of the windscreen.
function pad(m: Batch) {
  const top = (x: number) => 0.863 + 0.102 * ease((0.242 - Math.abs(x + 0.405)) / 0.112) +
    0.046 * ease((0.236 - Math.abs(x)) / 0.071)
  const fore = (x: number) => 0.389 + 0.112 * x * x - 0.021 * ease((0.231 - Math.abs(x)) / 0.086)
  const at = (u: number, t: number, h = 0): Point => {
    const x = (2 * u - 1) * 0.79
    return [x, mix(top(x), 0.862 - 0.038 * x * x, ease(t)) + h + 0.008 * Math.sin(Math.PI * t),
      mix(fore(x), 1.146, t)]
  }
  surface(m, 56, 10, at, skin, 30)
  const edge = [[0,0],[-0.018,-0.004],[-0.026,-0.016],[-0.024,-0.03],[-0.021,-0.045]]
  surface(m,56,edge.length-1,(u,v) => {
    const [z,h]=edge[Math.round((edge.length-1)*v)]
    const [x,y,a]=at(u,0,h)
    return [x,y,a+z]
  },skin)
  sweep(m,Array.from({length:65},(_,i):Joint=>[...at(i/64,0.018,0.0018),0.0012]),crimson,23,5)
  const profile = [
    [0.399,0.846],[0.396,0.794],[0.395,0.734],[0.405,0.713],
    [0.431,0.692],[0.472,0.527],[0.526,0.484],[0.743,0.322],[0.831,0.286],
  ]
  surface(m,44,profile.length-1,(u,v)=>{
    const x=(2*u-1)*0.782, i=Math.round(v*(profile.length-1))
    const [z,y]=profile[i]
    return [x,i===0?top(x)-0.032:y, z+(i===0?fore(x)-0.392:0.121*x*x)+0.062*ease((0.232-Math.abs(x+0.405))/0.041)]
  }, skin)
  const line = (x: number) => 0.716 + 0.01*ease((Math.abs(x)-0.181)/0.051)
  const belt = (u: number, v: number): Point => {
    const x = (2*u-1)*0.778
    return [x, line(x)+0.084*v, 0.375 + 0.121*x*x + 0.008*(v-0.56)**2 + 0.092*ease((0.217-Math.abs(x+0.405))/0.035)]
  }
  surface(m,44,6,belt,weave,14)
  sweep(m,Array.from({length:57},(_,i): Joint=>[...belt(i/56,0),0.0035]),0xb00b1d,3,6)
  for (const s of [-1,1]) {
    surface(m,8,8,(u,v)=>[s*(0.688+0.097*u),0.586+0.25*v,0.534+0.172*(1-v)+0.084*u],skin)
    const defrost = (u:number,v:number):Point => {
      const [x,y,z]=at(0.5+s*(0.411+0.021*u),0.213+0.372*v,0.003)
      return [x,y,z]
    }
    surface(m,4,10,defrost,black,0)
    if (closeTrim(m)) for(let i=0;i<8;i++)
      m.beam(defrost(0,(i+0.5)/8),defrost(1,(i+0.5)/8),0.002,0x404047,23)
  }
  surface(m, 14, 3, (u,v)=>at(0.386+0.228*u,0.567+0.159*v,0.002),0x25272e,31)
  if (closeTrim(m)) {
    for(const s of [-1,1])
      surface(m,22,2,(u,v)=>at(0.5+s*(0.012+0.42*u),0.881-0.029*u+0.027*v,0.0018),black,0)
  }
}

function vent(m: Batch, s: number, outer: boolean) {
  const x = s * (outer ? 0.647 : 0.103)
  const y = outer ? 0.809 : 0.865
  const z = outer ? 0.394 : 0.343
  const w = outer ? 0.059 : 0.082, h = outer ? 0.022 : 0.024
  // Trapezoidal surround with a stepped internal return.
  const shape = [[-0.96,-0.51],[-0.73,0.691],[-0.59,0.911],[-0.463,1],
    [0.627,1],[0.787,0.846],[0.992,-0.32],[0.982,-0.654],[0.86,-0.909],
    [0.739,-1],[-0.769,-1],[-0.924,-0.873]]
  const corner = (u:number, v:number, d:number): Point => [x+s*w*u,y+h*v,z+d+(outer?0.011:0.002)*u]
  const flange = (profile: number[][], finish: number, kind: number) =>
    surface(m,shape.length,profile.length-1,(u,v)=>{
      const [dx,dy]=shape[Math.round(u*shape.length)%shape.length]
      const [k,d]=profile[Math.round(v*(profile.length-1))]
      return corner(dx*k,dy*k,d)
    },finish,kind,true)
  flange([[1.019,0.052],[1.06,0.009],[1,0],[0.91,0.001],[0.822,0.028],[0.001,0.033]],black,23)
  flange([[0.996,0.003],[0.972,-0.001],[0.935,-0.002],[0.904,0.003]],steel,29)
  for (const j of [-1,0,1]) {
    const a = -0.792 + j*0.094, b = 0.822 - 0.053*j
    const v = j*0.478
    m.quad(corner(a,v-0.046,0.012),corner(b,v-0.046,0.012),corner(b,v+0.109,0.03),corner(a,v+0.109,0.03),0x343741,23)
    m.beam(corner(a,v,0.012),corner(b,v,0.012),0.0016,0x5a5d62,29)
  }
  padded(m,corner(0,0,0.009),[0.025,0.004,0.007],black,23,0.37,undefined,12)
  m.beam(corner(-0.253,0.061,0.001),corner(0.253,0.061,0.001),0.0022,satin,29)
}

function climate(m: Batch) {
  const full = closeTrim(m)
  panel(m,[0,0.606,0.353],0.327,0.153,0.165,0.026,0x1f2026)
  for (const j of [-1,0,1]) {
    const x = j*0.099, y = 0.627, z = 0.318
    ring(m,x,y,z,0.036,[[1.13,0.05],[1.12,0.023],[0.93,0.017],[0.009,0.019]],black)
    ring(m,x,y,z,0.032,[[1,0.019],[1,0.002],[0.921,-0.002],[0.834,0],[0.805,0.005]],satin,29)
    ring(m,x,y,z,0.028,[[1,0],[0.964,-0.002],[0.824,-0.003],[0.001,-0.003]],black)
    if (!full) continue
    for (let i=0;i<40;i++) {
      const a=i*tau/40
      const u=x+Math.cos(a)*0.032,v=y+Math.sin(a)*0.032
      m.beam([u,v,z+0.003],[u,v,z+0.018],0.0012,0x43454b,29)
    }
    for (const sign of [-1,1])
      sweep(m,Array.from({length:12},(_,i):Joint=>{
        const a=sign*(0.108+i*0.127)
        return [x+0.024*Math.sin(a),y+0.024*Math.cos(a),z-0.0035,0.0012]
      }),sign<0?0x428ada:crimson,3,5,[0,0,1])
    if (j) {
      printKey(m,j<0?'21.0':'22.0',x,y,z-0.004,0.038,0.016,0xf6f7fa,black)
      printKey(m,'°C',x,y-0.012,z-0.004,0.014,0.008,satin,black)
    } else {
      for(let i=0;i<4;i++){
        const a=i*tau/4
        padded(m,[x+0.008*Math.cos(a),y+0.008*Math.sin(a),z-0.004],
          [i%2?0.0034:0.005,i%2?0.005:0.0034,0.001],0xe3e4ea,3,0.81,undefined,12)
      }
    }
  }
  panel(m,[0,0.556,0.328],0.294,0.06,0.067,0.012,black)
  for(let j=-2;j<=2;j++) {
    const x=j*0.055
    panel(m,[x,0.556,0.318],0.047,0.045,0.027,0.008,0x303135)
    panel(m,[x,0.545,0.307],0.042,0.015,0.024,0.005,satin,29)
    if (full) {
      printKey(m,['A/C','ESC','P)))','A','OFF'][j+2],x,0.566,0.317,0.033,0.015,0xe1e4ed,0x292a2f)
      m.box([x,0.542,0.306],0.021,0.0018,0.0016,j===-2?crimson:0x393b41,j===-2?3:23)
    }
  }
}

export function ionDash(m: Batch) {
  pad(m)
  const { cluster,radio } = displays('sport')
  // Recess both display panels inside their actual mouldings. The display
  // atlas is shared with the legends and the illuminated PRND indicators.
  const { x,y,z,w,h } = cluster
  panel(m,[x,y,z+0.009],w+0.08,h+0.046,0.119,0.042,skin)
  panel(m,[x,y,z+0.004],w+0.053,h+0.025,0.037,0.036,black)
  panel(m,[x,y,z+0.001],w+0.024,h+0.009,0.021,0.012,0x070709)
  const brow = (u:number,v:number):Point=>{
    const q=2*u-1
    return [x+q*0.207,0.963-0.093*q**6-0.009*v,0.322+0.181*v+0.042*q*q]
  }
  surface(m,32,6,brow,skin,30)
  sweep(m,Array.from({length:33},(_,i):Joint=>[...brow(i/32,0),0.009,0.012]),skin,23,8)
  for(const s of [-1,1]){
    sweep(m,Array.from({length:10},(_,i):Joint=>{
      const v=i/9
      return [x+s*(0.207-0.025*v),0.871-0.094*v,0.364+0.038*v,0.011,0.032]
    }),skin,23,8,[1,0,0])
    vent(m,s,true)
    vent(m,s,false)
  }
  hazard(m,0,0.863,0.339)
  for(const [width,height,d,r,col,mode] of [
    [0.041,0.028,0.009,0.019,0x1d1d21,23],
    [0.031,0.024,0.004,0.014,0x686b72,29],
    [0.025,0.020,0.001,0.011,black,23],
  ]) panel(m,[radio.x,radio.y,radio.z+d],radio.w+width,radio.h+height,0.08,r,col,mode)
  panel(m,[0.472,0.765,0.398],0.069,0.024,0.008,0.005,satin,29)
  printKey(m,'Z10',0.472,0.765,0.397,0.057,0.019,0x0e1014,0xe1e2df)
  // Passenger knee pad and stepped glovebox release.
  panel(m,[0.463,0.571,0.433],0.494,0.223,0.149,0.029,black)
  panel(m,[0.463,0.573,0.424],0.483,0.21,0.067,0.024,skin)
  panel(m,[0.354,0.649,0.421],0.192,0.05,0.009,0.009,black)
  sweep(m,[[0.265,0.633,0.416,0.004],[0.381,0.633,0.416,0.004],[0.439,0.665,0.416,0.003]],steel,29,6)
  climate(m)
}
