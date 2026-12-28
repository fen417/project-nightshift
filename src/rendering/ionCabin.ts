import type { Batch, Point } from './geometry'
import { TrimBatch, printKey } from './keycaps'
import { black, satin } from './dashControls'
import { padded, surface, sweep, type Joint } from './trimGeometry'
import { mix } from '../../shared/roads'

export const crimson = 0xcb1d36
const tau = 2 * Math.PI
const hide = 0x22242a, carbon = 0x272931
export const closeTrim = (m: Batch) => !(m instanceof TrimBatch && m.roadLod)

// Both seats are single-piece composite shells. The inserts, piping and
// folded suede side bolsters follow the same curved spine as the back.
export function ionSeats(m: Batch) {
  const full = closeTrim(m)
  // Insulated partition separating the two seatbacks from the engine.
  // The upper section wraps the underside of the glazed louvre panel.
  surface(m,32,10,(u,v)=>{
    const q=2*u-1
    return [q*(0.664-0.101*v),0.715+0.382*v+0.033*(1-q*q)*v, -0.756+0.143*v+0.017*q*q]
  },0x22232a,30)
  sweep(m,Array.from({length:29},(_,i):Joint=>{
    const u=i/14-1
    return [u*0.599,0.892-0.041*u*u,-0.66+0.012*u*u,0.011,0.01]
  }),black,23,7)
  padded(m,[0,0.971,-0.638],[0.247,0.077,0.014],black,23,0.353)
  padded(m,[0,0.971,-0.627],[0.232,0.063,0.011],0x33393e,31,0.341)
  for (let i=-2;i<=2;i++) m.box([0,0.97+i*0.019,-0.614],0.433,0.004,0.01,0x191a20)
  for (const side of [-1, 1]) {
    const x = side * 0.405
    const spine = (v: number) => -0.315 - 0.196 * v + 0.045 * v ** 4
    const width = (v: number) => 0.19 - 0.06 * Math.sin(Math.PI * v) ** 2 +
      0.044 * Math.exp(-(((v - 0.662) / 0.154) ** 2)) - 0.069 * v ** 7
    const back = (u: number, v: number, reach: number): Point => [
      x + u * width(v),
      0.343 + 0.71 * v - 0.029 * u * u * v ** 7,
      spine(v) + 0.051 * u ** 2 + reach,
    ]
    padded(m, [x, 0.317, -0.128], [0.218, 0.054, 0.269], carbon, 14, 0.36)
    for (const s of [-1, 1])
      m.box([x + s * 0.139, 0.267, -0.125], 0.045, 0.058, 0.512, 0x262b31, 29)
    surface(m, 12, 22, (u, v) => back(2 * u - 1, v, -0.059), carbon, 14)
    surface(m, 12, 22, (u, v) => back(2 * u - 1, v, 0.023), hide)
    for (const end of [0, 1])
      surface(m, 12, 2, (u, v) => back(2 * u - 1, end, mix(-0.059, 0.023, v)), hide)
    for (const s of [-1, 1]) {
      const points: Joint[] = [], cord: Joint[] = []
      for (let j = 0; j <= 23; j++) {
        const t = j / 23, [a, b, c] = back(s, t, -0.007)
        const reach = 0.076 + 0.041 * Math.sin(t * Math.PI) - 0.029 * t ** 6
        const thick = 0.034 - 0.016 * t ** 3
        points.push([a, b, c, thick, reach])
        cord.push([a - s * 0.004, b, c + reach, 0.0032])
      }
      sweep(m, points, hide, 30, full ? 14 : 8, [1, 0, 0], 0.69)
      sweep(m, cord, crimson, 23, 6)
      const top = points[points.length - 1]
      padded(m, [top[0], top[1], top[2]], [0.019, 0.014, 0.046], hide, 30, 0.62, undefined, 12)
      // Outer thigh support. The red welt follows its whole upper edge.
      const thigh: Joint[] = [], welt: Joint[] = []
      for (let i = 0; i <= 15; i++) {
        const t = i / 15, z = mix(-0.335, 0.153, t)
        const a = x + s * (0.175 + 0.013 * t), b = 0.39 + 0.028 * Math.sin(Math.PI * t)
        const r = 0.093 - 0.066 * t ** 4, w = 0.047 - 0.019 * t ** 5
        thigh.push([a, b, z, w, r])
        welt.push([a + s * 0.014, b + r - 0.002, z, 0.0028])
      }
      sweep(m, thigh, 0x2c2d32, 30, 12, [1, 0, 0], 0.68)
      sweep(m, welt, crimson, 23, 5)
      padded(m, [x + s * 0.188, 0.39, 0.151], [0.03, 0.028, 0.014], hide, 30, 0.67, undefined, 12)
    }
    // Ribbed, perforated cushions are UV-mapped in seat coordinates.
    const inset = (u: number, v: number, t: number): Point => {
      const a = u * 2 - 1
      const [px, y, z] = back(a * 0.875, v, 0.048)
      return [px, y, z + 0.012 * Math.sin(Math.PI * t) - 0.013 * a ** 8]
    }
    for (let i = 0; i < 5; i++) {
      const lo = 0.107 + i * 0.116
      surface(m, full ? 14 : 8, 6, (u, t) => inset(u, lo + 0.114 * t, t), 0x393a41, 28.25)
    }
    padded(m, [x, 0.948, -0.429], [0.122, 0.114, 0.053], hide, 23, 0.462,
      ([a, b, c], u, v) => [a - u * 0.013 * v, b, c - 0.009 * v + 0.012 * u * u], 24)
    if (full) {
      for (const i of [-1, 1])
        for (const s of [-1, 1])
          m.beam([x + i * 0.018, 0.962, -0.372], [x, 0.962 + s * 0.019, -0.372], 0.003, 0x52555c, 23)
      for (const s of [-1, 1]) {
        padded(m, [x + s * 0.084, 0.808, -0.349], [0.053, 0.023, 0.016], 0x51545a, 29, 0.57)
        padded(m, [x + s * 0.084, 0.808, -0.34], [0.047, 0.017, 0.011], black, 0, 0.46)
      }
    }
    padded(m, [x, 0.379, -0.088], [0.164, 0.045, 0.235], hide, 23, 0.384)
    for (let j = 0; j < 3; j++)
      surface(m, 14, 9, (u, v) => {
        const a = 2 * u - 1, t = (j + v) / 3
        return [x + a * 0.151, 0.423 + 0.014 * Math.sin(v * Math.PI) + 0.012 * a * a - 0.033 * t ** 9,
          -0.295 + 0.45 * t - 0.012 * a * a]
      }, 0x3e4047, 28.25)
    padded(m, [x - side * 0.223, 0.414, -0.206], [0.024, 0.048, 0.041], black, 23, 0.39, undefined, 12)
    m.box([x - side * 0.223, 0.458, -0.194], 0.033, 0.013, 0.036, crimson, 23)
  }
}

// The scoop sits just behind the front door. Pull the trim inboard of the
// duct wall here, then run the satin belt strip into the ends of the dash.
export function ionDoor(m: Batch, s: number, floor: number) {
  const full = closeTrim(m)
  const wall = (z: number) => 0.704 + 0.047 * Math.min(1, Math.max(0, (z + 0.47) / 0.53))
  const top = (z: number) => 0.834 - 0.039 * z
  const section = [
    [0.035, -0.019], [-0.002, -0.012], [-0.028, -0.026], [-0.042, -0.078],
    [-0.037, -0.103], [-0.025, -0.128], [-0.015, -0.279], [-0.03, -0.353],
    [-0.023, -0.422], [0, -0.463], [0.025, -0.621],
  ]
  const at = (z: number, h: number, inset: number): Point => [s * (wall(z) - inset), h, z]
  surface(m, 26, section.length - 1, (u,v) => {
    const z = mix(-0.838, 0.894, u)
    const [a,b] = section[Math.round(v * (section.length - 1))]
    return at(z, Math.max(floor - 0.013, top(z) + b), -a)
  }, hide)
  // The garnish runs right up to the inner window seal.
  surface(m,26,3,(u,v) => {
    const z=mix(-0.833,0.782,u)
    return [s*mix(wall(z)-0.005,0.788,v),top(z)-0.014+v*0.011,z]
  },0x1a1b21)
  const path = (f: (z: number) => Joint) => Array.from({ length: 24 }, (_,i) => f(mix(-0.787, 0.658, i / 23)))
  sweep(m, path(z => [...at(z, top(z) - 0.113, 0.041), 0.0035]), 0xb00b1d, 3, 6)
  if (full)
    sweep(m, path(z => [...at(z, top(z) - 0.04, 0.037), 0.0014]), crimson, 23, 5)
  // Angular inset with a deep, open hand pocket and woven release loop.
  surface(m, 15, 5, (u, v) => {
    const z = mix(-0.579 + 0.109 * v, 0.395 - 0.171 * v, u)
    return at(z, top(z) - 0.119 - v * (0.134 + 0.067 * u), 0.038 + 0.003 * Math.sin(Math.PI * v))
  }, carbon, 14)
  const bezel = [[-0.193, 0.558], [-0.075, 0.675], [0.26, 0.652], [0.213, 0.612],
    [0.109, 0.496], [-0.048, 0.469], [-0.139, 0.481], [-0.193, 0.558]]
  const edge: Joint[] = []
  for (let j = 0; j < bezel.length; j++) {
    const [z,y] = bezel[j]
    edge.push([...at(z,y,0.056),0.009])
    if (!j) continue
    const [z0,y0] = bezel[j - 1]
    m.quad(at(z0,y0,0.058), at(z,y,0.058), at(z,y,0.044), at(z0,y0,0.044), 0x33353b, 23)
    m.quad(at(z0,y0,0.045), at(z,y,0.045), at(0.035,0.562,0.048), at(0.031,0.562,0.048), black)
  }
  sweep(m,edge,0x505059,29,7)
  padded(m,at(0.128,0.624,0.059),[0.016,0.017,0.054],black,23,0.38,undefined,12)
  // A folded strip of webbing, returning into the same slot. Build both
  // sides around the U-bend to keep its width and open centre in profile.
  const tab: Joint[] = []
  for (let i=0; i<=26; i++) {
    const a = i * Math.PI / 26
    const drop = Math.sin(a) ** 0.57
    tab.push([...at(0.139 - 0.044 * drop, 0.635 - 0.115 * drop, 0.086 - 0.023 * Math.cos(a)),0.018,0.0024])
  }
  sweep(m, tab, 0xe82539, 28, 10, [0,0,1], 0.28)
  for (const s of [-1,1])
    sweep(m,tab.map(([x,y,z]):Joint=>[x,y,z+s*.0165,.0014]),0x97142b,23,5,[0,0,1])
  // Padded armrest with inset switch pack and metal rocker tips.
  const arm: Joint[] = []
  for (let i=0;i<=15;i++) {
    const z = -0.54 + i * 0.052
    arm.push([...at(z, 0.47 + 0.017 * Math.cos(z * 5) + 0.039 * z, 0.059), 0.038, 0.041])
  }
  sweep(m,arm,0x282931,23,10,[1,0,0],0.53)
  if (!full) return
  padded(m, at(-0.012,0.523,0.067), [0.034,0.009,0.092],black,23,0.29,undefined,12)
  for (const j of s<0 ? [-1,1] : [0]) {
    const x=s*(wall(-0.012)-0.065+j*0.014)
    padded(m,[x,0.532,-0.005],[0.012,0.007,0.027],0x343741,23,0.38,undefined,12)
    m.box([x,0.537,0.017],0.022,0.005,0.008,satin,29)
    m.box([x,0.54,-0.009],0.011,0.001,0.003,0xe5e8ff,3)
  }
  // Bespoke speaker grille conforming to the lower front corner.
  const outline = (v:number, u:number, h:number) => at(mix(0.163+0.184*v,0.575-0.013*v,u),
    0.303+0.016*u+v*(0.166+0.112*u), h)
  surface(m, 12, 7, (u,v)=>outline(v,u,0.044),0x565962,31)
  for(const side of [0,1]) {
    const rail=(swap:boolean)=>Array.from({length:10},(_,i):Joint=>[
      ...outline(swap?side:i/9,swap?i/9:side,0.045),0.0045,
    ])
    for(const swap of [false,true])sweep(m,rail(swap),satin,29,7)
  }
  for(let j=0;j<11;j++) {
    const t=(j+1)/12
    m.beam(outline(0.047,t,0.045),outline(0.94,t,0.045),0.0011,0x242833,23)
  }
}

export function ionTunnel(m: Batch) {
  const full = closeTrim(m)
  const half = (v: number) => 0.136 + 0.049 * v ** 3
  const deck = (v: number) => 0.448 + 0.092 * v ** 3
  padded(m, [0,0.357,-0.035], [0.139,0.105,0.528], hide,23,0.261,
    ([x,y,z],_u,_v,w)=>[x*(1+0.22*Math.max(0,w)**3),y+0.045*Math.max(0,w)**3,z],24)
  surface(m, 14, 24, (u,v)=>[(2*u-1)*half(v),deck(v),-0.209+0.563*v],carbon,14)
  for (const s of [-1,1]) {
    const path = (y:number,w:number,r:number): Joint[] => Array.from({length:19},(_,i)=>{
      const t=i/18
      return [s*(half(t)+w),deck(t)+y+0.04*t**4,-0.212+0.565*t,r,r*1.56]
    })
    sweep(m,path(-0.007,0.002,0.021),hide,23,10,[1,0,0],0.54)
    sweep(m,path(0.023,0.003,0.0015),crimson,23,5)
    sweep(m,path(0.004,-0.02,0.004),satin,29,6)
    sweep(m,[[s*0.15,0.503,0.242,0.02],[s*0.169,0.617,0.333,0.017],
      [s*0.176,0.687,0.376,0.015]],hide,23,9)
  }
  // Selector and knurled mode dial share a brushed metal surround.
  padded(m,[0,0.481,0.067],[0.078,0.019,0.151],satin,29,0.401,
    ([x,y,z],_u,_v,w)=>[x,y+0.017*w,z],24)
  padded(m,[0,0.488,0.067],[0.071,0.014,0.145],black,23,0.381,
    ([x,y,z],_u,_v,w)=>[x,y+0.017*w,z],24)
  const knob = (r:number,h:number,z:number,rows:number[][],color:number,mode:number) =>
    surface(m, full ? 36 : 16, rows.length-1,(u,v)=>{
      const [k,b]=rows[Math.round(v*(rows.length-1))]
      return [r*k*Math.cos(u*tau),h+b,z+r*k*Math.sin(u*tau)]
    },color,mode,true)
  knob(0.044,0.497,-0.02,[[1.16,-0.01],[1.14,0.001],[0.916,0.002],[0.898,0.019],[0.797,0.023],[0.002,0.023]],satin,29)
  knob(0.035,0.519,-0.02,[[1,0],[0.926,0.003],[0.004,0.004]],black,23)
  if (full) {
    for(let i=0;i<45;i++) {
      const a=i*tau/45, x=0.04*Math.sin(a), z=-0.02+0.04*Math.cos(a)
      m.beam([x,0.5,z],[x,0.516,z],0.001,0x282a2f,29)
    }
    printKey(m,'MODE',0,0.524,-0.02,0.042,0.017,0xeeeeef,black,Math.PI/2)
    for(const s of [-1,1]) for(const j of [-1,1])
      m.box([s*0.053,0.499,-0.016+j*0.027],0.009,0.002,0.002,crimson,3)
  }
  padded(m,[0,0.517,0.116],[0.055,0.018,0.072],0x484950,29,0.436)
  padded(m,[0,0.541,0.116],[0.031,0.039,0.033],black,23,0.38)
  padded(m,[0,0.57,0.113],[0.04,0.059,0.046],satin,29,0.536,
    ([x,y,z],_,v)=>[x*(1-0.21*v**4),y,z+0.009*v],24)
  panelGrip(m,full)
  padded(m,[0,0.471,-0.323],[0.146,0.058,0.213],0x2c2d34,23,0.491,
    ([x,y,z],_u,_v,w)=>[x,y-0.021*w,z],28)
  for (const s of [-1,1])
    for(const span of [0.005,0.114])
      sweep(m,Array.from({length:18},(_,i):Joint=>{
        const v=i/17
        return [s*span,0.545-0.031*v-0.0014*(span/0.114)**2-0.038*v**14,-0.492+0.379*v,0.0014]
      }),crimson,23,5)
}

function panelGrip(m: Batch, full: boolean) {
  padded(m,[0,0.571,0.082],[0.027,0.056,0.02],black,23,0.404,
    ([x,y,z],_,v)=>[x,y,z+0.009*v],20)
  for (const s of [-1,1])
    padded(m,[s*0.035,0.569,0.118],[0.009,0.039,0.034],hide,30,0.618,
      ([x,y,z],_,v)=>[x-s*0.005*v*v,y,z+0.009*v],12)
  if (!full) return
  for(const [i,letter] of ['P','R','N','D'].entries()){
    const t=1.5-i
    printKey(m,letter,0,0.57+t*0.022,0.061+t*0.0035,0.027,0.02,0xf2f3f6,black,0.135)
  }
}
