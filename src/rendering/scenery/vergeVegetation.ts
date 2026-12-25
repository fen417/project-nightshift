import { random } from '../../../shared/roads'
import { sign } from '../cityAtlas'
import type { Front } from '../frontage'
import type { Point } from '../geometry'
import { circle } from './kit'
import { palmBark, featherBlade, palmRachis, palmStub } from './foliageFinish'

// Keep the same seed, ground point, trunk height and crown envelope as the
// inexpensive shoulder silhouettes. These are substitutions, not giant extra
// billboard forests. No solid fixture enters a street or sidewalk approach.
export function sculptPalm(a: Front, seed: number) {
  const rng = random(seed + 9181)
  const h = 9.6 + Math.sin(seed * 1.76) * 1.95
  const lean = 0.84 * Math.sin(seed * 0.273)
  const bend = (s: number) => lean * s * s
  const radius = (s: number) => 0.36 - 0.15 * s + 0.035 * Math.cos(s * 14)
  const ring = (j: number, s: number, ridge = 0): Point => {
    const t = (j * circle) / 8
    return a.at(bend(s) + (radius(s) + ridge) * Math.cos(t), h * s, (radius(s) + ridge) * Math.sin(t))
  }
  // Fine taper, slight S curvature, bark plates and compact leaf-scar rings.
  for (let k = 0; k < 12; k++) {
    const u = k / 12,
      v = (k + 1) / 12
    for (let j = 0; j < 8; j++) {
      const pigment = [0x886a50, 0x9d7857, 0x967454, 0xb98c65][(j * 3 + k * 5 + seed) % 4]
      a.b.quad(
        ring(j, u, (k % 2) * 0.022),
        ring(j + 1, u, (k % 2) * 0.022),
        ring(j + 1, v, ((k + 1) % 2) * 0.022),
        ring(j, v, ((k + 1) % 2) * 0.022),
        pigment,
        palmBark,
      )
    }
  }
  // Older short feather roots under the living crown, then long leaflets
  // arranged around a curved spine instead of opaque, angular giant ribbons.
  for (let j = 0; j < 13; j++) {
    const t = j * 2.39996 + seed * 0.79
    const young = j < 3,
      length = young ? 1.55 + rng() * 0.95 : 2.7 + rng() * 1.22
    const rise = young ? 2.08 + rng() * 0.44 : 1.06 + rng() * 0.89
    const fall = young ? 0.89 : 3.11 + rng() * 0.58
    const p = (s: number, x = 0, dy = 0): Point =>
      a.at(
        lean + s * length * Math.cos(t) - x * Math.sin(t),
        h + rise * Math.sin(s * Math.PI * 0.86) - fall * s * s * s + dy,
        s * length * Math.sin(t) + x * Math.cos(t),
      )
    const colors = [0x375936, 0x557c40, 0x678c48, 0x365a38, 0x7b9153]
    // Radial ribs are physically connected to the leaflets; two-sided city
    // material preserves their silhouette when looked up at from the car.
    for (let k = 0; k < 6; k++) {
      const u = k / 6,
        v = (k + 1) / 6,
        w = 0.04 * (1 - u) + 0.011
      a.b.quad(p(u, -w), p(u, w), p(v, w * 0.8), p(v, -w * 0.8), 0x80934b, palmRachis)
    }
    for (let k = 1; k <= 8; k++) {
      const s = k / 9
      const span = (0.17 + 0.48 * Math.sin(Math.PI * s) ** 0.8) * (young ? 0.66 : 1) * (0.83 + 0.28 * rng())
      for (const side of [-1, 1]) {
        const root = p(s)
        const tip = p(Math.min(1.06, s + 0.11 + (1 - s) * 0.095), side * span, -0.13 - 0.46 * span)
        const foot = p(Math.min(1.01, s + 0.065), side * 0.032, -0.025)
        const shoulder = p(s + 0.055, side * span * 0.48, 0.024)
        const color = colors[(j + k + (side > 0 ? 2 : 0)) % colors.length]
        a.b.quad(root, shoulder, tip, foot, color, featherBlade, 1, 1, 4, 0)
      }
    }
  }
  // Stubs and compact crown fibre, without extending the old trunk footprint.
  for (let j = 0; j < 9; j++) {
    const t = (j * circle) / 9
    a.b.quad(
      a.at(lean + 0.24 * Math.cos(t), h - 0.82, 0.24 * Math.sin(t)),
      a.at(lean + 0.24 * Math.cos(t + 0.34), h - 0.82, 0.24 * Math.sin(t + 0.34)),
      a.at(lean + 0.45 * Math.cos(t + 0.34), h + 0.04, 0.45 * Math.sin(t + 0.34)),
      a.at(lean + 0.45 * Math.cos(t), h + 0.04, 0.45 * Math.sin(t)),
      0x6e603d,
      palmStub,
    )
  }
  // A narrow coping with drainage slots, confined to the existing planter cap.
  for (const s of [-1, 1]) {
    a.box(s * 1.18, 0.89, 0, 0.14, 0.11, 3.36, 0xaa9990)
    a.box(0, 0.89, s * 1.64, 2.24, 0.11, 0.13, 0xb7a69b)
    for (let j = 0; j < 4; j++) a.box(s * 0.72, 0.96, -1.15 + j * 0.76, 0.45, 0.05, 0.32, 0x73834d)
  }
}

export function sculptFir(a: Front, h: number, seed: number) {
  const rng = random(seed + 1817)
  const skew = 0.29 * Math.sin(seed * 0.193),
    phase = rng() * circle
  const palette = [0x264737, 0x304f3c, 0x3f5b43, 0x29473c]
  const trunk = (j: number, s: number) => {
    const v = (j * circle) / 6,
      r = 0.19 * (1 - s) + 0.039
    return a.at(r * Math.cos(v) + skew * s, h * s - 0.16, r * Math.sin(v))
  }
  for (let k = 0; k < 3; k++)
    for (let j = 0; j < 6; j++)
      a.b.quad(
        trunk(j, k / 3),
        trunk(j + 1, k / 3),
        trunk(j + 1, (k + 1) / 3),
        trunk(j, (k + 1) / 3),
        0x705542,
        12,
      )
  // Procedural alpha-tested needle textures on three crossed planes make
  // each tree legible at road speed, with broken-up branch edges on every view.
  // Width lies inside the original fir crown, and the canopy cards extend
  // up to the exact same terminal height.
  const hCard = h * 0.93,
    w = h * (0.43 + 0.015 * rng())
  for (let j = 0; j < 3; j++) {
    const p = { ...a.p, yaw: a.p.yaw + phase + (j * Math.PI) / 3 }
    sign(a.b, p, a.y + hCard * 0.475, w, 52 + (Math.abs(seed) % 2), hCard, 9, 0xffffff)
  }
  // 3D branch fans project slightly beyond the cards, with open spaces
  // between the branches rather than three stacked cones.
  for (let k = 0; k < 5; k++) {
    const y = h * (0.19 + k * 0.136)
    const r = h * (0.205 - k * 0.031)
    for (let j = 0; j < 4; j++) {
      const t = phase + (j * circle) / 4 + k * 0.47 + (rng() - 0.5) * 0.18
      const R = r * (0.74 + rng() * 0.31),
        side = 0.17 * R
      const p = (s: number, u: number, v: number) =>
        a.at(
          skew * (y / h) + R * s * Math.cos(t) - u * Math.sin(t),
          y + v,
          R * s * Math.sin(t) + u * Math.cos(t),
        )
      const root = p(0, 0, h * 0.13),
        tip = p(1, 0, -0.095 * R)
      const ink = palette[(j + k + Math.abs(seed)) % 4]
      for (const s of [-1, 1]) {
        a.b.quad(root, p(0.46, s * side * 0.72, 0.13 * R), p(0.85, s * side, -0.045 * R), tip, ink, 30)
      }
    }
  }
}
