import { registerApproachPockets } from './airIndustryApproach'
import { serviceCabinet, serviceLamp } from './serviceStreets'
import { launder, processDetail, valve } from './worksProcess'
import type { Front } from '../frontage'
import type { Batch } from '../geometry'
import { base, bulb, circle, duct, lathe, night, rail, steel, type Landscape } from './kit'

const oxide = 0x885343,
  beamGrey = 0x4d5559,
  zinc = 0x879391,
  safety = 0xc8984c
const mat = { fluted: 11, hearth: 19, glass: 20, brick: 23, plume: 29 } as const
function rollerHouse(a: Front) {
  a.box(-95, 3.16, 35, 17, 7.9, 14, 0x686467, mat.fluted)
  a.box(-95, 7.93, 35, 18.5, 1.84, 15.31, 0x727879, mat.fluted)
  a.box(-95, 4.6, 27.72, 14.1, 1.7, 0.26, 0x987755, mat.glass)
  a.box(-95, -0.19, 31, 19.5, 1.92, 21.01, 0x5a5750)
}
function coveredIncline(a: Front) {
  rollerHouse(a)
  // Twin-chord diagonal lattice, lighting under the maintenance side only.
  const v = (f: number, dy: number, z: number) => a.at(-94 + f * 89, 8.3 + f * 40 + dy, 35 + z)
  for (const s of [-1, 1]) {
    a.b.beam(v(0, 0, s * 2.4), v(1, 0, s * 2.4), 0.39, oxide)
    a.b.beam(v(0, 4.72, s * 2.4), v(1, 4.72, s * 2.4), 0.31, beamGrey)
    a.b.quad(
      v(0, 4.64, s * 2.65),
      v(1, 4.64, s * 2.65),
      v(1, 5.64, 0),
      v(0, 5.64, 0),
      0x6d7778,
      mat.fluted,
      90,
      3,
    )
    for (let j = 0; j < 10; j++) {
      a.b.beam(v(j / 10, 0, s * 2.4), v((j + 1) / 10, 4.65, s * 2.4), 0.2, oxide)
      a.b.beam(v(j / 10, 4.65, s * 2.4), v(j / 10, 0, s * 2.4), 0.2, zinc)
      const f = j / 10 + 0.008
      a.b.quad(
        v(f, 0.4, s * 2.41),
        v(f + 0.083, 0.4, s * 2.41),
        v(f + 0.083, 2.01, s * 2.41),
        v(f, 2.01, s * 2.41),
        j % 3 === 0 ? 0x666c68 : 0x767c78,
        mat.fluted,
        8,
        1.6,
      )
    }
    for (const f of [0.23, 0.48, 0.71]) {
      const x = -94 + f * 89,
        top = 8.3 + 40 * f
      a.box(x, top * 0.5, 35 + s * 2.55, 0.61, top, 0.89, beamGrey)
      a.box(x, 0, 35 + s * 2.55, 2.95, 1.43, 3.3, 0x67625b)
    }
  }
  a.b.quad(v(0, 0.27, -1.65), v(1, 0.27, -1.65), v(1, 0.27, 1.65), v(0, 0.27, 1.65), night)
  for (let j = 0; j < 10; j++) {
    a.b.beam(v(j / 10, 0.03, -2.63), v(j / 10, 0.03, 2.63), 0.24, zinc)
    if (j % 3 === 1) a.b.beam(v(j / 10, 3.61, -2.43), v(j / 10 + 0.027, 3.61, -2.43), 0.12, 0xffcea6, 2)
  }
  // Receiving chute enters the top of the existing furnace housing.
  a.box(-5, 48.88, 35, 10.36, 9.62, 10.1, oxide, mat.fluted)
  a.box(-5, 54.21, 35, 11.13, 1.04, 10.89, beamGrey)
}
function manifold(a: Front, x: number, z: number) {
  const p = (dx: number, dy: number, dz: number) => a.at(x + dx, dy, z + dz)
  duct(a.b, p(-9, 2.85, 0), p(9, 2.85, 0), 0.94, oxide, 10)
  for (const side of [-1, 1]) {
    const dx = side * 5.83
    a.box(x + dx, 1.05, z, 1.39, 2.1, 1.57, beamGrey)
    a.box(x + dx, 0.18, z, 2.44, 0.86, 2.28, 0x686658)
    for (const d of [-0.2, 0.2])
      duct(a.b, p(dx + d - 0.11, 2.85, 0), p(dx + d + 0.11, 2.85, 0), 1.17, rail, 10)
    for (let j = 0; j < 6; j++) {
      const v = (j * circle) / 6
      a.box(x + dx, 2.85 + Math.sin(v) * 1.04, z + Math.cos(v) * 1.04, 0.66, 0.125, 0.15, 0x6d6458)
    }
    duct(a.b, p(dx, 2.9, 0), p(dx, 4.11, 0), 0.46, 0x745746, 8)
    duct(a.b, p(dx, 4.1, 0), p(dx, 4.84, 0), 0.14, zinc, 6)
    for (let j = 0; j < 8; j++) {
      const off = (i: number) =>
        p(dx + Math.cos((i * circle) / 8) * 0.79, 4.83, Math.sin((i * circle) / 8) * 0.79)
      a.b.beam(off(j), off(j + 1), 0.092, safety)
      if (j % 2 === 0) a.b.beam(p(dx, 4.83, 0), off(j), 0.063, safety)
    }
    // Connect the header at both ends to the existing plant; no floating stubs.
    duct(a.b, p(side * 8.9, 2.85, 0), p(side * 9, 2.85, 6.03), 0.86, oxide, 8)
    duct(a.b, p(side * 9, 2.85, 6), p(side * 9, 0, 6), 0.86, oxide, 8)
  }
}
function castBay(b: Batch, g: Batch, x: number) {
  const a = base(b, x, -1319, Math.PI)
  // Refractory arch voussoirs frame the two existing, animated furnace mouths.
  for (const h of [8.11, 23.49]) {
    for (let j = 0; j < 12; j++) {
      const point = (i: number, r: number, d: number) =>
        a.at(Math.cos((i * Math.PI) / 12) * r, h + Math.sin((i * Math.PI) / 12) * r * 0.56, d)
      b.quad(
        point(j, 11.34, -0.24),
        point(j + 1, 11.34, -0.24),
        point(j + 1, 12.8, -0.24),
        point(j, 12.8, -0.24),
        [0xaa7450, 0x976347, 0xa26e4b][j % 3],
      )
      b.quad(
        point(j, 11.32, -0.31),
        point(j + 1, 11.32, -0.31),
        point(j + 1, 11.32, 0.91),
        point(j, 11.32, 0.91),
        0x754934,
      )
    }
  }
  // A refractory-lined ladle on a rail carriage and a sloping tapping launder.
  const zz = -13
  a.box(0, 0.23, zz, 27, 0.88, 8.2, 0x605649)
  for (const s of [-1, 1]) a.box(0, 0.78, zz + s * 2.13, 26.6, 0.28, 0.26, rail)
  for (const s of [-1, 1])
    for (const n of [-1, 1]) {
      duct(
        b,
        a.at(s * 2.5, 1.37, zz + n * 2.12 - 0.29),
        a.at(s * 2.5, 1.37, zz + n * 2.12 + 0.29),
        0.52,
        steel,
        8,
      )
    }
  a.box(0, 1.78, zz, 7.34, 0.61, 5.21, beamGrey)
  lathe(a, 0, zz, 2.08, 5.69, 2.21, 3.22, 0x654a42, mat.fluted, 14)
  lathe(a, 0, zz, 5.69, 5.84, 3.22, 2.69, 0xc3976e, 0, 14)
  lathe(a, 0, zz, 5.84, 5.38, 2.69, 2.51, 0xb67443, 0, 14)
  lathe(a, 0, zz, 5.37, 5.372, 2.5, 0.02, 0xff852a, mat.hearth, 14)
  for (const s of [-1, 1]) {
    b.beam(a.at(s * 3.68, 2.01, zz), a.at(s * 3.13, 4.98, zz), 0.54, steel)
    b.beam(a.at(s * 8.7, 9.22, -2.1), a.at(s * 2.2, 5.88, zz + 2.16), 0.2, oxide)
  }
  launder(a, g)
  bulb(g, a.at(0.4, 5.81, zz), 3.61, 0xff7d40)
  for (let i = 0; i < 10; i++) {
    const dx = Math.sin(i * 2.39) * 1.34,
      y = 6.1 + (i % 4) * 0.55,
      z = zz + Math.cos(i * 1.91) * 1.23
    b.beam(a.at(dx, y, z), a.at(dx + 0.07, y + 0.32, z + 0.03), 0.035, 0xffa347, 18)
  }
  manifold(a, -17, -15)
}
function coolingGallery(b: Batch, g: Batch) {
  // Separate pipe-water return gallery on the south face of the actual road-20 cooling tower.
  const a = base(b, 1004, -1040, Math.PI)
  for (const s of [-1, 1]) {
    duct(b, a.at(s * 4.22, 2.39, 35), a.at(s * 4.22, 2.39, 50), 1.24, oxide, 10)
    for (const z of [41, 47]) duct(b, a.at(s * 4.22, 2.39, z), a.at(s * 4.22, 2.39, z + 0.42), 1.39, rail, 10)
    a.box(s * 4.22, 1, 46, 3.11, 2.15, 3.42, 0x717169)
  }
  a.box(0, -1.44, 55, 15.7, 3.92, 13.8, 0x6a655b)
  a.box(0, 4.64, 61.3, 15.4, 9.4, 0.6, 0x6c7978, mat.fluted)
  for (const s of [-1, 1]) {
    a.box(s * 7.4, 4.64, 55, 0.53, 9.4, 12.8, 0x64716f, mat.fluted)
    a.box(s * 4.72, 4.06, 49, 4.84, 8.1, 0.31, 0x4e5957, 12)
    a.box(s * 4.72, 4.07, 48.78, 0.14, 7.95, 0.11, rail)
    a.box(s * 4.2, 2.68, 54.5, 3.18, 3.54, 6.7, 0x476061, mat.fluted)
    a.box(s * 4.18, 5.24, 55.6, 1.47, 1.94, 2.47, rail)
    a.box(s * 3.2, 7.15, 53, 3.1, 0.19, 0.27, 0xffbb72, 2)
  }
  a.box(0, 9.45, 55, 16.39, 0.57, 13.83, zinc, mat.fluted)
  a.box(0, 8.19, 48.99, 15.41, 1.83, 0.32, steel)
  duct(b, a.at(5.8, 9.4, 57.2), a.at(5.8, 11.9, 57.2), 0.47, beamGrey)
  g.quad(
    a.at(4.4, 11.91, 57.2),
    a.at(7.2, 11.91, 57.2),
    a.at(15.8, 22, 56.1),
    a.at(5.62, 22, 56.1),
    0x9d9c9c,
    mat.plume,
  )
}
function loadingYard(b: Batch) {
  const a = base(b, -193, -1319, Math.PI),
    y = 0.03
  a.box(78, y - 0.59, -4, 26, 1.97, 16, 0x65615b)
  for (let j = 0; j < 3; j++) {
    const x = 75 + j * 2.14
    a.box(x, 1.15, -6, 1.7, 1.17, 2.21, 0x746150, mat.fluted)
    for (const s of [-1, 1]) a.box(x + s * 0.61, 1.23, -6, 0.125, 1.31, 2.27, rail)
  }
  // Bolt a load-control cluster to the existing loading apron. The lip is
  // deliberately offset from the transport truck and forklift route.
  serviceCabinet(a, 88.4, 0.41, -9.05, 1.54, 1.68, 0x61675a)
  a.box(88.4, 3.06, -8.85, 0.14, 5.19, 0.14, beamGrey)
  serviceLamp(a, 88.4, 5.57, -9.18, 0xffcf91)
  for (let i = 0; i < 5; i++) {
    const x = 85.8 + i * 0.8
    a.b.quad(
      a.at(x, 0.399, -11.89),
      a.at(x + 0.4, 0.399, -11.89),
      a.at(x + 0.78, 0.399, -11.23),
      a.at(x + 0.38, 0.399, -11.23),
      safety,
    )
  }
  // Compact warehouse forklift, forks point at the crated consignments.
  const f = base(b, -193 - 78, -1319 - 1, Math.PI, a.y + 0.055)
  f.box(0, 1.27, 0, 2.02, 1.32, 3.2, 0xb48745, mat.fluted)
  for (const s of [-1, 1]) {
    for (const q of [-1, 1])
      duct(b, f.at(s * 0.92 - 0.13, 0.87, q * 1.08), f.at(s * 0.92 + 0.13, 0.87, q * 1.08), 0.5, night, 8)
    f.box(s * 0.82, 2.47, 0.92, 0.11, 2.36, 0.13, steel)
    f.box(s * 0.82, 2.47, -0.59, 0.11, 2.36, 0.13, steel)
    f.box(s * 0.68, 2.34, -1.68, 0.17, 3.89, 0.18, steel)
    f.box(s * 0.62, 0.6, -2.51, 0.2, 0.13, 1.93, rail)
  }
  f.box(0, 3.68, 0.18, 1.92, 0.18, 1.91, night)
  f.box(0, 1.68, 0.07, 0.91, 0.22, 0.8, night)
  f.box(0, 2.02, 0.41, 0.91, 0.62, 0.13, night)
}
function transferTruck(b: Batch) {
  const f = base(b, -263, -1316, Math.PI / 2)
  f.y += 0.275
  f.box(0, 1.01, 0, 2.1, 0.55, 7.68, steel)
  f.box(0, 1.97, 2.27, 2.35, 1.44, 1.92, 0x947950, 11)
  f.box(0, 2.88, 2.27, 2.13, 0.73, 1.77, 0x446372, 20)
  f.box(0, 3.33, 2.27, 2.4, 0.2, 2.03, 0x9d8866)
  for (const s of [-1, 1]) {
    for (const z of [-2.87, -1.43, 2.35]) {
      duct(b, f.at(s * 1.08 - 0.18, 0.75, z), f.at(s * 1.08 + 0.18, 0.75, z), 0.6, night, 8)
      duct(b, f.at(s * 1.28, 0.75, z), f.at(s * 1.34, 0.75, z), 0.34, rail, 8)
    }
    f.box(s * 1.14, 2.86, 3.14, 0.12, 0.81, 0.12, rail)
    f.box(s * 1.14, 2.86, 1.42, 0.12, 0.81, 0.12, rail)
    f.box(s * 0.87, 1.63, 3.26, 0.46, 0.21, 0.08, 0xe3d3a9, 2)
    f.box(s * 1.15, 1.98, -1.29, 0.16, 1.05, 4.99, 0x774f3f, 11)
    for (let j = 0; j < 5; j++) f.box(s * 1.26, 2.01, -3.5 + j * 1.01, 0.084, 1.09, 0.11, rail)
  }
  f.box(0, 1.53, -1.29, 2.24, 0.18, 5.05, 0x4f4a43)
  f.box(0, 1.98, -3.74, 2.33, 1.01, 0.12, 0x735648, 11)
  f.box(0, 2.12, -0.97, 1.58, 0.98, 3.62, 0x6b5e4f, 11)
  for (const z of [-2.13, 0.39]) f.box(0, 2.63, z, 1.65, 0.09, 0.13, 0xb99465)
}
function gantry(b: Batch, x: number) {
  const a = base(b, x, -1319, Math.PI)
  // Casting hall traveling hoist; south runway stops are bolted to the
  // exterior service shelf. The cable and hook meet the ladle trunnion.
  for (const side of [-1, 1]) valve(a, -17 + side * 5.83, 2.85, -16.6)
  for (const s of [-1, 1]) {
    a.box(s * 9.1, 7.02, -14, 0.58, 14.82, 0.74, beamGrey)
    a.box(s * 9.1, 0, -14, 2.2, 1.48, 2.33, 0x68645d)
    a.b.beam(a.at(s * 9.1, 13.27, -14), a.at(s * 6.02, 15.02, -14), 0.22, oxide)
    a.box(0, 14.93, -14 + s * 0.41, 19.24, 0.37, 0.39, oxide)
    for (let i = 0; i <= 7; i++)
      a.b.beam(
        a.at(-8.59 + i * 2.2, 14.83, -14 + s * 0.41),
        a.at(-7.48 + i * 2.2, 15.86, -14 + s * 0.41),
        0.11,
        safety,
      )
    a.box(0, 16.01, -14 + s * 0.41, 19.24, 0.32, 0.38, safety)
    duct(b, a.at(s * 1.52, 14.45, -14), a.at(s * 1.52, 12.91, -14), 0.13, rail, 6)
    b.beam(a.at(s * 1.52, 12.91, -14), a.at(s * 3.23, 5.36, -13), 0.095, steel)
    b.beam(a.at(s * 3.23, 5.36, -13), a.at(s * 2.99, 4.91, -13), 0.16, rail)
  }
  a.box(0, 15.35, -14, 4.54, 1.34, 3.05, 0xb58b47, 11)
  for (const z of [-14.8, -13.27]) duct(b, a.at(-1.68, 14.22, z), a.at(1.68, 14.22, z), 0.43, rail, 8)
}
export function registerFoundryDetail(ctx: Pick<Landscape, 'detail'>) {
  processDetail(ctx)
  registerApproachPockets(ctx, 'works')
  ctx.detail({
    id: 'koks-transfer-flatbed',
    x: -263,
    z: -1316,
    radius: 7,
    minTier: 2,
    reach: 150,
    build: transferTruck,
  })
  for (const x of [230, -193]) {
    ctx.detail({
      id: 'koks-casting-hoist-' + x,
      x,
      z: -1305,
      radius: 25,
      minTier: 3,
      reach: 158,
      build: (b) => gantry(b, x),
    })

    ctx.detail({
      id: 'koks-charge-' + x,
      x: x + 47,
      z: -1354,
      radius: 67,
      minTier: 1,
      reach: 320,
      build: (b) => coveredIncline(base(b, x, -1319, Math.PI)),
    })
    ctx.detail({
      id: 'koks-cast-' + x,
      x,
      z: -1305,
      radius: 34,
      minTier: 2,
      reach: 210,
      build: (b, g) => castBay(b, g, x),
    })
  }
  ctx.detail({
    id: 'koks-loaders',
    x: -271,
    z: -1315,
    radius: 25,
    minTier: 2,
    reach: 175,
    build: loadingYard,
  })
  ctx.detail({
    id: 'foundry-water-return',
    x: 1004,
    z: -1091,
    radius: 28,
    minTier: 1,
    reach: 290,
    build: coolingGallery,
  })
}
