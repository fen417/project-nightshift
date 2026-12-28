import { offset, random } from '../../../shared/roads'
import { sign } from '../cityAtlas'
import { Front } from '../frontage'
import type { Batch } from '../geometry'
import type { GroundLight } from '../groundLight'
import { freight, tankFarm, warehouse } from './freightYards'
import { rail, steel } from './kit'
import { footprints, plots, type Plot } from './neighborhoodPlan'
import { facade, plinth } from './plot'
import { terrainBed } from './taigaTerrain'

const limestone = 0xbba890
const bronze = 0x8a634d
const glass = 0x33496a
const blocks = new Map<number, Plot[]>()
for (const address of plots) {
  const key = address[0] * 100 + Math.floor(address[1] / 128)
  const block = blocks.get(key) ?? []
  block.push(address)
  blocks.set(key, block)
}

function canopy(a: Front, x: number, z: number, h: number, kind: number, yaw: number, bed: number) {
  const p = offset(a.p, x, z)
  const w = h * (kind < 2 ? 0.58 : 0.86)
  for (let i = 0; i < 3; i++)
    sign(a.b, { ...p, yaw: yaw + (i * Math.PI) / 3 }, bed + h * 0.47, w, kind + 52, h, 9)
}

function green(a: Front, rng: () => number, hill: boolean) {
  for (let i = 0; i < 11; i++) {
    const x = ((i % 4) - 1.5) * 5 + rng() * 3 - 1.5
    const z = 2.5 + Math.floor(i / 4) * 5 + rng() * 2
    const p = offset(a.p, x, z)
    const kind = (hill ? 0 : 2) + (i % 2)
    canopy(a, x, z, (hill ? 8 : 5.5) + rng() * 7, kind, rng() * Math.PI, terrainBed(p.x, p.z))
  }
}

function square(a: Front, variant: number, lamp: number) {
  for (const x of [-5.3, 5.3]) {
    a.box(x, 0.28, 7.4, 4.9, 0.56, 8.8, 0x868588, 12)
    a.box(x, 0.57, 7.4, 4.4, 0.06, 8.3, 0x424d36)
    for (const z of [5, 9.7]) {
      canopy(a, x, z, 6.8 + variant + Math.sin(x + z), variant === 0 ? 0 : 2 + Number(z === 5), z, a.y + 0.5)
      a.box(x, 0.44, z - 2.08, 1.8, 0.13, 0.19, lamp, 2)
    }
    a.box(x, 0.53, 2.04, 3.78, 0.19, 0.64, bronze, 11)
    for (const dx of [-1.42, 1.42]) a.box(x + dx, 0.24, 2.04, 0.22, 0.48, 0.52, steel)
  }
  for (const x of [-2, 2]) {
    a.box(x, 2.15, 8, 0.15, 4.3, 0.15, rail)
    a.box(x, 4.28, 8, 1.1, 0.25, 1.1, lamp, 2)
    a.box(x, 4.52, 8, 1.21, 0.23, 1.21, steel)
  }
}

function residential(a: Front, terraces: boolean, paint: number, lamp: number, floors: number) {
  const w = terraces ? 28 : 24,
    z = 11,
    d = 13,
    h = 4 + floors * 3.35
  a.box(0, 2, z, w, 4, d, paint, 23)
  a.panel(0, 2.05, 4.44, w - 1.4, 3.5, glass, 8)
  a.box(0, 4.15, z, w + 0.67, 0.43, d + 3.7, limestone)
  a.panel(0, 3.97, 2.62, w + 0.65, 0.13, lamp, 2)
  for (let i = -2; i <= 2; i++) a.box(i * (w / 4 - 0.3), 2, 3.07, 0.41, 4, 0.45, paint)
  if (terraces) {
    for (let i = 0; i < floors; i++) {
      const width = w - 0.65 - Math.max(0, i - 2) * 2.3,
        y = 4.19 + i * 3.35
      a.box(0, y + 1.69, z, width, 3.35, d - 0.41, glass, 13)
      a.box(0, y + 3.24, z, width + 1.21, 0.35, d + 2.25, paint)
      a.panel(0, y + 0.67, 3.52, width + 1, 0.72, 0x477281, 20)
      a.panel(0, y + 1.08, 3.48, width + 1, 0.085, limestone)
    }
    a.box(-w * 0.24, h + 1.14, z, 6.18, 2.16, 8, paint, 11)
  } else {
    a.box(0, h / 2 + 2, z, w, h - 4, d, paint, 13)
    for (const x of [-8.4, 8.4]) {
      a.box(x, h / 2 + 2.87, z, 6.98, h - 2.45, d + 2.75, glass, 1)
      a.box(x, h + 1.69, z, 7.26, 0.32, d + 3, limestone)
      a.panel(x, h + 1.26, 3.07, 6.89, 0.22, lamp, 2)
    }
    a.box(0, h + 0.17, z, w + 0.41, 0.34, d + 0.62, limestone)
  }
}

function portico(a: Front, paint: number, lamp: number, variant: number) {
  const h = 8.7 + 2 * variant
  a.box(0, h / 2, 11.5, 31, h, 13, paint, 23)
  a.panel(0, h * 0.51, 4.94, 29.8, h - 1.25, glass, 22)
  for (let i = -4; i <= 4; i++) {
    a.box(i * 3.67, h * 0.5, 2.64, 0.84, h, 1.07, limestone)
    a.box(i * 3.67, 0.53, 2.64, 1.17, 1.06, 1.42, bronze)
    a.panel(i * 3.67, 1.25, 2.08, 0.68, 0.25, lamp, 2)
  }
  a.box(0, h, 9.84, 32.3, 0.61, 16.9, bronze)
  a.box(0, h + 0.47, 9.84, 32.3, 0.33, 16.9, lamp, 2)
  a.box(0, h + 0.89, 9.84, 32.7, 0.58, 17.2, limestone)
  a.box(0, h + 2.31, 10.24, 23, 2.27, 10.7, glass, 20)
  a.box(0, h + 3.74, 10.24, 24.7, 0.61, 11.2, rail)
  for (let i = 0; i < 3; i++) a.box(0, 0.08 * (i + 1), 0.4 + i * 0.38, 22, 0.16 * (i + 1), 0.41, limestone)
}

export function gable(
  a: Front,
  x: number,
  z: number,
  w: number,
  d: number,
  h: number,
  rise: number,
  lamp: number,
) {
  const top = a.at(x, h + rise, z),
    back = a.at(x, h + rise, z + d)
  for (const s of [-1, 1]) {
    const l = a.at(x + (s * w) / 2, h, z),
      r = a.at(x + (s * w) / 2, h, z + d)
    a.b.quad(l, top, back, r, steel, 11, w / 2, d)
    a.b.beam(l, top, 0.16, lamp, 2)
    a.b.beam(l, r, 0.145, rail)
  }
  for (const k of [z + 0.5, z + d - 0.5]) {
    const tip = a.at(x, h + rise, k)
    a.b.quad(a.at(x - w / 2, h, k), a.at(x + w / 2, h, k), tip, tip, 0x985f37, 20, w, rise)
    a.b.beam(a.at(x, h - 0.18, k - 0.07), a.at(x, h + rise, k - 0.07), 0.15, bronze)
  }
}

function housing(a: Front, chalet: boolean, paint: number, lamp: number, variant: number) {
  const w = chalet ? 15.72 : 7.61,
    h = 6.74 + variant * 1.3
  for (let i = chalet ? 0 : -1; i <= (chalet ? 0 : 1); i++) {
    const x = i * w,
      y = h + (i === 0 ? 1.6 : 0),
      z = i === 0 ? 3.68 : 4.5
    a.box(x, y / 2, z + 5, w - 0.13, y, 10, chalet ? bronze : paint, 13)
    gable(a, x, z - 0.5, w, 11, y, chalet ? 7.3 : 3.7, lamp)
    a.box(x, 3.21, z - 0.72, w - 0.27, 0.27, 1.62, bronze)
    a.panel(x, 1.46, z - 0.05, 2.22, 2.9, 0xd69d78, 20)
    for (const side of [-1, 1]) a.box(x + side * (w / 2 - 0.62), 1.53, z - 1.27, 0.31, 3.06, 0.28, bronze)
  }
}

export function neighborhood(b: Batch, light: GroundLight, ri: number, chunk: number) {
  const plots = blocks.get(ri * 100 + chunk / 128)
  if (!plots) return
  for (const [, s, side, setback, kind] of plots) {
    const p = facade(ri, s, side, setback)
    const rng = random(ri * 100000 + s * 2 + (side > 0 ? 1 : 0))
    if (kind === 'grove') {
      green(new Front(b, p), rng, [3, 7, 15, 18, 19, 21].includes(ri))
      continue
    }
    const variant = Math.floor(rng() * 3)
    const marine = ri === 10 || ri === 14 || ri === 45
    const lamp = (
      marine
        ? [0x77eeea, 0xff7297, 0xffcc8b]
        : ri === 16
          ? [0xa0d5ff, 0x53b2f9, 0xffb854]
          : [0xf2ac63, 0xfadd9e, 0x8bdad4]
    )[variant]
    const paint = (
      marine
        ? [0xd8b7a5, 0x93b3be, 0xc8af90]
        : ri >= 22 && ri <= 44
          ? [0xa36759, 0x587781, 0x997c65]
          : [0x546575, 0x846865, 0x657478]
    )[Math.floor(rng() * 3)]
    const [w, d] = footprints[kind]
    const a = plinth(b, light, p, w, d, lamp)
    switch (kind) {
      case 'works':
      case 'depot':
        warehouse(a, kind === 'depot', paint, lamp, variant)
        break
      case 'silos':
        tankFarm(a, paint, lamp, variant)
        break
      case 'freight':
        freight(a, variant)
        break
      case 'court':
      case 'balcony':
        residential(a, kind === 'balcony', paint, lamp, 3 + variant + Math.floor(rng() * 3))
        break
      case 'colonnade':
        portico(a, paint, lamp, variant)
        break
      case 'houses':
      case 'chalet':
        housing(a, kind === 'chalet', paint, lamp, variant)
        break
      case 'square':
        square(a, variant, lamp)
        break
    }
  }
}
