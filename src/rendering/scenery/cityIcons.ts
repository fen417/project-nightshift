import { offset } from '../../../shared/roads'
import { Front } from '../frontage'
import { Print } from '../prints'
import { circle, lathe, night, rail, steel } from './kit'

const brass = 0xb77c49,
  cream = 0xffcc7c,
  pale = 0xd3c6b6,
  blue = 0x425a76
const cyan = 0x69f1e4,
  coral = 0xff6476

/** A solid ring in the façade plane. The opening stays transparent at all distances. */
export function rim(
  a: Front,
  x: number,
  y: number,
  z: number,
  r: number,
  radius: number,
  ink: number,
  k = 2,
  n = 32,
) {
  const p = (i: number) => a.at(x + Math.sin((i * circle) / n) * r, y + Math.cos((i * circle) / n) * r, z)
  for (let i = 0; i < n; i++) a.b.beam(p(i), p(i + 1), radius, ink, k)
}

export function lobby(a: Front, w: number, z: number, lamp: number, awning = 2.6) {
  a.box(0, 2.28, z + 0.39, w, 4.56, 0.86, night)
  a.panel(0, 2.36, z - 0.09, w - 0.48, 4.11, blue, 8)
  const n = Math.ceil(w / 2.75)
  for (let j = 0; j <= n; j++) {
    const x = (j / n - 0.5) * (w - 0.34)
    a.box(x, 2.14, z - 0.18, 0.13, 4.28, 0.26, rail)
    if (j % 2 === 1) a.panel(x, 3.94, z - 0.34, 1.99, 0.1, lamp, 2)
  }
  a.box(0, 4.53, z - awning / 2, w + 0.56, 0.42, awning, steel)
  a.box(0, 4.68, z - awning / 2, w + 0.62, 0.14, awning + 0.08, lamp, 2)
  for (const side of [-1, 1]) {
    a.box(side * (w / 2 - 0.8), 2.26, z - awning + 0.51, 0.32, 4.52, 0.34, pale)
    a.box(side * (w / 2 - 0.8), 0.36, z - awning + 0.51, 0.53, 0.72, 0.54, brass)
  }
}

// The double spine leaves a framed opening to the sky above the skybridge.
export function spire(a: Front) {
  a.box(0, 6, 13, 27, 12, 18, steel, 22)
  lobby(a, 24, 3.66, cyan)
  for (const y of [6, 11.95]) a.box(0, y, 13, 27.47, 0.28, 18.47, cyan, 2)
  for (const side of [-1, 1]) {
    const h = side < 0 ? 83 : 94
    a.box(side * 9.18, h / 2 + 6, 13, 8.55, h - 12, 17.1, 0x214a64, 22)
    a.box(side * 10.58, h - 6, 13, 4.57, 23, 11.8, blue, 1)
    for (const z of [4.29, 21.71]) {
      for (const x of [5, 13.31])
        a.box(side * x, h / 2 + 3.12, z, 0.43, h - 6.05, 0.6, x === 5 ? cyan : rail, x === 5 ? 2 : 0)
      a.box(side * 11.7, h / 2 + 3.3, z, 0.16, h - 6.6, 0.48, cyan, 2)
      for (let i = 0; i < 8; i++) {
        const p = (j: number) => a.at(side * (j % 2 ? 11.55 : 5.14), 12 + j * 8.7, z)
        a.b.beam(p(i), p(i + 1), 0.26, 0xb1c7d4)
      }
    }
    for (const x of [9.1, 12.1]) {
      a.box(x * side, h + 5.1, 13, 0.16, 10.2, 0.17, rail)
      a.box(x * side, h + 10.23, 13, 0.37, 0.46, 0.37, 0xef3836, 18)
    }
    a.box(0, 36, 13 + side * 5.25, 11, 0.46, 0.46, cream, 2)
    rim(a, 0, 64, 13 + side * 8.9, 7.4, 0.67, brass, 0)
    rim(a, 0, 64, 13 + side * 9.52, 7.4, 0.22, cream)
    rim(a, 0, 64, 13 + side * 9.54, 6.74, 0.085, cyan)
  }
  for (const y of [33.5, 74.4]) {
    a.box(0, y, 13, 10.3, 4.9, 10.3, night, 1)
    a.box(0, y - 2.36, 13, 10.35, 0.24, 10.53, cream, 2)
  }
  a.box(0, 17.6, 13, 9.96, 14.35, 14, blue, 1)
}

// All four dials share the same hand angles. They are visible from both bends
// and from the intersecting avenues without a camera-facing sprite.
export function clockHouse(a: Front) {
  const z = 12.5,
    copper = 0x457c77
  a.box(0, 5.34, z, 26.42, 10.68, 18, 0x97705b, 23)
  a.box(0, 8.22, z, 26.71, 3.74, 18.28, 0x715653, 13)
  a.box(0, 10.63, z, 27.21, 0.42, 18.81, brass)
  lobby(a, 14.2, 3.26, cream)
  a.box(0, 18, z, 12.4, 16.65, 12.4, 0x9e6654, 23)
  a.box(0, 23, z, 12.49, 4.1, 12.49, 0xd08d59, 20)
  for (const x of [-5.98, 5.98])
    for (const dz of [-5.98, 5.98]) {
      a.box(x, 22.84, z + dz, 1.04, 24.6, 1.04, pale)
      a.box(x, 35.9, z + dz, 0.34, 3, 0.34, brass)
    }
  a.box(0, 30.82, z, 12.91, 10.45, 12.91, 0x34333b, 23)
  for (const y of [25.51, 35.8]) {
    a.box(0, y, z, 13.85, 0.72, 13.85, brass)
    a.box(0, y + 0.33, z, 14.1, 0.16, 14.1, cream, 2)
  }
  const centre = offset(a.p, 0, z)
  for (let f = 0; f < 4; f++) {
    const face = new Front(a.b, { ...centre, yaw: centre.yaw + (f * Math.PI) / 2 }, a.y + 30.65)
    rim(face, 0, 0, -6.65, 4.27, 0.23, cream)
    rim(face, 0, 0, -6.59, 4.61, 0.14, copper, 0)
    const point = (i: number, r: number) =>
      face.at(Math.sin((i * circle) / 12) * r, Math.cos((i * circle) / 12) * r, -6.73)
    for (let i = 0; i < 12; i++) face.b.beam(point(i, 3.9), point(i, i % 3 ? 3.41 : 3.08), 0.11, cream, 2)
    for (const hour of [10.16, 2])
      face.b.beam(point(hour, -0.6), point(hour, hour > 2 ? 2.38 : 3.24), 0.16, 0xffebe0, 2)
    face.box(0, 0, -6.81, 0.66, 0.66, 0.37, brass)
  }
  lathe(a, 0, z, 36, 40, 8.37, 4.13, copper, 0, 8)
  lathe(a, 0, z, 40, 43, 4.13, 4.13, 0xf6b761, 20, 8)
  lathe(a, 0, z, 43, 51.3, 4.47, 0.18, copper, 0, 8)
  a.box(0, 51.7, z, 0.42, 1.5, 0.42, cream, 2)
}

export function recordHall(a: Front) {
  const pink = 0xf44f88,
    violet = 0x7367c7
  a.box(0, 6.5, 15, 39.8, 13, 16, 0x754458, 23)
  a.box(0, 11.17, 13, 18.7, 22.34, 17.7, night, 11)
  a.box(0, 12.44, 15, 40.1, 0.32, 16.4, violet, 2)
  lobby(a, 17, 3.87, pink)
  for (let i = 0; i < 5; i++) {
    const h = 15.6 + 6.8 * Math.sin(i * 3.81)
    for (const s of [-1, 1]) {
      const x = (10.17 + i * 2.17) * s
      a.box(x, h / 2, 6, 1.4, h, 3.52, 0x484470, 11)
      a.panel(x, h / 2 + 1, 4.2, 0.42, h - 2.5, i % 2 ? violet : pink, 2)
      a.box(x, h, 6, 1.57, 0.27, 3.68, cream, 2)
    }
  }
  for (let j = 0; j < 7; j++)
    rim(a, 0, 13.72, 4, 2.37 + j * 0.79, j === 6 ? 0.21 : 0.078, j === 6 ? pink : 0x564d83, 2, 24)
  rim(a, 0, 13.72, 4, 1.13, 0.69, cream)
  for (const s of [-1, 1]) a.blade(9.43 * s, 8.8, 3.09, 3.62, 7.24, Print.Vinyl)
  a.label(0, 6.36, 3.95, 6.18, 2.83, Print.Studio)
}

export function hotel(a: Front) {
  // A stepped pair of balcony wings frames a fluted core and sunset disc.
  const salmon = 0xe59275,
    sand = 0xd4b39a
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const x = s * (7.85 + j * 6.88),
        h = 34.9 - 6.72 * j,
        z = 15.14 + j * 2.89
      a.box(x, h / 2, z, 7, h, 19, j % 2 ? sand : salmon, 13)
      for (let k = 0; k < 5 - j; k++) {
        const y = 6.3 + k * 6.7
        a.box(x, y, z, 7.51, 0.43, 22.8, pale)
        a.box(x, y - 0.25, z, 7.49, 0.13, 22.84, j === 2 ? cyan : coral, 2)
        a.panel(x, y + 0.79, z - 11.26, 7.46, 0.96, 0x4b8e91, 20)
      }
      a.box(x, h + 0.22, z, 7.42, 0.52, 20.5, pale)
    }
  }
  a.box(0, 19.2, 13.95, 9.78, 38.4, 20, blue, 1)
  for (let i = -2; i <= 2; i++) {
    const h = 38 - i * i * 0.67
    a.box(i * 1.83, h / 2, 3.51, 0.57, h, 1.15, pale)
    a.panel(i * 1.83, h / 2 + 2.4, 2.91, 0.14, h - 5, cyan, 2)
  }
  a.blade(5.38, 14.49, 3.16, 5, 10, Print.Hotel)
  a.box(0, 39.24, 13.95, 10.4, 1.68, 20.62, salmon)
  for (const z of [6.4, 21.5]) {
    rim(a, 0, 45.22, z, 5.53, 0.24, coral)
    for (let i = -4; i <= 4; i++) {
      const w = 2 * Math.sqrt(26.4 - i * i * 1.32)
      a.box(0, 45.2 + i * 1.15, z, w, 0.42 + i * 0.049, 0.36, i < 0 ? coral : cream, 2)
    }
  }
  lobby(a, 12.48, 2.78, coral, 2.17)
}

export function ferry(a: Front) {
  a.box(0, 5.4, 18, 49.8, 10.8, 22, 0x426577, 22)
  a.box(0, 3.93, 18, 50.21, 0.36, 22.38, cyan, 2)
  for (let i = -1; i <= 1; i++) {
    const x = i * 16.28,
      height = i === 0 ? 32 : i < 0 ? 21.4 : 26.4
    const mast = a.at(x + 6.7, height, 17)
    a.b.beam(a.at(x + 6.7, 9.5, 17), mast, 0.25, rail)
    for (const s of [-1, 1]) {
      const edge = (u: number, v: number) =>
        a.at(
          x - 8 + 15 * u,
          10.75 + (height - 14.5) * u ** 2 + v * (1 - u) * (s > 0 ? 5.8 : 2.8),
          17 + s * v * (14 - 3 * u),
        )
      for (let j = 0; j < 8; j++) {
        const u = j / 8,
          t = (j + 1) / 8
        a.b.quad(edge(u, 0), edge(u, 1), edge(t, 1), edge(t, 0), s > 0 ? 0x87a5ca : 0xd0d9cb)
        a.b.beam(edge(u, 1), edge(t, 1), 0.16, cyan, 2)
        a.b.beam(edge(u, 0), edge(u, 1), 0.11, rail)
        if (j % 2 === 0) a.b.beam(edge(u, 1), mast, 0.074, pale)
      }
      a.b.beam(edge(1, 1), mast, 0.12, pale)
    }
    a.box(x + 6.7, height, 17, 0.54, 0.54, 0.54, coral, 18)
    a.box(x, 5.33, 6.4, 13, 0.52, 2.66, pale)
  }
  lobby(a, 13.85, 5.09, cyan)
  a.label(0, 8.31, 6.72, 8.85, 4.18, Print.Ferry)
}
