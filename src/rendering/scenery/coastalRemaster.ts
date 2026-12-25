import { terrainRock } from './terrainFinish'
import { palmBark, featherBlade, palmRachis } from './foliageFinish'
import type { AddPalm } from './palmRemaster'
import { ground, random, roads } from '../../../shared/roads'
import { Front } from '../frontage'
import { pt, Batch, type Point } from '../geometry'
import { Print } from '../prints'
import { base, brass, bulb, circle, duct, lathe, plaque, rail, steel, type Landscape } from './kit'
import { registerLittoralStops } from './coastalConnectors'
import { registerHarbour } from './coastalPort'
import { balconies, resortLots, veranda } from './coastalResort'
import { mirageHotel } from './mirage'
import { addFacadeProfiles } from './facadeProfiles'
import { galleryProfiles } from './facadeGallery'
import { gatehouse, registerPromenade } from './coastalPromenade'
import { lanternRoom, seawall } from './coastalHeadland'
export { registerQuayLot } from './coastalPort'

// NIGHTSHIFT coast: all additions decorate real 0.17 property footprints.  No
// duplicated road surfaces, route blockers or gameplay colliders.  Each recipe
// builds only for eligible presets in a nearby streaming cell.
const ivoryChart = 0xc1b799
const blush = 0xdb817a,
  stone = 0xd1b89d,
  jade = 0x527477,
  plum = 0x53314e
const neon = [0xff809f, 0x79ddd2, 0xffba81, 0xe899da]
function rib(a: Front, p: Point, q: Point, r: number, col: number, k = 0) {
  a.b.beam(a.at(...p), a.at(...q), r, col, k)
}
// A continuous fanlight with a real frame and material behind it rather than
// concentric emissive rectangles. All relief sits forward of the stock glazing.
function portal(a: Front, id: number) {
  const trim = neon[id % 4],
    main = id % 4 === 0
  const half = main ? 4.15 : 3.2
  a.box(0, 0.16, -0.99, 2 * half + 1, 0.32, 1.86, stone, 23)
  a.box(0, 0.09, -2.04, 2 * half + 1.55, 0.18, 0.49, 0xac9588)
  a.box(0, 2.27, -0.34, half * 2, 4.11, 0.3, 0x31383f)
  for (const s of [-1, 1]) {
    a.panel(s * half * 0.47, 1.95, -0.51, half * 0.84, 3.12, id % 2 ? 0xc79d77 : 0x997068, 20)
    a.box(s * half, 2.23, -0.63, 0.49, 4.19, 0.61, id % 2 ? jade : blush)
    a.panel(s * half, 2.28, -0.95, 0.118, 3.59, brass)
    a.box(s * 0.24, 1.34, -0.57, 0.072, 0.59, 0.13, 0xd6a870)
    a.box(s * (half + 0.55), 2.86, -0.41, 0.39, 1.18, 0.55, brass)
    a.panel(s * (half + 0.55), 2.89, -0.707, 0.22, 0.78, 0xffcd8e, 2)
  }
  a.panel(0, 2.06, -0.547, 0.11, 3.52, brass)
  a.box(0, 3.56, -0.58, half * 2, 0.14, 0.16, brass)
  for (let j = -3; j <= 3; j++)
    rib(a, [j * 0.1, 3.64, -0.53], [(j * (half - 0.36)) / 3, 4.21 - Math.abs(j) * 0.1, -0.54], 0.058, brass)
  a.box(0, 4.42, -0.71, half * 2 + 1.65, 0.32, 0.97, id % 2 ? jade : plum)
  a.panel(0, 4.48, -1.215, half * 2 + 1.51, 0.074, trim, 2)
  if (main) {
    // Fan motif on the existing stepped crown, behind the marquee.
    for (const s of [-1, 1])
      for (let k = 0; k < 3; k++)
        rib(
          a,
          [s * (1.2 + k * 0.47), 12.77, -0.57],
          [s * (2.9 + k * 0.54), 14.87 + k * 0.37, -0.57],
          0.082,
          k === 1 ? trim : brass,
          k === 1 ? 2 : 0,
        )
  }
}
function bench(a: Front, x: number, z: number, yaw = 0) {
  const p = a.at(x, 0, z),
    f = base(a.b, p[0], p[2], a.p.yaw + yaw, p[1])
  for (const k of [-1, 1]) {
    f.box(k * 0.94, 0.28, 0, 0.12, 0.53, 0.58, 0x434a4b)
    rib(f, [k * 0.94, 0.36, 0.13], [k * 0.94, 0.96, 0.26], 0.061, 0x434a4b)
  }
  for (let j = 0; j < 4; j++) f.box(0, 0.54, -0.23 + j * 0.15, 2.48, 0.09, 0.125, 0x966c50)
  for (let j = 0; j < 2; j++) f.box(0, 0.76 + j * 0.18, 0.22 + j * 0.04, 2.47, 0.13, 0.085, 0x916949)
}
// Feathered, wind-bent leaves: the shaded central fold and cut leaflet
// silhouettes stay readable at car height; no alpha quads or new atlas.
function balconyPalm(a: Front, x: number, id: number) {
  const h = 7.54 + Math.sin(id * 1.1) * 0.66,
    z = -4.5,
    lean = 0.78 * Math.sin(id * 1.7)
  const p = (v: number): Point => a.at(x + lean * v * v, 0.93 + h * v, z + 0.18 * v)
  duct(a.b, p(-0.08), p(0.58), 0.235, 0x80664f, 7, palmBark)
  duct(a.b, p(0.58), p(1), 0.19, 0x967858, 7, palmBark)
  const tip = p(1)
  for (let j = 0; j < 16; j++) {
    const theta = j * 2.39996 + id * 0.81
    const r = 2.28 + Math.sin(j * 2.73 + id) * 0.62 - j * 0.041,
      crest = 0.65 + j * 0.107
    const at = (t: number, w: number, lift = 0): Point => {
      const zoff = crest * Math.sin(t * Math.PI * 0.91) + (j * 0.112 - 1.29) * t * t + lift
      return [
        tip[0] + r * t * Math.cos(theta) - w * Math.sin(theta),
        tip[1] + zoff,
        tip[2] + r * t * Math.sin(theta) + w * Math.cos(theta),
      ]
    }
    const col = j % 3 ? 0x4d6749 : 0x70845a
    for (let k = 0; k < 5; k++) {
      const u = k / 5,
        v = (k + 1) / 5,
        w = 0.09 * (1 - u) + 0.012
      a.b.quad(at(u, -w), at(u, w), at(v, w * 0.85), at(v, -w * 0.85), col, palmRachis, 1, v - u, 0, u)
      for (const s of [-1, 1]) {
        const width = (0.35 + 0.22 * Math.sin((u + 0.11) * Math.PI)) * (1 - u * 0.6)
        a.b.quad(
          at(u, 0.023 * s),
          at(u + 0.1, s * 0.035),
          at(Math.min(1.03, v + 0.08), s * width, -width * 0.6),
          at(u + 0.12, s * width * 0.49, -0.08),
          s < 0 ? col : 0x3b5741,
          featherBlade,
          1,
          v - u,
          6 + 2 * k,
          u,
        )
      }
    }
  }
}
// The leisure launch berth extends from the real pier's north coping. There is
// no surface on the road and no invisible landmass under the boats.
function launches(b: Batch) {
  const deck = base(b, -1210, 137, 0, 2.1)
  for (const [i, x] of [-42, 15, 43].entries()) {
    const stem = deck.at(x, -2.6, 35),
      dock = base(b, stem[0], stem[2], 0, stem[1])
    dock.box(0, -0.2, 5, 2.05, 0.4, 14.3, 0x856f60, 12)
    for (const z of [-1.4, 4.5, 11.2]) {
      for (const s of [-1, 1]) {
        dock.box(s * 0.8, -1.96, z, 0.15, 4.53, 0.19, steel)
        dock.box(s * 0.85, 0.43, z, 0.21, 0.22, 0.21, ivoryChart)
      }
    }
    // Gangway bridges the 2.6m difference from main deck to floating dock.
    for (const side of [-1, 1]) {
      dock.b.beam(deck.at(x + side * 0.76, 0.02, 29.2), dock.at(side * 0.76, 0.01, -1.14), 0.095, rail)
      dock.b.beam(deck.at(x + side * 0.76, 0.99, 29.2), dock.at(side * 0.76, 0.97, -1.14), 0.066, rail)
    }
    b.quad(
      deck.at(x - 0.75, 0, 29.2),
      deck.at(x + 0.75, 0, 29.2),
      dock.at(0.75, 0.02, -1.14),
      dock.at(-0.75, 0.02, -1.14),
      0x908b7d,
    )
    const q = dock.at(3.75, -1.27, 3.7)
    const f = base(b, q[0], q[2], 0.06 * Math.sin(i * 3.4), q[1])
    const sections = [
      [-4.45, 1.36, 0.88],
      [-3.14, 1.63, 0.87],
      [0.74, 1.69, 0.85],
      [3.37, 1.01, 1.2],
      [4.65, 0.07, 1.4],
    ]
    const point = (j: number, s: number, top: boolean): Point => {
      const [z, w, y] = sections[j]
      return f.at(s * w * (top ? 1 : 0.6), top ? y : -0.26, z)
    }
    for (let j = 1; j < sections.length; j++) {
      for (const s of [-1, 1]) {
        b.quad(
          point(j - 1, s, false),
          point(j, s, false),
          point(j, s, true),
          point(j - 1, s, true),
          [0x588385, 0xedbda4, 0x9c6764][i],
        )
        b.beam(point(j - 1, s, true), point(j, s, true), 0.052, 0xd2cbb8)
      }
      b.quad(point(j - 1, -1, true), point(j - 1, 1, true), point(j, 1, true), point(j, -1, true), 0xa08063)
    }
    b.quad(point(0, -1, false), point(0, 1, false), point(0, 1, true), point(0, -1, true), 0x72756c)
    for (const s of [-1, 1]) {
      f.box(s * 0.7, 1.33, -1.04, 0.72, 0.58, 0.64, 0xa3917e)
      f.box(s * 0.7, 1.71, -1.27, 0.75, 0.49, 0.17, 0x80776a)
      b.quad(
        f.at(s * 1.32, 1.01, 1.28),
        f.at(s * 1.12, 1.83, 0.78),
        f.at(s * 1.08, 1.78, -0.36),
        f.at(s * 1.34, 1.03, -0.74),
        0x4b7379,
        20,
      )
      b.beam(f.at(s * 1.33, 1.01, 1.28), f.at(s * 1.12, 1.83, 0.78), 0.052, rail)
    }
    b.quad(
      f.at(-1.32, 1.01, 1.28),
      f.at(1.32, 1.01, 1.28),
      f.at(1.12, 1.83, 0.78),
      f.at(-1.12, 1.83, 0.78),
      0x53777e,
      20,
    )
    b.beam(f.at(-1.12, 1.83, 0.78), f.at(1.12, 1.83, 0.78), 0.053, rail)
    f.box(0, 1.19, -4.46, 0.69, 0.89, 0.81, 0x5b6265)
    const rope = f.at(-1.29, 1.03, 1.86)
    sagLine(b, rope, dock.at(0.8, 0.51, 4.5), 0.16, 0.036, 0x92836c)
  }
}

function ticketRoom(a: Front, x: number, label: Print) {
  a.box(x, 1.37, 0, 5.2, 2.72, 3.6, 0xc9ae92, 23)
  a.box(x, 2.92, 0, 5.78, 0.38, 4.04, plum)
  a.panel(x, 1.59, -1.834, 3.72, 1.55, jade, 20)
  a.box(x, 1.01, -2.03, 4.38, 0.16, 0.63, brass)
  plaque(a, x, 2.55, -1.844, 3.21, 0.58, label)
  for (const d of [-1, 1]) a.box(x + d * 1.31, 1.62, -1.89, 0.111, 1.39, 0.12, brass)
}
function pierDressing(b: Batch, glow: Batch) {
  const a = base(b, -1210, 137, 0, 2.16)
  gatehouse(b)
  for (const side of [-1, 1]) {
    // Historic lanterns and slatted benches on the existing pier surface.
    for (const x of [-51, -39, 39, 51]) {
      bench(a, x, side * 24, side < 0 ? 0 : Math.PI)
      a.box(x, 1.81, side * 28.86, 0.54, 3.64, 0.51, 0x52505a)
      a.box(x, 3.77, side * 28.86, 0.73, 0.35, 0.74, brass)
      a.box(x, 4.15, side * 28.86, 0.49, 0.68, 0.5, 0xffcf95, 2)
      bulb(glow, a.at(x, 4.11, side * 28.86), 1.46, 0xffba75)
    }
    // Fixed struts stay aligned under the existing rotating wheel.
    for (const x of [-1, 1])
      for (let j = 0; j < 6; j++) {
        const t = 0.16 + j * 0.11
        a.box(
          x * 25 * (1 - t),
          0.6 + (63 - 0.6) * t,
          side * (13 * (1 - t) + 3.9 * t) - 0.59,
          0.37,
          0.57,
          0.37,
          j % 2 ? 0xffd496 : 0xfb6382,
          28,
        )
      }
    for (const x of [-15, -5, 5, 15]) {
      a.box(x, 1.37, side * 12.65, 0.12, 2.71, 0.12, steel)
      a.box(x, 2.68, side * 12.65, 9.9, 0.15, 0.22, brass)
    }
  }
  ticketRoom(a, 46, Print.Pier)
  ticketRoom(a, -45, Print.Ferry)
}
function marina(b: Batch, k: number) {
  const z = -74 + k * 84,
    a = base(b, 0, 0, 0, -4.9)
  // Existing pontoons in waterfront.ts measure 65 x 4.5m; attach cleats
  // exactly on their top edge and bring each warp back to its real yacht.
  const dockZ = z + 10
  for (let i = 0; i < 3; i++) {
    const index = k * 3 + i
    const vessel = base(b, -648 + Math.sin(index) * 5, -74 + index * 28, 0.91 + 0.19 * Math.sin(index), -4.9)
    for (const s of [-1, 1]) {
      const p = vessel.at(s * 1.7, 1.94, s * 5.3),
        q: Point = [p[0] + s * 1.4, -3.66, dockZ + (p[2] < dockZ ? -2.04 : 2.04)]
      // Only the boat at this pontoon's berth is tied here; no long
      // diagonal ropes through neighbouring hulls.
      if (i === 0) {
        sagLine(b, p, q, 0.35, 0.041, 0xa79474)
        b.box([q[0], q[1] - 0.055, q[2]], 0.76, 0.105, 0.21, 0x766c5f)
      }
      for (const z of [-3.4, 0.51]) vessel.box(s * 2.27, 2.03, z, 0.072, 0.78, 0.072, rail)
      vessel.box(s * 2.27, 2.4, -1.445, 0.074, 0.069, 3.99, rail)
    }
  }
  const xx = -669 - k * 1.7,
    zz = dockZ + 16
  // Work buoy: shouldered float, open cage, contrasting topmark.
  lathe(a, xx, zz, -0.51, 0.35, 0.38, 0.69, 0x343e40, 0, 9)
  lathe(a, xx, zz, 0.35, 1.2, 0.69, 0.38, k % 2 ? 0xab443e : 0x527d65, 0, 9)
  for (const s of [-1, 1]) a.box(xx + s * 0.24, 1.71, zz, 0.08, 1.05, 0.09, rail)
  a.box(xx, 2.19, zz, 0.66, 0.13, 0.6, 0xe3c59d)
  a.box(xx, 2.34, zz, 0.22, 0.23, 0.22, k % 2 ? 0xff7e61 : 0x85e8c1, 2)
}
function sagLine(b: Batch, p: Point, q: Point, sag: number, width: number, color: number) {
  let last = p
  for (let j = 1; j <= 4; j++) {
    const t = j / 4
    const next: Point = [
      p[0] + (q[0] - p[0]) * t,
      p[1] + (q[1] - p[1]) * t - 4 * sag * t * (1 - t),
      p[2] + (q[2] - p[2]) * t,
    ]
    b.beam(last, next, width, color)
    last = next
  }
}
export function registerCoast(ctx: Pick<Landscape, 'detail'>, remaster?:AddPalm) {
  for (const lot of resortLots) {
    const { id: i, z, width: w } = lot
    const x=w*.31*(i%2?-1:1)
    if(remaster){
      const h=7.54+Math.sin(i*1.1)*.66,lean=.78*Math.sin(i*1.7)
      remaster({foot:pt({x:-1100,z,yaw:Math.PI/2},ground(-1100,z)+.93-.08*h,x+lean*.0064,-4.5-.0144),height:h*1.08,crown:.77+Math.sin(i*.82)*.06,seed:110+i,yaw:Math.PI/2})
    }
    ctx.detail({
      id: 'mirage-foyer-' + i,
      x: -1101,
      z,
      radius: 33,
      minTier: 1,
      reach: 195,
      build(b) {
        const a = base(b, -1100, z, Math.PI / 2)
        portal(a, i)
        balconies(a, lot)
        const shell = new Batch()
        mirageHotel(base(shell,-1100,z,Math.PI/2),lot)
        addFacadeProfiles(b,shell,a.p,28,1,'resort')
        for(const side of [-1,1]){
          const inner=lot.main?5.81:4.52,pane=w*.5-inner-4
          galleryProfiles(a,'mirage',side*(inner+pane*.5),pane,.22,4.48,.035,1)
        }
      },
    })
    ctx.detail({
      id: 'mirage-garden-' + i,
      x: -1104,
      z,
      radius: 27,
      minTier: 2,
      reach: 122,
      build(b) {
        const a = base(b, -1100, z, Math.PI / 2)
        balconyPalm(a, x, i)
        bench(a, -w * 0.31 * (i % 2 ? -1 : 1), -6.34)
        const shell=new Batch()
        mirageHotel(base(shell,-1100,z,Math.PI/2),lot)
        addFacadeProfiles(b,shell,a.p,28,2,'resort')
        for(const side of [-1,1]){
          const inner=lot.main?5.81:4.52,pane=w*.5-inner-4
          galleryProfiles(a,'mirage',side*(inner+pane*.5),pane,.22,4.48,.035,2)
        }
        if (i % 3 && !lot.main) {
          const x = (i % 2 ? -1 : 1) * (w * 0.5 - 2.96)
          a.box(x, 7.18, -1.81, 0.18, 0.19, 1.78, brass, 88)
          a.blade(x, 6.6, -2.6, 1.29, 3.7, i % 3 === 1 ? Print.Cinema : Print.Noodles)
        }
      },
    })
    ctx.detail({
      id: 'mirage-veranda-' + i,
      x: -1102,
      z,
      radius: 24,
      minTier: 3,
      reach: 107,
      build(b) {
        veranda(base(b, -1100, z, Math.PI / 2), lot)
      },
    })
  }
  ctx.detail({
    id: 'mirage-pier-promenade',
    x: -1210,
    z: 137,
    radius: 70,
    minTier: 1,
    reach: 265,
    build: pierDressing,
  })
  for (let k = 0; k < 4; k++)
    ctx.detail({
      id: 'meridian-berths-' + k,
      x: -648,
      z: -64 + k * 84,
      radius: 51,
      minTier: 2,
      reach: 235,
      build(b) {
        marina(b, k)
      },
    })
  ctx.detail({
    id: 'mirage-launch-slip',
    x: -1210,
    z: 175,
    radius: 56,
    minTier: 2,
    reach: 250,
    build: launches,
  })
  registerPromenade(ctx)
  registerLittoralStops(ctx)
  registerHarbour(ctx)
  registerCape(ctx)
}
function keeper(a: Front) {
  // On the existing tower bedrock shelf at y+9.5, not sampled on the terrain below it.
  const sx = 15
  for (const s of [-1, 1]) {
    a.b.quad(
      a.at(sx - 8.5, 16.31, 7.0 * s),
      a.at(sx + 8.5, 16.31, 7.0 * s),
      a.at(sx + 8.5, 19.22, 0),
      a.at(sx - 8.5, 19.22, 0),
      0x4a575b,
      11,
    )
    a.b.quad(
      a.at(sx + s * 8.48, 16.32, -7),
      a.at(sx + s * 8.48, 19.19, 0),
      a.at(sx + s * 8.48, 16.32, 7),
      a.at(sx + s * 8.48, 16.32, 0),
      0xc2b39d,
    )
  }
  a.box(sx + 4.43, 18.66, 1.26, 0.84, 2.42, 1.09, 0xa38f7c, 23)
  a.box(sx, 12, -6.105, 1.76, 4.13, 0.16, 0x536861)
  for (const x of [sx - 4.8, sx + 4.8]) {
    a.box(x, 12.86, -6.15, 2.24, 2.72, 0.3, 0x4c5451)
    a.panel(x, 12.86, -6.321, 1.94, 2.38, 0xe2b98e, 20)
    a.panel(x, 12.86, -6.35, 0.082, 2.36, 0x59584f)
    a.panel(x, 12.71, -6.35, 1.94, 0.084, 0x59584f)
  }
  for (const h of [46.65, 47.28])
    for (let j = 0; j < 15; j++) {
      const p = (i: number, y: number): Point => [
        6.72 * Math.cos((i * circle) / 15),
        y,
        6.72 * Math.sin((i * circle) / 15),
      ]
      rib(a, p(j, h), p(j + 1, h), 0.092, rail)
      if (h < 47) rib(a, p(j, 45.98), p(j, 47.3), 0.067, steel)
    }
  for (const y of [17.5, 27.2, 39.2]) {
    const r = 7.9 - (y - 9) * 0.085
    a.box(0, y, -r, 1.28, 2.03, 0.36, 0x646057)
    a.panel(0, y, -r - 0.198, 0.89, 1.52, y > 30 ? 0xb7abab : 0x47595b, 20)
  }
}
function registerCape(ctx: Pick<Landscape, 'detail'>) {
  ctx.detail({
    id: 'cape-keepers-house',
    x: -1109,
    z: 1080,
    radius: 33,
    minTier: 1,
    reach: 330,
    build(b) {
      keeper(base(b, -1109, 1080, 0.57))
    },
  })
  ctx.detail({
    id: 'cape-optics',
    x: -1109,
    z: 1080,
    radius: 11,
    minTier: 2,
    reach: 308,
    build(b) {
      lanternRoom(base(b, -1109, 1080, 0.57))
    },
  })
  ctx.detail({
    id: 'cape-stratified-shore',
    x: -1109,
    z: 1080,
    radius: 86,
    minTier: 2,
    reach: 332,
    build(b) {
      const a = base(b, -1109, 1080, 0.57),
        gen = random(2418)
      seawall(a)
      for (let j = 0; j < 22; j++) {
        const t = (j * circle) / 22 + 0.11 * gen(),
          r = 45 + gen() * 19
        const x = Math.cos(t) * r,
          z = Math.sin(t) * r
        // Embed inclined, weathered clasts in the conical old headland.
        const y = 9 - (r - 41) * 0.7,
          w = 3 + gen() * 7,
          d = 3 + gen() * 4,
          h = 2.4 + gen() * 5
        const rim = (l: number, height: number, scale: number): Point =>
          a.at(
            x + Math.cos((l * circle) / 7) * w * scale + height * 0.28,
            y + height + 0.45 * Math.sin(l * 3.1 + j),
            z + Math.sin((l * circle) / 7) * d * scale,
          )
        for (let k = 0; k < 7; k++) {
          b.quad(
            rim(k, -h * 1.1, 1),
            rim(k + 1, -h * 1.1, 1),
            rim(k + 1, h * 0.61, 0.71),
            rim(k, h * 0.61, 0.71),
            k % 3 ? 0x514f58 : 0x655d64,
            terrainRock,
          )
          b.quad(
            rim(k, h * 0.61, 0.71),
            rim(k + 1, h * 0.61, 0.71),
            rim(k + 1, h * 0.79, 0.46),
            rim(k, h * 0.79, 0.46),
            0x696d69,
            terrainRock,
          )
          b.quad(
            rim(k, h * 0.79, 0.46),
            rim(k + 1, h * 0.79, 0.46),
            a.at(x + h * 0.32, y + h, z),
            a.at(x + h * 0.32, y + h, z),
            0x474e46,
            terrainRock,
          )
        }
      }
    },
  })
  // Only place road furniture on the seaward edge, outside main shoulder,
  // junctions and actual lot entrances (and not in the station's rock mass).
  const road = roads[18]
  for (const s of [184, 491, 739]) {
    const p = road.at(s, -(road.halfWidth + 2.2))
    ctx.detail({
      id: 'cape-survey-plaque-' + s,
      x: p.x,
      z: p.z,
      radius: 4,
      minTier: 2,
      reach: 113,
      build(b) {
        const a = new Front(b, p)
        for (const x of [-0.83, 0.83]) a.box(x, 0.78, 0, 0.11, 1.83, 0.15, 0x627068)
        a.box(0, 1.45, 0, 2.14, 0.83, 0.21, 0x444e49)
        for (const sign of [-1, 1]) a.box(sign * 0.91, 1.46, -0.124, 0.09, 0.56, 0.044, 0xb9bb9d)
        // Coast-survey enamel plaque: signal tower + two waves, not a garage or GPS icon.
        a.box(-0.48, 1.47, -0.131, 0.13, 0.35, 0.041, ivoryChart)
        a.box(-0.48, 1.67, -0.131, 0.22, 0.071, 0.041, ivoryChart)
        for (let j = 0; j < 4; j++)
          for (const h of [1.42, 1.54])
            rib(
              a,
              [-0.19 + j * 0.19, h + (j % 2) * 0.044, -0.14],
              [-0.19 + (j + 1) * 0.19, h + ((j + 1) % 2) * 0.044, -0.14],
              0.023,
              ivoryChart,
            )
      },
    })
  }
}
