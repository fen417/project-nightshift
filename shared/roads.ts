import { districtFor } from './territories'

export const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const mod = (x: number, l: number) => ((x % l) + l) % l
export const angle = (a: number) => mod(a + Math.PI, Math.PI * 2) - Math.PI
export interface Pose {
  x: number
  z: number
  yaw: number
}
export const offset = (p: Pose, right = 0, forward = 0): Pose => ({
  x: p.x + right * Math.cos(p.yaw) + forward * Math.sin(p.yaw),
  z: p.z - right * Math.sin(p.yaw) + forward * Math.cos(p.yaw),
  yaw: p.yaw,
})
export const distance = (a: Pose, b: Pose) => Math.hypot(a.x - b.x, a.z - b.z)
export const ground = (x: number, z: number) =>
  Math.sin(x * 0.016) * 1.5 +
  Math.sin(z * 0.012) * 1.9 +
  9 * clamp((x - 415) / 170) ** 2 +
  17 * clamp((x - 590) / 190) ** 1.4 +
  7 * clamp((z - 365) / 130) ** 1.25
export const surface = (x: number, z: number) =>
  ground(x, z) + 0.009 * Math.sin(z * 1.7 + x) * Math.sin(x * 0.15) + 0.006 * Math.cos(z * 0.5 + x * 0.8)
type XY = [number, number]
const points: XY[] = [
  [0, 0],
  [0, 130],
  [16, 235],
  [80, 310],
  [200, 340],
  [320, 335],
  [415, 275],
  [495, 272],
  [570, 205],
  [567, 90],
  [515, 0],
  [488, -94],
  [520, -190],
  [465, -270],
  [338, -276],
  [245, -245],
  [180, -258],
  [95, -300],
  [5, -255],
  [-12, -158],
  [0, -85],
]
export const width = 10.5
const cubic = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
export class Road {
  samples: (Pose & { s: number })[] = []
  length = 0
  knots: number[] = []
  private bounds: { from: number; to: number; left: number; right: number; lo: number; hi: number }[] = []
  constructor(
    ctrl: XY[],
    public loop = true,
    resolution = 48,
    public halfWidth = width,
    public speedLimit = 60,
  ) {
    const n = ctrl.length,
      get = (i: number) => ctrl[loop ? mod(i, n) : clamp(i, 0, n - 1)]
    const add = (x: number, z: number) => {
      const last = this.samples.at(-1)
      if (last) {
        this.length += Math.hypot(x - last.x, z - last.z)
        last.yaw = Math.atan2(x - last.x, z - last.z)
      }
      this.samples.push({ x, z, yaw: last?.yaw ?? 0, s: this.length })
    }
    const count = loop ? n : n - 1
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = [get(i - 1), get(i), get(i + 1), get(i + 2)]
      for (let j = 0; j < resolution; j++) {
        const at = (k: number) => cubic(a[k], b[k], c[k], d[k], j / resolution)
        add(at(0), at(1))
        if (!j) this.knots.push(this.length)
      }
    }
    add(...get(count))
    for (let j = 0; j < this.samples.length - 1; j += 24) {
      const to = Math.min(j + 24, this.samples.length - 1)
      const part = this.samples.slice(j, to + 1)
      const x = part.map((v) => v.x),
        z = part.map((v) => v.z)
      this.bounds.push({
        from: j + 1,
        to,
        left: Math.min(...x),
        right: Math.max(...x),
        lo: Math.min(...z),
        hi: Math.max(...z),
      })
    }
  }
  at(s: number, lane = 0): Pose {
    s = this.loop ? mod(s, this.length) : clamp(s, 0, this.length)
    let i = 0,
      j = this.samples.length - 1
    while (j > i + 1) {
      const m = (i + j) >> 1
      if (this.samples[m].s <= s) i = m
      else j = m
    }
    const a = this.samples[i],
      b = this.samples[j],
      t = (s - a.s) / (b.s - a.s)
    return offset({ x: mix(a.x, b.x, t), z: mix(a.z, b.z, t), yaw: a.yaw + angle(b.yaw - a.yaw) * t }, lane)
  }
  nearest(p: Pose) {
    let ds = Infinity,
      s = 0
    for (const span of this.bounds) {
      const qx = Math.max(0, span.left - p.x, p.x - span.right),
        qz = Math.max(0, span.lo - p.z, p.z - span.hi)
      if (qx * qx + qz * qz >= ds) continue
      for (let i = span.from; i <= span.to; i++) {
        const a = this.samples[i - 1],
          b = this.samples[i],
          dx = b.x - a.x,
          dz = b.z - a.z
        const t = clamp(((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz))
        const d = (a.x + t * dx - p.x) ** 2 + (a.z + t * dz - p.z) ** 2
        if (d < ds) {
          ds = d
          s = mix(a.s, b.s, t)
        }
      }
    }
    const q = this.at(s)
    return { s, d: Math.sqrt(ds), lane: (p.x - q.x) * Math.cos(q.yaw) - (p.z - q.z) * Math.sin(q.yaw) }
  }
}
export const ring = new Road(points)
export const roads = [
  ring,
  new Road(
    [
      [0, 130],
      [145, 130],
      [290, 74],
      [410, 52],
      [515, 0],
    ],
    false,
  ),
  new Road(
    [
      [200, 340],
      [200, 240],
      [237, 98],
      [298, -68],
      [245, -245],
    ],
    false,
  ),
  // Outer roads follow three different landscapes and rejoin the circuit.
  new Road(
    [
      [320, 335],
      [349, 432],
      [460, 514],
      [583, 497],
      [698, 411],
      [728, 334],
      [669, 269],
      [653, 203],
      [777, 151],
      [787, 53],
      [690, 44],
      [567, 90],
    ],
    false,
    36,
    11.6,
    90,
  ),
  new Road(
    [
      [465, -270],
      [488, -401],
      [389, -492],
      [255, -500],
      [86, -493],
      [-48, -411],
      [5, -255],
    ],
    false,
    36,
    12.2,
    110,
  ),
  new Road(
    [
      [-12, -158],
      [-113, -164],
      [-186, -89],
      [-195, 23],
      [-157, 171],
      [-86, 246],
      [16, 235],
    ],
    false,
    36,
    7.4,
    50,
  ),
  new Road(
    [
      [-186, -89],
      [-115, -65],
      [-46, -79],
      [0, -85],
    ],
    false,
    32,
    6.9,
    40,
  ),
  new Road(
    [
      [583, 497],
      [534, 435],
      [487, 362],
      [495, 272],
    ],
    false,
    32,
    7.6,
    60,
  ),
  new Road(
    [
      [255, -500],
      [227, -432],
      [238, -347],
      [245, -245],
    ],
    false,
    32,
    8.8,
    70,
  ),
  new Road(
    [
      [0, -85],
      [102, -108],
      [210, -85],
      [298, -68],
    ],
    false,
    36,
    7.1,
    50,
  ),
  // Western waterfront, an old market cross street, the freight bypass
  // and the north end of the Meridian. Keep old indices stable for saves.
  new Road(
    [
      [-186, -89],
      [-305, -119],
      [-458, -118],
      [-556, -25],
      [-557, 145],
      [-507, 290],
      [-400, 350],
      [-325, 463],
      [-237, 564],
      [-93, 607],
      [55, 592],
      [208, 563],
      [349, 432],
    ],
    false,
    36,
    10.4,
    80,
  ),
  new Road(
    [
      [-157, 171],
      [-245, 210],
      [-355, 195],
      [-433, 218],
      [-507, 290],
    ],
    false,
    32,
    8.1,
    50,
  ),
  new Road(
    [
      [-48, -411],
      [-164, -451],
      [-291, -456],
      [-410, -401],
      [-468, -271],
      [-458, -118],
    ],
    false,
    36,
    11.1,
    90,
  ),
  new Road(
    [
      [200, 340],
      [171, 411],
      [91, 475],
      [55, 592],
    ],
    false,
    36,
    9.8,
    70,
  ),
]
export const roadNames = [
  'Кольцо Лиоры',
  'Северный проспект',
  'Меридиан',
  'Серпантин маяков',
  'Обходной порт',
  'Старый сад',
  'Рыночная',
  'Звёздный спуск',
  'Таможенная',
  'Курьерская',
  'Набережная Ауры',
  'Медный ряд',
  'Грузовая дуга',
  'Аллея ботаников',
]
export function areaOf(road: number, s: number) {
  return districtFor(roads[road].at(s))
}
/** Return a free drive recovery pose on the closest road in the driver's direction. */
export function locate(p: Pose): Pose {
  const options = roads.map((road) => ({ road, ...road.nearest(p) })).sort((a, b) => a.d - b.d)
  const q = options[0].road.at(options[0].s)
  if (Math.cos(q.yaw - p.yaw) < 0) q.yaw = angle(q.yaw + Math.PI)
  return q
}
// [road owning the node, knot index, crossing street, ...additional streets].
export const junctionDefs = [
  [0, 1, 1],
  [0, 4, 2, 13],
  [0, 10, 1],
  [0, 15, 2, 8],
  [2, 2, 1],
  [0, 5, 3],
  [0, 9, 3],
  [0, 13, 4],
  [0, 18, 4],
  [0, 19, 5],
  [0, 2, 5],
  [5, 2, 6, 10],
  [0, 20, 6, 9],
  [3, 3, 7],
  [0, 7, 7],
  [4, 3, 8],
  [2, 3, 9],
  [3, 1, 10],
  [5, 4, 11],
  [10, 5, 11],
  [4, 5, 12],
  [10, 2, 12],
  [10, 10, 13],
]
export const junctions = junctionDefs.map(([r, k, second]) => {
  let p = roads[r].at(roads[r].knots[k])
  if (r === 2 && second === 1) {
    // Find the shared centre of the two interior boulevards.
    for (let j = 0; j < 9; j++) for (const road of [roads[second], roads[r]]) p = road.at(road.nearest(p).s)
  }
  return p
})
export const connections = junctionDefs.map(([main, , ...others], node) =>
  [main, ...others].map((ri, i) => {
    const road = roads[ri],
      s = road.nearest(junctions[node]).s
    return { node, ri, road, s, primary: i === 0 }
  }),
)
export const crossing = (p: Pose, pad = 0) => junctions.some((j) => distance(p, j) < 17 + pad)
export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}
