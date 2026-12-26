import type { Front } from '../frontage'
import { offset } from '../../../shared/roads'
import { sign } from '../cityAtlas'
import { Print } from '../prints'

// One visible face and two returns for a tall batten set into masonry.
// No rear face or buried caps are sent to the GPU.
function batten(
  a: Front,
  x: number,
  y: number,
  z: number,
  width: number,
  h: number,
  d: number,
  c: number,
  k: number,
) {
  a.panel(x, y, z, width, h, c, k)
  for (const side of [-1, 1]) {
    const u = x + side * width * 0.5
    a.b.quad(
      a.at(u, y - h * 0.5, z),
      a.at(u, y - h * 0.5, z + d),
      a.at(u, y + h * 0.5, z + d),
      a.at(u, y + h * 0.5, z),
      c,
      k,
      d,
      h,
    )
  }
}
const iron = 0x34424b,
  cap = 0x6b7981,
  brass = 0x96744d
// All dimensions are local to an existing plot. Keep the silhouette and
// upper-floor lighting in the same resident batch as the building.
export function roofPlant(a: Front, x: number, y: number, z: number, size: number, seed: number) {
  const w = size * 1.56,
    h = size * 0.58
  a.box(x, y + h * 0.46, z, w, h, size, seed % 3 ? 0x707b7f : 0x695b53, 11)
  a.box(x, y + h, z, w + 0.16, 0.14, size + 0.13, iron, 88)
  for (const s of [-1, 1]) {
    a.panel(x + s * w * 0.237, y + h * 0.47, z - size * 0.5 - 0.02, w * 0.424, h * 0.62, 0x202932, 12)
    a.box(x + s * w * 0.235, y + h + 0.17, z, w * 0.33, 0.25, size * 0.63, 0x4e565c, 88)
  }
  if (seed % 3 === 1) {
    a.box(x, y + h + 0.38, z, 0.14, 1.38, 0.14, cap, 88)
    a.box(x, y + h + 1.09, z, 0.31, 0.13, 0.31, 0xff5531, 2)
  }
}

export function skylineCrown(a: Front, w: number, d: number, h: number, step: number, i: number) {
  const height = h - step
  const shade = [0x44586b, 0x716154, 0x5c515f, 0x4a6065][i % 4]
  const lamp = [0x59b5c8, 0xeeaa60, 0xea7655, 0x88a6d3][Math.floor(i / 3) % 4]
  const ww = step ? w * 0.78 : w,
    dd = step ? d * 0.82 : d
  if (h > 42) {
    if (i % 3 !== 2) {
      // Pair of projecting service spines across two opposite corners.
      for (const s of [-1, 1]) {
        const x = s * (w * 0.5 - 0.88),
          z = (i % 2 ? 1 : -1) * s * (d * 0.5 - 0.46)
        a.box(x, height * 0.5, z, 1.94, height + 0.22, 1.14, shade, 15)
        if (i % 5 === 0) a.box(x, height * 0.79, z, 0.39, height * 0.36, 1.24, lamp, 2)
      }
    }
    if (i % 4 === 1 || i % 4 === 2) {
      a.box(0, h + 2.02, 0, ww * 0.68, 4.12, dd * 0.63, 0x314652, 22)
      a.box(0, h + 4.21, 0, ww * 0.72, 0.34, dd * 0.66, shade)
      a.box(0, h + 3.92, 0, ww * 0.685, 0.24, dd * 0.638, lamp, 2)
    } else {
      a.box(0, h - 0.41, 0, ww + 0.29, 0.94, dd + 0.29, shade, 11)
      a.box(0, h + 0.17, 0, ww + 0.48, 0.28, dd + 0.48, iron)
      for (const s of [-1, 1]) a.box(s * ww * 0.28, h + 2.25, 0, 1.11, 4.68, dd * 0.62, shade, 15)
    }
    if (i % 3 === 0) {
      const belt = Math.floor((height * 0.49) / 3.3) * 3.3
      a.box(0, belt, 0, w + 0.12, 1.24, d + 0.12, iron, 12)
      a.box(0, belt + 0.69, 0, w + 0.31, 0.23, d + 0.31, shade)
    }
  } else if (i % 2 === 0) roofPlant(a, -w * 0.094, h + 1.55, d * 0.08, Math.min(3.3, w * 0.16), i)
}

// Supports and soffit are anchored to the existing shop pier. Edge faces
// remain visible at grazing angles. The sconces are emissive geometry.
export function cornerPier(a: Front, x: number, index: number, home: boolean) {
  const tone = home ? 0x97816c : index % 2 ? 0x848688 : 0x7c7165
  batten(a, x, 3.55, -0.293, 0.44, 6.67, 0.28, tone, 15)
  a.box(x, 0.62, -0.226, 0.58, 0.81, 0.36, iron, 15)
  a.box(x, 6.74, -0.258, 0.61, 0.23, 0.48, tone, 15)
  a.panel(x, 4.1, -0.312, 0.16, 5.15, 0x252e38, 88)
  const light = home ? 0xffbe72 : [0x87cdde, 0xffbe86, 0xf69358, 0x9ab1f0][index % 4]
  for (const y of [2.67, 5.52]) {
    a.box(x, y, -0.394, 0.29, 0.89, 0.21, iron, 88)
    a.panel(x, y, -0.508, 0.148, 0.66, light, 2)
  }
}

// Open railings and planted screens. Use crossed foliage only over the
// planter, never over an entire balcony. No stem can reach the street.
export function terraceRail(
  a: Front,
  cx: number,
  y: number,
  z: number,
  w: number,
  seed: number,
  glass: boolean,
) {
  const rail = glass ? 0x889aa1 : 0x856951
  a.panel(cx, y + 0.97, z, w, 0.09, rail, 88)
  a.panel(cx, y + 0.24, z + 0.01, w, 0.13, iron, 88)
  if (glass) a.panel(cx, y + 0.59, z + 0.025, w, 0.61, 0x32515b, 22)
  else a.panel(cx, y + 0.58, z + 0.024, w, 0.044, rail, 88)
  const bars = Math.max(3, Math.round(w / (glass ? 1.42 : 0.55)))
  for (let j = 0; j <= bars; j++)
    a.panel(cx + (w - 0.09) * (j / bars - 0.5), y + 0.594, z - 0.012, 0.045, 0.79, rail, 88)
  for (const s of [-1, 1]) {
    const x = cx + s * (w * 0.5 - 0.035)
    a.b.quad(
      a.at(x, y + 0.92, z),
      a.at(x, y + 0.92, z + 1.09),
      a.at(x, y + 1.014, z + 1.09),
      a.at(x, y + 1.014, z),
      rail,
      88,
    )
  }
  if (seed % 3 === 0) return
  const x = cx + (seed % 2 ? -1 : 1) * w * 0.233
  const width = Math.min(2.34, w * 0.43)
  a.box(x, y + 0.83, z + 0.237, width, 0.36, 0.43, seed % 4 ? 0x88442e : 0xb39e79, 23)
  a.panel(x, y + 0.981, z - 0.007, width + 0.06, 0.084, 0xc18b64)
  sign(a.b, offset(a.p, x, z + 0.195), a.y + y + 1.24, width * 1.06, 54 + (seed % 2), 0.76, 9)
}

export function sideShop(a: Front, w: number, d: number, seed: number, home: boolean) {
  for (const s of [-1, 1]) {
    const h = 2.24
    const side = offset(a.p, s * (w * 0.5 + 0.037), d * 0.53)
    side.yaw -= s * Math.PI * 0.5
    const at = (x: number, y: number, z: number) => a.at(s * (w * 0.5 + z), y, d * 0.53 + s * x)
    const panel = (x: number, y: number, z: number, width: number, height: number, c: number, k = 0) =>
      a.b.quad(
        at(x - width * 0.5, y - height * 0.5, z),
        at(x + width * 0.5, y - height * 0.5, z),
        at(x + width * 0.5, y + height * 0.5, z),
        at(x - width * 0.5, y + height * 0.5, z),
        c,
        k,
        width,
        height,
      )
    panel(0, h, 0.018, 5.63, 3.49, iron, 88)
    if ((seed + s) % 4 === 0 || home) {
      panel(0, h, 0.043, 5.26, 3.26, 0x665c50, 12)
      panel(0, 3.12, 0.062, 4.84, 0.48, 0x334455, 22)
    } else
      sign(
        a.b,
        side,
        a.y + h,
        5.32,
        [Print.Studio, Print.Copper, Print.Bakery, Print.Botanic][seed % 4],
        3.19,
        16,
      )
    panel(0, 4.07, 0.063, 6.33, 0.21, cap, 88)
    panel(0, 4.0, 0.076, 3.8, 0.063, 0xf4ba7b, 2)
    panel(0, 0.36, 0.031, d * 0.21, 0.23, 0x5c5149, 15)
    // side-return downpipe on the brick interval
    const dz = d * 0.53 - 3.32
    a.box(s * (w * 0.5 + 0.071), 2.61, dz, 0.14, 5.04, 0.15, cap, 88)
  }
}

// A continuous trim and genuinely deep fins break up long podium walls.
// Pair nearby wings with the illuminated corner windows above them.
export function lumenPiers(a: Front, w: number, h: number, seed: number, kind: string) {
  const accent = kind === 'loft' ? 0xeb9757 : kind === 'weave' || kind === 'blade' ? 0x68bbcb : 0xe4bd86
  const metal = seed % 2 ? brass : cap
  for (const s of [-1, 1]) {
    const x = s * (w * 0.5 - 0.216)
    batten(a, x, 2.46, -0.146, 0.375, 4.89, 0.178, metal, 88)
    a.box(x, 0.46, -0.111, 0.424, 0.89, 0.249, iron, 15)
    a.panel(x, 2.68, -0.164, 0.128, 2.77, 0x1a2630)
    a.panel(x, 2.68, -0.177, 0.067, 2.42, accent, 2)
    a.box(x, 4.63, -0.101, 0.473, 0.22, 0.34, metal, 88)
  }
  a.panel(0, 4.723, -0.012, w - 0.52, 0.085, iron, 88)
  if (seed % 3 === 1) a.panel(0, 4.675, -0.019, w * 0.93, 0.034, accent, 2)
  const top = h - 0.28
  if (top > 7) {
    const n = w > 31 ? 4 : w > 19 ? 3 : 2
    for (let i = 1; i < n; i++) {
      const x = (w - 1.12) * (i / n - 0.5)
      batten(a, x, (5.13 + top) / 2, -0.055, 0.23, top - 5.13, 0.33, metal, 88)
      if (seed % 3 === 0) a.panel(x, (5.13 + top) / 2, -0.068, 0.055, top - 5.52, accent, 2)
    }
  }
}
