import type { Front } from '../frontage'
import type { Point } from '../geometry'
import type { CityPlot } from './urbanDetail'
import { Print } from '../prints'
import { lathe } from './kit'

const brass = 0xa17a4e,
  steel = 0x3e515d,
  ivory = 0xedc281,
  petrol = 0x1e393b,
  wine = 0x81233b
function lantern(a: Front, x: number, y: number, z: number) {
  a.box(x, y, z + 0.17, 0.29, 0.93, 0.23, steel, 88)
  a.box(x, y, z, 0.245, 0.66, 0.24, ivory, 2)
  for (const d of [-1, 1]) {
    a.box(x, y + d * 0.362, z, 0.33, 0.079, 0.31, brass, 88)
    a.panel(x + d * 0.094, y, z - 0.127, 0.018, 0.66, steel)
  }
}

function grand(a: Front, tier: number) {
  if (tier === 1) {
    // Step the portico out from the wall in three courses of limestone.
    for (let i = 0; i < 3; i++) {
      const w = 5.86 - i * 0.63,
        h = 6.55 - i * 0.44
      for (const d of [-1, 1]) a.box(d * w * 0.5, h * 0.5, -0.24 - i * 0.117, 0.274, h, 0.82, 0x9b896c)
      a.box(0, h, -0.24 - i * 0.117, w + 0.27, 0.24, 0.82, 0xb79c75)
    }
    return
  }
  if (tier === 2) {
    // Open sight lines through the revolving entry. Only the rails and metal
    // shoes move. Glass behind them is opaque and part of the resident lobby.
    const r = 1.31,
      z = -1.61
    lathe(a, 0, z, 3.54, 3.93, r + 0.16, r + 0.16, brass, 88, 24)
    lathe(a, 0, z, 3.56, 3.77, r + 0.18, r + 0.18, ivory, 2, 24)
    a.box(0, 3.81, z, 2.75, 0.23, 2.69, petrol)
    a.box(0, 1.94, z, 0.11, 3.37, 0.11, brass, 88)
    const first = a.b.uv.length
    for (let i = 0; i < 4; i++) {
      const f = (t: number, h: number) =>
        a.at(t * Math.cos((i * Math.PI) / 2), h, z + t * Math.sin((i * Math.PI) / 2))
      const edge = (x: number, y: number, u: number, v: number, size: number) =>
        a.b.beam(f(x, y), f(u, v), size, brass)
      edge(r, 0.29, r, 3.54, 0.042)
      edge(0.04, 0.34, r, 0.34, 0.067)
      edge(0.04, 3.47, r, 3.47, 0.065)
      edge(0.38, 1.38, r, 1.38, 0.032)
    }
    const pivot = a.at(0, 0, z)
    for (let j = first; j < a.b.uv.length; j += 2) {
      a.b.uv[j] = pivot[0]
      a.b.uv[j + 1] = pivot[2] - 16384
      a.b.col[j * 2 + 3] = 71
    }
    for (const d of [-1, 1]) {
      lantern(a, d * 2.97, 3.05, -0.852)
      for (const z of [-2.16, -3.33]) a.box(d * 1.91, 0.76, z, 0.083, 1.11, 0.083, brass, 88)
      a.b.beam(a.at(d * 1.91, 1.25, -2.16), a.at(d * 1.91, 1.07, -2.74), 0.046, wine)
      a.b.beam(a.at(d * 1.91, 1.07, -2.74), a.at(d * 1.91, 1.25, -3.33), 0.046, wine)
    }
    return
  }
  for (const x of [-5.27, 5.27]) {
    for (const y of [1, 4.38])
      for (let i = 0; i < 3; i++)
        a.box(x, y + 0.071 * i, -3.56, 0.54 - 0.075 * i, 0.069, 0.55 - 0.072 * i, brass, 88)
  }
  for (const d of [-1, 1]) {
    const x = d * 4.14
    a.box(x, 2.04, -0.57, 1.38, 3.6, 0.86, 0x222828)
    for (const s of [-1, 1]) a.box(x + s * 0.596, 2.06, -1.016, 0.08, 3.54, 0.071, brass, 88)
    for (let row = 0; row < 4; row++) {
      const y = 0.89 + 0.73 * row
      a.box(x, y, -0.89, 1.16, 0.083, 0.31, brass, 88)
      a.panel(x, y + 0.109, -1.053, 0.91, 0.034, ivory, 2)
      for (const k of [-1, 0, 1])
        a.box(x + k * 0.29, y + 0.205, -0.937, 0.176, 0.32, 0.164, k === 0 ? 0xa47859 : 0x96654c)
    }
  }
}

function astra(a: Front, w: number, tier: number) {
  if (tier === 1) {
    // Copper sunburst visible down both approaches to the first grid.
    for (const d of [-1, 1])
      for (let j = 0; j < 7; j++) {
        const f = (r: number) =>
          a.at(d * (2.02 + r * Math.cos(j * 0.176)), 8.12 + r * Math.sin(j * 0.176), -0.28)
        a.b.beam(f(1), f(5.24), 0.129, brass, 88)
        const line = (r: number): Point => {
          const p = f(r)
          p[0] -= 0.139 * Math.sin(a.p.yaw)
          p[2] -= 0.139 * Math.cos(a.p.yaw)
          return p
        }
        a.b.beam(line(1.15), line(5.09), 0.043, j % 2 ? 0xc2543f : ivory, 2)
      }
    return
  }
  if (tier === 2) {
    for (const d of [-1, 1]) {
      const x = d * (w * 0.5 - 0.68)
      lantern(a, x, 2.69, -0.64)
      for (let j = 0; j < 3; j++) a.box(x, 0.51 + j * 0.386, -0.31, 0.63 - 0.104 * j, 0.16, 0.78, brass, 88)
      for (let j = 0; j < 5; j++) {
        const u = d * (1.8 + j * 1.24)
        a.box(u, 4.196, -1.49, 0.89, 0.057, 0.28, ivory, 2)
      }
    }
    return
  }
  // Chase bulbs stay in the same draw as the box office. Slow, low-contrast groups.
  for (const d of [-1, 1])
    for (let j = 0; j < 18; j++) {
      const x = d * (4.53 + j * 0.236),
        z = -2.72 - 1.14 * Math.cos((x * Math.PI) / (16 * 1.11))
      const first = a.b.uv.length
      a.panel(x, 5.11, z, 0.107, 0.113, 0xffce84, 2)
      for (let i = first; i < a.b.uv.length; i += 2) {
        a.b.col[i * 2 + 3] = 70
        a.b.uv[i] = j * 0.105
        a.b.uv[i + 1] = 8192 + (j % 3)
      }
    }
  for (const d of [-1, 1]) {
    a.box(d * 2.91, 0.76, -1.08, 0.09, 0.92, 0.09, brass, 88)
    a.box(d * 2.91, 1.25, -1.08, 1.31, 0.105, 0.54, 0x86523c)
    for (let i = 0; i < 3; i++) {
      a.box(d * 2.91 + 0.14 * i, 1.34 + 0.059 * i, -1.08, 0.43, 0.06, 0.32, 0xcbb48c)
    }
  }
}

// Rounded canopy returns, pressed ribs, and an illuminated valance anchored to both jambs.
function canopy(a: Front, x: number, w: number, shade: number) {
  const at = (side: number, j: number) => {
    const angle = (j * Math.PI) / 12
    return a.at(x + side * w * 0.5, 2.72 + 0.97 * Math.cos(angle), -0.09 - 1.56 * Math.sin(angle))
  }
  for (let i = 0; i < 6; i++) {
    a.b.quad(at(-1, i), at(1, i), at(1, i + 1), at(-1, i + 1), shade)
    for (const side of [-1, 1]) a.b.beam(at(side, i), at(side, i + 1), 0.047, brass, 88)
  }
  a.box(x, 2.65, -1.63, w, 0.19, 0.064, shade)
  a.panel(x, 2.61, -1.677, w, 0.038, ivory, 2)
}

function mezzanine(a: Front, p: CityPlot, tier: number) {
  const w = p.width
  const home = [5, 9, 13].includes(p.road),
    seed = p.station / 24 + p.road * 3 + (p.side > 0 ? 1 : 0)
  const x = -p.side * w * 0.251
  const floors = Math.min(5, Math.max(0, Math.floor((p.height - 8) / 3.3)))
  if (tier === 1 && !home) {
    const cap = Math.min(p.height - 0.72, 8 + floors * 3.3)
    // A stone surround, indented bays and a deep cornice cast shadows down the narrow street.
    a.box(0, 7.18, -0.17, w - 0.42, 0.44, 1.22, 0x917863)
    for (const d of [-1, 1]) a.box(x + 2.75 * d, (cap + 7.37) * 0.5, 0.053, 0.38, cap - 7.37, 0.66, 0x958476)
    for (let j = 0; j < floors; j++) {
      const y = 8 + j * 3.3
      a.box(x, y, -0.13, 5.29, 0.19, 1.08, 0x93785b)
      a.panel(x, y + 1.54, 0.183, 5.09, 2.78, 0x244050, 22)
      for (const d of [-1, 1]) a.box(x + d * 0.89, y + 1.55, 0.109, 0.14, 2.8, 0.37, steel, 88)
    }
    a.box(x, cap, -0.03, 5.98, 0.37, 0.99, 0x897d6a)
  }
  if (tier === 2) {
    if (!home || seed % 2 === 0) canopy(a, x, w * 0.37, [wine, petrol, 0x87502e][seed % 3])
    if (home) {
      for (let k = 0; k < Math.min(5, Math.floor((p.height - 6) / 3.5)); k++)
        for (const d of [-1, 1]) {
          const y = 6.39 + k * 3.5,
            u = w * d * 0.295
          for (const s of [-1, 1]) {
            const bx = u + s * w * 0.136
            a.box(bx, y + 0.43, -1.171, 0.062, 0.89, 0.083, steel, 88)
            a.box(bx, y + 0.88, -0.53, 0.055, 0.061, 1.34, steel, 88)
          }
          if ((k + seed + d) % 3 === 0) {
            a.box(u, y + 0.84, -1.26, 1.58, 0.29, 0.33, 0x924231)
            a.box(u, y + 1.04, -1.27, 1.48, 0.23, 0.28, 0x4b6b44, 14)
          }
        }
    } else if (seed % 3 !== 0) {
      for (let j = 0; j < floors; j++) {
        const y = 8 + j * 3.3
        for (const dx of [-2.21, 0, 2.21]) a.box(x + dx, y + 0.52, -0.65, 0.066, 0.94, 0.071, brass, 88)
        a.box(x, y + 0.96, -0.65, 4.57, 0.085, 0.093, brass, 88)
        a.box(x, y + 0.5, -0.65, 4.57, 0.046, 0.054, steel, 88)
      }
    }
  }
  if (tier === 3) {
    lantern(a, 0, 2.46, -0.629)
    const y = home ? 7.46 : 9.15
    // Window unit at the party wall, with an elbow, return grille and drip tray.
    const bx = home ? 0 : -p.side * w * 0.44
    a.box(bx, y, -0.179, 1.16, 0.74, 0.99, 0xa19885)
    a.box(bx, y - 0.38, -0.243, 1.25, 0.078, 1.12, steel, 88)
    a.panel(bx, y, -0.69, 0.89, 0.52, petrol)
    for (let j = 0; j < 6; j++) a.panel(bx, y + 0.197 - j * 0.08, -0.701, 0.89, 0.036, 0x758282)
    a.b.beam(a.at(bx + 0.42, y - 0.37, -0.38), a.at(bx + 0.42, y - 0.83, -0.38), 0.039, brass)
    a.b.beam(a.at(bx + 0.42, y - 0.83, -0.38), a.at(bx + 0.42, y - 0.83, 0.34), 0.039, brass)
  }
}

function arcades(a: Front, p: CityPlot, tier: number) {
  const bay = p.width / 5,
    r = bay * 0.44
  if (tier === 1) {
    // Vault returns are perpendicular to the stone rim, giving the arch real depth.
    for (let i = -2; i <= 2; i++) {
      const at = (n: number, z: number) =>
        a.at(
          i * bay + (r - 0.061) * Math.cos((n * Math.PI) / 8),
          4.09 + (r - 0.061) * Math.sin((n * Math.PI) / 8),
          z,
        )
      for (let j = 0; j < 8; j++)
        a.b.quad(at(j, -0.568), at(j + 1, -0.568), at(j + 1, 0.212), at(j, 0.212), petrol)
    }
  } else if (tier === 2) {
    for (const d of [-1, 1]) {
      const x = d * bay
      canopy(a, x, bay * 0.75, p.kind === 'arcade' ? wine : petrol)
      lantern(a, x - r, 2.77, -0.818)
    }
  } else {
    // Paired confectionery cases under the middle arch.
    for (const d of [-1, 1]) {
      const x = 1.08 * d
      a.box(x, 0.68, -0.29, 0.82, 0.74, 0.73, petrol)
      a.box(x, 1.08, -0.31, 0.88, 0.096, 0.79, brass, 88)
      for (let j = 0; j < 3; j++) {
        a.box(x, 1.17 + j * 0.248, -0.263, 0.71, 0.045, 0.33, 0xb79461)
        for (let k = 0; k < 3; k++)
          a.box(
            x + (k - 1) * 0.205,
            1.26 + j * 0.248,
            -0.263,
            0.157,
            0.15,
            0.181,
            [0xdba568, 0xa37867, 0xde935c][(j + k) % 3],
          )
      }
    }
  }
}

function market(a: Front, p: CityPlot, tier: number) {
  const w = p.width
  if (tier === 1) {
    const z = -0.086
    a.box(0, 7.92, 0.034, w - 0.7, 0.28, 0.86, 0x916346)
    for (const s of [-1, 1]) a.box(w * 0.28 * s, 7.35, z, 0.19, 1.23, 0.79, 0x94704b)
  } else if (tier === 2) {
    for (const s of [-1, 1]) {
      const x = s * w * 0.24
      const at = (j: number) => a.at(x + (j - 3) * 0.72, 4.38 + 0.045 * (j - 3) ** 2, -2.76)
      for (let j = 0; j < 6; j++) a.b.beam(at(j), at(j + 1), 0.025, steel, 88)
      for (const j of [1, 3, 5]) {
        const y = 4.06 + 0.045 * (j - 3) ** 2
        const u = x + (j - 3) * 0.72
        lathe(a, u, -2.76, y - 0.22, y + 0.22, 0.21, 0.21, j === 3 ? 0xb64f23 : 0xeaa65b, 2, 8)
        for (const d of [-1, 1]) a.box(u, y + d * 0.24, -2.76, 0.24, 0.072, 0.24, steel, 88)
        a.b.beam(at(j), a.at(u, y + 0.21, -2.76), 0.023, steel)
      }
      for (const j of [0, 6]) a.b.beam(at(j), a.at(x + (j - 3) * 0.72, 5.21, 0.31), 0.043, brass)
    }
  } else {
    for (const s of [-1, 1]) {
      const x = s * w * 0.25
      a.box(x, 2.48, -1.16, 2.32, 0.18, 0.23, 0x896842)
      for (const dx of [-0.99, 0.99]) a.box(x + dx, 3.13, -1.16, 0.033, 1.28, 0.033, steel, 88)
      a.label(x, 2.43, -1.306, 2.21, 0.51, s > 0 ? Print.Copper : Print.Bazaar, 16)
    }
  }
}

export function streetArchitecture(a: Front, p: CityPlot, tier: number) {
  switch (p.kind) {
    case 'hotel':
      grand(a, tier)
      break
    case 'cinema':
      astra(a, p.width, tier)
      break
    case 'frontage':
      mezzanine(a, p, tier)
      break
    case 'conservatory':
    case 'arcade':
      arcades(a, p, tier)
      break
    case 'bazaar':
      market(a, p, tier)
      break
    case 'loft':
      if (tier === 1) {
        for (let i = 0; i < 3; i++) {
          const x = p.width * (i / 3 - 0.47)
          for (let j = 1; j < 6; j++) {
            const u = x + (p.width * 0.29 * j) / 6
            const h = 2.7 - (2.3 * j) / 6
            a.box(u, 17.08 + h / 2, 4.242, 0.089, h, 0.141, steel, 88)
          }
        }
      }
      if (tier === 3) lantern(a, 0, 2.72, -0.617)
      break
    case 'studio':
      if (tier === 2) canopy(a, -p.side * p.width * 0.25, p.width * 0.39, petrol)
      if (tier === 3) lantern(a, 0, 2.72, -0.617)
      break
  }
}
