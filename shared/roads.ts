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
  Math.sin(x * 0.016) * 1.5 + Math.sin(z * 0.012) * 1.9 + 9 * clamp((x - 415) / 170) ** 2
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
  constructor(
    ctrl: XY[],
    public loop = true,
    resolution = 48,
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
    for (let i = 1; i < this.samples.length; i++) {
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
]
/** Return a free drive recovery pose on the closest road in the driver's direction. */
export function locate(p: Pose): Pose {
  const options = roads.map((road) => ({ road, ...road.nearest(p) })).sort((a, b) => a.d - b.d)
  const q = options[0].road.at(options[0].s)
  if (Math.cos(q.yaw - p.yaw) < 0) q.yaw = angle(q.yaw + Math.PI)
  return q
}
export const junctions = [1, 4, 10, 15].map((i) => ring.at(ring.knots[i])).concat([{ x: 237, z: 98, yaw: 0 }])
export const crossing = (p: Pose, pad = 0) => junctions.some((j) => distance(p, j) < 17 + pad)
export function districtAt(s: number) {
  return Math.floor((mod(s + 35, ring.length) / ring.length) * 4)
}
export function random(seed: number) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
}
