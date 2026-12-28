import type { Batch, Point } from './geometry'
import { black, graphite, ring } from './dashControls'
import { padded, surface, sweep, curve, type Joint } from './trimGeometry'
import { printKey } from './keycaps'

export const saddle = 0xa15733, champagne = 0xcbb398
const seam = 0xe39c67, charcoal = 0x211e23, shade = 0x71381e
const tau = 2 * Math.PI

// One closed, flowing shoulder under the ribbed insert. Both rows of
// stitching use the leather surface itself, including its changing rake.
export function velisHeadrest(m: Batch, x: number, top: number, z: number) {
  // Height below the crown, half width, centre depth, half thickness.
  const rows = [
    [0.235, 0.149, 0.022, 0.04], [0.209, 0.182, 0.033, 0.065],
    [0.184, 0.187, 0.025, 0.076], [0.159, 0.174, 0.015, 0.08],
    [0.13, 0.145, 0.01, 0.076], [0.101, 0.126, 0.008, 0.073],
    [0.062, 0.119, 0.007, 0.07], [0.037, 0.113, 0.008, 0.065],
    [0.018, 0.102, 0.01, 0.059], [0.006, 0.081, 0.011, 0.045],
    [0, 0.05, 0.012, 0.026], [0, 0.001, 0.012, 0.001],
  ]
  const cover = (a: number, i: number, lift = 0): Point => {
    const [dy, w, d, h] = rows[i]
    const s = curve(Math.sin(a), 0.623)
    return [x + w * s, top - dy, z + d + h * curve(Math.cos(a), 0.623) + 0.011 * s * s + lift]
  }
  surface(m, 32, rows.length - 1, (u, v) => cover(tau * u, Math.round(v * (rows.length - 1))), saddle, 23, true)
  for (const s of [-1, 1]) {
    sweep(m, rows.slice(1, -1).map((_, i) => [...cover(s * Math.PI / 4, i + 1, 0.0006), 0.0012]), seam, 23, 5)
    sweep(m, [[x, top - 0.092, z + 0.081, 0.0026],
      [x + s * 0.012, top - 0.08, z + 0.081, 0.003],
      [x + s * 0.043, top - 0.077, z + 0.081, 0.0007]], 0xe6aa77, 23, 5)
  }
}

// Continue the leather cap around both doors. The short rear quarters
// taper into a carpeted luggage shelf behind the two integrated seats.
export function velisDoor(m: Batch, s: number, floor: number, trim: number) {
  const belt = (z: number) => 0.892 - 0.041 * z + 0.006 * z * z
  const side = (x: number, y: number, z: number): Point =>
    [s * (x - 0.044 * Math.max(0, -z - 0.451) ** 2), y, z]
  const profile = [
    [0.821, 0.002], [0.794, -0.002], [0.754, -0.019], [0.738, -0.043],
    [0.733, -0.099], [0.753, -0.157], [0.75, -0.289], [0.734, -0.418], [0.701, -0.472], [0.693, -0.73],
  ]
  const panel = (start: number, end: number, color: number) =>
    surface(m, 26, end - start, (u, v) => {
      const [x, h] = profile[start + Math.round(v * (end - start))]
      const z = -1.668 + 2.449 * u
      return side(x, Math.max(floor - 0.013, belt(z) + h), z)
    }, color)
  panel(0, 3, saddle)
  panel(3, 9, charcoal)
  const rail = (w: number, h: number, r: number): Joint[] =>
    Array.from({ length: 20 }, (_, i) => {
      const z = -1.55 + i * 2.212 / 19
      return [...side(w, belt(z) - h, z), r]
    })
  sweep(m, rail(0.747, 0.024, 0.0015), seam, 23, 5)
  sweep(m, rail(0.732, 0.11, 0.0075), champagne, 29)
  sweep(m, rail(0.732, 0.128, 0.003), trim, 3, 6)
  // Diagonal pleats terminate at the ledge and the padded arm rest.
  const card = (u: number, v: number, d = 0): Point => {
    const z = -0.507 + 0.82 * u + 0.137 * v
    const roll = (2 * v - 1) ** 6 + (2 * u - 1) ** 8
    return side(0.733 + 0.026 * roll + 0.004 * Math.cos(u * tau * 8) - d,
      belt(z) - 0.351 + 0.207 * v, z)
  }
  surface(m, 48, 9, card, saddle)
  for (let j = 1; j < 6; j++) {
    const line: Joint[] = Array.from({ length: 8 }, (_, i) =>
      [...card(j / 8, 0.062 + 0.876 * i / 7, 0.001), 0.0015])
    sweep(m, line, shade, 23, 5)
  }
  // A hollow satin pull sits above a twin window switch pack.
  const pull = (u: number, k: number, inset: number): Point => {
    const a = tau * u, h = curve(Math.sin(a), 0.44)
    return side(0.708 + inset, 0.637 + 0.046 * h * k,
      0.239 + 0.083 * k * curve(Math.cos(a), 0.44) + 0.038 * h)
  }
  surface(m, 24, 1, (u, v) => pull(u, v, 0.005 + 0.003 * (1 - v)), black, 0, true)
  surface(m, 24, 3, (u, v) => pull(u, 0.756 + 0.329 * v, 0.009 - 0.014 * Math.sin(Math.PI * v)), champagne, 29, true)
  padded(m, side(0.715, 0.498, -0.083), [0.059, 0.045, 0.439], saddle, 23, 0.458)
  padded(m, side(0.695, 0.541, 0.172), [0.035, 0.009, 0.087], graphite, 23, 0.45, undefined, 14)
  for (let i = 0; i < 2; i++) {
    const z = 0.142 + 0.057 * i
    m.box(side(0.692, 0.55, z), 0.047, 0.01, 0.042, black)
    m.box(side(0.692, 0.556, z + 0.014), 0.042, 0.003, 0.007, champagne, 29)
  }
  const grille = (u: number, r: number, h: number): Point =>
    side(0.701 + h, 0.417 + 0.103 * r * curve(Math.sin(tau * u), 0.652),
      0.398 + 0.112 * r * curve(Math.cos(tau * u), 0.715))
  surface(m, 24, 2, (u, v) => grille(u, v, 0.004 * v), 0x19181d, 28, true)
  surface(m, 24, 2, (u, v) => grille(u, 0.971 + 0.074 * v, 0.005 * (2 * v - 1) ** 2), 0x887769, 29, true)
}

export function turbine(m: Batch, x: number, y: number, z: number, r: number) {
  ring(m, x, y, z, r, [[1.24, 0.063], [1.2, 0.012], [1.135, 0.003], [1.07, 0]], charcoal)
  ring(m, x, y, z, r, [[1.113, 0.002], [1.055, -0.003], [0.984, -0.003], [0.921, 0.003]], champagne, 29)
  ring(m, x, y, z, r, [[0.944, 0.002], [0.9, 0.009], [0.79, 0.018], [0.001, 0.018]], black, 0)
  for (let i = 0; i < 12; i++) {
    const a = tau * i / 12
    const blade = (k: number, o: number, h: number): Point =>
      [x + k * r * Math.cos(a + o), y + k * r * Math.sin(a + o), z + h]
    m.quad(blade(0.17, 0, 0.003), blade(0.919, 0.08, 0.004),
      blade(0.919, 0.19, 0.013), blade(0.17, 0.32, 0.013), 0x595357, 29)
  }
  ring(m, x, y, z, r, [[0.232, 0.01], [0.241, -0.004], [0.197, -0.008], [0.178, -0.008], [0.01, -0.007]], champagne, 29, 16)
}

// Upper dash in the local dashboard frame. A stitched roll curls around
// the two central turbines. The cluster has its own separate shadow hood.
export function velisPad(m: Batch, trim: number) {
  const skin = (u: number, v: number): Point => {
    const x = 2 * u - 1
    const rise = Math.exp(-(((Math.abs(x) - 0.097) / 0.084) ** 2))
    const a = v * Math.PI / 2
    return [x * 0.758, 0.811 + 0.076 * Math.sin(a) - 0.018 * x * x + 0.036 * rise * (1 - v),
      0.414 + 0.048 * x * x + 0.109 * (1 - Math.cos(a))]
  }
  surface(m, 54, 9, skin, saddle)
  surface(m, 40, 6, (u, v) => {
    const [x, y, z] = skin(u, 1)
    return [x, y - 0.034 * v ** 3, z + 0.198 * v]
  }, saddle)
  const thread: Joint[] = Array.from({ length: 55 }, (_, i) => {
    const [x,y,z] = skin(i / 54, 0.379)
    return [x, y + 0.001, z - 0.0008, 0.0014]
  })
  sweep(m, thread, seam, 23, 5)
  for (const s of [-1, 1]) {
    const line = (h: number, r: number): Joint[] =>
      Array.from({ length: 17 }, (_, i) => {
        const x = 0.133 + 0.608 * i / 16
        return [s * x, h - 0.022 * x * x, 0.401 + 0.045 * x * x, r]
      })
    sweep(m, line(0.755, 0.008), champagne, 29, 8)
    sweep(m, line(0.733, 0.0026), trim, 3, 6)
    padded(m, [s * 0.719, 0.704, 0.511], [0.065, 0.158, 0.079], charcoal, 23, 0.53)
  }
}

export function velisTunnel(m: Batch, trim: number) {
  padded(m, [0, 0.334, -0.068], [0.141, 0.133, 0.493], charcoal, 23, 0.286)
  padded(m, [0, 0.466, 0.062], [0.118, 0.012, 0.231], black, 23, 0.35)
  padded(m, [0, 0.475, -0.302], [0.123, 0.06, 0.163], saddle, 23, 0.438)
  for (const s of [-1, 1]) {
    const pad: Joint[] = [
      [s * 0.12, 0.381, -0.409, 0.015, 0.026],
      [s * 0.12, 0.416, -0.252, 0.025, 0.055],
      [s * 0.136, 0.418, 0.012, 0.023, 0.062],
      [s * 0.149, 0.449, 0.203, 0.027, 0.066],
      [s * 0.161, 0.526, 0.341, 0.025, 0.049],
      [s * 0.149, 0.547, 0.402, 0.023, 0.034],
    ]
    sweep(m, pad, saddle, 23, 12, [1, 0, 0], 0.636)
    sweep(m, pad.map(([x, y, z,, h]) => [x, y + (h ?? 0), z, 0.0014]), seam, 23, 5)
    sweep(m, [[s * 0.009, 0.534, -0.42, 0.0013], [s * 0.009, 0.536, -0.295, 0.0013],
      [s * 0.009, 0.533, -0.192, 0.0013], [s * 0.009, 0.512, -0.141, 0.0013]], seam, 23, 5)
  }
  // Pleated leather selector gaiter, stepped machined bezel and shift gate.
  const shifter = (u: number, v: number): Point => {
    const r = 1 - 0.802 * v + 0.069 * Math.sin(7 * tau * u + 4 * v) * Math.sin(Math.PI * v)
    return [0.061 * r * curve(Math.cos(tau * u), 0.486), 0.478 + 0.091 * v,
      0.124 - 0.031 * v + 0.081 * r * curve(Math.sin(tau * u), 0.486)]
  }
  surface(m, 32, 8, shifter, charcoal, 23, true)
  surface(m, 32, 3, (u, v) => {
    const [x,y,z] = shifter(u,0)
    return [x * (1 + v * 0.16), y + 0.005 - 0.005 * v ** 3, 0.124 + (z - 0.124) * (1 + v * 0.12)]
  }, champagne, 29, true)
  padded(m, [0, 0.575, 0.094], [0.034, 0.043, 0.032], champagne, 29, 0.609)
  padded(m, [0, 0.577, 0.091], [0.029, 0.042, 0.036], charcoal, 23, 0.657)
  m.box([0, 0.616, 0.091], 0.031, 0.008, 0.017, champagne, 29)
  for (let i = 0; i < 4; i++)
    printKey(m, 'DNRP'[i], 0.089, 0.48, 0.076 + i * 0.032, 0.019, 0.019, 0xe8d8c6, black, Math.PI / 2)
  // Rotary controller with an annular light and a ribbed metal side wall.
  const dial = (r: number, y: number, u: number): Point => [r * Math.cos(tau * u), y, r * Math.sin(tau * u) - 0.065]
  surface(m, 44, 2, (u, v) => dial(0.042 + 0.012 * v, 0.481, u), trim, 3, true)
  surface(m, 60, 2, (u, v) => dial(0.048 + 0.0015 * Math.cos(30 * tau * u), 0.479 + 0.024 * v, u), champagne, 29, true)
  surface(m, 32, 2, (u, v) => dial(0.049 - v * 0.011, 0.503 + v * 0.003, u), champagne, 29, true)
  surface(m, 32, 1, (u, v) => dial(0.039 * v, 0.506, u), charcoal, 23, true)
}
