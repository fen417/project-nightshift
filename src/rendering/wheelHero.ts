import { surface } from './trimGeometry'
import { models, type Build } from '../../shared/catalog'
import { Batch, type Point } from './geometry'
import { aftermarketFace, aftermarketRim, brakeRadius, rimSpokes } from './rimDesign'

const circle = Math.PI * 2
const V = (x: number, r: number, theta: number): Point => [x, r * Math.sin(theta), r * Math.cos(theta)]
const alloy = 0xb8bec1,
  dark = 0x353b43,
  cold = 0x737f89
type FaceStyle = [number, number, number, number, number]
/** Number of branches, swept angle, half-width at root/lip, machining family.
 * Shape-specific faces still honour every player's selected aftermarket rim. */
const stock: Record<string, FaceStyle> = {
  yarix: [10, 0.04, 0.024, 0.023, 0],
  hatch: [5, -0.09, 0.023, 0.015, 2],
  fastback: [5, 0.2, 0.03, 0.039, 1],
  suv: [6, 0.015, 0.031, 0.041, 4],
}
function section(m: Batch, path: number[][], n: number, color: number, mode: number) {
  for (let i = 1; i < path.length; i++)
    for (let j = 0; j < n; j++) {
      const a = (j * circle) / n,
        b = ((j + 1) * circle) / n,
        [x0, r0] = path[i - 1],
        [x, r] = path[i]
      m.quad(V(x0, r0, a), V(x, r, a), V(x, r, b), V(x0, r0, b), color, mode)
    }
}
type Knot = [number, number, number, number]
function forged(m: Batch, angle: number, path: Knot[], paint: number, bright: number) {
  // Five cross-section points create a sculpted crown, satin flanks and
  // a narrow diamond-cut chamfer. Back/side faces keep openings dark.
  const knot = (row: Knot, side: number, dx: number) =>
    V(row[1] + dx, row[0], angle + row[2] + (side * row[3]) / row[0])
  for (let i = 1; i < path.length; i++) {
    const p = path[i - 1],
      q = path[i]
    const x = (a: Knot, s: number, d: number) => knot(a, s, d)
    for (const side of [-1, 1]) {
      m.quad(x(p, 0, 0.0033), x(q, 0, 0.0033), x(q, side * 0.77, 0.002), x(p, side * 0.77, 0.002), paint, 16)
      m.quad(
        x(p, side * 0.77, 0.002),
        x(q, side * 0.77, 0.002),
        x(q, side, -0.001),
        x(p, side, -0.001),
        bright,
        16,
      )
      m.quad(
        x(p, side, -0.001),
        x(q, side, -0.001),
        x(q, side * 0.93, -0.019),
        x(p, side * 0.93, -0.019),
        dark,
        0,
      )
    }
  }
}
function pressed(m: Batch, lip: number, edge: number, paint: number) {
  // Rolled silver wheel cover. Follow the casing at all three rim sizes.
  // The slots have their own rounded returns and a dark steel wheel behind.
  const count = 8
  const rows = [
    [0.054, 0.017, 0],
    [0.062, 0.019, 0],
    [0.078, 0.022, 0],
    [0.096, 0.024, 0.035],
    [edge * 0.574, 0.025, 0.09],
    [edge * 0.71, 0.023, 0.169],
    [edge * 0.787, 0.018, 0.184],
    [edge * 0.82, 0.014, 0.149],
    [edge * 0.84, 0.012, 0.096],
    [edge * 0.849, 0.011, 0],
    [edge - 0.019, 0.009, 0],
    [edge - 0.009, 0.011, 0],
    [edge - 0.006, 0.008, 0],
    [edge - 0.004, 0.003, 0],
  ]
  const N = rows.length - 1
  for (let j = 0; j < count; j++) {
    const point = (u: number, v: number, h = 0, d = 0) => {
      const [r, x, g] = rows[Math.round(N * v)]
      const t = 2 * u - 1,
        a = (j * circle) / count + t * (Math.PI / count - g + d)
      return V(lip + x + h + 0.005 * (1 - t * t) * Math.sin(Math.PI * v) ** 2, r, a)
    }
    surface(m, 8, N, (u, v) => point(u, v), paint, 16)
    for (const end of [0, 1]) {
      surface(
        m,
        3,
        7,
        (u, v) => point(end, (2 + 7 * v) / N, -0.014 * u, 0.027 * Math.sin(Math.PI * u * 0.66)),
        cold,
        13,
      )
    }
  }
  section(
    m,
    [
      [lip - 0.013, edge - 0.017],
      [lip - 0.013, 0.057],
    ],
    48,
    0x171d23,
    0,
  )
  section(
    m,
    [
      [lip + 0.017, 0.055],
      [lip + 0.011, 0.049],
      [lip + 0.012, 0.038],
      [lip + 0.016, 0.032],
      [lip + 0.019, 0.028],
      [lip + 0.021, 0.002],
    ],
    48,
    paint,
    16,
  )
  for (const k of [-1, 1]) {
    m.beam([lip + 0.021, k * 0.013, 0.012], [lip + 0.021, 0, -0.014], 0.0025, cold, 13)
  }
}
// Six-spoke casting on the early Plus. The rounded ends of the openings
// turn back into the barrel; all three tyre profiles use this same section.
export function plusCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean) {
  const n = rimSpokes('volf', 0)
  const rows = [
    [0.056, hub + 0.006, 0],
    [0.069, hub + 0.009, 0],
    [0.081, lip + 0.001, 0.056],
    [0.099, lip + 0.006, 0.139],
    [edge * 0.56, lip + 0.009, 0.21],
    [edge * 0.72, lip + 0.01, 0.281],
    [edge * 0.846, lip + 0.008, 0.32],
    [edge - 0.019, lip + 0.007, 0.317],
    [edge - 0.014, lip + 0.006, 0.298],
    [edge - 0.011, lip + 0.005, 0.275],
    [edge - 0.009, lip + 0.004, 0.219],
    [edge - 0.008, lip + 0.004, 0],
    [edge - 0.004, lip + 0.005, 0],
  ]
  const last = rows.length - 1
  for (let j = 0; j < n; j++) {
    const point = (u: number, i: number, depth = 0): Point => {
      const [r, ax, g] = rows[i]
      const t = 2 * u - 1
      const crown = i > 1 && i < 10 ? 0.0024 * (1 - t * t) : 0
      return V(ax + crown - depth, r, (j * circle) / n + t * (Math.PI / n - g))
    }
    surface(m, close ? 8 : 4, last, (u, v) => point(u, Math.round(v * last)), paint, 16)
    for (const end of [0, 1]) {
      surface(
        m,
        close ? 3 : 1,
        10,
        (u, v) => {
          const i = 1 + Math.round(v * 10)
          return point(end, i, 0.018 * u)
        },
        cold,
        16,
      )
    }
  }
  for (const s of [-1, 1]) {
    m.beam([hub + 0.016, s * 0.012, 0.01], [hub + 0.016, 0, -0.013], 0.003, 0xd4d7d9, 16)
    m.beam([hub + 0.016, s * 0.004, 0.013], [hub + 0.016, 0, 0], 0.002, 0xb8bec3, 16)
  }
}

// Flat, tapered pillars with a raised centre and a polished shoulder.
export function kaddyCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean) {
  const count = rimSpokes('kaddy', 0)
  const path: Knot[] = [
    [0.046, hub + 0.004, 0, 0.028],
    [0.069, hub + 0.01, 0, 0.039],
    [0.087, lip + 0.004, 0, 0.034],
    [edge * 0.66, lip + 0.009, 0, 0.036],
    [edge - 0.022, lip + 0.005, 0, 0.043],
    [edge - 0.01, lip + 0.003, 0, 0.049],
    [edge, lip, 0, 0.056],
  ]
  const rows = close ? path : [path[0], path[1], path[3], path[5], path[6]]
  for (let i = 0; i < count; i++) {
    const a = Math.PI / 2 + (circle * i) / count
    forged(m, a, rows, paint, 0xe5eaeb)
    if (close) {
      for (const s of [-1, 1]) {
        const bevel = (k: Knot, t: number) => V(k[1] + 0.0034, k[0], a + s * t * k[3] / k[0])
        for (let j = 2; j < rows.length; j++) {
          const p = rows[j - 1], q = rows[j]
          m.quad(bevel(p, 0.59), bevel(q, 0.59), bevel(q, 0.69), bevel(p, 0.69), 0x949ea6, 16)
        }
      }
    }
  }
  section(m, [[hub + 0.009, 0.03], [hub + 0.014, 0.029], [hub + 0.014, 0.026]], 28, alloy, 16)
  section(m, [[hub + 0.014, 0.026], [hub + 0.015, 0.001]], 28, dark, 13)
  for (const s of [-1, 1]) {
    m.beam([hub + 0.017, s * 0.013, 0.011], [hub + 0.017, 0, -0.014], 0.003, 0xe7edef, 16)
    m.beam([hub + 0.017, s * 0.005, 0.014], [hub + 0.017, 0, 0], 0.002, alloy, 16)
  }
}

// The five wide arms of the 16-inch Verto wheel merge into a rolled rim.
// Each row gives radius, face height, half the aperture and depth of the
// central flute. The ends of adjacent segments meet at both full rings.
export function vertoCasting(
  m: Batch,
  lip: number,
  edge: number,
  hub: number,
  paint: number,
  close: boolean,
) {
  const n = rimSpokes('verto', 0)
  const rows = [
    [0.054, hub + 0.006, 0, 0],
    [0.068, hub + 0.011, 0, 0],
    [0.074, hub + 0.013, 0.103, 0.001],
    [0.086, lip - 0.003, 0.211, 0.003],
    [0.104, lip + 0.003, 0.292, 0.006],
    [edge * 0.584, lip + 0.008, 0.358, 0.0075],
    [edge * 0.731, lip + 0.01, 0.409, 0.006],
    [edge * 0.85, lip + 0.009, 0.424, 0.004],
    [edge - 0.021, lip + 0.007, 0.415, 0.002],
    [edge - 0.015, lip + 0.005, 0.389, 0.0005],
    [edge - 0.012, lip + 0.004, 0.352, 0],
    [edge - 0.01, lip + 0.003, 0.285, 0],
    [edge - 0.009, lip + 0.003, 0, 0],
    [edge - 0.002, lip + 0.005, 0, 0],
  ]
  const last = rows.length - 1
  for (let j = 0; j < n; j++) {
    const point = (t: number, i: number, depth = 0): Point => {
      const [r, h, opening, flute] = rows[i]
      const angle = (j * circle) / n + t * (Math.PI / n - opening)
      const crown = flute * (0.25 * (1 - t * t) - Math.max(0, 1 - 3.2 * t * t) ** 2)
      const shoulder = opening > 0 ? 0.0038 * Math.abs(t) ** 10 : 0
      return V(h + crown - shoulder - depth, r, angle)
    }
    surface(m, close ? 12 : 6, last, (u, v) => point(u * 2 - 1, Math.round(v * last)), paint, 16)
    // Return the cut edges inside the barrel. Stay forward of the fixed
    // caliper even with the narrowest tyre and the largest brake upgrade.
    for (const sign of [-1, 1]) {
      surface(
        m,
        close ? 3 : 1,
        last - 2,
        (u, v) => {
          const i = 1 + Math.round(v * (last - 2))
          return point(sign, i, 0.014 * u)
        },
        cold,
        16,
      )
    }
  }
  if (close) {
    surface(
      m,
      36,
      3,
      (u, v) => {
        const i = Math.round(v * 3)
        return V(hub + [0.01, 0.015, 0.016, 0.014][i], [0.031, 0.028, 0.026, 0.0245][i], circle * u)
      },
      alloy,
      16,
      true,
    )
  }
  const x = hub + 0.016
  const cap: Point[] = [
    [x, -0.012, -0.015],
    [x, 0.012, -0.01],
    [x, -0.012, 0.01],
    [x, 0.012, 0.015],
  ]
  for (let j = 1; j < cap.length; j++) m.beam(cap[j - 1], cap[j], 0.003, 0xd9dfe4, 16)
}

// The Sora's Vector, Gold and Graphite faces share a spun lip and a fixed
// bolt circle at every tyre profile. Both detail levels use the same dies.
export function soraCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean, id: number) {
  const count = rimSpokes('coupe', id)
  const seat = edge - 0.017
  section(m, [[lip + 0.004, edge], [lip + 0.003, edge - 0.006], [lip - 0.007, edge - 0.01]],
    close ? 72 : 48, id === 2 ? 0x697787 : 0xbfc2c7, 16)
  section(m, [[lip - 0.007, edge - 0.01], [lip - 0.014, seat], [lip - 0.018, seat - 0.006]],
    close ? 72 : 48, paint, 16)
  for (let j = 0; j < count; j++) {
    const angle = (circle * j) / count + Math.PI * 0.5
    if (id === 1) {
      // Thin swept gold spokes, with a polished outer edge.
      forged(m, angle, [
        [0.046, hub + 0.006, 0, 0.014],
        [0.092, hub + 0.013, 0.019, 0.012],
        [seat * 0.746, lip - 0.018, 0.077, 0.009],
        [seat + 0.004, lip - 0.014, 0.183, 0.014],
      ], paint, 0xffdf98)
      continue
    }
    if (id === 2) {
      // Broad graphite forgings split only over the outer third.
      const fork = seat * 0.624
      forged(m, angle, [
        [0.049, hub + 0.005, 0, 0.022],
        [0.091, hub + 0.016, -0.01, 0.027],
        [fork + 0.005, lip - 0.004, -0.038, 0.033],
      ], paint, 0x929ba6)
      for (const s of [-1, 1])
        forged(m, angle, [
          [fork, lip - 0.005, -0.038 + s * 0.108, 0.015],
          [seat + 0.003, lip - 0.011, -0.096 + s * 0.159, 0.019],
        ], paint, 0x929ba6)
      continue
    }
    for (const s of [-1, 1]) {
      const path: Knot[] = [
        [0.051, hub + 0.005, s * 0.183, 0.011],
        [0.084, hub + 0.014, s * 0.152, 0.009],
        [seat * 0.73, lip - 0.016, s * 0.105, 0.0085],
        [seat + 0.003, lip - 0.009, s * 0.089, 0.009],
      ]
      if (!close) path.splice(1, 1)
      forged(m, angle, path, paint, close ? 0x656b74 : 0x3e4650)
    }
  }
}

// A rolled flange behind the spoke tips. Keep the same taper and dish
// on the road, where only the two intermediate chamfers are omitted.
export function velisCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean, id: number) {
  const n = rimSpokes('gt', id), seat = edge - 0.014
  const machined = id === 1 ? 0xffdda2 : id === 2 ? 0x8d98a1 : 0xc8cfd9
  section(m, [[lip + 0.006, edge], [lip + 0.005, edge - 0.005], [lip - 0.006, seat]], close ? 72 : 44, machined, 16)
  section(m, [[lip - 0.006, seat], [lip - 0.021, seat - 0.006]], close ? 72 : 44, paint, 16)
  for (let j = 0; j < n; j++) {
    const a = Math.PI / 2 + circle * j / n
    if (id === 2) {
      for (const s of [-1, 1])
        forged(m, a, [
          [0.049, hub + 0.005, s * 0.29, 0.016],
          [seat * 0.632, lip - 0.015, s * 0.134 - 0.042, 0.017],
          [seat + 0.005, lip - 0.008, s * 0.202 - 0.057, 0.012],
        ], paint, machined)
      continue
    }
    const rake = id === 1 ? 0.128 : j % 2 ? 0.147 : -0.147
    const path: Knot[] = [
      [0.049, hub + 0.004, 0, 0.015],
      [0.071, hub + 0.011, -rake * 0.21, 0.013],
      [seat * 0.56, lip - 0.014, rake * 0.14, 0.009],
      [seat * 0.88, lip - 0.007, rake * 0.78, 0.0095],
      [seat + 0.005, lip - 0.008, rake, 0.014],
    ]
    forged(m, a, close ? path : [path[0], path[2], path[4]], paint, machined)
  }
}

// Z10. The two cut faces meet at the bolt circle and open out towards
// the bead. All tyre profiles retain the same root, dish and hub spacing.
export function ionCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean, id: number) {
  const seat = edge - 0.012, n = rimSpokes('sport', id)
  const cut = id === 1 ? 0xffdc8c : id === 2 ? 0x7c8996 : 0xe0e2e5
  section(m, [[lip + 0.008, edge], [lip + 0.007, edge - 0.006], [lip - 0.001, edge - 0.009]], close ? 72 : 48, cut, 16)
  section(m, [[lip - 0.001, edge - 0.009], [lip - 0.004, seat], [lip - 0.013, seat - 0.005]], close ? 72 : 48, paint, 16)
  for (let j = 0; j < n; j++) {
    const a = Math.PI / 2 + circle * j / n
    if (id === 1) {
      forged(m, a, [
        [0.05, hub + 0.006, 0, 0.012],
        [seat * 0.502, lip - 0.016, 0.046, 0.009],
        [seat * 0.832, lip - 0.004, 0.154, 0.008],
        [seat + 0.005, lip - 0.003, 0.205, 0.012],
      ], paint, cut)
      continue
    }
    for (const s of [-1, 1]) {
      const path: Knot[] = id === 2 ? [
        [0.048, hub + 0.004, s * 0.318, 0.016],
        [0.081, hub + 0.017, s * 0.207, 0.015],
        [seat * 0.663, lip - 0.012, s * 0.111 - 0.032, 0.013],
        [seat + 0.006, lip - 0.004, s * 0.226 - 0.082, 0.016],
      ] : [
        [0.048, hub + 0.005, s * 0.241, 0.012],
        [0.078, hub + 0.016, s * 0.158, 0.012],
        [seat * 0.569, lip - 0.006, s * 0.105, 0.011],
        [seat * 0.843, lip + 0.003, s * 0.121, 0.01],
        [seat + 0.005, lip + 0.001, s * 0.162, 0.013],
      ]
      if (!close) path.splice(1, 1)
      forged(m, a, path, cut, paint)
    }
  }
}

// The LX's five Y spokes have a solid root, two bright cut edges and a
// recessed graphite channel. Keep the fork and flange on the road mesh.
export function oriaCasting(m: Batch, lip: number, edge: number, hub: number, paint: number, close: boolean, id: number) {
  const seat = edge - 0.012, n = rimSpokes('sedan', id)
  const cut = id === 1 ? 0xffdf9c : id === 2 ? 0x77808e : 0xd8dcdf
  section(m, [[lip + 0.006, edge], [lip + 0.006, edge - 0.005], [lip, seat]], close ? 72 : 44, cut, 16)
  section(m, [[lip, seat], [lip - 0.012, seat - 0.004], [lip - 0.026, seat - 0.002]], close ? 72 : 44, paint, 16)
  for (let j = 0; j < n; j++) {
    const a = Math.PI / 2 + circle * j / n
    if (id === 1) {
      forged(m, a, [
        [0.049, hub + 0.006, 0, 0.013],
        [seat * 0.597, lip - 0.015, 0.029, 0.009],
        [seat + 0.005, lip - 0.004, 0.125, 0.014],
      ], paint, cut)
      continue
    }
    const fork = seat * (id === 2 ? 0.64 : 0.448)
    const root = id === 2 ? 0.032 : 0.021
    forged(m, a, [
      [0.05, hub + 0.005, 0, 0.022],
      [0.072, hub + 0.012, 0, 0.019],
      [fork + 0.004, lip - 0.014, 0, root],
    ], paint, cut)
    for (const s of [-1, 1]) {
      const path: Knot[] = [
        [fork, lip - 0.014, s * root * 0.5 / fork, root * 0.51],
        [fork + 0.022, lip - 0.008, s * 0.151, 0.011],
        [seat * 0.846, lip + 0.001, s * 0.261, 0.009],
        [seat + 0.005, lip - 0.003, s * 0.298, 0.012],
      ]
      if (!close) path.splice(1, 1)
      forged(m, a, path, paint, cut)
    }
  }
}

export function heroWheelFace(m: Batch, b: Build, lip: number, edge: number, hub: number, paint: number) {
  if (aftermarketRim(b.rims)) {
    aftermarketFace(m, b, lip, edge, 'high')
    return
  }
  const shape = models[b.id].shape
  if (shape === 'coupe' || shape === 'gt' || shape === 'sport' || shape === 'sedan') {
    const cast = shape === 'gt' ? velisCasting : shape === 'sport' ? ionCasting : shape === 'sedan' ? oriaCasting : soraCasting
    cast(m, lip, edge, hub, paint, true, b.rims)
    boltSeats(m, 5, hub)
    return
  }
  if ((shape === 'volf' || shape === 'verto' || shape === 'kaddy') && b.rims === 0) {
    const cast = shape === 'verto' ? vertoCasting : shape === 'kaddy' ? kaddyCasting : plusCasting
    cast(m, lip, edge, hub, paint, true)
    boltSeats(m, 5, hub)
    return
  }
  const [count, sweep, h0, h1, form]: FaceStyle =
    b.rims === 1
      ? [8, 0.102, 0.014, 0.013, 2]
      : b.rims === 2
        ? [shape === 'suv' ? 6 : 5, -0.071, 0.028, 0.032, 4]
        : stock[shape]
  const bright = b.rims === 1 ? 0xeac895 : b.rims === 2 ? 0x829097 : shape === 'suv' ? 0x84909a : alloy
  if (form === 0) pressed(m, lip, edge, paint)
  else {
    // Dished rim: a raised outer flange, an inset graphite channel and the
    // machined return toward the spokes; all inside the stock tyre bead.
    section(
      m,
      [
        [lip + 0.0, edge - 0.006],
        [lip - 0.009, edge - 0.014],
        [lip - 0.019, edge - 0.02],
      ],
      64,
      bright,
      16,
    )
    section(
      m,
      [
        [lip - 0.019, edge - 0.02],
        [lip - 0.021, edge - 0.033],
        [lip - 0.016, edge - 0.035],
      ],
      64,
      dark,
      0,
    )
    for (let j = 0; j < count; j++) {
      const a = (j * circle) / count
      if (form === 2) {
        const split = 0.122
        forged(
          m,
          a,
          [
            [0.048, hub - 0.001, 0, h0],
            [0.09, hub - 0.003, sweep * 0.13, h0 * 1.2],
            [split, lip - 0.036, sweep * 0.36, h0 * 0.81],
          ],
          paint,
          bright,
        )
        for (const side of [-1, 1])
          forged(
            m,
            a,
            [
              [0.11, lip - 0.039, sweep * 0.31 + side * 0.054, h0 * 0.64],
              [0.163, lip - 0.031, sweep * 0.67 + side * 0.128, h1 * 0.64],
              [edge - 0.018, lip - 0.012, sweep + side * 0.18, h1],
            ],
            paint,
            bright,
          )
      } else {
        const toe = form === 4 ? 0.89 : form === 1 ? 1.14 : 0.95
        forged(
          m,
          a,
          [
            [0.045, hub + 0.001, 0, h0],
            [0.092, hub - 0.005, sweep * 0.08, h0 * 1.15],
            [0.139, lip - 0.042, sweep * 0.31, h0 * toe],
            [edge * 0.76, lip - 0.027, sweep * 0.63, h1 * 0.79],
            [edge - 0.016, lip - 0.012, sweep, h1],
          ],
          paint,
          bright,
        )
        if (form === 4 || form === 1) {
          // A recessed web offset behind each broad blade; not painted lines
          // on the same surface. OEM box section / aftermarket turbine.
          for (const side of [-1, 1])
            forged(
              m,
              a,
              [
                [0.106, hub - 0.009, side * 0.17, 0.0055],
                [edge * 0.73, lip - 0.042, sweep * 0.43 + side * 0.15, 0.008],
                [edge - 0.026, lip - 0.024, sweep + side * 0.16, 0.01],
              ],
              cold,
              paint,
            )
        }
      }
    }
  }
  // Near sidewall mold lines and lettering are part of the tire casing in
  // wheels.ts, not flat bars floating at a fixed axial offset from the rim.
  boltSeats(m, shape === 'yarix' || shape === 'hatch' ? 4 : 5, hub)
}
function boltSeats(m: Batch, nBolt: number, hub: number) {
  for (let j = 0; j < nBolt; j++) {
    const t = (j * circle) / nBolt,
      yc = Math.sin(t) * 0.045,
      zc = Math.cos(t) * 0.045
    const P = (j: number, r: number, x: number): Point => [
      x,
      yc + r * Math.sin((circle * j) / 10),
      zc + r * Math.cos((circle * j) / 10),
    ]
    for (let k = 0; k < 10; k++)
      m.quad(
        P(k, 0.0148, hub + 0.014),
        P(k + 1, 0.0148, hub + 0.014),
        P(k + 1, 0.0095, hub + 0.012),
        P(k, 0.0095, hub + 0.012),
        dark,
        0,
      )
  }
}
export function fixedHeroBrake(b: Build) {
  const m = new Batch(),
    radius = brakeRadius(b)
  const city = ['yarix', 'volf', 'verto', 'kaddy'].includes(models[b.id].shape)
  const color = b.mods.brakes === 3 ? 0xe58e32 : b.mods.brakes ? 0xba3029 : city ? 0x718089 : ['gt', 'sport', 'sedan'].includes(models[b.id].shape) ? 0xb6171e : 0xad423a
  // Single casting with an opposed-piston bridge, discernible pad slot and
  // a separate retaining spring. It is parented to the steering knuckle.
  const rings = [
    [-0.44, 0.008, 0.076, 0.087],
    [-0.32, 0.023, 0.065, 0.096],
    [-0.2, 0.026, 0.06, 0.102],
    [0.04, 0.028, 0.06, 0.102],
    [0.27, 0.024, 0.062, 0.098],
    [0.42, 0.01, 0.071, 0.089],
  ]
  const p = (i: number, q: number): Point => {
    const [a, w, x0, x1] = rings[i]
    const top = q === 0 || q === 1
    return V(q === 0 || q === 3 ? x0 : x1, radius + (top ? w : -0.048 + w * 0.18), Math.PI + a)
  }
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < 4; j++)
      m.quad(p(i - 1, j), p(i, j), p(i, (j + 1) % 4), p(i - 1, (j + 1) % 4), j === 2 ? 0x494a48 : color, 17)
  for (const i of [0, rings.length - 1]) m.quad(p(i, 0), p(i, 1), p(i, 2), p(i, 3), color, 17)
  for (const a of [-0.18, 0.16]) {
    const c = V(0.103, radius - 0.009, Math.PI + a)
    const pin = (k: number, r: number, x: number): Point => [
      x,
      c[1] + r * Math.sin((k * circle) / 10),
      c[2] + r * Math.cos((k * circle) / 10),
    ]
    for (let j = 0; j < 10; j++) {
      m.quad(
        pin(j, 0.018, 0.098),
        pin(j + 1, 0.018, 0.098),
        pin(j + 1, 0.014, 0.105),
        pin(j, 0.014, 0.105),
        color,
        17,
      )
      m.quad(
        pin(j, 0.014, 0.105),
        pin(j + 1, 0.014, 0.105),
        pin(j + 1, 0.0001, 0.107),
        pin(j, 0.0001, 0.107),
        color,
        17,
      )
    }
  }
  const R = (y: number, z: number): Point => [0.109, y, -radius + z]
  m.beam(R(-0.034, 0.012), R(-0.026, 0.026), 0.0018, 0xaca89e)
  m.beam(R(-0.026, 0.026), R(0.028, 0.026), 0.0018, 0xaca89e)
  m.beam(R(0.028, 0.026), R(0.033, 0.012), 0.0018, 0xaca89e)
  if (models[b.id].shape === 'coupe') {
    // The caliper stays on its knuckle while the centre cap spins.
    for (const y of [-0.011, 0, 0.011])
      m.quad(R(y - 0.006, -0.013), R(y - 0.001, -0.013), R(y + 0.006, 0.009), R(y + 0.001, 0.009), 0xe7e8e5, 17)
  }
  if (aftermarketRim(b.rims)) for (let i = 0; i < m.pos.length; i += 3) m.pos[i] -= 0.009
  return m
}
