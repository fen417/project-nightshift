import { ground, roads } from '../../../shared/roads'
import { Front } from '../frontage'
import { pt, type Batch } from '../geometry'
import { clearance } from '../streetscape'
import { Print } from '../prints'
const track = roads[2],
  deck = 11.2
const steel = 0x414d5d,
  enamel = 0x285181,
  zinc = 0x7a8794,
  dark = 0x1c2836,
  amber = 0xf2a35a
const at = (s: number, x: number, y: number) => pt(track.at(s, x), deck + y)

// Resolve the same pier grid as the viaduct, once. Reserve a little extra around the footing.
const supports = new Set<number>()
function pier(s: number, d: number) {
  const id = s * d
  if (!supports.has(id) && clearance(track.at(s, d * 12)) > 1.43) supports.add(id)
  return supports.has(id)
}
export function viaductWorks(b: Batch, from: number, to: number, fine: boolean) {
  for (let s = from; s < to; s += 4) {
    const a = new Front(b, track.at(s), deck)
    const end = Math.min(s + 4, to)
    if (!fine) {
      a.box(0, -1.345, 0, 5.94, 0.238, 0.24, steel, 88)
      a.box(0, -1.467, 0, 5.94, 0.055, 0.49, zinc, 88)
      for (const d of [-1, 1]) {
        b.beam(at(s, d * 2.41, -1.56), at(end, d * 2.41, -1.56), 0.089, steel, 88)
        if (s % 16 === 8) a.box(d * 1.61, -1.42, 0, 0.45, 0.17, 1.81, amber, 2)
      }
    } else {
      for (const d of [-1, 1]) {
        b.beam(at(s, d * 2.08, -1.556), at(end, d * 2.08, -1.556), 0.069, 0x895238, 88)
        a.box(d * 2.23, -1.643, 0, 0.71, 0.081, 0.196, zinc, 88)
        for (const dx of [1.91, 2.55]) a.box(d * dx, -1.46, 0, 0.062, 0.41, 0.12, steel, 88)
      }
    }
    if (s % 32 !== 0) continue
    for (const d of [-1, 1]) {
      if (!pier(s, d)) continue
      const p = track.at(s, 12 * d),
        base = ground(p.x, p.z) - deck
      const x = d * 12
      if (!fine) {
        a.box(x, base + 0.14, 0, 1.79, 1.16, 1.89, 0x767877)
        a.box(x, base + 0.782, 0, 1.66, 0.184, 1.68, steel, 88)
        for (const y of [base + 1.18, -3.28]) a.box(x, y, 0, 1.43, 0.18, 1.47, zinc, 88)
        for (const z of [-0.65, 0.65]) {
          a.box(x, (base - 2.48) * 0.5, z, 1.33, -base - 4.01, 0.111, steel, 88)
          a.box(x, -2.04, z, 1.69, 0.96, 0.177, steel, 88)
        }
      } else {
        for (const z of [-0.751, 0.751]) {
          for (const dx of [-0.62, 0.62])
            for (const y of [-2.31, -1.78, base + 1.17]) a.box(x + dx, y, z, 0.098, 0.091, 0.075, zinc, 88)
          for (let i = 0; i < 3; i++) {
            const h = base + 1.52 + i * 0.39
            b.beam(a.at(x - 0.55 * d, h, z), a.at(x + 0.55 * d, h + 0.25, z), 0.085, 0xe59741)
          }
        }
        const u = x + 0.722 * d
        a.box(u, base + 2.28, 0, 0.27, 0.91, 0.68, steel, 88)
        a.box(u, base + 2.79, 0, 0.32, 0.115, 0.75, zinc, 88)
        for (const z of [-0.189, 0.189])
          a.box(u, base + (2.74 - base - 1.97) * 0.5, z, 0.078, -base - 4.71, 0.077, 0x6b6d6b, 88)
      }
    }
  }
}

export function stationWorks(b: Batch, s: number, d: number, fine: boolean) {
  for (let t = s - 16; t < s + 16; t += 4) {
    const a = new Front(b, track.at(t + 2), deck)
    const wall = (x: number, y: number, h: number, color: number, k: number) =>
      b.quad(
        at(t, x * d, y),
        at(t + 4, x * d, y),
        at(t + 4, x * d, y + h),
        at(t, x * d, y + h),
        color,
        k,
        4,
        h,
      )
    if (!fine) {
      // Royal blue enamel valance with a ribbon of cold platform light.
      wall(6.11, 4.09, 0.59, enamel, 88)
      wall(6.131, 4.135, 0.062, 0x8bb4de, 2)
      wall(5.86, -0.19, 0.72, steel, 88)
      wall(5.89, 0.174, 0.092, 0xb57839, 2)
      if (t < s + 8 && t >= s - 12) {
        wall(5.72, 1.83, 1.89, 0x32465b, 22)
        b.beam(at(t, 5.73 * d, 0.58), at(t, 5.73 * d, 4.44), 0.057, enamel, 88)
      }
      const p = (u: number, x: number) => at(u, x * d, -0.091)
      b.quad(p(t, 3.01), p(t + 4, 3.01), p(t + 4, 5.83), p(t, 5.83), 0x3a4754)
      if (t % 8 === 0) {
        a.box(4.32 * d, -0.38, 0, 3.18, 0.247, 0.36, steel, 88)
        a.box(4.32 * d, -0.548, 0, 3.18, 0.096, 0.45, zinc, 88)
      }
    } else {
      for (const x of [3.21, 4.67]) b.beam(at(t, d * x, -0.252), at(t + 4, d * x, -0.252), 0.077, steel, 88)
      for (let j = 0; j < 4; j++) a.box(d * 2.54, 0.607, j - 1.5, 0.14, 0.028, 0.56, amber)
      if (t === s - 12) {
        a.box(d * 4.52, 1.634, 0, 0.82, 2.15, 1.56, enamel)
        a.box(d * 4.09, 1.843, 0, 0.091, 1.29, 1.31, 0x96bddd, 2)
        for (let i = 0; i < 5; i++)
          a.box(d * 4.036, 1.334 + i * 0.211, 0, 0.02, 0.086, i % 2 ? 1.14 : 0.86, dark)
      }
      if (t === s - 4) {
        a.box(3.98 * d, 3.72, 0.13, 2.51, 0.61, 0.22, dark)
        a.label(3.98 * d, 3.72, -0.011, 2.28, 0.46, Print.North, 3)
        for (const x of [-0.87, 0.87]) a.box(3.98 * d + x, 4.14, 0.12, 0.077, 0.36, 0.091, steel, 88)
      }
    }
  }
}
export function carriage(a: Front) {
  for (const d of [-1, 1]) {
    // Pendulum doors interrupt two bays. Reserve the remaining lit panes for
    // curtains, seat backs and occasional silhouettes, all within the rail gauge.
    for (const j of [0, 2, 3, 4, 5, 7]) {
      const z = j * 1.72 - 6.02
      a.box(d * 1.823, 2.807, z, 0.023, 0.064, 1.42, steel, 88)
      a.box(d * 1.823, 1.819, z, 0.023, 0.176, 1.42, 0x5f5046)
      if ((j + d) % 3 === 0) {
        a.box(d * 1.83, 2.049, z + 0.241, 0.021, 0.31, 0.43, 0x554342)
        a.box(d * 1.83, 2.304, z + 0.241, 0.024, 0.235, 0.222, 0x473434)
      }
    }
    a.box(d * 1.726, 3.204, 0, 0.122, 0.195, 14.47, enamel, 88)
    for (const z of [-5.1, 5.1]) {
      a.box(d * 1.364, 0.57, z, 0.41, 0.334, 2.74, steel, 88)
      for (const k of [-0.84, 0.84]) a.box(d * 1.675, 0.37, z + k, 0.094, 0.249, 0.251, zinc, 88)
    }
  }
}
