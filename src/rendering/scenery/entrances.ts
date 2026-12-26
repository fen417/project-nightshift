import { offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { signWriting, type Bay, type Use } from './lumenRetailDesign'
import { lathe } from './kit'

const brass = 0xb28754,
  enamel = 0x5c1b32,
  ivory = 0xffda9b

// Faceted ticket booth. The open middle is a sightline into the real foyer.
export function boxOffice(a: Front) {
  const footprint = [
    [-1.24, -0.44],
    [-1.24, -1.43],
    [-0.9, -1.82],
    [0.9, -1.82],
    [1.24, -1.43],
    [1.24, -0.44],
  ]
  const pt = (i: number, h: number, scale = 1) =>
    a.at(footprint[i][0] * scale, h, -1 + (footprint[i][1] + 1) * scale)
  for (let j = 0; j < 5; j++) {
    const band = (y: number, top: number, scale: number, color: number, tag = 0) =>
      a.b.quad(pt(j, y, scale), pt(j + 1, y, scale), pt(j + 1, top, scale), pt(j, top, scale), color, tag)
    band(0.29, 1.19, 1, enamel)
    band(0.36, 0.44, 1.01, brass, 88)
    band(1.09, 1.18, 1.05, brass, 88)
    band(2.19, 2.64, 1.04, enamel)
    band(2.19, 2.23, 1.055, ivory, 2)
    band(2.58, 2.67, 1.055, brass, 88)
    for (const h of [1.18, 2.64]) {
      const center = a.at(0, h, -0.54)
      a.b.quad(pt(j, h, 1.05), pt(j + 1, h, 1.05), center, center, brass, 88)
      a.b.idx.length -= 3
    }
  }
  for (const [x, z] of footprint) a.box(x, 1.7, z, 0.064, 1.14, 0.064, brass, 88)
  for (let j = -6; j <= 6; j++) a.panel(j * 0.133, 0.75, -1.837, 0.025, 0.57, brass, 88)
  signWriting(a, 'КАССА', 0, 2.414, -1.88, 0.262, ivory)
  a.box(0, 1.168, -1.75, 1.89, 0.075, 0.56, brass, 88)
  a.box(-0.51, 1.36, -1.55, 0.34, 0.29, 0.17, 0x202529)
  a.panel(-0.51, 1.38, -1.644, 0.29, 0.13, 0x578d90, 2)
  a.box(0.48, 1.225, -1.76, 0.26, 0.04, 0.16, ivory)
}

// Recessed ceiling coffers beneath the Grand's projecting canopy.
export function grandEntry(a: Front) {
  for (let i = -4; i <= 4; i++) {
    const x = i * 1.43
    a.box(x, 4.553, -1.94, 1.36, 0.073, 3.96, 0x604636, 88)
    for (let j = 0; j < 3; j++) {
      const z = -0.67 - j * 1.27
      a.box(x, 4.497, z, 1.19, 0.059, 1.12, 0x342820)
      lathe(a, x, z, 4.418, 4.48, 0.176, 0.235, brass, 88, 10)
      a.box(x, 4.411, z, 0.253, 0.034, 0.253, ivory, 2)
    }
  }
  for (const side of [-1, 1]) {
    const x = side * 5.27
    for (const y of [0.92, 1.07, 4.15, 4.29]) a.box(x, y, -3.56, 0.44, 0.072, 0.44, brass, 88)
    for (const dx of [-0.175, 0.175]) a.box(x + dx, 2.6, -3.74, 0.04, 3.2, 0.049, brass, 88)
    for (const x0 of [2.56, 3.29]) {
      const u = side * x0
      a.box(u, 1.04, -2.94, 0.046, 1.43, 0.08, brass, 88)
    }
    a.panel(side * 2.94, 1.22, -2.94, 0.39, 0.38, 0x20292e)
    signWriting(a, 'G', side * 2.94, 1.22, -2.963, 0.259, ivory)
    a.panel(side * 2.94, 1.699, -2.94, 0.91, 0.038, ivory, 2)
  }
}

const blades: Record<Use, [string, number]> = {
  coffee: ['КОФЕ', 0xffad68],
  trattoria: ['ПАСТА', 0xff8259],
  noodles: ['РАМЕН', 0xff6146],
  bakery: ['ХЛЕБ', 0xffbd68],
  records: ['ВИНИЛ', 0xe67ac3],
  books: ['КНИГИ', 0x8dc4fd],
  florist: ['ФЛОРА', 0x71c59b],
  tailor: ['АТЕЛЬЕ', 0xfdbe97],
  lighting: ['СВЕТ', 0x94edee],
  grocer: ['ЛАВКА', 0xb8df88],
}

// Double sided, facing traffic. Project above the door return, not through
// the front awning. Leave quieter streets between lit anchors.
export function tenantBlade(a: Front, b: Bay) {
  const [word, light] = blades[b.t.use],
    x = b.w * 0.449
  const z = -0.87,
    top = 5.63,
    h = 2.74,
    y = top - h * 0.5
  a.box(x, y, z, 0.171, h, 0.89, 0x121d25)
  for (const t of [top - 0.23, top - h + 0.23]) a.box(x, t, -0.18, 0.093, 0.087, 0.83, brass, 88)
  a.panel(x, y, z - 0.46, 0.047, h - 0.11, light, 2)
  for (const s of [-1, 1]) {
    const p = offset(a.p, x + s * 0.096, z)
    p.yaw -= (s * Math.PI) / 2
    const side = new Front(a.b, p, a.y)
    const step = (h - 0.37) / word.length
    for (let i = 0; i < word.length; i++)
      signWriting(side, word[i], 0, top - 0.185 - step * (i + 0.5), -0.009, step * 0.79, light)
    for (const d of [-1, 1]) {
      side.panel(d * 0.389, y, 0, 0.023, h - 0.15, brass, 88)
      side.panel(0, y + d * (h * 0.5 - 0.082), 0, 0.79, 0.026, light, 2)
    }
  }
}
