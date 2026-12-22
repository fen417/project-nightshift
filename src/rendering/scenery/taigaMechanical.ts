import { Front } from '../frontage'
import type { Point } from '../geometry'
import { offset } from '../../../shared/roads'
import { base, circle, duct, lathe, night, rail, steel, type Landscape } from './kit'

const lacquer = 0x984536,
  rim = 0xa6aba3,
  iron = 0x434d53
// The azimuth drive is a load path. The annular track sits on the plateau,
// trailing wheels bear on it and each carriage ties into the turntable.
export function trackingRing(a: Front) {
  const b = a.b
  const onTrack = (i: number, r: number, y: number) =>
    a.at(r * Math.sin((i * circle) / 64), y, r * Math.cos((i * circle) / 64))
  for (let j = 0; j < 64; j++) {
    b.beam(onTrack(j, 30, 16.13), onTrack(j + 1, 30, 16.13), 0.152, iron, 88)
    b.beam(onTrack(j, 30, 16.31), onTrack(j + 1, 30, 16.31), 0.093, rim, 88)
  }
  for (let j = 0; j < 8; j++) {
    const theta = ((j + 0.5) * circle) / 8
    const p = offset(a.p, 29.96 * Math.sin(theta), 29.96 * Math.cos(theta))
    p.yaw += theta
    const f = new Front(b, p, a.y + 16)
    f.box(0, 2.31, -2.32, 5.96, 0.76, 6.1, lacquer, 88)
    f.box(0, 1.83, 0, 5.86, 0.41, 1.47, iron, 88)
    f.box(0, 2.99, -0.98, 1.86, 1.04, 2.38, rail, 11)
    f.box(0, 3.56, -0.98, 2, 0.14, 2.5, steel, 88)
    for (const side of [-1, 1]) {
      const x = 1.59 * side
      const hub = (z: number) => f.at(x, 1.05, z)
      duct(b, hub(-0.48), hub(0.47), 0.71, steel, 12, 88)
      for (let k = 0; k < 12; k++) {
        const face = (i: number) =>
          f.at(x + 0.71 * Math.cos((i * circle) / 12), 1.05 + 0.71 * Math.sin((i * circle) / 12), 0.47)
        b.quad(face(k), face(k + 1), hub(0.47), hub(0.47), iron, 88)
      }
      f.box(x, 1.35, 0.6, 0.78, 1.18, 0.26, lacquer, 88)
      duct(b, hub(0.68), hub(0.82), 0.41, rim, 10, 88)
      f.box(x, 1.05, 0.83, 0.44, 0.44, 0.09, rail, 88)
      b.beam(f.at(x, 2.52, -0.62), f.at(side * 3.72, 3.1, -4.8), 0.23, iron, 88)
      f.box(x * 1.46, 2.46, 0.75, 0.92, 0.19, 0.13, 0xffb957, 2)
    }
  }
}

// Ladder and service bridge follow the actual yoke rather than the sloping dish.
// Caged landings stand on the underside of the dark red transverse trusses.
export function accessBridge(a: Front) {
  for (const side of [-1, 1]) {
    const q = (x: number, y: number, z: number) => a.at(side * x, y, z)
    for (let j = 0; j < 4; j++) {
      const y = 21 + j * 8.16,
        yy = y + 8.16
      const leg = (h: number, z: number) => q(14 - ((h - 19) * 6) / 42, h, (z * 13 * (61 - h)) / 42)
      a.b.beam(leg(y, -1), leg(y, 1), 0.38, lacquer, 88)
      a.b.beam(leg(y, j % 2 ? 1 : -1), leg(yy, j % 2 ? -1 : 1), 0.26, lacquer, 88)
      a.b.beam(leg(y, j % 2 ? -1 : 1), leg(yy, j % 2 ? 1 : -1), 0.14, iron, 88)
    }
    for (const z of [-0.56, 0.56]) a.b.beam(q(5.81, 19.9, z), q(5.81, 45.21, z), 0.087, rim, 88)
    for (let j = 0; j < 68; j++) {
      const y = 20.41 + j * 0.36
      a.b.beam(q(5.81, y, -0.56), q(5.81, y, 0.56), 0.092, iron, 88)
      if (!(j % 9)) for (const z of [-0.56, 0.56]) a.b.beam(q(5.81, y, z), q(7.15, y, z), 0.08, rail, 88)
    }
    a.box(side * 6.53, 44.28, 0, 2.41, 0.41, 2.2, rail, 88)
    a.box(side * 11.3, 45.09, 3.75, 4.4, 1.2, 7.15, iron, 11)
    // Close exposed ends of the bearing so the opposite leg cannot be seen through it.
    const cap = (i: number, r: number, x: number) =>
      q(x, 60 + r * Math.cos((i * circle) / 20), r * Math.sin((i * circle) / 20))
    for (let j = 0; j < 20; j++) {
      a.b.quad(
        cap(j, 5.38, 16.4),
        cap(j + 1, 5.38, 16.4),
        cap(j + 1, 4.91, 16.4),
        cap(j, 4.91, 16.4),
        rim,
        88,
      )
      a.b.quad(
        cap(j, 4.94, 16.78),
        cap(j + 1, 4.94, 16.78),
        cap(j + 1, 3.5, 16.78),
        cap(j, 3.5, 16.78),
        lacquer,
        88,
      )
      a.b.quad(cap(j, 3.52, 17.08), cap(j + 1, 3.52, 17.08), q(17.08, 60, 0), q(17.08, 60, 0), iron, 88)
    }
  }
}

export function controlRoom(a: Front, top: number) {
  // Roof plant and louvered gates use the pitched service block as their datum.
  for (const side of [-1, 1]) {
    const x = side * 20.2
    a.box(x, top + 8.41, -29, 10, 0.72, 9, iron, 88)
    a.box(x, top + 9.71, -29, 7.5, 2, 6.5, 0x818884, 11)
    for (let i = 0; i < 9; i++) a.box(x, top + 8.97 + i * 0.18, -32.31, 6.9, 0.078, 0.175, iron, 88)
    for (const dx of [-2.4, 2.4]) {
      const u = x + dx
      lathe(a, u, -29, top + 10.71, top + 11.03, 1.25, 1.04, steel, 88)
      lathe(a, u, -29, top + 11.03, top + 11.05, 1.04, 0.01, night)
      for (let i = 0; i < 3; i++) {
        const spoke = (sign: number) =>
          a.at(
            u + sign * 1.06 * Math.cos((i * circle) / 6),
            top + 11.07,
            -29 + sign * 1.06 * Math.sin((i * circle) / 6),
          )
        a.b.beam(spoke(-1), spoke(1), 0.044, rail, 88)
      }
    }
    a.box(x, top + 1.45, -36.67, 2.83, 2.9, 0.32, steel, 88)
    for (const k of [-1, 1]) {
      a.box(x + k * 0.65, top + 1.42, -36.91, 1.19, 2.73, 0.22, 0x5e7168, 88)
      a.panel(x + k * 0.65, top + 1.86, -37.04, 0.89, 0.91, 0xe5b174, 20)
      a.box(x + k * 0.24, top + 1.01, -37.13, 0.075, 0.45, 0.106, rim, 88)
    }
    a.box(x, top + 2.88, -37.59, 3.78, 0.167, 2.19, iron, 88)
    a.box(x, top + 2.76, -37.96, 1.69, 0.11, 0.31, 0xffdfac, 2)
  }
  for (const x of [-6, 6]) a.box(x, top + 9.97, -36.37, 0.28, 4.72, 0.81, rail, 88)
  for (const x of [-16, -10, -4, 4, 10, 16]) {
    a.box(x, top + 1.12, -36.74, 3.48, 1.1, 0.41, iron, 88)
    for (let k = 0; k < 5; k++) a.box(x, top + 0.71 + 0.19 * k, -36.98, 3.22, 0.084, 0.19, rail, 88)
  }
  for (let i = -4; i < 5; i++) {
    const x = i * 5
    a.box(x, top + 3.03, -36.94, 4.81, 0.153, 0.88, rim, 88)
    a.box(x, top + 4.92, -36.72, 4.72, 0.11, 0.18, iron, 88)
  }
}

// Side-on weather covers protecting the shutter wheels of the primary dome.
export function domeTrack(a: Front, top: number) {
  const y = top + 18.43,
    n = 48
  const ring = (i: number, r: number, h: number): Point =>
    a.at(2 + r * Math.cos((i * circle) / n), y + h, 8 + r * Math.sin((i * circle) / n))
  for (let j = 0; j < n; j++) {
    a.b.quad(
      ring(j, 20.3, -0.83),
      ring(j, 25.2, -0.83),
      ring(j + 1, 25.2, -0.83),
      ring(j + 1, 20.3, -0.83),
      iron,
      88,
    )
    a.b.beam(ring(j, 25.2, -0.83), ring(j + 1, 25.2, -0.83), 0.17, rail, 88)
    for (const h of [0.02, 0.74]) a.b.beam(ring(j, 25.2, h), ring(j + 1, 25.2, h), 0.07, rim, 88)
    a.b.beam(ring(j, 25.2, -0.83), ring(j, 25.2, 0.74), 0.067, rim, 88)
    if (j % 3 === 0) {
      a.b.beam(ring(j, 25.12, -1), ring(j, 20, -5.4), 0.23, iron, 88)
      a.b.box(ring(j, 25.22, -1.18), 0.38, 0.42, 0.38, 0xffbb69, 2)
    }
  }
}

// The narrow switchbacks also have their own small, older optical instrument and relay.
// Their position and height datums match the two base structures in landmarks.ts.
export function ridgeInstruments(ctx: Pick<Landscape, 'detail'>) {
  ctx.detail({
    id: 'uplands-ridge-optical',
    x: 731,
    z: 231,
    minTier: 2,
    radius: 26,
    reach: 212,
    build(b) {
      const a = base(b, 731, 231, -0.84)
      const at = (i: number, r: number, h: number) =>
        a.at(r * Math.sin((i * circle) / 32), h, r * Math.cos((i * circle) / 32))
      for (let j = 0; j < 32; j++) {
        b.beam(at(j, 18.55, 18.02), at(j, 18.55, 19.45), 0.066, iron, 88)
        b.beam(at(j, 18.55, 19.45), at(j + 1, 18.55, 19.45), 0.079, rim, 88)
        b.beam(at(j, 18.55, 18.73), at(j + 1, 18.55, 18.73), 0.043, rail, 88)
        if (!(j % 2)) {
          b.beam(at(j, 17.8, 7.1), at(j, 18.35, 17), 0.23, iron, 88)
          b.beam(at(j, 18.35, 17), at(j, 20.6, 6.94), 0.19, rail, 88)
          b.beam(at(j, 18.18, 11.94), at(j + 1, 18.18, 11.94), 0.12, iron, 88)
        }
      }
      // Optical tube and baffle sit over the base aperture at an elevation atan(2/3).
      const tube = (s: number) => a.at(0, 25 + (2 * s) / 3, s)
      duct(b, tube(13), tube(20.35), 2.16, iron, 20, 88)
      duct(b, tube(17), tube(17.9), 2.91, rim, 20, 88)
      duct(b, tube(20.35), tube(20.74), 2.35, rim, 20, 88)
      const lens = (j: number, r: number, s: number) =>
        a.at(
          Math.sin((j * circle) / 20) * r,
          25 + (s * 2) / 3 + Math.cos((j * circle) / 20) * r * 0.83205,
          s - Math.cos((j * circle) / 20) * r * 0.5547,
        )
      for (let j = 0; j < 20; j++) {
        b.quad(
          lens(j, 2.35, 20.74),
          lens(j + 1, 2.35, 20.74),
          lens(j + 1, 1.94, 20.74),
          lens(j, 1.94, 20.74),
          iron,
          88,
        )
        b.quad(lens(j, 1.94, 20.74), lens(j + 1, 1.94, 20.74), tube(20.5), tube(20.5), 0x384859, 21)
      }
      for (const side of [-1, 1])
        for (let i = 0; i < 10; i++) {
          const edge = (j: number, x: number) => {
            const t = (j * Math.PI) / 20
            return a.at(x * side, 18 + Math.sin(t) * 16.08, Math.cos(t) * 16.08)
          }
          b.quad(
            edge(i, 2.41),
            edge(i, 5.42),
            edge(i + 1, 5.42),
            edge(i + 1, 2.41),
            i % 3 === 0 ? rail : rim,
            88,
          )
          b.beam(edge(i, 5.42), edge(i + 1, 5.42), 0.11, iron, 88)
          if (i % 2 === 0) b.beam(edge(i, 5.42), edge(i, 2.41), 0.14, iron, 88)
          if (i % 3 === 0) {
            const t = (i * Math.PI) / 20
            b.beam(
              edge(i, 5.42),
              a.at(5.42 * side, 18 + Math.sin(t) * 14.34, Math.cos(t) * 14.34),
              0.13,
              iron,
              88,
            )
          }
        }
    },
  })
  ctx.detail({
    id: 'uplands-ridge-relay',
    x: 670,
    z: 355,
    radius: 15,
    minTier: 2,
    reach: 196,
    build(b) {
      const a = base(b, 670, 355)
      for (const y of [18, 36, 48]) {
        const r = 7 - y * 0.089
        lathe(a, 0, 0, y - 0.29, y, r + 1, r + 1, steel, 88, 12)
        lathe(a, 0, 0, y, y + 0.02, r + 1, 0.01, iron, 88, 12)
        for (let j = 0; j < 12; j++) {
          const point = (i: number, h: number) =>
            a.at((r + 0.91) * Math.sin((i * circle) / 12), y + h, (r + 0.91) * Math.cos((i * circle) / 12))
          b.beam(point(j, 0), point(j, 1.24), 0.055, rim, 88)
          b.beam(point(j, 1.24), point(j + 1, 1.24), 0.072, rim, 88)
        }
        for (let j = 0; j < 3; j++) {
          const theta = (j * circle) / 3
          const p = offset(a.p, (r + 1.31) * Math.cos(theta), (r + 1.31) * Math.sin(theta))
          p.yaw = Math.PI / 2 - theta
          const f = new Front(b, p, a.y + y)
          f.box(0, 1.86, 0, 0.67, 3.24, 0.37, 0xc1c8bd)
          f.box(0, 3.51, 0, 0.74, 0.18, 0.42, rail, 88)
          for (const h of [0.48, 2.87]) f.box(0, h, -0.88, 0.2, 0.16, 1.62, iron, 88)
        }
      }
      for (const x of [-0.43, 0.43]) a.box(x, 30, 0, 0.105, 54, 0.12, rail, 88)
      for (let j = 0; j < 78; j++) a.box(0, 4 + j * 0.68, 0, 0.89, 0.089, 0.09, iron, 88)
    },
  })
}
