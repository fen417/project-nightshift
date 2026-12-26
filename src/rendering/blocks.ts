import { astraGateway, northGallery } from './scenery/streetLandmarks'
import { addressVista } from './scenery/addressVistas'
import { lodge, mill, tankFarm } from './industrial'
import { offset } from '../../shared/roads'
import { Front, counter, towerShell } from './frontage'
import { Print } from './prints'

const stone = 0x827b75,
  ink = 0x152036,
  steel = 0x485775,
  copper = 0x936443
const gold = 0xffba64,
  ivory = 0xffe1a8,
  teal = 0x5ee5d4
const left = -1
export const frontageLight = {
  cinema: 0xff6061,
  hotel: 0xffc488,
  arcade: 0xffbd7c,
  conservatory: 0x7ad2a3,
  parkade: 0x589bc6,
  terminal: 0xffa847,
  loft: 0xd98059,
  studio: 0xb27aff,
  chalet: 0xffb667,
  refinery: 0x5adddb,
  shed: 0xff9a42,
  bazaar: 0xff793b,
  promenade: 0xff9867,
  terrace: 0xed587f,
  palmhouse: 0x81db92,
  coppice: 0xf8c55f,
}
type Use = keyof typeof frontageLight

// Keep the first two facades and the approaches to transit recognisable from
// either direction. In between, reserve room for shops and quieter frontages.
export function blockUse(ri: number, station: number, side: number, area: number): Use | undefined {
  const j = station / 24,
    parity = side === left ? 0 : 1
  if (ri === 0) {
    if (station === 24) return side === left ? 'cinema' : 'hotel'
    if (station === 0) return side === left ? 'studio' : 'arcade'
    if (station === 192 && side === 1) return 'conservatory'
    if (station === 360 && side === left) return 'terminal'
    if (station === 600 && side === 1) return 'studio'
    if (station >= 700 && station <= 828) return
  }
  if (area === 2) {
    if (
      (ri === 3 && ((station === 432 && side === 1) || (station === 888 && side === left))) ||
      (ri === 7 && station === 120 && side === 1) ||
      (ri === 0 && station === 1224 && side === 1)
    )
      return 'chalet'
    return
  }
  if (area === 3) {
    if ((j + parity * 2) % 5 === 2 || (ri === 8 && station === 120 && side === 1)) return 'refinery'
    if ((j + parity) % 4 === 1) return 'shed'
    return
  }
  if (ri === 5) {
    if ((station === 336 && side === left) || (station === 144 && side === 1)) return 'conservatory'
    if ((j + parity) % 3 === 0 || station === 336) return 'arcade'
  } else if (ri === 6 || ri === 11) return 'bazaar'
  else if (ri === 1 || ri === 2) {
    if (ri === 1 && station === 120 && side === left) return 'terminal'
    if (ri === 1 && station === 144 && side === 1) return 'studio'
    if ((j + parity * 2) % 5 === 0) return 'parkade'
    if ((j + parity) % 4 === 0) return 'loft'
    if ((j + parity * 2) % 7 === 0) return ri === 2 ? 'terminal' : 'arcade'
  } else if (ri === 9) {
    if ((j + parity) % 4 === 1) return 'loft'
    if (j === 6 && side === 1) return 'studio'
    if (j === 7 && side === left) return 'arcade'
    if (j === 7 && side === 1) return 'parkade'
  } else {
    if ((j + parity * 3) % 7 === 5) return 'loft'
    if ((j + parity * 5) % 11 === 10) return 'parkade'
    if ((j + parity * 4) % 11 === 6) return area === 0 ? 'studio' : 'arcade'
  }
}

function ticketHall(a: Front, w: number) {
  addressVista(a, 'astra', 13.9)
  const wine = 0x862941
  a.box(0, 6.2, 10.53, w, 15.4, 20.6, 0x914552, 23)
  a.box(0, 10.28, 1.38, w + 0.31, 6.82, 2.44, 0x622a41)
  for (let i = 0; i < 3; i++) {
    a.box(0, 13.68 + i * 0.47, 0.54, w + 1.01 - i * 1.13, 0.49, 2.4, stone)
    a.panel(0, 13.78 + i * 0.47, -0.69, w + 0.93 - i * 1.13, 0.09, i === 2 ? gold : wine, 2)
  }
  // Glazed box office and tall display cases flank the central lobby.
  a.panel(0, 2.28, 0.093, 10.4, 4.52, ink)
  a.label(0, 2.16, 0.06, 10.2, 3.97, 44, 8)
  for (let j = -3; j <= 3; j++) {
    a.panel(j * 1.66, 2.14, -0.12, 0.106, 4.16, copper)
    if (j !== -3) a.panel(j * 1.66 - 0.84, 1.43, -0.147, 0.75, 0.066, ivory, 2)
  }
  for (const side of [-1, 1]) {
    const x = side * w * 0.366
    a.box(x, 2.43, -0.22, 3.28, 4.74, 0.74, ink)
    a.label(x, 2.34, -0.61, 2.53, 3.96, side < 0 ? Print.Eclipse : Print.Tide)
    for (const t of [-1, 1]) {
      a.panel(x + 1.37 * t, 2.32, -0.645, 0.05, 4.01, gold, 2)
      a.panel(x, 2.34 + 2.03 * t, -0.638, 2.79, 0.07, gold, 2)
    }
    for (let i = 0; i < 3; i++) {
      const x = side * (w * 0.5 - 0.38 - 0.43 * i)
      a.box(x, 6.46, -0.32, 0.34, 14.45 - i * 0.7, 0.92, i === 0 ? wine : stone)
      a.panel(x, 9.32, -0.802, 0.071, 8.15 - i * 0.69, ivory, 2)
    }
    a.panel(side * 4.41, 10.38, -0.127, 5.47, 4.58, 0x41172f, 12)
    for (let j = 0; j < 4; j++)
      a.panel(side * (4.26 + 0.36 * j), 10.47, -0.18, 0.081, 4.8 - 0.49 * j, j % 2 ? wine : gold, 2)
  }
  // Projecting marquee with a curved nose, gold cornices and soffit bulbs.
  a.box(0, 4.53, -1.18, w - 0.55, 0.4, 3.07, wine)
  for (let i = -8; i < 8; i++) {
    const corner = (j: number, h: number) => a.at(j * 1.11, h, -2.61 - 1.14 * Math.cos((j * Math.PI) / 16))
    const band = (lo: number, hi: number, color: number, k = 0) =>
      a.b.quad(corner(i, lo), corner(i + 1, lo), corner(i + 1, hi), corner(i, hi), color, k)
    band(4.23, 4.39, gold, 2)
    band(4.39, 5.91, 0x701632)
    band(5.91, 6.06, ivory, 2)
    for (const y of [4.68, 5.54]) band(y, y + 0.074, 0xff4f4a, 2)
    a.b.quad(
      a.at(i * 1.11, 4.23, -0.02),
      a.at((i + 1) * 1.11, 4.23, -0.02),
      corner(i + 1, 4.23),
      corner(i, 4.23),
      copper,
    )
    for (const y of [4.5, 5.77]) {
      const z = -2.66 - 1.14 * Math.cos(((i + 0.5) * Math.PI) / 16)
      a.panel((i + 0.5) * 1.11, y, z, 0.145, 0.144, ivory, 2)
    }
  }
  a.box(0, 5.24, -3.76, 8.59, 2.23, 0.31, ink)
  a.label(0, 5.24, -3.93, 8.41, 2.12, Print.Astra)
  a.box(0, 11, -1.11, 2.46, 12.1, 2.61, 0x5a1b32)
  a.box(0, 12.3, -0.61, 1.32, 12.34, 1.39, stone)
  a.blade(0, 11.48, -3.18, 3.09, 9.72, Print.Cinema)
  for (const t of [-1, 1]) a.box(t * 0.178, 11.48, -4.81, 0.12, 9.9, 0.134, gold, 2)
  a.box(0, 0.164, -0.72, w, 0.31, 1.97, stone)
}

function hotel(a: Front, w: number, h: number) {
  const top = Math.max(39, h)
  addressVista(a, 'grand', top + 2.055)
  a.box(0, 3.27, 12, w, 9.4, 23.3, ink)
  a.box(0, (top + 7) * 0.5, 12.15, w - 0.7, top - 7, 23.3, 0x244052, 22)
  a.box(0, top + 1, 12, w - 2.1, 2.11, 20.5, ink)
  a.box(0, top, 12, w, 0.23, 23.61, ivory, 2)
  // Vertical bronze fins above a two-storey lobby.
  for (let j = -3; j <= 3; j++) {
    const x = j * w * 0.15
    a.box(x, top * 0.5 + 3.3, 0.27, 0.42, top - 6.5, 1.04, copper)
    if (Math.abs(j) === 3) a.panel(x, 3.29, 0.16, w * 0.145, 5.89, 0x543131, 23)
    if (j % 2) a.panel(x, top * 0.5 + 3.44, -0.281, 0.074, top - 7.6, gold, 2)
    if (j === -2 || j === 0 || j === 2) a.label(x, 3.29, 0.14, w * 0.287, 5.89, 48, 8)
    a.box(x - w * 0.073, 3.16, 0.09, 0.14, 6.4, 0.5, copper)
    a.panel(x, 2.74, 0.026, w * 0.144, 0.098, copper)
  }
  for (const s of [-1, 1]) {
    a.box(s * (w * 0.49), top * 0.5, 0.3, 0.59, top, 0.97, ink)
    a.box(s * 5.27, 2.53, -3.56, 0.31, 5.04, 0.32, copper)
    a.panel(s * 5.27, 2.57, -3.741, 0.112, 4.78, gold, 2)
    a.box(s * 5.27, 0.49, -3.56, 0.63, 0.91, 0.61, stone)
    const x = s * (w * 0.5 - 1.46)
    a.box(x, 0.47, -1.27, 2.72, 0.71, 1.84, stone)
    a.box(x, 0.84, -1.28, 2.48, 0.11, 1.64, 0x19372b)
    for (const dx of [-0.74, 0, 0.74]) a.tree(x + dx, -1.28, dx === 0 ? 2.21 : 1.84, 2, a.p.yaw + 0.54)
  }
  a.box(0, 4.96, -1.89, 13.85, 0.65, 4.68, 0x22414c)
  a.box(0, 4.617, -1.89, 13.22, 0.06, 4.17, 0x885f39, 88)
  for (const y of [4.71, 5.16]) a.box(0, y, -1.89, 13.94, 0.08, 4.73, gold, 2)
  a.box(0, 5.81, -4.28, 8.27, 2.2, 0.23, ink)
  a.label(0, 5.8, -4.418, 8.08, 2.07, Print.Grand)
  a.box(0, 1.92, 0.13, 4.51, 3.84, 0.3, 0x153443, 22)
  for (const x of [-2.15, -0.21, 0.21, 2.15]) a.panel(x, 1.94, -0.039, 0.1, 3.81, copper)
  a.box(0, 0.16, -1.97, 4.85, 0.21, 4.42, 0x862940)
  a.blade(-w * 0.365, 12.41, -2.16, 2.37, 10.45, Print.Hotel)
  for (const y of [7.8, 17.1]) a.box(-w * 0.365, y, -0.68, 0.21, 0.24, 2.25, copper)
}

// Buildings on the outside of a bend are first seen end-on. Wrap the
// plinth and floor rhythm around that end; keep all relief within the lot.
function sideWall(a: Front, w: number, h: number, s: number, style: number, loft: boolean) {
  const p = offset(a.p, s * w * 0.5, 10.71)
  p.yaw -= (s * Math.PI) / 2
  const wall = new Front(a.b, p, a.y)
  const skin = loft ? 0x6d4134 : [0x80513d, 0x81554a, 0x736b62, 0x69695d][style]
  wall.panel(0, 0.69, -0.042, 20.27, 1.51, 0x525565)
  wall.panel(0, 5.941, -0.051, 20.27, 0.42, skin)
  wall.panel(0, 6.24, -0.067, 20.29, 0.104, stone)
  for (const x of [-8.25, -4.18, 0, 4.18, 8.25]) {
    wall.panel(x, 3.38, -0.057, loft ? 3.27 : 2.63, 3.97, ink)
    if (Math.abs(x) < 1 && !loft) {
      wall.panel(x, 2.49, -0.089, 2.37, 4.36, 0x263539, 12)
      wall.box(x, 4.95, -0.24, 2.81, 0.115, 0.93, steel)
      wall.panel(x, 4.82, -0.12, 1.91, 0.102, ivory, 2)
    } else {
      wall.panel(x, 3.47, -0.104, loft ? 3 : 2.34, 3.51, 0x416781, 22)
      wall.panel(x, 3.47, -0.147, 0.101, 3.52, ink)
      wall.panel(x, 4.53, -0.157, loft ? 3 : 2.34, 0.11, ink)
    }
    for (let y = 8.84; y < h - 1.44; y += 3.946) {
      const wide = loft ? 3.17 : 1.97
      wall.panel(x, y, -0.035, wide + 0.26, 2.62, ink)
      wall.panel(x, y, -0.08, wide, 2.38, 0x41526b, 22)
      wall.panel(x, y, -0.149, 0.088, 2.37, blackIron)
      wall.panel(x, y - 1.33, -0.133, wide + 0.41, 0.16, stone)
    }
  }
  const x = -s * 6.27
  wall.panel(x, 3.1, -0.141, 0.121, 5.98, steel)
  wall.panel(x - 0.311, 3.1, -0.141, 0.071, 5.98, steel)
  if (loft || style === 1) {
    // External stair, landing and rail outside the workshop windows.
    wall.box(4.02, 3.74, -0.493, 3.12, 0.156, 1.04, blackIron)
    wall.panel(4.02, 4.78, -1.02, 3.12, 0.085, steel)
    for (let j = -1; j <= 1; j++) wall.panel(4.02 + j * 1.46, 4.28, -1.02, 0.069, 1.05, steel)
    for (let i = 0; i < 2 && 8.1 + i * 3.94 < h; i++) {
      const y = 7.68 + i * 3.94
      const side = i ? 1 : -1
      wall.box(side * 4.02, y, -0.493, 3.12, 0.156, 1.04, blackIron)
      wall.panel(side * 4.02, y + 1.04, -1.02, 3.12, 0.085, steel)
      for (let j = -1; j <= 1; j++) wall.panel(side * 4.02 + j * 1.46, y + 0.54, -1.02, 0.069, 1.05, steel)
      const step = (t: number, r: number) => wall.at(side * (2.48 - 5.07 * t), y - 3.94 * t + r, -0.957)
      a.b.beam(step(0, 0), step(1, 0), 0.137, blackIron)
      a.b.beam(step(0, 1), step(1, 1), 0.053, steel)
      for (let j = 1; j < 9; j++) a.b.beam(step(j / 9, 0), step(j / 9, 1), 0.039, steel)
    }
  }
}

function commercial(
  a: Front,
  w: number,
  h: number,
  kind: 'studio' | 'loft' | 'parkade' | 'terminal',
  side: number,
  style: number,
) {
  const x = w * 0.25
  if (kind === 'parkade') {
    const floors = 4
    a.box(0, 6, 14.07, w - 1, 17.03, 16.2, ink)
    for (let j = 0; j < floors; j++) {
      const y = 0.32 + j * 3.41
      a.box(0, y, 3.24, w, 0.47, 8.4, steel)
      a.panel(0, y + 0.47, -0.82, w, 0.69, 0x657789, 12)
      a.panel(0, y + 0.89, -0.852, w, 0.089, 0x67adc8, 2)
      for (const dx of [-1, 1]) a.box(x * dx, y + 3.04, 2.57, 5.8, 0.09, 0.31, 0xd1e7fb, 2)
      const s = j % 2 === 0 ? 1 : -1
      a.b.beam(a.at(-x * 1.85 * s, y, 2.7), a.at(x * 1.85 * s, y + 3.39, 2.7), 0.31, 0x9ba8bb)
    }
    for (const i of [-2, -1, 0, 1, 2]) a.box(i * x * 0.971, 6.96, -0.24, 0.51, 13.97, 1.05, 0x768595)
    a.box(0, 13.97, 3.3, w + 0.42, 0.57, 8.76, steel)
    a.blade(-side * x * 1.66, 5.41, -1.98, 3.74, 2.29, Print.Park)
    a.label(0, 10.66, -1.005, 8.9, 1.79, 9)
    return
  }
  if (kind === 'terminal') {
    a.box(0, 7.7, 10.5, w, 19.1, 19.95, 0x24394b, 22)
    a.box(0, 8.31, -0.76, w + 0.09, 0.461, 5.32, steel)
    a.panel(0, 8.27, -3.46, w, 0.131, gold, 2)
    for (const s of [-1, 1]) {
      a.box(s * w * 0.44, 4.03, -1.19, 0.48, 8.41, 0.52, steel)
      for (const z of [-3.29, 0.1])
        a.b.beam(a.at(s * w * 0.44, 5.58, -1.19), a.at(s * w * 0.44, 8.19, z), 0.174, steel)
      a.label(s * x, 3.18, 0.21, w * 0.481, 5.93, 41, 8)
      a.box(s * w * 0.432, 8.31, 0.13, 0.56, 18.1, 0.68, 0xbb7736)
      a.panel(s * w * 0.432, 12.64, -0.22, 0.19, 8.71, gold, 2)
      a.box(s * x, 8.014, -1.94, 5.8, 0.16, 0.58, 0xffdd82, 2)
    }
    for (let j = -4; j <= 4; j++) a.box(j * w * 0.1, 3.97, -0.02, 0.18, 7.9, 0.461, steel)
    a.box(0, 8.29, -3.42, 12.31, 2.27, 0.27, ink)
    a.label(0, 8.29, -3.58, 12, 2.1, style % 2 === 0 ? Print.North : 27)
    a.blade(-side * w * 0.36, 5.15, -1.53, 3.09, 1.56, 11)
    a.box(0, 0.157, -0.81, w, 0.34, 2.21, stone)
    return
  }
  const recording = kind === 'studio',
    shell = recording ? 0x342842 : 0x954d3d,
    color = recording ? 0xc089ff : 0xef9256
  const high = recording ? Math.max(16, h) : 16.8
  const tower = recording && high >= 35
  if (tower) towerShell(a, w, high, 24, shell, style + 1, true)
  else a.box(0, high * 0.5 - 0.95, 12.38, w, high + 1.9, 24, shell, recording ? 22 : 23)
  a.box(0, 6.07, 0.08, w, 2.76, 0.78, ink)
  if (!tower) a.box(0, high, 12.13, w + 0.08, 0.62, 24.58, steel)
  for (const s of [-1, 1]) {
    if (!recording) sideWall(a, w, high, s, style, true)
    const window = recording ? (s > 0 ? 7 : 3) : [2, 0, 6, 5][style]
    counter(
      new Front(a.b, offset(a.p, x * s), a.y),
      w * 0.446,
      window,
      color,
      !recording && s < 0 && style % 2 === 0,
    )
    a.box(s * (w * 0.5 - 0.36), tower ? 3.52 : high * 0.49, 0.091, 0.74, tower ? 7.08 : high, 0.86, shell)
    if (recording) {
      a.b.beam(a.at(s * w * 0.45, 7.6, -0.11), a.at(0, 15.93, -0.11), 0.23, steel)
      a.b.beam(a.at(s * w * 0.45, 7.6, -0.38), a.at(0, 15.93, -0.38), 0.061, color, 2)
    } else {
      for (const y of [9.14, 13.63]) {
        a.panel(s * x, y, 0.153, w * 0.371, 2.86, 0x192a32, 22)
        for (const m of [-1, 0, 1]) a.panel(s * x + m * 1.97, y, 0.107, 0.135, 2.91, blackIron)
        a.box(s * x, y - 1.46, 0.03, w * 0.383, 0.27, 0.64, stone)
      }
    }
  }
  a.label(0, 5.97, -0.357, 8.12, 2.37, recording ? Print.Studio : [Print.Foundry, 13, 14, 33][style])
  a.box(0, 4.54, -0.95, w, 0.28, 2.65, ink)
  a.panel(0, 4.526, -2.301, w, 0.082, color, 2)
  if (recording) a.blade(side * w * 0.36, 8.54, -2.13, 2.93, 5.27, Print.Vinyl)
  else {
    a.box(w * 0.26, 17.19, 2.1, 2.46, 4.78, 2.54, shell, 23)
    // Glazed sawtooth monitors on the old tram workshops.
    for (let j = 0; j < 3; j++) {
      const x0 = w * (j / 3 - 0.47),
        x1 = x0 + w * 0.29,
        y = 17.08
      a.b.quad(
        a.at(x0, y, 4.3),
        a.at(x0, y + 2.7, 4.3),
        a.at(x1, y + 0.4, 4.3),
        a.at(x1, y, 4.3),
        0xa67342,
        2,
      )
      a.b.quad(
        a.at(x0, y + 2.7, 4.3),
        a.at(x0, y + 2.7, 19.7),
        a.at(x1, y + 0.4, 19.7),
        a.at(x1, y + 0.4, 4.3),
        steel,
      )
      a.b.quad(
        a.at(x0, y, 4.3),
        a.at(x0, y, 19.7),
        a.at(x0, y + 2.7, 19.7),
        a.at(x0, y + 2.7, 4.3),
        0x4c6171,
        22,
        15.4,
        2.7,
      )
      a.b.quad(a.at(x1, y, 4.3), a.at(x1, y, 19.7), a.at(x1, y + 0.4, 19.7), a.at(x1, y + 0.4, 4.3), ink)
      a.b.quad(a.at(x0, y, 19.7), a.at(x0, y + 2.7, 19.7), a.at(x1, y + 0.4, 19.7), a.at(x1, y, 19.7), ink)
    }
  }
}
const blackIron = 0x192e35

function arches(a: Front, w: number, h: number, botanic: boolean, side: number, style: number) {
  const brick = [0xba805c, 0xab6254, 0x927865, 0x988d6a][style]
  const marque = [Print.Bakery, 8, 30, 32][style]
  const windows = [
    [36, 40],
    [43, 41],
    [37, 51],
    [40, 36],
  ][style]
  const high = botanic ? 10.38 : Math.min(h, 21)
  // Actual 1.4-metre recess along the masonry arcade. The rear volume
  // closes the rooms; the public elevation is modelled as separate wall
  // fields and jambs instead of painting rectangular shops on a solid box.
  if(botanic) a.box(0, high * 0.5 - 1.5, 11.5, w, high + 3, 22, 0x263837, 22)
  else {
    a.box(0, high * .5 - 1.5, 12.07, w, high + 3, 20.86, brick, 23)
    for(const s of [-1,1]){
      a.box(s*(w*.5-.13),high*.5-.15,.86,.26,high+.3,1.72,brick,23)
      sideWall(a, w, high, s, style, false)
    }
    a.box(0,-1.33,.8,w,3.2,1.6,brick,23)
  }
  for (const y of [6.47, high]) a.box(0, y, 11.2, w + 0.47, 0.44, 23.8, stone)
  const bay = w / 5
  for (let i = -2; i <= 2; i++) {
    const x = i * bay,
      r = botanic?bay*.44:Math.min(bay*.44,2.04)
    const paneZ=botanic?.24:1.46
    a.label(x, 2.09, paneZ, 2 * r, 3.88, botanic ? 47 : windows[Math.abs(i) % 2], 8)
    a.panel(x, 4.89, paneZ, 2 * r, 1.7, 0x35546c, 22)
    const face=(lo:number,hi:number,from:number,to:number,z=.01,col=brick,k=23)=>{
      if(hi<=lo || to<=from)return
      a.b.quad(a.at(from,lo,z),a.at(to,lo,z),a.at(to,hi,z),a.at(from,hi,z),col,k,to-from,hi-lo,from,lo)
    }
    if(!botanic){
      // Street-facing broad stone pier, and the shaded opening behind it.
      const jamb=0x6f655b
      face(.31,6.27,x-bay*.5,x-r)
      face(.31,6.27,x+r,x+bay*.5)
      for(const side of [-1,1]){
        const p=x+side*r
        a.b.quad(a.at(p,.31,.01),a.at(p,.31,1.46),a.at(p,4.09,1.46),a.at(p,4.09,.01),jamb,15,1.45,3.78)
      }
      a.b.quad(a.at(x-r,.31,.01),a.at(x+r,.31,.01),a.at(x+r,.31,1.46),a.at(x-r,.31,1.46),stone,15,2*r,1.45)
    }
    a.box(x - r, 2.15, -0.153, 0.365, 4.31, 0.76, stone)
    a.box(x - r, 3.93, -0.17, 0.66, 0.26, 0.97, 0xc4ab84)
    a.box(x - r, 0.45, -0.17, 0.67, 0.77, 0.91, stone)
    const arc = (j: number, width: number) =>
      a.at(x + width * Math.cos((Math.PI * j) / 8), 4.09 + width * Math.sin((Math.PI * j) / 8), -0.571)
    for (let j = 0; j < 8; j++) {
      a.b.quad(
        arc(j, r),
        arc(j + 1, r),
        arc(j + 1, r + 0.316),
        arc(j, r + 0.316),
        j % 2 ? 0xc3a989 : 0xe4c695,
      )
      a.b.quad(arc(j, r), arc(j + 1, r), arc(j + 1, r - 0.059), arc(j, r - 0.059), botanic ? teal : ivory, 2)
      if(!botanic){
        const p=(n:number,z:number)=>a.at(x+r*Math.cos(Math.PI*n/8),4.09+r*Math.sin(Math.PI*n/8),z)
        const px=(n:number)=>x+r*Math.cos(Math.PI*n/8)
        // Curved soffit intersects the real wall opening. The remaining
        // spandrel follows the arch profile instead of blocking the glazing.
        a.b.quad(p(j,-.571),p(j+1,-.571),p(j+1,1.46),p(j,1.46),0x72685e,15,2.031,r*Math.PI/8)
        const outer=(n:number,z:number)=>a.at(x+(r+.316)*Math.cos(Math.PI*n/8),4.09+(r+.316)*Math.sin(Math.PI*n/8),z)
        a.b.quad(outer(j,-.571),outer(j+1,-.571),outer(j+1,.01),outer(j,.01),stone,15,.581,(r+.316)*Math.PI/8)
        a.b.quad(p(j+1,.01),p(j,.01),a.at(px(j),6.27,.01),a.at(px(j+1),6.27,.01),brick,23,Math.abs(px(j+1)-px(j)),2.18)
      }
    }
    if (!botanic) {
      let panelBottom=6.27
      for (let y = 8.86; y+1.27 < high-.07; y += 3.91) {
        const bottom=y-1.27,top=y+1.27,edgeL=x-.91,edgeR=x+.91
        face(panelBottom,bottom,x-bay*.5,x+bay*.5)
        face(bottom,top,x-bay*.5,edgeL)
        face(bottom,top,edgeR,x+bay*.5)
        const reveal=0x81776b
        a.b.quad(a.at(edgeL,bottom,.01),a.at(edgeL,bottom,1.28),a.at(edgeL,top,1.28),a.at(edgeL,top,.01),reveal,15)
        a.b.quad(a.at(edgeR,bottom,1.28),a.at(edgeR,bottom,.01),a.at(edgeR,top,.01),a.at(edgeR,top,1.28),reveal,15)
        a.b.quad(a.at(edgeL,bottom,.01),a.at(edgeR,bottom,.01),a.at(edgeR,bottom,1.28),a.at(edgeL,bottom,1.28),stone,15)
        a.b.quad(a.at(edgeL,top,1.28),a.at(edgeR,top,1.28),a.at(edgeR,top,.01),a.at(edgeL,top,.01),reveal,15)
        a.panel(x, y, 1.25, 1.82, 2.53, ink)
        a.panel(x, y, 1.20, 1.6, 2.43, 0x2c3e52, 22)
        a.panel(x, y, 1.13, 0.072, 2.43, copper)
        a.box(x, bottom, 0.29, 2.27, 0.171, 0.98, stone)
        // Shallow segmental head set into the upper masonry wall, plus
        // raised stone lintel; shadowed room is a metre behind this edge.
        a.box(x,top+.11,.13,2.21,.19,.42,stone,15)
        panelBottom=top
      }
      face(panelBottom,high,x-bay*.5,x+bay*.5)
    } else {
      const top = (x: number, z: number, y: number) => a.at(x, y, z)
      for (const end of [-1, 1]) {
        const lo = 6.41 + end * 6.3
        a.b.quad(
          top(x - bay * 0.5, lo, 10.45),
          top(x + bay * 0.5, lo, 10.45),
          top(x + bay * 0.5, 6.41, 14.39),
          top(x - bay * 0.5, 6.41, 14.39),
          0x386771,
          22,
          bay,
          7,
        )
        a.b.beam(top(x - bay * 0.5, lo, 10.44), top(x - bay * 0.5, 6.41, 14.39), 0.109, blackIron)
      }
    }
  }
  a.box(0, 0.117, -0.75, w, 0.41, 2.57, stone)
  a.box(0, 6.5, -0.69, 8.65, 1.83, 0.28, blackIron)
  a.label(0, 6.5, -0.872, 8.47, 1.73, botanic ? Print.Botanic : marque)
  for (const x of [-w * 0.365, w * 0.365]) {
    a.tree(x, -2.57, botanic ? 6.9 : 4.87, botanic ? 2 : 3, a.p.yaw + 0.761 * side)
    a.box(x, 0.407, -2.41, 2.37, 0.67, 1.39, 0x626a68)
  }
}

export function feature(
  a: Front,
  w: number,
  h: number,
  kind: Exclude<Use, 'bazaar'>,
  ri: number,
  station: number,
  side: number,
) {
  if (kind === 'terminal' && ri === 0 && station === 360 && side === left) addressVista(a, 'clock', 17.25)
  const style = (station / 24 + 3 * ri + (side > 0 ? 1 : 3)) % 4
  switch (kind) {
    case 'cinema':
      ticketHall(a, w)
      if (ri === 0 && station === 24 && side === left) astraGateway(a,w)
      break
    case 'hotel':
      hotel(a, w, h)
      break
    case 'arcade':
    case 'conservatory':
      arches(a, w, h, kind === 'conservatory', side, style)
      break
    case 'studio':
    case 'parkade':
    case 'loft':
    case 'terminal':
      commercial(a, w, h, kind, side, style)
      if (ri === 2 && station === 120 && side === 1 && kind === 'terminal') northGallery(a,w)
      break
    case 'chalet':
      lodge(a, w)
      break
    case 'refinery':
      tankFarm(a, station / 24)
      break
    case 'shed':
      mill(a, w, ri, style)
      break
  }
}
