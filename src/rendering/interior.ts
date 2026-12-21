import { Batch, type Point, RGB } from './geometry'
import { models, type Build } from '../../shared/catalog'
import { mix } from '../../shared/roads'
const black = 0x070a0e,
  graphite = 0x181e26,
  satin = 0x677281
function rim(m: Batch, accent: number) {
  const hoop = (a: number, r: number, z: number): Point => [
    Math.cos(a) * r,
    Math.max(-0.161, Math.sin(a) * r),
    z,
  ]
  const at = (a: number, t: number, r: number): Point => hoop(a, 0.181 + Math.cos(t) * r, Math.sin(t) * r)
  for (let i = 0; i < 72; i++) {
    const a = (i * Math.PI) / 36,
      b = a + Math.PI / 36
    const t = 0.021 + Math.pow(Math.cos(a), 6) * 0.006,
      u = 0.021 + Math.pow(Math.cos(b), 6) * 0.006
    for (let j = 0; j < 12; j++) {
      const x = (j * Math.PI) / 6,
        y = x + Math.PI / 6
      const band = i === 17 || i === 18
      m.quad(at(a, x, t), at(b, x, u), at(b, y, u), at(a, y, t), band ? 0xea3521 : graphite, band ? 3 : 23)
    }
    if (i % 2) m.beam(hoop(a, 0.164, -0.015), hoop(b, 0.164, -0.015), 0.0017, accent)
  }
}
function hub(m: Batch) {
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      b = a + Math.PI / 16
    const v = (a: number, r: number, z: number): Point => [Math.cos(a) * r, Math.sin(a) * r * 0.93 - 0.011, z]
    for (const [r, d, s, e, color, k] of [
      [0.079, 0.033, 0.078, -0.032, black, 0],
      [0.078, -0.032, 0.071, -0.041, satin, 13],
      [0.071, -0.041, 0.064, -0.046, black, 0],
      [0.064, -0.046, 0.001, -0.049, graphite, 23],
    ])
      m.quad(v(a, r, d), v(b, r, d), v(b, s, e), v(a, s, e), color, k)
  }
  for (const s of [-1, 1]) {
    m.quad(
      [s * 0.045, 0.014, -0.024],
      [s * 0.161, 0.036, -0.01],
      [s * 0.16, -0.027, -0.014],
      [s * 0.04, -0.054, -0.028],
      0x252f3a,
      14,
    )
    m.beam([s * 0.054, 0.014, -0.027], [s * 0.173, 0.036, -0.01], 0.006, satin, 13)
    m.beam([s * 0.054, -0.04, -0.027], [s * 0.16, -0.022, -0.016], 0.005, satin, 13)
    m.beam([s * 0.039, -0.072, -0.026], [s * 0.018, -0.148, -0.007], 0.014, 0x374352, 13)
    m.box([s * 0.119, -0.003, -0.024], 0.048, 0.034, 0.012, black)
    for (let i = 0; i < 3; i++)
      m.box([s * 0.119, 0.007 - i * 0.009, -0.032], 0.019, 0.002, 0.003, 0x98c4e0, 3)
    m.beam([s * 0.022, 0.006, -0.052], [0, -0.019, -0.052], 0.0043, 0xa2b5c8, 13)
  }
}
export function cabin(b: Build) {
  const wheelIn = new Batch(),
    inside = new Batch(),
    accent = RGB(b.accent)
  const shape = models[b.id].shape
  const trim =
    shape === 'fastback' ? 0xf35a25 : shape === 'suv' ? 0xd7ae5a : shape === 'sport' ? 0xf04e49 : 0x33a59f
  const top = shape === 'suv' ? 1.515 : shape === 'sport' ? 1.061 : shape === 'hatch' ? 1.323 : 1.139
  const raised = shape === 'suv' ? 0.166 : shape === 'sport' ? -0.05 : 0
  for (const s of [-1, 1]) {
    // Seat backs stay behind the driver's eye even on the shortest chassis.
    const seat = (x: number, y: number, z: number): Point => [s * 0.4 + x, y, z]
    inside.box(seat(0, 0.733, -0.573), 0.494, 0.662, 0.146, 0x1c2430, 23)
    for (const l of [-1, 1]) {
      inside.beam(seat(l * 0.235, 0.509, -0.438), seat(l * 0.189, 0.974, -0.513), 0.069, graphite, 23)
      inside.beam(seat(l * 0.189, 0.52, -0.397), seat(l * 0.157, 0.984, -0.464), 0.006, accent, 1)
      inside.box(seat(l * 0.069, top - 0.174, -0.575), 0.021, 0.248, 0.023, satin, 13)
    }
    inside.box(seat(0, top - 0.081, -0.59), 0.285, 0.19, 0.122, graphite, 23)
    inside.box([s * 0.757, 0.593, 0], 0.072, 0.457, 1.627, 0x171d25, 23)
    inside.box([s * 0.721, 0.749, 0.181], 0.023, 0.038, 1.026, accent, 1)
    inside.beam([s * 0.715, 0.776, 0.222], [s * 0.716, 0.773, 0.612], 0.0025, trim, 3)
    inside.box([s * 0.712, 0.707, 0.213], 0.026, 0.027, 0.174, satin, 13)
  }
  const dash = new Batch()
  // Curved brow over the two displays and a stitched pad across the passenger side.
  const skin = (u: number, t: number): Point => {
    const f = Math.exp(-(((u + 0.406) / 0.283) ** 4))
    return [
      u,
      0.816 + f * 0.112 + 0.058 * Math.sin(t * Math.PI) - 0.059 * t * t,
      0.384 + t * 0.496 + 0.093 * (u * u),
    ]
  }
  for (let i = 0; i < 42; i++) {
    const x = mix(-0.781, 0.781, i / 42),
      y = mix(-0.781, 0.781, (i + 1) / 42)
    for (let j = 0; j < 9; j++) {
      const t = j / 9,
        u = (j + 1) / 9
      dash.quad(skin(x, t), skin(y, t), skin(y, u), skin(x, u), 0x242933, 23)
    }
    dash.beam(skin(x, 0.145), skin(y, 0.145), 0.0026, i % 2 ? satin : graphite)
  }
  dash.box([0, 0.642, 0.627], 1.532, 0.324, 0.436, graphite, 23)
  dash.box([-0.406, 0.839, 0.418], 0.496, 0.189, 0.106, black)
  dash.box([0.041, 0.786, 0.403], 0.3, 0.198, 0.053, black)
  dash.box([0.041, 0.892, 0.391], 0.314, 0.008, 0.061, satin, 13)
  dash.box([0.04, 0.683, 0.398], 0.304, 0.006, 0.05, trim, 3)
  for (const s of [-1, 1]) {
    dash.box([-0.406 + s * 0.182, 0.858, 0.301], 0.042, 0.139, 0.013, satin, 13)
    dash.box([-0.406 + s * 0.182, 0.897, 0.293], 0.023, 0.003, 0.003, 0xe3f3eb)
    if (s === 1) dash.box([-0.406 + s * 0.182, 0.898, 0.293], 0.003, 0.023, 0.003, 0xe3f3eb)
  }
  for (const x of [-0.721, 0.263, 0.667]) {
    const w = x === -0.721 ? 0.078 : 0.104
    dash.box([x, 0.765, 0.411], w, 0.139, 0.063, black)
    for (let i = 0; i < 7; i++) dash.box([x, 0.711 + i * 0.018, 0.371], w * 0.94, 0.004, 0.038, satin, 13)
  }
  dash.box([0.465, 0.781, 0.408], 0.268, 0.076, 0.039, 0x171e26, 14)
  dash.box([0.465, 0.779, 0.387], 0.26, 0.008, 0.008, trim, 3)
  for (let i = 0; i < 6; i++) dash.box([-0.064 + i * 0.042, 0.651, 0.377], 0.031, 0.016, 0.019, 0x708596)
  for (let i = 0; i < dash.pos.length; i += 3) dash.pos[i + 1] += raised
  const n = inside.pos.length / 3
  inside.pos.push(...dash.pos)
  inside.norm.push(...dash.norm)
  inside.col.push(...dash.col)
  inside.uv.push(...dash.uv)
  for (const ix of dash.idx) inside.idx.push(n + ix)
  inside.box([0, 0.41, 0.12], 0.244, 0.393, 0.826, black)
  rim(wheelIn, trim)
  hub(wheelIn)
  return { inside, wheelIn, raised }
}
