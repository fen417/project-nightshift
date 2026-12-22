import { parkedHeight } from './vectorFlight'
import { apronHeight as apron, concourse, serviceEngine } from './vectorConcourse'
import { registerApproachPockets } from './airIndustryApproach'
import type { Front } from '../frontage'
import type { Batch } from '../geometry'
import { base, circle, duct, night, rail, steel, type Landscape } from './kit'

// The apron, road and aircraft positions are canonical. These are visual-only
// detail recipes, built on demand. An empty apron on Low stays empty.
const warm = 0xffcd88,
  white = 0xc4cbd0,
  indigo = 0x343565,
  amber = 0xc59953,
  coolGlass = 0x306074
function wheel(a: Front, x: number, y: number, z: number, r: number) {
  duct(a.b, a.at(x - 0.13, y, z), a.at(x + 0.13, y, z), r, night, 8)
  for (const s of [-1, 1]) duct(a.b, a.at(x + s * 0.13, y, z), a.at(x + s * 0.17, y, z), r * 0.64, rail, 8)
}
function cart(a: Front, z: number, shade: number) {
  a.box(0, 0.62, z, 1.87, 0.24, 3.28, rail)
  a.box(0, 0.81, z, 1.79, 0.14, 3.18, shade, 11)
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      wheel(a, s * 0.83, 0.35, z + e * 1.08, 0.35)
      a.box(s * 0.83, 1.22, z + e * 1.46, 0.085, 0.99, 0.085, white)
    }
    a.box(s * 0.83, 1.64, z, 0.07, 0.08, 3, white)
    a.box(0, 1.35, z + s * 1.46, 1.68, 0.08, 0.07, white)
  }
  a.box(0, 0.55, z + 1.98, 0.14, 0.12, 0.82, steel)
  for (let j = 0; j < 4; j++) {
    const cx = ((j % 2) - 0.5) * 0.76,
      cz = z + (j < 2 ? -0.63 : 0.53)
    a.box(cx, 1.24, cz, 0.68, 0.7, 1.02, [0x776751, 0x4f5665, 0x68473b, 0x3e5754][j])
    a.box(cx, 1.61, cz, 0.29, 0.065, 0.13, night)
  }
}
function tractor(a: Front) {
  a.box(0, 0.66, 0, 2.03, 0.65, 3.59, 0xab9c71, 11)
  a.box(0, 1.04, 0.98, 1.93, 0.56, 1.39, 0xc7b88b)
  a.box(0, 1.12, -0.92, 1.85, 0.63, 1.19, 0xb9b4a6)
  a.box(0, 1.36, -0.4, 0.82, 0.2, 0.74, night)
  a.box(0, 1.66, -0.67, 0.82, 0.55, 0.12, night)
  for (const s of [-1, 1]) {
    for (const e of [-1, 1]) {
      wheel(a, s, 0.47, e * 1.13, 0.46)
      a.box(s * 0.85, 1.84, e * 0.67, 0.1, 1.54, 0.095, steel)
    }
    a.box(s * 0.69, 1.04, 1.68, 0.33, 0.23, 0.07, 0xffe9ad, 2)
  }
  a.box(0, 2.65, 0, 2, 0.14, 1.71, white)
  a.box(0, 2.85, 0, 0.27, 0.28, 0.28, 0xff870e, 18)
}
function gate(b: Batch, z: number, number: number) {
  // A rotated end cabin lines up with the actual port-side door at x=1630.48.
  // The glazed elbow crosses the final 6 m and the concertina seals towards -Z.
  const bridge = base(b, 1630.48, z, 0, apron)
  bridge.box(3.17, 3.58, 6, 9.55, 0.28, 3.54, steel, 88)
  bridge.box(3.17, 6.36, 6, 9.62, 0.25, 3.61, white)
  for (const side of [-1, 1]) {
    const q = 6 + side * 1.68
    bridge.box(2.74, 4.99, q, 8.38, 2.57, 0.13, coolGlass, 20)
    for (let k = 0; k < 5; k++) {
      const x = -1.44 + k * 2.04
      bridge.box(x, 5, q + side * 0.14, 0.14, 2.61, 0.16, rail, 88)
      if (k < 4)
        b.beam(bridge.at(x, 3.64, q + side * 0.14), bridge.at(x + 2.04, 6.27, q + side * 0.14), 0.066, white)
    }
    bridge.box(side * 1.22, 4.9, 3.14, 0.14, 2.74, 2.33, steel)
    for (let k = 0; k < 6; k++)
      bridge.box(side * 1.32, 4.93, 2.1 + k * 0.38, 0.17, 2.77, 0.15, k % 2 ? rail : night)
  }
  bridge.box(0, 6.32, 3.1, 2.81, 0.22, 2.34, rail)
  bridge.box(0, 3.58, 3.1, 2.81, 0.24, 2.34, night)
  bridge.box(-1.56, 5, 6, 0.24, 2.66, 3.38, indigo, 11)
  bridge.box(0, 2.1, 6, 0.68, 3.15, 0.68, rail, 88)
  bridge.box(0, 0.64, 6, 1.04, 0.64, 2.6, amber)
  for (const end of [-1, 1]) wheel(bridge, 0, 0.55, 6 + end * 0.95, 0.55)
  for (let k = 0; k <= number; k++)
    bridge.box(-1.72, 5, 6 + (k - number / 2) * 0.54, 0.12, 1.41, 0.24, warm, 2)
  // Docked dollies stand outside both the wing envelope and the driving lane.
  const apronCrew = base(b, 1590, z + 19, number % 2 ? 0.07 : -0.12, apron)
  tractor(apronCrew)
  cart(apronCrew, -3.95, 0xafa672)
  cart(apronCrew, -7.89, 0x8e9083)
}
function jetDetails(b: Batch, z: number) {
  const a = base(b, 1618, z, Math.PI / 2, apron + parkedHeight)
  for (const s of [-1, 1]) {
    // Swept flap join, three separated track fairings and cockpit eyebrow.
    for (let i = 0; i < 3; i++) {
      const span = 3 + i * 3.8
      const zz = -4.02 + 0.04 * span,
        height = -0.39 + 0.049 * span
      b.beam(a.at(s * span, height, zz), a.at(s * (span + 3), height + 0.14, zz - 0.27), 0.055, steel)
      duct(
        b,
        a.at(s * span, height - 0.27, zz - 0.67),
        a.at(s * span, height - 0.27, zz + 0.69),
        0.15,
        rail,
        6,
      )
    }
    // Fan discs sit inside, not ahead of, the nacelle lip.
    for (let j = 0; j < 10; j++) {
      const angle = (j * circle) / 10
      const p = (r: number, off: number, depth: number) =>
        a.at(s * 6 + r * Math.cos(angle + off), -1.62 + r * Math.sin(angle + off), depth)
      b.quad(
        p(0.2, 0, 4.16),
        p(0.84, 0.2, 4.11),
        p(0.87, 0.42, 4.09),
        p(0.23, 0.26, 4.17),
        j % 2 ? 0x666970 : 0x454b55,
      )
    }
    duct(b, a.at(s * 6, -1.62, 4), a.at(s * 6, -1.62, 4.37), 0.24, rail, 8)
    // Escape hatches, pilot side window gaskets and exterior pitot heads.
    for (const exit of [-8.48, 12.48]) {
      for (const edge of [-1, 1]) {
        a.box(2.074 * s, 0.2, exit + 0.53 * edge, 0.054, 1.79, 0.079, rail, 88)
        a.box(2.074 * s, 0.2 + edge * 0.87, exit, 0.054, 0.07, 1.03, rail, 88)
      }
      a.box(s * 2.08, -0.02, exit - 0.13, 0.045, 0.083, 0.27, 0xf4b163)
    }
    b.beam(a.at(s * 1.87, 0.11, 14.34), a.at(s * 1.66, 0.03, 16.85), 0.046, rail, 88)
    b.beam(a.at(s * 1.78, 0.08, 15.49), a.at(s * 1.58, 1.13, 15.35), 0.051, rail, 88)
    b.beam(a.at(s * 1.39, -0.46, 17.3), a.at(s * 1.42, -0.58, 18.44), 0.06, rail, 88)
    // Intake rim seam and cone cap.
    for (let j = 0; j < 8; j++) {
      const v = (k: number) =>
        a.at(s * 6 + 0.24 * Math.cos((k * circle) / 8), -1.62 + 0.24 * Math.sin((k * circle) / 8), 4.37)
      const tip = a.at(s * 6, -1.62, 4.47)
      b.quad(v(j), v(j + 1), tip, tip, 0xb0b7bd, 88)
    }
  }
}
function lounge(b: Batch, j: number) {
  const a = base(b, 1608, 285 - j * 24, Math.PI / 2, apron)
  // A projecting glazed waiting bay: terminal wall is its back, not an
  // opaque billboard in front of the seats. Clear apertures are left between trims.
  a.box(0, 0.1, -4.25, 17.6, 0.2, 7.4, 0x727779)
  a.box(0, 4.67, -4.25, 18.13, 0.39, 7.9, 0x8e9292, 11)
  for (const s of [-1, 1]) {
    a.box(s * 8.67, 2.39, -4.1, 0.14, 4.58, 7.5, coolGlass, 20)
    for (const z of [-7.91, -4.12, -0.56]) a.box(s * 8.79, 2.36, z, 0.18, 4.61, 0.18, steel)
    a.box(s * 4.93, 2.31, -7.95, 0.15, 4.53, 0.21, steel)
    a.box(s * 4.8, 4.43, -4.62, 4.86, 0.13, 0.28, warm, 2)
    const cx = s * 4.54
    a.box(cx, 0.48, -3.83, 4.1, 0.14, 0.16, steel)
    for (let k = 0; k < 5; k++) {
      const x = cx + (k - 2) * 0.81
      a.box(x, 0.77, -3.62, 0.65, 0.13, 0.62, 0x526678)
      a.box(x, 1.13, -3.32, 0.65, 0.63, 0.105, 0x475a69)
    }
    for (const t of [-1, 1]) a.box(cx + t * 1.48, 0.34, -3.78, 0.15, 0.66, 0.41, steel)
  }
  a.box(0, 2.61, -1.61, 3.57, 1.25, 0.19, night)
  for (let k = 0; k < 3; k++)
    a.panel(-0.19, 2.93 - k * 0.27, -1.73, 2.42 - k * 0.22, 0.081, k === 0 ? warm : 0x7eb4b5, 2)
}
function hangar(b: Batch) {
  const a = base(b, 1668, -333, Math.PI / 2, apron),
    w = 23
  serviceEngine(a)
  // Back, side walls and folded roof form a true open maintenance bay.
  a.box(0, 8.01, 25, 46, 16.3, 0.78, 0x6c777c, 11)
  a.box(0, 0.09, 12, 46, 0.22, 26.12, 0x5b6061)
  for (const s of [-1, 1]) {
    a.box(s * w, 7.08, 12.14, 0.77, 14.5, 26.1, 0x7b8383, 11)
    const p = (x: number, y: number, z: number) => a.at(s * x, y, z)
    b.quad(
      p(w + 1.2, 14.13, -1.6),
      p(0, 18.55, -1.6),
      p(0, 18.55, 26.17),
      p(w + 1.2, 14.13, 26.17),
      0x82909b,
      11,
      24,
      28,
    )
    // Sliding leaves sit on opposite sides of a large clear opening.
    a.box(s * (w - 5.95), 6.68, 0.1, 12.5, 13.36, 0.57, 0x526976, 12)
    for (const q of [-1, 0, 1]) a.box(s * (w - 6 + q * 4), 6.7, -0.31, 0.22, 13, 0.21, rail)
    b.beam(p(w, 13.7, -0.8), p(0, 18.03, -0.8), 0.28, steel)
    a.box(s * 8, 8.73, 18.89, 4.7, 0.45, 0.6, 0xffdab7, 2)
    a.box(s * 12, 1.57, 17.67, 5.6, 3.14, 1.2, 0x465965, 11)
    a.box(s * 8, 3.22, 2.7, 0.4, 6.54, 0.4, 0x985e31)
  }
  a.box(0, 13.52, -0.23, 46.78, 0.52, 1.22, steel)
  for (let j = 0; j < 5; j++) {
    a.box(-15 + j * 7.5, 5.8, 24.48, 4.81, 2.93, 0.14, 0xb49c75, 20)
  }
}
function parking(b: Batch) {
  const a = base(b, 1583, 461, 0, apron)
  a.box(0, 0.045, 0, 26, 0.08, 55, 0x454650)
  for (let k = -3; k <= 3; k++) {
    const z = k * 6.8
    a.box(5, 0.1, z, 10, 0.02, 0.17, 0xc2b99d)
    a.box(-5, 0.1, z, 10, 0.02, 0.17, 0xc2b99d)
    for (const x of [-9, 9]) a.box(x, 0.22, z + 2.76, 0.55, 0.26, 2.24, 0xaca397)
    if (k % 2 !== 0) {
      const x = k % 3 === 0 ? -6 : 6,
        side = x < 0 ? -1 : 1,
        tint = [0x516474, 0x6a6260, 0x605253, 0x777570][(k + 3) % 4]
      // Parked civilian service van. Separate window belt, bumper, wheels and roof cap.
      a.box(x, 0.91, z + 3.14, 4.65, 1.2, 1.84, tint)
      a.box(x - side * 0.55, 1.88, z + 3.14, 3.33, 0.95, 1.76, 0x3f5660, 20)
      a.box(x - side * 0.72, 2.42, z + 3.14, 3.02, 0.18, 1.79, tint)
      a.box(x + side * 1.48, 1.46, z + 3.14, 1.34, 0.23, 1.77, tint)
      for (const end of [-1, 1]) {
        for (const s of [-1, 1]) {
          const zz = z + 3.14 + s * 0.9
          duct(b, a.at(x + end * 1.47, 0.52, zz - 0.13), a.at(x + end * 1.47, 0.52, zz + 0.13), 0.4, night, 8)
          a.box(
            x + end * 2.34,
            0.93,
            z + 3.14 + s * 0.63,
            0.08,
            0.21,
            0.37,
            end === side ? 0xa2a49f : 0x6e3832,
          )
        }
      }
    }
  }
  a.box(-11.72, 2.54, 24, 0.24, 5.08, 0.24, rail)
  a.box(-11.72, 4.56, 24, 1.13, 1.16, 0.15, 0x345773)
  // Simple white P constructed from physical enamel strokes.
  for (const [x, y, w, h] of [
    [-0.21, 0, 0.11, 0.65],
    [0, 0.27, 0.46, 0.1],
    [0.19, 0.12, 0.1, 0.34],
    [0, -0.03, 0.41, 0.09],
  ])
    a.box(-11.72 + x, 4.57 + y, 23.9, w, h, 0.06, white)
}
function perimeter(b: Batch, z: number) {
  const a = base(b, 1531, z, 0, apron)
  for (let i = 0; i < 11; i++) {
    const at = (i - 5) * 5.02
    a.box(0, 0.25, at, 0.54, 0.5, 0.54, 0x8b867a)
    a.box(0, 1.55, at, 0.14, 3.01, 0.14, 0x66767e)
    if (i < 10) {
      for (const h of [0.42, 1.84, 2.8]) a.box(0, h, at + 2.51, 0.084, 0.085, 5.02, 0x72818a)
      for (let t = 0; t < 3; t++)
        b.beam(a.at(0, 0.44 + t * 0.4, at), a.at(0, 1.55 + t * 0.4, at + 5.02), 0.039, 0x667681)
    }
  }
}
function controlBay(b: Batch) {
  const a = base(b, 1462, 107, 0, apron)
  // Suspended optics, scanner mast, external service rail at the original tower.
  for (let i = 0; i < 8; i++) {
    const p = (i * circle) / 8
    const at = (r: number, h: number) => a.at(r * Math.cos(p), h, r * Math.sin(p))
    b.beam(at(7.7, 98.9), at(2.4, 102.6), 0.15, rail)
    b.beam(at(11.9, 94.0), at(13.5, 94.4), 0.12, rail)
    if (!(i % 2)) {
      b.box(at(13.55, 94.4), 0.64, 0.31, 0.68, 0x687072)
      b.box(at(13.55, 94.19), 0.33, 0.16, 0.3, 0xc2cccf, 2)
    }
  }
  const mast = a.at(3.63, 101.06, -0.98)
  b.box(mast, 0.18, 3.73, 0.18, rail)
}
export function registerVectorDetail(ctx: Pick<Landscape, 'detail'>) {
  concourse(ctx)
  registerApproachPockets(ctx, 'vector')
  ctx.detail({
    id: 'vector-service-parking',
    x: 1583,
    z: 461,
    radius: 32,
    minTier: 1,
    reach: 211,
    build: parking,
  })
  ctx.detail({
    id: 'vector-tower-optics',
    x: 1462,
    z: 107,
    radius: 19,
    minTier: 3,
    reach: 225,
    build: controlBay,
  })
  for (const z of [-244, -186, 122, 180])
    ctx.detail({
      id: 'vector-perimeter-' + z,
      x: 1531,
      z,
      radius: 27,
      minTier: 2,
      reach: 170,
      build: (b) => perimeter(b, z),
    })
  for (let k = 0; k < 4; k++) {
    const z = 83 - k * 71
    ctx.detail({
      id: 'vector-gate-' + k,
      x: 1621,
      z,
      radius: 60,
      minTier: 1,
      reach: 250,
      build: (b) => gate(b, z, k),
    })
    ctx.detail({
      id: 'vector-jet-' + k,
      x: 1618,
      z,
      radius: 24,
      minTier: 3,
      reach: 167,
      build: (b) => jetDetails(b, z),
    })
  }
  for (const j of [-4, 0, 4])
    ctx.detail({
      id: 'vector-waiting-bay-' + j,
      x: 1605,
      z: 285 - j * 24,
      radius: 19,
      minTier: 2,
      reach: 210,
      build: (b) => lounge(b, j),
    })
  ctx.detail({
    id: 'vector-maintenance-hangar',
    x: 1681,
    z: -333,
    radius: 43,
    minTier: 1,
    reach: 310,
    build: hangar,
  })
  for (const centre of [-640, -480, -320, -160, 0, 160, 320, 480, 640]) {
    ctx.detail({
      id: 'vector-taxi-' + centre,
      x: 1503,
      z: centre,
      radius: 88,
      minTier: 2,
      reach: 240,
      build: (b) => {
        for (let i = -3; i <= 3; i++) {
          const z = centre + i * 20
          b.box([1501, apron + 0.05, z], 0.22, 0.03, 6.7, 0xa99459)
          for (const side of [-1, 1]) {
            b.box([1501 + side * 10.8, apron + 0.145, z], 0.4, 0.21, 0.4, 0x47516b)
            b.box([1501 + side * 10.8, apron + 0.32, z], 0.24, 0.13, 0.24, side < 0 ? 0x667cff : 0x4f9df2, 2)
          }
          b.box([1501, apron + 0.09, z + 5.0], 0.22, 0.06, 0.25, 0x63c7a3, 2)
        }
      },
    })
  }
}
