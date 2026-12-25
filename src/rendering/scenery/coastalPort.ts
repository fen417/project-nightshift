import { roads, type Pose } from '../../../shared/roads'
import { Front } from '../frontage'
import type { Batch, Point } from '../geometry'
import { base, bulb, circle, duct, lathe, rail, steel, type Landscape } from './kit'
import { gantryEquipment, lifeboats, liftTruck } from './coastalLogistics'
import { serviceCabinet, serviceLamp } from './serviceStreets'
import { craneFrame, craneGear, freightFrame, freightRelief } from './portHardware'

const oxide = 0xb06543,
  ivory = 0xd5c9ac,
  amber = 0xffba73,
  basalt = 0x373f48

// A 66 cm drop to the terrain becomes a full quay wall at the basin cut.
// Root this slab down past the lowest possible water plane. The footprint
// stays inside the stock plot, including its road-facing loading strip.
export function quayFoundation(a: Front, crane: boolean) {
  const half = crane ? 9.88 : 10.28
  const rear = crane ? 9.28 : 0.36
  const mouth = crane ? -6.8 : -10.94
  const rim = (j: number, y: number) => a.at(j === 0 || j === 3 ? -half : half, y, j < 2 ? mouth : rear)
  const edge = (j: number, y: number) => rim(j % 4, y)
  const floor = crane ? 0 : 0.052
  a.b.quad(rim(0, floor), rim(1, floor), rim(2, floor), rim(3, floor), 0x685f56, 10, 2 * half, rear - mouth)
  for (let j = 0; j < 4; j++) {
    const span = j % 2 ? rear - mouth : 2 * half
    a.b.quad(edge(j, -16), edge(j + 1, -16), edge(j + 1, floor), edge(j, floor), 0x606468, 23, span, 16)
  }
}
function warp(b: Batch, p: Point, q: Point, sag: number, r: number) {
  let v = p
  for (let j = 1; j <= 6; j++) {
    const t = j / 6
    const w: Point = [
      p[0] + t * (q[0] - p[0]),
      p[1] + t * (q[1] - p[1]) - sag * 4 * t * (1 - t),
      p[2] + t * (q[2] - p[2]),
    ]
    b.beam(v, w, r, 0x9a866d)
    v = w
  }
}
function fender(a: Front, x: number, y: number, z: number) {
  // Faceted torus instead of a solid black disk; lower cheek is backed by
  // rubber, so the opening still reads when two surfaces overlap in silhouette.
  const v = (t: number, u: number): Point => {
    const r = 0.83 + 0.26 * Math.cos((u * circle) / 5)
    return a.at(
      x + r * Math.cos((t * circle) / 12),
      y + r * Math.sin((t * circle) / 12),
      z + 0.25 * Math.sin((u * circle) / 5),
    )
  }
  for (let t = 0; t < 12; t++)
    for (let u = 0; u < 5; u++)
      a.b.quad(v(t, u), v(t + 1, u), v(t + 1, u + 1), v(t, u + 1), u % 3 ? 0x24292d : 0x34373b)
  for (const s of [-1, 1])
    a.b.beam(a.at(x + s * 0.5, y + 0.59, z), a.at(x + s * 0.69, y + 1.18, z + 0.18), 0.043, 0x746f67)
}
function quay(b: Batch) {
  // A series of independent pile-supported mooring dolphins, not a slab or
  // drivable ramp. The old basin and its dockside roads remain untouched.
  for (const [x, w] of [
    [175, 8],
    [211, 11],
    [251, 12],
    [298, 11],
    [327, 7],
  ]) {
    const a = base(b, x, -558, 0, -1.04),
      q = w / 2
    a.box(0, -0.31, 0, w, 0.62, 4.1, 0x797369, 23)
    for (const xx of [-q + 0.86, q - 0.86])
      for (const zz of [-1.44, 1.44]) duct(b, a.at(xx, -7, zz), a.at(xx, -0.61, zz), 0.42, 0x56534e, 7)
    for (const xx of [-q + 1.33, q - 1.33]) {
      lathe(a, xx, 0, 0.02, 0.72, 0.29, 0.3, 0xb98b48, 0, 8)
      a.box(xx, 0.7, 0, 0.96, 0.26, 0.58, 0xd3a050)
      fender(a, xx, -1.22, -2.22)
    }
    const lineX = x + (247 > x ? 4 : -4),
      lx = 247 - lineX
    const stations = [
      [-92, 2, 12],
      [-71, 11.4, 10],
      [-40, 12, 8.8],
      [52, 12, 8.8],
      [74, 9.6, 9.6],
    ]
    const end = stations.findIndex((row) => row[0] >= lx)
    if (end > 0) {
      const [x0, w0, h0] = stations[end - 1],
        [x1, w1, h1] = stations[end]
      const t = (lx - x0) / (x1 - x0),
        w = w0 + (w1 - w0) * t,
        h = h0 + (h1 - h0) * t
      const fairlead: Point = [lineX, -3.4 + h + 0.21, -581 + w - 0.24]
      b.box(fairlead, 0.96, 0.42, 0.37, 0x75746a)
      warp(b, fairlead, [x - q + 1.33, -0.37, -558], 1.18, 0.088)
    }
  }
}
function deckhouse(b: Batch) {
  const a = base(b, 247, -581, Math.PI, -3.4)
  const near = -12.19
  for (const s of [-1, 1]) {
    const z = s * 12.16
    // Stock luminous strip is interrupted by real bridge window mullions.
    for (let j = -4; j <= 4; j++) a.box(57 + j * 2.35, 25, z, 0.17, 1.7, 0.15, basalt)
    a.box(56.7, 26.45, z, 22.8, 0.32, 1.23, ivory)
    a.box(54, 22.64, s * 11.24, 24.7, 0.38, 5.04, ivory)
    a.box(54, 23.9, s * 13.68, 24.5, 0.12, 0.11, rail)
    for (let k = 0; k < 8; k++) a.box(42.1 + k * 3.44, 23.26, s * 13.68, 0.075, 1.28, 0.09, rail)
    for (let x = 49; x <= 61; x += 3) {
      a.box(x, 18.84, s * 7.61, 1.45, 1.37, 0.25, 0x4a5457)
      a.box(x, 18.84, s * 7.76, 0.99, 0.92, 0.15, x % 2 ? 0xbf9d66 : 0x6d8388, x % 2 ? 20 : 0)
    }
    a.box(45.1, 24.24, s * 13.2, 0.61, 0.41, 0.64, s < 0 ? 0xbc332c : 0x46a776, 2)
    a.b.beam(a.at(50, 18.1, s * 7.23), a.at(47.5, 22.3, s * 12.8), 0.2, rail)
  }
  // Long stacks use a small set of panel fittings on the hull-facing rows,
  // not 20k separate container rib instances (the existing corrugated shader handles that).
  for (let j = 0; j < 8; j++) {
    const xx = -54 + j * 12.4,
      levels = j % 3 === 0 ? 2 : 3
    for (let h = 0; h < levels; h++) {
      const y = 10.62 + 3.17 * h
      for (const s of [-1, 1]) {
        a.box(xx + s * 5.74, y, -10.24, 0.22, 2.85, 0.13, 0x60635e)
        a.panel(xx + s * 5.37, y - 1.06, -10.31, 0.63, 0.17, ivory)
      }
      a.box(xx - 0.81, y, -10.27, 0.075, 2.48, 0.14, 0xa8977f)
      if ((j + h) % 3 === 0) a.label(xx + 1.91, y + 0.28, -10.32, 3.81, 1.11, (j + h) % 2 ? 34 : 35, 16)
      // The stock ship models eight transverse container lanes as one row
      // volume. Give all 21 real rows a visible perimeter, corner castings
      // and end seams; retain its hull, texture flutes and actual load height.
      for (const side of [-1,1]) {
        const z=side*10.265
        for(const t of [-1,1]){
          a.box(xx,y+t*1.44,z,11.91,.112,.12,0x696b66,88)
          for(const e of [-1,1])
            a.box(xx+e*5.8,y+t*1.42,z+side*.052,.22,.18,.14,0x8d8c7c,88)
        }
      }
      for(const side of [-1,1])for(let k=1;k<8;k++)
        a.box(xx+side*6.015,y,-10.205+20.41*k/8,.073,2.79,.084,basalt,88)
      if(h===levels-1)for(let k=1;k<8;k++)
        a.box(xx,y+1.51,-10.205+20.41*k/8,11.87,.045,.075,basalt,88)
    }
  }
  // Deck edge below container loads: framed portholes, red/green nav lights,
  // and a railed forecastle. Outer reaches follow the narrowing original bow.
  for (let j = 0; j < 10; j++) {
    const x = -46 + j * 9
    a.box(x, 6.77, near, 0.72, 0.72, 0.18, basalt)
    a.panel(x, 6.77, near - 0.11, 0.46, 0.46, j % 4 === 0 ? 0xffb767 : 0x618188, j % 4 === 0 ? 2 : 0)
  }
  const fore = [
    [-87, 4.1, 11.65],
    [-75, 9, 10.75],
    [-69, 11.5, 10.13],
  ]
  for (let i = 1; i < fore.length; i++)
    for (const s of [-1, 1]) {
      const [x0, z0, h0] = fore[i - 1],
        [x1, z1, h1] = fore[i]
      for (let k = 0; k < 2; k++)
        a.b.beam(a.at(x0, h0 + 0.49 + k * 0.53, s * z0), a.at(x1, h1 + 0.49 + k * 0.53, s * z1), 0.09, ivory)
      a.b.beam(a.at(x0, h0, s * z0), a.at(x0, h0 + 1.05, s * z0), 0.079, rail)
    }
}
function harbourGallery(b: Batch) {
  // Existing Onyx lighthouse: radius 5m gallery, 3m lantern cylinder.
  // Fine dark mullions divide the original warm glazing rather than
  // replacing its lamp; the rail follows the existing lookout platform.
  const a=base(b,55,-546,0,-2.96),n=12
  const at=(j:number,r:number,h:number): Point =>
    a.at(Math.cos(j*circle/n)*r,h,Math.sin(j*circle/n)*r)
  for(let j=0;j<n;j++){
    b.beam(at(j,4.61,32.03),at(j,4.61,33.13),.057,steel,88)
    for(const h of [32.53,33.12])
      b.beam(at(j,4.61,h),at(j+1,4.61,h),.052,steel,88)
    b.beam(at(j,3.025,32.02),at(j,3.025,35.51),.072,basalt,88)
    for(const h of [32.21,35.34])
      b.beam(at(j,3.025,h),at(j+1,3.025,h),.061,ivory,88)
    if(!(j%2))b.beam(at(j,2.89,30.31),at(j,4.56,31.71),.095,steel,88)
  }
}
function capstan(b: Batch) {
  const a = base(b, 247, -581, Math.PI, -3.4)
  lifeboats(a)
  for (const [x, z, y] of [
    [-73, 0, 10.53],
    [-65, 3.3, 10.18],
    [43.1, -4.1, 9.25],
  ]) {
    a.box(x, y - 0.122, z, 3.2, 0.923, 2.7, basalt, 88)
    lathe(a, x, z, y + 0.28, y + 0.62, 1.12, 1.15, 0x996c4d, 88, 12)
    lathe(a, x, z, y + 0.62, y + 1.63, 0.74, 0.67, 0x8c7967, 88, 12)
    lathe(a, x, z, y + 1.63, y + 1.82, 0.98, 0.99, 0xbd9368, 88, 12)
    lathe(a, x, z, y + 1.82, y + 1.86, 0.99, 0.001, 0xa67448, 88, 12)
  }
  for (const x of [53, 60])
    for (const s of [-1, 1]) {
      a.box(x, 28.2, s * 5, 0.15, 2.5, 0.15, rail)
      a.b.beam(a.at(x - 2, 29.2, s * 5), a.at(x + 2, 29.2, s * 5), 0.083, rail)
    }
  a.b.beam(a.at(58, 35.3, -3.8), a.at(58, 35.3, 3.8), 0.14, ivory)
}
export function registerHarbour(ctx: Pick<Landscape, 'detail'>) {
  ctx.detail({
    id: 'onyx-bridge-wings',
    x: 246,
    z: -581,
    radius: 90,
    minTier: 1,
    reach: 390,
    build: deckhouse,
  })
  ctx.detail({
    id: 'onyx-mooring-dolphins',
    x: 249,
    z: -559,
    radius: 85,
    minTier: 2,
    reach: 295,
    build: quay,
  })
  ctx.detail({ id: 'onyx-deck-gear', x: 247, z: -581, radius: 77, minTier: 3, reach: 211, build: capstan })
  ctx.detail({ id: 'onyx-lighthouse-gallery', x: 55, z: -546, radius: 6, minTier: 1, reach: 235, build: harbourGallery })
}
function craneWorks(a: Front, bloom: Batch) {
  // Center lines and elevations match the original quay crane factory.
  for (const x of [-5.31, 5.31]) {
    const outward = Math.sign(x)
    a.box(x + outward * 1.12, 20.32, 0, 0.85, 0.215, 43.2, 0x666b64)
    for (const y of [20.96, 21.45]) a.box(x + outward * 1.49, y, 0, 0.077, 0.09, 43.16, ivory)
    for (let z = -20; z <= 20; z += 4) a.box(x + outward * 1.49, 20.89, z, 0.085, 1.12, 0.081, oxide)
    a.box(x, 19.43, -12.95, 1.46, 1.05, 3.14, basalt)
    for (const zz of [-13.78, -12.28]) {
      duct(a.b, a.at(x - 0.64, 19.13, zz), a.at(x + 0.64, 19.13, zz), 0.43, 0x645d57, 8)
    }
  }
  a.box(0, 21.81, 4.1, 7, 0.52, 3.44, basalt)
  for (let k = 0; k < 3; k++) a.box(-2.02 + k * 2.07, 22.44, 4.1, 1.43, 1.19, 2.31, 0x8b8273, 11)
  a.box(5.39, 15.83, -6, 3.71, 0.23, 4.72, rail)
  for (const s of [-1, 1]) a.box(5.34 + s * 0.85, 17.55, -8.18, 0.092, 1.37, 0.13, basalt)
  a.b.beam(a.at(-4.1, 17.71, 4.85), a.at(4.1, 11.56, 4.85), 0.143, ivory)
  a.b.beam(a.at(-4.1, 17.71, 5.84), a.at(4.1, 11.56, 5.84), 0.143, ivory)
  for (let i = 0; i < 12; i++) {
    const t = (i + 0.4) / 12
    a.box(-4.1 + 8.2 * t, 17.71 - 6.15 * t, 5.34, 0.49, 0.13, 1.13, steel)
  }
  a.box(4.12, 11.45, 5.4, 2.14, 0.22, 3.26, oxide)
  for (const x of [-5.3, 5.3]) {
    a.box(x, 18.18, 1.32, 1.8, 0.37, 1.1, basalt)
    a.box(x, 17.96, 1.32, 1.52, 0.092, 0.89, 0xffc68a, 2)
    bulb(bloom, a.at(x, 17.83, 1.27), 1.78, 0xffb56d)
  }
}
function handling(a: Front, id: number) {
  // All 3 existing stack faces terminate at local Z=-5.725; reinforcement
  // and markings clear that face, keeping access lanes and warehouses free.
  for (let i = -1; i <= 1; i++) {
    const x = i * 6.74
    a.panel(x, 1.47, -5.807, 0.093, 2.71, basalt)
    for (const s of [-1, 1]) {
      a.box(x + s * 1.47, 1.47, -5.86, 0.1, 2.48, 0.124, 0xb0aba0)
      for (const y of [0.51, 2.38]) a.box(x + s * 1.47, y, -5.95, 0.29, 0.135, 0.105, steel)
      a.box(x + s * 3.01, 0.29, -5.88, 0.31, 0.24, 0.16, 0x8d8f83)
    }
    a.panel(x - 1.97, 2.22, -5.96, 0.79, 0.247, ivory)
    for (let n = 0; n < 4; n++)
      a.panel(x - 2.27 + 0.15 * n, 1.97, -5.956, 0.059, 0.165, (n + id + i) % 3 === 0 ? amber : ivory)
  }
}
// Called only for lots which the existing footprint/venue/junction checks
// actually generated (not guessed from the road distance).
export function registerQuayLot(
  ctx: Pick<Landscape, 'detail'>,
  ri: number,
  i: number,
  side: number,
  kind: string | undefined,
  seed?: number,
) {
  if ((kind !== 'crane' && kind !== 'port') || seed === undefined) return
  const road = roads[ri],
    p: Pose = road.at(i, side * (road.halfWidth + 18.5))
  p.yaw += (side * Math.PI) / 2
  if (kind === 'crane') {
    ctx.detail({
      id: 'port-gantry-frame-' + ri + '-' + i + '-' + side,
      x: p.x,
      z: p.z,
      radius: 25,
      minTier: 1,
      reach: 205,
      build(b) { craneFrame(new Front(b, p)) },
    })
    ctx.detail({
      id: 'onyx-gantry-' + ri + '-' + i + '-' + side,
      x: p.x,
      z: p.z,
      radius: 25,
      minTier: 2,
      reach: 225,
      build(b, g) {
        const plot = new Front(b, p)
        // Original large on-quay equipment is site-specific. The new
        // structural fittings below are common to every stock crane.
        if (ri === 4 || ri === 8) {
          craneWorks(plot, g)
          const serial = i / 48 + ri + side
          gantryEquipment(plot, serial % 3 !== 0, serial)
        }
        craneGear(plot)
      },
    })
  } else {
    ctx.detail({
      id: 'port-freight-frame-' + ri + '-' + i + '-' + side,
      x: p.x,
      z: p.z,
      radius: 14,
      minTier: 1,
      reach: 132,
      build(b) { freightFrame(new Front(b,p), seed) },
    })
    ctx.detail({
      id: 'port-freight-relief-' + ri + '-' + i + '-' + side,
      x: p.x,
      z: p.z,
      radius: 14,
      minTier: 2,
      reach: 106,
      build(b) { freightRelief(new Front(b,p), seed) },
    })
    // Existing forklift/service cabinet layout is validated only for the
    // original Onyx coastal sites. All other additions sit on the boxes.
    if (ri !== 4 && ri !== 8) return
    ctx.detail({
      id: 'onyx-pods-' + ri + '-' + i + '-' + side,
      x: p.x,
      z: p.z,
      radius: 14,
      minTier: 3,
      reach: 100,
      build(b) {
        const plot = new Front(b, p)
        handling(plot, i)
        const serial = i / 24 + ri + side
        // Electrical reefer cabinet and service cable: mounted to the end of
        // a stock container face, not a loose obstacle in the yard's lane.
        if (serial % 3 === 0) {
          const x = serial % 2 ? -9.35 : 9.35
          serviceCabinet(plot, x, 0.052, -6.14, 0.72, 1.04, 0x61716b)
          plot.b.beam(plot.at(x, 1.36, -5.95), plot.at(x, 2.7, -5.95), 0.076, basalt)
          serviceLamp(plot, x, 2.65, -6.05, amber)
        }
        if (serial % 4 === 1) liftTruck(plot, serial % 8 === 1)
      },
    })
  }
}
