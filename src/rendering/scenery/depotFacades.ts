import { offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { Print } from '../prints'
import { signWriting } from './lumenRetailDesign'

const frame = 0x31404a,
  galvanised = 0x8b918a,
  hazard = 0xea9e39,
  light = 0xffc48a

// Compact stencil plates on loading doors, tank service stairs and apron warehouses.
export function bayNumber(a: Front, x: number, y: number, z: number, n: number, h: number, c: number) {
  a.panel(x, y, z, h * 2.45, h * 1.33, frame)
  a.panel(x - h * 1.13, y, z - 0.013, h * 0.133, h * 1.33, c, 2)
  signWriting(a, String(Math.abs(n) % 100).padStart(2, '0'), x + 0.042 * h, y, z - 0.022, h, c)
}

export function loadingHall(a: Front, w: number, seed: number) {
  for (const side of [-1, 1]) {
    const x = side * w * 0.227
    bayNumber(a, x + side * 2.48, 5.47, -0.39, seed * 2 + (side === 1 ? 1 : 0), 0.548, light)
    a.panel(x, 6.32, -2.803, w * 0.403, 0.078, hazard)
    for (const j of [-1, 1]) {
      const jamb = x + j * w * 0.188
      a.box(jamb, 3.21, -0.167, 0.22, 6.28, 0.38, frame, 88)
      for (let i = 0; i < 4; i++) a.panel(jamb, 0.55 + i * 0.49, -0.366, 0.205, 0.238, hazard)
      a.box(x + j * w * 0.14, 6.89, -0.43, 0.101, 1.27, 0.13, frame, 88)
      a.b.beam(
        a.at(x + j * w * 0.14, 7.45, -0.38),
        a.at(x + j * w * 0.14, 6.57, -2.54),
        0.077,
        galvanised,
        88,
      )
    }
    // Sawtooth buildings were completely blind on their 21 m return.
    const p = offset(a.p, side * w * 0.5, 10.59)
    p.yaw -= side * Math.PI * 0.5
    const g = new Front(a.b, p, a.y)
    g.panel(0, 0.95, -0.024, 20.67, 1.97, 0x526068, 15)
    for (let j = -2; j <= 2; j++) {
      const u = j * 4.08
      g.box(u, 6.63, -0.055, 3.69, 1.86, 0.185, frame, 88)
      g.label(u, 6.63, -0.16, 3.44, 1.57, seed % 2 ? 38 : 46, 8)
      for (const d of [-0.86, 0, 0.86]) g.panel(u + d, 6.63, -0.174, 0.078, 1.58, frame)
      g.box(u - 1.951, 4.27, -0.057, 0.21, 8.54, 0.21, 0x866254, 23)
    }
    const pos = side * 4.11
    g.box(pos, 2.76, -0.11, 6.72, 3.09, 0.26, frame, 11)
    g.label(pos, 2.81, -0.269, 6.43, 2.76, seed % 2 ? Print.Customs : Print.Foundry, 16)
    g.panel(pos, 4.37, -0.29, 3.19, 0.068, light, 2)
    g.box(-pos, 1.82, -0.1, 2.12, 3.68, 0.214, frame, 88)
    g.panel(-pos, 1.75, -0.226, 1.91, 3.51, 0x727664, 12)
    g.box(-pos, 3.72, -0.32, 2.46, 0.133, 0.86, galvanised, 88)
    g.panel(-pos, 3.579, -0.424, 1.86, 0.07, light, 2)
    for (const y of [5.02, 5.35]) g.box(0, y, -0.247, 20.49, 0.139, 0.14, y > 5.2 ? hazard : frame, 88)
  }
}

export function tankAccess(a: Front, x: number, height: number, index: number) {
  const u = x + 1.38
  // Ladder returns and standoff brackets turn back into the curved vessel.
  for (const s of [-1, 1]) {
    a.box(u + s * 0.371, height * 0.5 + 0.46, 0.087, 0.063, height + 0.94, 0.076, 0xcb923e, 88)
    for (let y = 1.41; y < height; y += 3) a.box(u + s * 0.371, y, 0.49, 0.086, 0.079, 0.864, frame, 88)
  }
  for (let y = 1.2; y < height + 0.12; y += 0.46) a.panel(u, y, 0.029, 0.716, 0.053, galvanised, 88)
  for (const y of [height * 0.27, height - 0.42]) {
    for (let j = -4; j < 4; j++) {
      const p = (i: number, t: number) =>
        a.at(x + 4.506 * Math.sin((i * Math.PI) / 8), y + t, 4.9 - 4.506 * Math.cos((i * Math.PI) / 8))
      a.b.quad(p(j, 0), p(j + 1, 0), p(j + 1, 0.097), p(j, 0.097), frame, 88)
    }
  }
  a.box(x, height - 0.16, 0.12, 3.98, 0.16, 1.33, frame, 88)
  bayNumber(a, x, height - 1.59, 0.27, index, 0.69, light)
  a.box(x, height + 0.35, -0.493, 4, 0.065, 0.073, hazard, 88)
  for (const side of [-1, 1]) a.box(x + side * 1.93, height + 0.12, -0.49, 0.067, 0.53, 0.07, hazard, 88)
}

export function factoryReturn(
  a: Front,
  front: number,
  width: number,
  height: number,
  count: number,
  cool: boolean,
) {
  const pitch = width / count
  for (let j = 0; j < count; j++) {
    const x = (j + 0.5 - count * 0.5) * pitch
    a.box(x, height * 0.52, front - 0.18, pitch * 0.95, height * 0.61, 0.41, frame, 88)
    a.panel(x, height * 0.35, front - 0.42, pitch * 0.83, height * 0.228, 0x667078, 12)
    a.panel(x, height * 0.668, front - 0.43, pitch * 0.836, height * 0.186, cool ? 0x68869a : 0xb0643b, 20)
    for (const t of [-1, 0, 1])
      a.panel(x + t * pitch * 0.205, height * 0.667, front - 0.461, 0.17, height * 0.19, frame)
    a.box(x, height * 0.547, front - 0.73, pitch * 0.98, 0.3, 1.62, galvanised, 88)
    a.panel(x, height * 0.518, front - 0.936, pitch * 0.67, 0.137, cool ? 0x8accef : 0xe59249, 2)
  }
}
