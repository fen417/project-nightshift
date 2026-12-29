import '@babylonjs/core/Meshes/thinInstanceMesh'
import { northLandmarks } from '../../../shared/northLandmarks'
import { northRoadStart, offset, random, roads, type Pose } from '../../../shared/roads'
import { sign } from '../cityAtlas'
import { Front } from '../frontage'
import { Batch, type Point } from '../geometry'
import { FootprintGrid } from '../spatialVisibility'
import { publicRoadClearance } from '../streetscape'
import { bulb, circle, duct, steel, towerLight, type Landscape } from './kit'
import { terrainBed } from './taigaTerrain'
import { terrainRock } from './terrainFinish'
import { ridgeTree } from './vergeVegetation'

const cedar = 0x995b36,
  beam = 0x603d29,
  amber = 0xffb969,
  trim = 0xb68e60
const sides = [-1, 1]
const bed = (p: Pose) => terrainBed(p.x, p.z)
const onSlope = (b: Batch, p: Pose) => new Front(b, p, bed(p))

// Build each footing to the surveyed corners of the slope. Local -Z looks
// towards the street, so the work lights and timber stacks face the driver.
function footing(a: Front, w: number, d: number) {
  const corners = sides.flatMap((i) => sides.map((j) => bed(offset(a.p, i * w, j * d)) - a.y))
  const high = Math.max(0, ...corners) + 0.19,
    low = Math.min(...corners) - 0.48
  a.box(0, (high + low) / 2, 0, 2 * w, high - low, 2 * d, 0x62615b, 14)
  a.y += high
}

// Carry the loading bays and the shelter entrance down to the uneven ground.
function ramp(a: Front, x: number, z: number, halfWidth: number, length: number) {
  const toe = (side: number) => {
    const p = offset(a.p, x + side * halfWidth, z - length)
    return new Front(a.b, p, bed(p) + 0.045)
  }
  const left = toe(-1),
    right = toe(1)
  const top = (side: number, y: number) => a.at(x + side * halfWidth, y, z)
  a.b.quad(top(-1, 0), top(1, 0), right.at(0, 0, 0), left.at(0, 0, 0), 0x878172, 14)
  for (const side of sides) {
    const end = side < 0 ? left : right
    a.b.quad(top(side, 0), end.at(0, 0, 0), end.at(0, -0.42, 0), top(side, -3), 0x62615b, 14)
  }
}

function roof(a: Front, w: number, d: number, y: number, pitch: number, color: number) {
  for (const side of sides) {
    const edge = side * (w + 0.48),
      peak = y + pitch
    a.b.quad(
      a.at(edge, y, -d - 0.63),
      a.at(edge, y, d + 0.63),
      a.at(0, peak, d + 0.63),
      a.at(0, peak, -d - 0.63),
      color,
      12,
      2 * d + 1.26,
      Math.hypot(w + 0.48, pitch),
    )
    for (const face of sides) {
      const z = face * d
      a.b.quad(
        a.at(side * w, y - 0.05, z),
        a.at(side * w, y + (pitch * 0.48) / (w + 0.48), z),
        a.at(0, peak, z),
        a.at(0, y - 0.05, z),
        cedar,
        12,
      )
      a.b.beam(a.at(edge, y, z + 0.63 * face), a.at(0, peak, z + 0.63 * face), 0.11, trim)
    }
    a.box(edge, y, 0, 0.13, 0.29, 2 * d + 1.26, steel)
  }
}

function logs(a: Front, cx: number, cz: number) {
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 5 - j; i++) {
      const x = cx + (i - 2 + j * 0.5) * 0.79,
        y = 0.42 + j * 0.69,
        z = cz - 2.7 + 0.24 * Math.sin(i + j * 3)
      duct(a.b, a.at(x, y, z), a.at(x, y, cz + 2.7), 0.395, i % 2 ? beam : 0x79533b, 7, 12)
      for (const end of [z, cz + 2.7]) {
        const p = (k: number) =>
          a.at(x + 0.395 * Math.sin((k * circle) / 7), y + 0.395 * Math.cos((k * circle) / 7), end)
        const centre = a.at(x, y, end)
        for (let k = 0; k < 7; k++) a.b.quad(p(k), p(k + 1), centre, centre, i % 2 ? 0xe5ae69 : 0xbf8e53, 12)
      }
    }
  for (const side of sides)
    for (const z of [-1.8, 1.8]) a.box(cx + side * 2, 0.68, cz + z, 0.16, 1.36, 0.21, steel)
}

function sawmill(a: Front) {
  footing(a, 16, 8)
  a.box(0, 3, 1, 15, 6, 12, 0x6a4132, 12)
  roof(new Front(a.b, offset(a.p, 0, 1), a.y), 7.5, 6, 6, 2.7, 0x53473c)
  for (const side of sides) {
    const x = side * 3.47
    a.panel(x, 2.06, -5.04, 5.78, 4.12, 0x1c2a2a)
    for (let i = 0; i < 3; i++) a.panel(x + (i - 1) * 1.81, 4.97, -5.06, 1.61, 1.08, amber, 20)
    for (let i = 0; i < 5; i++) a.box(side * 7.51, 4.71, -3.46 + i * 2.26, 0.08, 1.18, 1.94, amber, 20)
    for (const dx of [-2.95, 2.95]) a.box(x + dx, 2.98, -5.14, 0.24, 5.96, 0.25, trim)
    a.box(x, 4.2, -5.27, 6.1, 0.24, 0.43, 0x836239)
    ramp(a, x, -8, 2.89, 5.5)
    logs(a, side * 11.7, -2.8)
  }
  // The high extraction duct and sawdust hopper identify the mill from the curves above.
  a.box(11.7, 6, 4.87, 4.1, 12, 4.2, 0x717770, 11)
  for (const h of [2.4, 8.7, 11.87]) a.box(11.7, h, 4.87, 4.34, 0.32, 4.48, 0xac6734, 11)
  duct(a.b, a.at(2.6, 7, 4.87), a.at(2.6, 10.7, 4.87), 0.53, steel)
  duct(a.b, a.at(2.6, 10.7, 4.87), a.at(10, 10.7, 4.87), 0.53, steel)
  a.box(-11.7, 2.8, 4.85, 5.4, 5.6, 4.65, 0x90452c, 12)
  a.box(-11.7, 5.78, 4.85, 5.78, 0.47, 4.96, steel)
  a.panel(-11.7, 3.78, 2.5, 4.44, 1.74, 0xffbd74, 20)
}

function lookout(a: Front, glow: Batch) {
  footing(a, 4.8, 4.8)
  const level = 5.9
  for (let i = 0; i < 4; i++) {
    const y = i * level,
      r = 4.2 - i * 0.41,
      t = r - 0.41,
      dir = i % 2 ? -1 : 1
    for (const x of sides)
      for (const z of sides) {
        const p = a.at(r * x, y, r * z),
          q = a.at(t * x, y + level, t * z)
        a.b.beam(p, q, 0.29, beam)
        a.b.beam(p, a.at(-t * x, y + level, t * z), 0.113, cedar)
        a.b.beam(p, a.at(t * x, y + level, -t * z), 0.113, cedar)
      }
    // Alternating flights meet on the same side of the central stairwell.
    const edge = t + 0.275
    for (const side of sides) {
      a.box(side * (edge + 2) * 0.5, y + level, 0, edge - 2, 0.29, 2 * edge, trim, 12)
      a.box(0, y + level, side * (edge + 1.74) * 0.5, 4, 0.29, edge - 1.74, trim, 12)
      const z = dir * 0.85 + side * 0.7
      a.b.beam(a.at(dir * 2, y, z), a.at(-dir * 2, y + level, z), 0.1, steel)
    }
    for (let j = 0; j < 22; j++)
      a.box(dir * (2 - (4 * (j + 0.5)) / 22), y + (level * j) / 22, dir * 0.85, 0.24, 0.12, 1.58, trim, 12)
  }
  const y = level * 4
  a.box(0, y, 0, 9.42, 0.42, 9.42, cedar, 12)
  a.box(0, y + 0.82, 0, 6.1, 1.26, 6.1, beam, 12)
  a.box(0, y + 2.41, 0, 6.08, 1.95, 6.08, amber, 20)
  for (const side of sides) {
    for (let i = -3; i <= 3; i++) {
      a.box(side * 3.06, y + 2.42, i, 0.116, 2.1, 0.14, beam)
      a.box(i, y + 2.42, side * 3.06, 0.14, 2.1, 0.116, beam)
      a.box(side * 4.5, y + 0.73, i * 1.5, 0.09, 1.2, 0.09, steel)
      a.box(i * 1.5, y + 0.73, side * 4.5, 0.09, 1.2, 0.09, steel)
    }
    a.box(side * 4.5, y + 1.34, 0, 0.11, 0.12, 9.1, trim)
    a.box(0, y + 1.34, side * 4.5, 9.1, 0.12, 0.11, trim)
  }
  roof(a, 3.48, 3.41, y + 3.36, 2.13, 0x68382d)
  a.box(0, y + 8.28, 0, 0.14, 6.2, 0.14, steel)
  towerLight(a, glow, 0, y + 11.42, 0)
}

function shelter(a: Front) {
  footing(a, 8, 7)
  a.box(0, 2.49, 0, 14.3, 5, 9.2, 0x84573c, 12)
  roof(a, 7.15, 4.6, 5, 5.3, 0x2f4148)
  a.box(0, 1.34, -4.69, 1.6, 2.68, 0.2, 0x332d23, 12)
  for (const side of sides) {
    for (const x of [1.97, 3.83, 5.69]) {
      a.panel(side * x, 2.85, -4.63, 1.58, 3.23, x === 3.83 ? 0xe08c3c : amber, 20)
      a.box(side * x, 2.99, -4.69, 1.61, 0.097, 0.134, beam)
    }
    a.panel(side * 1.24, 6.62, -4.63, 1.94, 2.36, 0xf7b778, 20)
    for (const z of [-3, 0, 3]) a.box(side * 7.19, 2.77, z, 0.09, 2.46, 2.13, 0xf8b767, 20)
    for (let j = 0; j <= 6; j++) a.box(side * (1.55 + j * 0.88), 0.64, -6.76, 0.108, 1.32, 0.1, trim)
    a.box(side * 4.19, 1.27, -6.76, 5.44, 0.14, 0.14, trim)
    a.box(side * 1.27, 1.65, -6.22, 0.18, 3.31, 0.2, beam)
  }
  a.box(0, 3.4, -5.64, 3.3, 0.27, 2.65, 0x43505c)
  ramp(a, 0, -7, 1.12, 4.7)
  a.box(-4.62, 7.56, 1.87, 1.15, 5.86, 1.17, 0x625c54, 14)
  a.box(-4.62, 10.55, 1.87, 1.47, 0.27, 1.57, steel)
}

type Footprint = { p: Pose; radius: number }

// A single tapered crag takes its base from the same triangles as the trees.
// Jagged top and off-centre cap suggest the bedding of the surrounding ridge.
function crag(b: Batch, p: Pose, width: number, h: number, rng: () => number) {
  const cap: Point = [p.x, bed(p) + h, p.z]
  const ring: Point[][] = []
  for (let j = 0; j < 8; j++) {
    const angle = (j * circle) / 8,
      r = width * (0.75 + 0.25 * rng())
    const x = Math.cos(angle) * r,
      z = Math.sin(angle) * r * 0.67
    const q = offset(p, x, z)
    const point = (scale: number, t: number): Point => [
      p.x + (q.x - p.x) * scale,
      cap[1] - h * (1 - t),
      p.z + (q.z - p.z) * scale,
    ]
    ring.push([
      [q.x, bed(q) - 0.18 * width - 0.16, q.z],
      point(0.81, 0.33 + 0.22 * rng()),
      point(0.51 + 0.13 * rng(), 0.76 + 0.3 * rng()),
    ])
  }
  for (const [j, a] of ring.entries()) {
    const c = ring[(j + 1) % ring.length]
    b.quad(a[0], a[1], c[1], c[0], 0x47534c, terrainRock)
    b.quad(a[1], a[2], c[2], c[1], j % 2 ? 0x71817e : 0x617072, terrainRock)
    b.quad(a[2], c[2], cap, cap, 0x576757, terrainRock)
  }
}

const tile = (x: number, z: number) => Math.floor(x / 288) * 100 + Math.floor(z / 288)
type Bind = (mesh: ReturnType<Batch['mesh']>) => void

// The middle distance uses the game's two pine silhouettes as thin instances.
// Cull each stand independently. Only close trees enter the branch worker.
function treeLine(ctx: Landscape, bind: Bind, available: (p: Pose, radius: number) => boolean) {
  const cells = new Map<number, number[]>()
  const rng = random(295077)
  for (let i = -1370; i < 1470; i += 13)
    for (let j = 1640; j < 3430; j += 13) {
      const x = i + rng() * 12,
        z = j + rng() * 12
      // Linked clearings, increasingly sparse and windswept on the high slopes.
      const density =
        0.82 +
        0.22 * Math.sin(x * 0.022 + z * 0.009) +
        0.23 * Math.cos(z * 0.03 - x * 0.013) -
        (z > 2850 ? 0.18 : 0)
      if (rng() > density) continue
      const p = { x, z, yaw: 0 }
      if (!available(p, 6) || publicRoadClearance(p, 15) < 15) continue
      const h = 11 + rng() * 12 + Math.sin(0.042 * x - 0.026 * z) * 3,
        angle = rng() * Math.PI
      const sx = Math.sin(angle) * h,
        cz = Math.cos(angle) * h
      const key = tile(x, z)
      let group = cells.get(key)
      if (!group) cells.set(key, (group = []))
      group.push(cz, 0, -sx, 0, 0, h, 0, 0, sx, 0, cz, 0, x, bed(p) - 0.28, z, 1)
    }
  for (const [key, values] of cells) {
    const b = new Batch()
    for (const yaw of [0, Math.PI / 2]) sign(b, { x: 0, z: 0, yaw }, 0.5, 0.57, 52 + Math.abs(key % 2), 1, 41)
    const mesh = b.mesh('Северный бор · дальний лес', ctx.scene, ctx.city)
    mesh.thinInstanceSetBuffer('matrix', new Float32Array(values), 16, true)
    mesh.thinInstanceRefreshBoundingInfo()
    bind(mesh)
  }
}

export function registerNorthForest(ctx: Landscape, bind: Bind) {
  const terrain = new Map<number, Batch>()
  const batch = (p: Pose) => {
    const key = tile(p.x, p.z)
    let b = terrain.get(key)
    if (!b) terrain.set(key, (b = new Batch()))
    return b
  }
  const sites = new FootprintGrid<Footprint>(64)
  // Reserve the walking clearings first, then rocks, then trees. Largest
  // newcomer is a 20 m outcrop, so only its local grid bucket is needed.
  const reserve = (p: Pose, radius: number) => {
    const r = radius + 20
    sites.insert({ p, radius }, p.x - r, p.z - r, p.x + r, p.z + r)
  }
  const available = (p: Pose, r: number) =>
    sites.at(p.x, p.z).every((site) => (site.p.x - p.x) ** 2 + (site.p.z - p.z) ** 2 > (site.radius + r) ** 2)
  for (const [i, { ri, s, side, label }] of northLandmarks.entries()) {
    const road = roads[ri]
    const p = road.at(s, side * (road.halfWidth + 26))
    p.yaw += (side * Math.PI) / 2
    reserve(p, i === 0 ? 38 : 34)
    const solid = new Batch(),
      glow = new Batch(),
      a = onSlope(solid, p)
    const lamp = (x: number, h: number, z: number, w: number) => {
      a.box(x, h, z, w, 0.1, 0.24, 0xffe3ae, 2)
      bulb(glow, a.at(x, h, z), 2.7, amber)
      const at = offset(p, x, z)
      ctx.light.spot(at, 10, 17, amber, 0.67)
      ctx.light.lamps.add(at, a.y + h, 6, 0.36, amber)
    }
    if (i === 0) {
      sawmill(a)
      for (const side of sides) lamp(side * 3.47, 4.04, -5.33, 3.17)
    } else if (i === 1) {
      lookout(a, glow)
      lamp(0, 5.71, -3.88, 1.48)
    } else {
      shelter(a)
      lamp(0, 3.22, -6.27, 1.9)
    }
    ctx.far(solid, label, false, 610)
    ctx.far(glow, label + ' · огни', true, 610)
  }

  // Break up long roads with local cuts on the uphill side and exposed
  // granite above the switchbacks. Nothing extends across the asphalt.
  for (let ri = northRoadStart; ri < roads.length; ri++) {
    const road = roads[ri],
      rng = random(9231 * ri)
    for (let s = 64; s < road.length - 42; s += 64 + rng() * 107) {
      const side = bed(road.at(s, -20)) > bed(road.at(s, 20)) ? -1 : 1
      const near = road.at(s, side * (road.halfWidth + 17))
      if (near.z < 1680) continue
      const high = near.z > 2380
      if (!high && rng() < 0.43) continue
      const width = 5 + rng() * 9
      if (publicRoadClearance(near, width + 4) < width + 4 || !available(near, width)) continue
      reserve(near, width)
      crag(batch(near), near, width, width * (high ? 1.57 : 0.72), rng)
    }
  }

  for (let ri = northRoadStart; ri < roads.length; ri++) {
    const road = roads[ri],
      rng = random(71275 * ri)
    for (const side of sides)
      for (let s = 15 + rng() * 7; s < road.length - 12; s += 5.7 + rng() * 6.4) {
        const axis = road.at(s)
        const p = road.at(s, side * (road.halfWidth + 6 + rng() * 7))
        // The first metres share the existing forests of the cape and pass.
        if (p.z < (p.x < -680 ? 1300 : 1510) || !available(p, 3.6)) continue
        const down = bed(axis) > bed(p)
        const high = p.z > 2560
        if (high && down && Math.cos(s * 0.021 + ri + side) > 0.19) continue
        const margin = publicRoadClearance(p, 10)
        if (margin < 5.6) continue
        const h = Math.min(3 * margin, (high ? 8 : 11) + rng() * 9)
        const seed = ri * 25471 + Math.floor(s) * side
        ridgeTree(onSlope(batch(p), p), h, seed, rng() < (p.x > 400 ? 0.68 : 0.32) ? 1 : 0)
        if (rng() < 0.38) {
          const q = offset(p, -side * 1.8, 3.5)
          if (publicRoadClearance(q, 4) < 4 || !available(q, 2)) continue
          if (high) crag(batch(q), q, 0.77 + rng(), 0.45 + rng(), rng)
          else ridgeTree(onSlope(batch(q), q), 1.25 + rng() * 0.83, seed + 1, 2)
        }
      }
  }
  for (const b of terrain.values()) ctx.far(b, 'Северный бор · хвоя и гранит', false, 397)
  treeLine(ctx, bind, available)
}
