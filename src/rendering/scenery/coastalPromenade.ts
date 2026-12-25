import { ground, roads } from '../../../shared/roads'
import { Front } from '../frontage'
import type { Batch, Point } from '../geometry'
import { base, brass, circle, duct, lathe, night, plaque, type Landscape } from './kit'
import { Print } from '../prints'

const coast = roads[14],
  ivory = 0xe8cdaf,
  copper = 0x9e7256,
  metal = 88
const wall = (s: number) => {
  const p = coast.at(s, -coast.halfWidth - 1.16 - 5.13)
  return { p, y: ground(p.x, p.z) }
}
const first = 856,
  last = 1812,
  spacing = 80

// Tie the cast promenade rail back to the actual curb. On the outer bend
// the coarse seabed can already be metres lower than the street. A continuous
// folded retaining wall closes that gap even at the lowest setting.
export function seaWall(b: Batch, index: number) {
  const start = first + spacing * index
  const section = (s: number, x: number, h: number): Point => {
    const { p, y } = wall(s)
    return [p.x + x * Math.cos(p.yaw), y + h, p.z - x * Math.sin(p.yaw)]
  }
  for (let s = start; s < Math.min(start + spacing, last); s += 4) {
    const a = section(s, -1.11, 0.098),
      c = section(s + 4, -1.11, 0.098)
    b.quad(section(s, -1.11, -7), section(s + 4, -1.11, -7), c, a, 0x8c7970, 23, 4, 7.098)
    if (s === 1340 || s + 4 === last) {
      const { p, y } = wall(s === 1340 ? s : last)
      const end = new Front(b, p, y)
      end.box(0, 0.72, 0, 0.7, 1.46, 0.7, 0xc8a88e)
      end.box(0, 1.48, 0, 0.84, 0.12, 0.84, brass)
    }
    if (s >= 1340 && s < 1376) continue
    b.quad(a, c, section(s + 4, 0.5, 0.084), section(s, 0.5, 0.084), ivory)
    b.quad(
      section(s, 0.5, -1),
      section(s + 4, 0.5, -1),
      section(s + 4, 0.5, 0.084),
      section(s, 0.5, 0.084),
      0x976f58,
      23,
      4,
      1.084,
    )
  }
}

function globe(a: Front) {
  lathe(a, 0, 0, 1.532, 1.757, 0.223, 0.14, copper, metal, 8)
  const p = (i: number, j: number): Point => {
    const u = (i * circle) / 8,
      v = (j * circle) / 10 - circle * 0.25,
      r = 0.317 * Math.cos(v)
    return a.at(r * Math.cos(u), 2.01 + Math.sin(v) * 0.317, r * Math.sin(u))
  }
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 5; j++) a.b.quad(p(i, j), p(i + 1, j), p(i + 1, j + 1), p(i, j + 1), 0xffca83, 2)
}

function arcade(a: Front) {
  // Three open scallops per existing four-metre handrail span.
  // The caps and arches occupy the gap between the two original steel tubes.
  const cream = 0xd5b896
  a.box(0, 0.239, 2, 0.366, 0.31, 3.45, cream)
  a.box(0, 1.355, 2, 0.369, 0.136, 3.45, ivory)
  for (const x of [-0.126, 0.126]) {
    for (let i = 0; i < 3; i++) {
      const mid = 0.9 + i * 1.1
      const v = (j: number) =>
        a.at(x, 0.776 + Math.sin((j * Math.PI) / 5) * 0.358, mid - 0.48 * Math.cos((j * Math.PI) / 5))
      for (let j = 0; j < 5; j++) {
        const p = v(j),
          q = v(j + 1)
        const top = (p: Point): Point => [p[0], a.y + 1.21, p[2]]
        a.b.quad(p, q, top(q), top(p), cream)
        if (x > 0)
          a.b.quad(
            p,
            q,
            [q[0] - 0.252 * Math.cos(a.p.yaw), q[1], q[2] + 0.252 * Math.sin(a.p.yaw)],
            [p[0] - 0.252 * Math.cos(a.p.yaw), p[1], p[2] + 0.252 * Math.sin(a.p.yaw)],
            0x977962,
          )
      }
    }
  }
  for (const z of [1.45, 2.55]) a.box(0, 0.645, z, 0.257, 0.486, 0.159, cream)
}

function pilaster(a: Front) {
  a.box(0,.19,0,.56,.21,.57,0xaa9280,23)
  a.box(0,.79,0,.43,1.19,.44,0xc2a98e,23)
  a.box(0,1.45,0,.61,.15,.62,0xc8b399,23)
}
function arcadeTrim(a: Front) {
  // Shallow moulded coping and plinth, facing both sides. The original
  // structural stone is still directly behind these small folded surfaces.
  const lip=(side:number,y:number,z:number,width:number,h:number,face=.198)=>{
    const x=side*face
    a.b.quad(a.at(x,y-h/2,z-width/2),a.at(x,y-h/2,z+width/2),
             a.at(x+side*.027,y+h/2,z+width/2),a.at(x+side*.027,y+h/2,z-width/2),
             y>.9?0xc7b19a:0xb5a18a,23,width,h)
  }
  for(const side of [-1,1]){
    lip(side,1.397,2,3.43,.074)
    lip(side,.128,2,3.45,.071)
    for(const z of [1.45,2.55]){
      lip(side,.441,z,.25,.11,.136)
      lip(side,.871,z,.24,.084,.136)
    }
  }
}

function pierSupport(b: Batch) {
  const a=base(b,-1210,137,0,2.1)
  for(const side of [-1,1]){
    for(const s of [-1,1]){
      const x=25*s,z=13*side
      // Bolt plate and load-spreading shoe sit on the original steel
      // foundation block; both A-frame legs terminate in real hardware.
      a.box(x,2.09,z,4.68,.24,4.65,0x55595c,metal)
      a.box(x,2.37,z,3.19,.37,3.16,0x858077,metal)
      for(const dx of [-1.74,1.74])for(const dz of [-1.74,1.74])
        a.box(x+dx,2.25,z+dz,.25,.15,.25,0x928b7d,metal)
      // A longitudinal support flange follows the existing sloped tube.
      // Its lower section cannot intersect a moving cabin at the wheel plane.
      for(const e of [-1,1])
        b.beam(a.at(x,2.55,z+e*.82),a.at(s*9.51,39.2,side*7.36+e*.82),.12,0x7e7770,metal)
    }
    // Stiffener between the two feet on this face of the A-frame. Keep the
    // middle of the gondola sweep clear on the other side of the platform.
    b.beam(a.at(-17.9,18.3,side*10.42),a.at(17.9,18.3,side*10.42),.28,0x595962,metal)
  }
}
function pierSupportGear(b: Batch) {
  const a=base(b,-1210,137,0,2.1)
  for(const side of [-1,1]){
    const z=7.06*side
    // Fixed axle flange outside the rotating rim and existing warm hub cap.
    duct(b,a.at(0,63,z),a.at(0,63,z+.22*side),2.63,0x77746e,16,metal)
    for(let j=0;j<12;j++){
      const t=j*circle/12
      a.box(2.22*Math.cos(t),63+2.22*Math.sin(t),z+.25*side,.17,.17,.13,0x5b5c5c,metal)
    }
    for(const s of [-1,1]){
      const x=25*s
      for(const e of [-1,1])
        b.beam(a.at(x+e*1.2,2.05,side*13),a.at(x+s*.33,5.27,side*12.6),.14,0x686568,metal)
    }
  }
}

export function registerPromenade(ctx: Pick<Landscape, 'detail'>) {
  for (let start = first; start < last; start += spacing) {
    const { p } = wall(start + spacing / 2)
    ctx.detail({
      id: 'mirage-arcade-' + start,
      x: p.x,
      z: p.z,
      radius: 47,
      minTier: 1,
      reach: 144,
      build(b) {
        for (let s = start; s < Math.min(start + spacing, last); s += 4) {
          if (s >= 1340 && s < 1376) continue
          const { p, y } = wall(s)
          const a = new Front(b, p, y)
          arcade(a)
          if (s % 16 === 0) { pilaster(a); globe(a) }
        }
      },
    })
    ctx.detail({
      id:'mirage-arcade-trim-'+start,
      x:p.x,z:p.z,radius:47,minTier:2,reach:105,
      build(b){
        for(let s=start;s<Math.min(start+spacing,last);s+=4){
          if(s>=1340&&s<1376)continue
          const {p,y}=wall(s)
          arcadeTrim(new Front(b,p,y))
        }
      },
    })
  }
  ctx.detail({id:'mirage-wheel-support',x:-1210,z:137,radius:33,minTier:1,reach:240,build:pierSupport})
  ctx.detail({id:'mirage-wheel-axle',x:-1210,z:137,radius:31,minTier:2,reach:175,build:pierSupportGear})
}

export function landing(b: Batch) {
  // The wheel deck is 30.5 cm above the promenade. This tapered gangway
  // replaces the old intersecting box and reaches the open side of the rail.
  const a = base(b, -1210, 137, 0, 2.1)
  const corner = (x: number, s: number, y: number) => a.at(x, y, s * 8.5)
  b.quad(corner(63, -1, 0.035), corner(63, 1, 0.035), corner(71, 1, -0.263), corner(71, -1, -0.263), 0xaa8161)
  for (const s of [-1, 1]) {
    b.quad(corner(63, s, 0.035), corner(63, s, -1.63), corner(71, s, -1.63), corner(71, s, -0.263), 0x816954)
    for (const y of [0.53, 1.16])
      b.beam(corner(63, s, 0.035 + y), corner(71, s, -0.263 + y), 0.085, copper, metal)
    for (let j = 0; j <= 4; j++)
      a.box(63 + 2 * j, 0.57 - j * 0.0745, 8.5 * s, 0.154, 1.27, 0.154, brass, metal)
  }
}
export function gatehouse(b: Batch) {
  const a = base(b, -1146, 137, -Math.PI / 2, 2.12)
  for (const s of [-1, 1]) {
    const x = s * 6.95
    a.box(x, 0.423, 0, 1.31, 1.07, 1.66, 0xcaab92, 23)
    lathe(a, x, 0, 0.94, 6.14, 0.43, 0.34, ivory, 0, 10)
    for (const y of [1.16, 5.77, 6.04]) lathe(a, x, 0, y - 0.082, y + 0.082, 0.5, 0.5, copper, metal, 10)
    a.box(x, 6.29, 0, 1.14, 0.45, 1.49, copper, metal)
    for (let j = 0; j < 3; j++) {
      const h = 6.52 + 0.38 * j
      a.box((6.86 - 0.38 * j) * s, h, 0, 2.4, 0.39, 1.6, j === 1 ? night : ivory)
      a.box((6.86 - 0.38 * j) * s, h, -0.835, 2.3, 0.09, 0.08, 0xf2829f, 2)
    }
    duct(b, a.at(x, 3.85, 0), a.at(s * 4.2, 6.72, 0), 0.116, copper, 8, metal)
    const cap = a.at(x, 7.475 - 1.532, 0)
    const f = base(b, cap[0], cap[2], 0, cap[1])
    globe(f)
  }
  a.box(0, 7.21, 0, 12.28, 2.12, 1.36, night)
  for (const y of [6.11, 8.31]) a.box(0, y, 0, 12.23, 0.147, 1.41, 0x56c7c3, 2)
  plaque(a, 0, 7.2, -0.694, 10.5, 2, Print.Pier)
  const reverse = base(b, -1146, 137, Math.PI / 2, 2.12)
  plaque(reverse, 0, 7.2, -0.694, 10.5, 2, Print.Ferry)
}
