import { models } from './catalog'
import profiles from './bodyProfiles.json'
import type { Panel } from './graphics'

// The same orthographic charts drive print placement, hit testing and UVs.
// Measurements in metres, including the fixed lights behind the door panes.
// [lower Z, lower Y, upper Z, upper Y, half-width] for each raked screen.
type Screen = [number, number, number, number, number]
type Windows = [front: Screen, back: Screen, side: [rear: number, front: number, bottom: number, top: number]]
const glass: Record<(typeof models)[number]['shape'], Windows> = {
  coupe: [
    [0.89, 0.95, 0.28, 1.27, 0.67],
    [-1.67, 1.02, -0.83, 1.28, 0.58],
    [-1.21, 0.6, 0.91, 1.22],
  ],
  hatch: [
    [1.15, 0.87, 0.43, 1.44, 0.83],
    [-1.93, 0.95, -1.63, 1.45, 0.81],
    [-1.85, 1.15, 0.87, 1.43],
  ],
  fastback: [
    [0.74, 0.92, 0.06, 1.34, 0.81],
    [-1.88, 0.98, -0.77, 1.33, 0.8],
    [-1.86, 0.74, 0.92, 1.33],
  ],
  sedan: [
    [1.08, 0.91, 0.35, 1.41, 0.81],
    [-1.55, 0.98, -0.93, 1.39, 0.82],
    [-1.55, 1.08, 0.91, 1.4],
  ],
  suv: [
    [1.09, 1.01, 0.63, 1.73, 0.84],
    [-2.04, 1.05, -1.69, 1.74, 0.82],
    [-1.99, 1.09, 1.01, 1.71],
  ],
  gt: [
    [0.77, 0.94, 0.15, 1.24, 0.67],
    [-1.71, 1, -0.88, 1.26, 0.58],
    [-1.24, 0.53, 0.9, 1.21],
  ],
  sport: [
    [1.157, 0.8, 0.277, 1.18, 0.78],
    [-1.795, 0.94, -0.43, 1.18, 0.49],
    [-0.88, 0.864, 0.795, 1.15],
  ],
  yarix: [
    [1.02, 0.97, 0.3, 1.42, 0.71],
    [-1.77, 1.06, -1.5, 1.43, 0.71],
    [-1.17, 0.91, 0.89, 1.36],
  ],
  volf: [
    [1.12, 1.04, 0.35, 1.51, 0.7],
    [-1.99, 1.15, -1.63, 1.53, 0.67],
    [-1.4, 1.07, 0.96, 1.46],
  ],
  verto: [
    [1.22, 1.01, 0.34, 1.53, 0.71],
    [-1.98, 0.98, -1.66, 1.53, 0.66],
    [-1.6, 1.05, 0.95, 1.49],
  ],
  kaddy: [
    [1.2, 1.12, 0.49, 1.65, 0.724],
    [-2.11, 1.125, -1.97, 1.702, 0.704],
    [-1.805, 1.117, 1.041, 1.626],
  ],
}

export const sheetSize = 2048
const gutter = 8
export interface Chart {
  // Pixel rectangle in the full atlas, metres across the actual surface.
  left: number
  top: number
  width: number
  height: number
  w: number
  h: number
  // Horizontal and vertical projection coefficients, centred on the panel.
  ux: number
  uz: number
  u0: number
  vy: number
  vz: number
  v0: number
}
export const projectX = (p: Chart, x: number, z: number) => (p.ux * x + p.uz * z - p.u0) / p.w
export const projectY = (p: Chart, y: number, z: number) => (p.vy * y + p.vz * z - p.v0) / p.h
const makeSpace = (id: number) => {
  const shape = models[id].shape,
    p = profiles[shape]
  const [front, back, [start, end, base, top]] = glass[shape]
  const rect = (x: number, y: number, w: number, h: number) => ({
    left: x + gutter,
    top: y + gutter,
    width: w - 2 * gutter,
    height: h - 2 * gutter,
  })
  const side = (s: number, window = false): Chart => {
    const a = window ? start - 0.015 : -p.rear_end,
      b = window ? end + 0.015 : p.front_end
    const lo = window ? base - 0.015 : p.clearance - 0.04,
      hi = window ? top + 0.015 : p.belt + 0.07
    return {
      ...(window ? rect(0, s === -1 ? 704 : 968, 1328, 264) : rect(0, s === -1 ? 0 : 352, 2048, 352)),
      w: b - a,
      h: hi - lo,
      ux: 0,
      uz: s,
      u0: s * (b + a) * 0.5,
      vy: 1,
      vz: 0,
      v0: (hi + lo) * 0.5,
    }
  }
  const screen = ([z0, y0, z1, y1, w]: Screen, s: number): Chart => {
    const span = Math.hypot(z1 - z0, y1 - y0),
      vy = (y1 - y0) / span,
      vz = (z1 - z0) / span
    return {
      ...rect(s === -1 ? 0 : 1024, 1640, 1024, 408),
      w: 2 * w + 0.036,
      h: span + 0.04,
      ux: s,
      uz: 0,
      u0: 0,
      vy,
      vz,
      v0: (vy * (y0 + y1)) / 2 + (vz * (z0 + z1)) / 2,
    }
  }
  const hood = (roof: boolean): Chart => {
    const a = roof ? p.sail : p.screen,
      b = roof ? p.crown : p.front_end,
      facing = roof ? 1 : -1
    // The player looks at the hood from the front, and at the roof from behind.
    return {
      ...rect(roof ? 1024 : 0, 1232, 1024, 408),
      w: roof ? 2 * p.roof_width + 0.15 : 1.88,
      h: b - a + 0.04,
      ux: facing,
      uz: 0,
      u0: 0,
      vy: 0,
      vz: facing,
      v0: facing * (a + b) * 0.5,
    }
  }
  const bumper = (s: number): Chart => {
    const lo = p.clearance - 0.04,
      hi = (s === -1 ? p.nose : p.boot) + 0.05
    return {
      ...rect(1328, s === -1 ? 704 : 968, 720, 264),
      w: 1.96,
      h: hi - lo,
      ux: s,
      uz: 0,
      u0: 0,
      vy: 1,
      vz: 0,
      v0: (hi + lo) * 0.5,
    }
  }
  return {
    left: side(-1),
    right: side(1),
    hood: hood(false),
    roof: hood(true),
    front: bumper(-1),
    rear: bumper(1),
    leftGlass: side(-1, true),
    rightGlass: side(1, true),
    windshield: screen(front, -1),
    backglass: screen(back, 1),
  } satisfies Record<Panel, Chart>
}
export const printSpaces = models.map((_, id) => makeSpace(id))
