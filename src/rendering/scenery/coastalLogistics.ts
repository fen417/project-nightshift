import { Front } from '../frontage'
import type { Batch } from '../geometry'
import { base, duct, rail, steel } from './kit'

const jade = 0x368590,
  ochre = 0xdf9035,
  paint = 0xb95838,
  cream = 0xdcceb0,
  rubber = 0x272d38,
  metal = 88

// Match the freighter's two end frames. Its shipping containers start
// 32 cm above the flat deck and rest on a raised hatch cover.
export function freighterEnds(b: Batch) {
  const a = base(b, 247, -581, Math.PI, -3.4)
  for (const [x, w, h] of [
    [-92, 2, 12],
    [74, 9.6, 9.6],
  ]) {
    b.quad(a.at(x, -2, -w * 0.84), a.at(x, -2, w * 0.84), a.at(x, h, w), a.at(x, h, -w), 0x425363)
    a.box(x, h - 0.47, 0, 0.11, 0.89, w * 1.95, 0xc94824)
  }
  a.box(-10.61, 8.94, 0, 99.14, 0.36, 20.88, 0x636565, metal)
}

export function lifeboats(a: Front) {
  for (const sign of [-1, 1]) {
    // Suspended inside the bridge wing on two paired davits.
    const z = 9.68 * sign
    for (const x of [49, 58]) {
      a.b.beam(a.at(x, 12.31, 7.38 * sign), a.at(x, 16.76, z), 0.166, cream, metal)
      a.b.beam(a.at(x, 16.76, z), a.at(x, 16.76, z + sign * 1.49), 0.159, cream, metal)
      a.b.beam(a.at(x, 16.76, z + sign * 0.09), a.at(x, 14.81, z), 0.059, rubber)
    }
    const rib = (i: number, y: number, side: number) => {
      const x = 47.25 + i * 2.5
      const bow = Math.abs(i - 2.5) / 2.5
      const d = (1.46 - 1.05 * bow ** 3) * (y === 0 ? 0.63 : y === 1 ? 1 : 0.71)
      return a.at(x, [12.24 + 0.54 * bow ** 2, 13.69, 14.87 - 0.27 * bow][y], z + d * side)
    }
    for (let i = 0; i < 5; i++) {
      for (const s of [-1, 1]) {
        a.b.quad(rib(i, 0, s), rib(i + 1, 0, s), rib(i + 1, 1, s), rib(i, 1, s), paint, metal)
        a.b.quad(
          rib(i, 1, s),
          rib(i + 1, 1, s),
          rib(i + 1, 2, s),
          rib(i, 2, s),
          i === 1 || i === 3 ? 0x456474 : 0xe58336,
          i === 1 || i === 3 ? 20 : 0,
        )
        a.b.beam(rib(i, 1, s), rib(i + 1, 1, s), 0.091, rubber)
      }
      for (const j of [0, 2])
        a.b.quad(rib(i, j, -1), rib(i, j, 1), rib(i + 1, j, 1), rib(i + 1, j, -1), j === 0 ? paint : ochre)
    }
    for (const i of [0, 5])
      for (const j of [0, 1])
        a.b.quad(rib(i, j, -1), rib(i, j, 1), rib(i, j + 1, 1), rib(i, j + 1, -1), paint)
  }
}

function wheel(a: Front, x: number, y: number, z: number, size: number) {
  const d = Math.sign(z)
  for (const [radius, width, color, kind] of [
    [size, 0.2, rubber, 0],
    [size * 0.562, 0.221, rail, metal],
    [size * 0.31, 0.24, ochre, metal],
  ]) {
    duct(a.b, a.at(x, y, z - d * 0.18), a.at(x, y, z + d * width), radius, color, 10, kind)
    // Cap the open wheel face.
    const p = (i: number) =>
      a.at(x + Math.cos((i * Math.PI) / 5) * radius, y + Math.sin((i * Math.PI) / 5) * radius, z + d * width)
    for (let j = 1; j < 9; j += 2) a.b.quad(p(0), p(j), p(j + 1), p(j + 2), color, kind)
  }
}

// A compact counterbalanced forklift turning across the loading strip.
// Shipped in the same close-range batch as the original container latches.
export function liftTruck(plot: Front, reverse: boolean) {
  const p = plot.at(0, 0.052, -8.36)
  const a = base(plot.b, p[0], p[2], plot.p.yaw + (reverse ? Math.PI : 0), p[1])
  const frame = 0x2a3942
  a.box(0.28, 0.739, 0, 2.92, 0.58, 1.16, frame, metal)
  a.box(0.66, 1.013, 0, 2.41, 0.458, 1.52, ochre, metal)
  a.box(1.45, 1.262, 0, 0.93, 0.499, 1.51, ochre, metal)
  a.box(1.905, 1.162, 0, 0.154, 0.677, 1.32, frame, metal)
  for (let j = 0; j < 5; j++) a.box(1.995, 1.16 + 0.092 * (j - 2), 0, 0.038, 0.036, 1.11, rail, metal)
  a.box(0.255, 1.32, 0, 0.632, 0.183, 0.71, rubber)
  a.box(0.53, 1.58, 0, 0.16, 0.67, 0.72, rubber)
  a.box(-0.58, 1.205, 0, 0.16, 1.05, 0.19, frame)
  a.b.beam(a.at(-0.59, 1.714, -0.28), a.at(-0.59, 1.714, 0.28), 0.059, rubber)
  for (const s of [-1, 1]) {
    wheel(a, -0.875, 0.476, s * 0.783, 0.476)
    wheel(a, 1.315, 0.371, s * 0.788, 0.371)
    a.box(0.221, 0.725, s * 0.789, 1.01, 0.113, 0.39, rail, metal)
    a.box(0.71, 1.881, s * 0.646, 0.121, 1.48, 0.102, frame, metal)
    a.b.beam(a.at(-0.91, 1.04, s * 0.636), a.at(-0.741, 2.62, s * 0.636), 0.082, frame, metal)
    a.box(-1.288, 1.877, s * 0.507, 0.137, 3.192, 0.127, frame, metal)
    a.box(-1.448, 1.753, s * 0.507, 0.154, 2.884, 0.153, rail, metal)
    a.box(-1.632, 0.913, s * 0.463, 0.107, 1.18, 0.136, frame, metal)
    a.box(-2.288, 0.323, s * 0.463, 1.421, 0.1, 0.138, rail, metal)
    a.box(-0.891, 2.498, s * 0.462, 0.16, 0.123, 0.218, 0xffcb86, 2)
  }
  a.box(-1.385, 3.38, 0, 0.247, 0.145, 1.156, frame, metal)
  a.box(-1.558, 1.08, 0, 0.186, 0.362, 1.246, rail, metal)
  a.box(-0.022, 2.666, 0, 1.811, 0.181, 1.574, ochre, metal)
  a.box(0.519, 2.84, 0, 0.157, 0.212, 0.159, 0xe48d43, 2)
}

export function gantryEquipment(a: Front, loaded: boolean, id: number) {
  for (const s of [-1, 1]) {
    const x = s * 5.31
    // Triangulated head frame in ocean blue with working lights on the top chord.
    a.b.beam(a.at(x, 20.12, 10.14), a.at(x, 33.72, 3), 0.36, jade, metal)
    for (let i = 0; i < 5; i++) {
      const v = (j: number, front: boolean) => {
        const t = j / 5
        return a.at(x, 20.15 + t * 13.58, (front ? -5.34 : 10.14) * (1 - t) + t * 3)
      }
      a.b.beam(v(i, !!(i % 2)), v(i + 1, !(i % 2)), 0.144, jade, metal)
    }
    for (const z of [-19.82, -11.61, 13.56, 21.26]) {
      a.box(x, 18.246, z, 1.29, 0.244, 1.52, nightFixture, metal)
      a.box(x, 18.085, z, 1.11, 0.09, 1.26, 0x84e2e5, 2)
    }
    for (const z of [-4, 7]) {
      // Walkway, motor enclosure and bumpers all sit on the real bogie.
      a.box(s * 7.84, 1.849, z, 3.83, 0.33, 4.28, 0x3f717d, metal)
      a.box(s * 8.938, 2.44, z, 1.016, 1.03, 2.34, jade, 11)
      for (let j = 0; j < 4; j++)
        a.box(s * 8.934, 2.221 + 0.152 * j, z - 1.192, 0.81, 0.065, 0.085, steel, metal)
      for (let k = -1; k <= 1; k++)
        a.b.beam(
          a.at(s * 7.81 + k * 0.86 - 0.29, 0.56, z - 1.971),
          a.at(s * 7.81 + k * 0.86 + 0.29, 1.38, z - 1.971),
          0.142,
          ochre,
        )
    }
    a.b.beam(a.at(s * 5.31, 20.23, -12.4), a.at(s * 2.109, 13.545, -12.4), 0.069, steel, metal)
    a.b.beam(a.at(s * 5.31, 20.23, -13.6), a.at(s * 2.109, 13.545, -13.6), 0.069, steel, metal)
    a.box(s * 2.31, 13.218, -13, 0.468, 0.673, 2.682, jade, metal)
  }
  a.box(0, 33.31, 3, 11.36, 0.265, 0.68, jade, metal)
  a.box(0, 33.16, 2.62, 10.3, 0.144, 0.088, 0x83dae5, 2)
  // A trailed load on alternate cranes keeps the neighbouring drop zones clear.
  if (loaded) {
    a.box(0, 11.545, -13, 6.247, 2.698, 2.498, id % 2 ? 0x43807c : 0xb56449, 11)
    for (const s of [-1, 1]) {
      a.box(3.032 * s, 11.54, -14.296, 0.162, 2.64, 0.13, rail, metal)
      a.box(0, 11.52 + s * 1.272, -14.277, 6.21, 0.164, 0.095, 0x455863, metal)
    }
    a.label(0, 11.665, -14.312, 4.35, 1.29, id % 2 ? 35 : 34, 16)
  }
  // Cab windscreen surround, framed side lites and wiper.
  a.box(5.34, 18.842, -6, 3.45, 0.193, 4.63, jade, metal)
  a.box(5.34, 16.84, -8.176, 3.15, 0.086, 0.25, jade, metal)
  a.b.beam(a.at(4.68, 16.889, -8.241), a.at(5.34, 17.56, -8.241), 0.047, steel, metal)
  a.box(6.933, 17.61, -6, 0.13, 1.22, 3.13, 0xb9956f, 20)
  for (const z of [-7.63, -6, -4.37]) a.box(7.015, 17.61, z, 0.084, 1.275, 0.101, jade, metal)
}
const nightFixture = 0x254551
