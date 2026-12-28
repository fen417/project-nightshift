import type { Batch, Point } from './geometry'
import { TrimBatch, printKey } from './keycaps'
import { ring, black, graphite, satin } from './dashControls'
import { curve, padded, panel, surface, sweep, type Joint } from './trimGeometry'
import { mix } from '../../shared/roads'

const tau = 2 * Math.PI
const leather = 0x27282b,
  consoleBlack = 0x1c1e21,
  trimColour = 0x26272b
const full = (m: Batch) => !(m instanceof TrimBatch && m.roadLod)

// Double-DIN recess, 12 V socket and a blue four-port FM receiver.
function receiver(m: Batch) {
  const x = 0.088,
    y = 0.419,
    z = 0.311
  panel(m, [0.006, 0.44, 0.36], 0.271, 0.113, 0.156, 0.017, consoleBlack)
  panel(m, [-0.026, 0.448, 0.357], 0.182, 0.057, 0.024, 0.01, black)
  padded(m, [-0.026, 0.434, 0.351], [0.075, 0.012, 0.019], graphite, 23, 0.52)
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [1.17, 0.052],
      [1.13, 0.043],
      [1.04, 0.04],
      [0.65, 0.039],
      [0.6, 0.05],
    ],
    0x7d161a,
  )
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [0.97, 0.044],
      [0.961, 0.038],
      [0.84, 0.038],
      [0.81, 0.049],
    ],
    satin,
    13,
  )
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [0.723, 0.06],
      [0.734, 0.024],
      [1.12, 0.018],
      [1.18, 0.009],
      [1.18, 0.002],
      [1.131, -0.002],
      [0.008, -0.002],
    ],
    0x0d1017,
    23,
    36,
  )
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [0.767, 0.037],
      [0.785, 0.029],
      [0.823, 0.024],
    ],
    0x9ba1a0,
    13,
    24,
  )
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [1.179, 0.005],
      [1.177, -0.002],
      [1.09, -0.004],
      [1.034, -0.004],
      [1.02, -0.002],
    ],
    0x1649ff,
    3,
    40,
  )
  ring(
    m,
    x,
    y,
    z,
    0.026,
    [
      [1.095, -0.0041],
      [1.059, -0.0042],
    ],
    0x4bafff,
    3,
    40,
  )
  printKey(m, '88.7', x, y + 0.016, z - 0.0037, 0.026, 0.009, 0x57d6ff, 0x081339)
  for (const i of [-1, 1])
    for (const j of [-1, 1]) {
      const cx = x + i * 0.0104,
        cy = y - 0.003 + j * 0.0062
      m.box([cx, cy, z - 0.0031], 0.0182, 0.0098, 0.0026, 0x424f7a, 13)
      m.box([cx, cy, z - 0.0045], 0.016, 0.0076, 0.0018, 0x080b10)
      m.box(
        [cx, cy + 0.001, z - 0.0056],
        0.0146,
        0.0027,
        0.001,
        i < 0 ? 0xfb4870 : j > 0 ? 0x2afbb0 : 0x208aff,
        3,
      )
      if (full(m))
        for (let p = -1.5; p <= 1.5; p++)
          m.box([cx + p * 0.0024, cy - 0.0015, z - 0.0057], 0.0008, 0.002, 0.0009, 0xc9b6a1, 13)
    }
  // Blue plug in the lower left port. Its strain relief is the first
  // physical point of the cable curve.
  padded(m, [x - 0.0104, y - 0.0093, z - 0.014], [0.0089, 0.0056, 0.011], 0x304894, 23, 0.32, undefined, 12)
  sweep(
    m,
    [
      [x - 0.0104, y - 0.0093, z - 0.023, 0.0044],
      [x - 0.0104, y - 0.01, z - 0.029, 0.0039],
      [x - 0.0104, y - 0.013, z - 0.034, 0.0032],
    ],
    0x1a2759,
    23,
    8,
  )
}

function lead(m: Batch) {
  // Catmull-Rom through the retainer, around the selector, across the cup
  // holders and into the gap by the handbrake. All coordinates are fixed.
  const knots: Point[] = [
    [0.0776, 0.406, 0.277],
    [0.078, 0.397, 0.269],
    [0.087, 0.371, 0.257],
    [0.097, 0.355, 0.227],
    [0.1, 0.347, 0.188],
    [0.107, 0.349, 0.136],
    [0.126, 0.347, 0.074],
    [0.14, 0.345, 0.012],
    [0.143, 0.339, -0.047],
    [0.136, 0.334, -0.082],
    [0.149, 0.357, -0.049],
    [0.146, 0.38, 0.019],
    [0.121, 0.405, 0.067],
    [0.081, 0.421, 0.078],
    [0.055, 0.411, 0.063],
    [0.038, 0.383, 0.035],
    [0.026, 0.371, 0.001],
    [0.025, 0.352, -0.023],
    [0.032, 0.327, -0.043],
    [0.066, 0.321, -0.078],
    [0.105, 0.325, -0.109],
    [0.109, 0.32, -0.152],
    [0.086, 0.319, -0.175],
    [0.044, 0.317, -0.185],
    [-0.007, 0.315, -0.192],
    [-0.051, 0.312, -0.214],
    [-0.059, 0.314, -0.267],
    [-0.075, 0.304, -0.323],
    [-0.103, 0.272, -0.352],
  ]
  const path: Joint[] = []
  for (let i = 0; i < knots.length - 1; i++) {
    const a = knots[Math.max(0, i - 1)],
      b = knots[i],
      c = knots[i + 1],
      d = knots[Math.min(i + 2, knots.length - 1)]
    const n = full(m) ? 5 : 1
    for (let k = 0; k < n; k++) {
      const t = k / n
      const at = (j: number) =>
        b[j] +
        0.5 *
          t *
          (c[j] -
            a[j] +
            t * (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j] + t * (-a[j] + 3 * b[j] - 3 * c[j] + d[j])))
      path.push([at(0), at(1), at(2), 0.00235])
    }
  }
  path.push([...knots.at(-1)!, 0.00235])
  sweep(m, path, 0x3e4145, 23, full(m) ? 8 : 5)
}

function shifter(m: Batch) {
  const x = -0.004,
    z = 0.108
  // The polished surround and the boot share the oval on the tunnel.
  const point = (u: number, r: number, y: number): Point => {
    const a = u * tau
    return [x + r * 0.084 * curve(Math.cos(a), 0.745), y, z + 0.104 * r * curve(Math.sin(a), 0.76)]
  }
  const band = (rows: number[][], c: number, kind: number) => {
    surface(
      m,
      40,
      rows.length - 1,
      (u, v) => {
        const [r, y] = rows[Math.round(v * (rows.length - 1))]
        return point(u, r, y)
      },
      c,
      kind,
      true,
    )
  }
  band(
    [
      [1.16, 0.31],
      [1.149, 0.342],
      [1.086, 0.353],
      [1.01, 0.357],
      [0.795, 0.357],
    ],
    0x333437,
    23,
  )
  band(
    [
      [1.053, 0.352],
      [1.027, 0.36],
      [0.989, 0.364],
      [0.89, 0.364],
      [0.861, 0.359],
      [0.853, 0.349],
    ],
    0xc5cbd1,
    23,
  )
  band(
    [
      [1.022, 0.362],
      [1.003, 0.365],
      [0.972, 0.365],
    ],
    0xdce2e6,
    13,
  )
  band(
    [
      [0.872, 0.353],
      [0.862, 0.357],
      [0.826, 0.355],
      [0.806, 0.347],
    ],
    0x08090d,
    23,
  )
  const boot = (u: number, v: number): Point => {
    const a = tau * u
    const wrinkle = 0.053 * Math.sin(7 * a + v * 2.7) + 0.08 * Math.cos(4 * a - 2 * v)
    const r = mix(0.834, 0.231, v ** 0.61) + wrinkle * Math.sin(v * Math.PI)
    const [px, _, pz] = point(u, r, 0)
    return [
      px - 0.012 * v,
      0.352 + 0.087 * v + 0.009 * Math.sin(3 * a - 6 * v) * Math.sin(v * Math.PI),
      pz - 0.016 * v,
    ]
  }
  surface(m, full(m) ? 48 : 24, full(m) ? 12 : 6, boot, 0x343437, 23, true)
  for (const u of [0.11, 0.58])
    sweep(
      m,
      Array.from({ length: 13 }, (_, i): Joint => [...boot(u, i / 12), 0.00125]),
      0x55585b,
      23,
      6,
    )
  const knob: Point = [x - 0.014, 0.465, z - 0.022]
  padded(m, knob, [0.035, 0.043, 0.042], leather, 23, 0.59, ([a, b, c], _, v) => [a, b, c + 0.01 * v], 24)
  padded(
    m,
    [knob[0], knob[1] + 0.009, knob[2] - 0.001],
    [0.019, 0.037, 0.044],
    0xb2bac0,
    23,
    0.49,
    ([a, b, c], u, v) => [a, b - 0.004 * u * u, c + 0.01 * v],
    24,
  )
  for (const side of [-1, 1]) {
    sweep(
      m,
      [
        [knob[0] + side * 0.013, 0.452, knob[2] - 0.045, 0.0013],
        [knob[0] + side * 0.016, 0.491, knob[2] - 0.04, 0.0015],
        [knob[0] + side * 0.015, 0.507, knob[2] - 0.023, 0.0013],
        [knob[0] + side * 0.015, 0.51, knob[2] + 0.013, 0.0011],
        [knob[0] + side * 0.015, 0.506, knob[2] + 0.037, 0.0012],
      ],
      0xe1e3e6,
      13,
      6,
    )
  }
  padded(m, [knob[0] - 0.031, knob[1] + 0.003, knob[2]], [0.009, 0.024, 0.025], 0x101215, 23, 0.55)
  printKey(m, 'DSG', knob[0], 0.512, knob[2] - 0.006, 0.026, 0.011, 0x282c30, 0xd1d7dc, 1.43)
  for (const [i, mark] of ['P', 'R', 'N', 'D'].entries()) {
    const k = 0.174 - i * 0.024
    padded(m, [x - 0.091, 0.355, k], [0.01, 0.004, 0.012], black, 23, 0.47, undefined, 12)
    printKey(m, mark, x - 0.091, 0.36, k, 0.015, 0.017, 0xff8b71, 0x292b2f, Math.PI * 0.5)
  }
}

function bins(m: Batch) {
  // Two cup rings and the separate driver's parking brake.
  for (const z of [-0.093, -0.203]) {
    const rows = [
      [0.051, 0.303],
      [0.048, 0.315],
      [0.044, 0.316],
      [0.041, 0.312],
      [0.037, 0.296],
      [0.001, 0.296],
    ]
    surface(
      m,
      28,
      rows.length - 1,
      (u, v) => {
        const [r, y] = rows[Math.round(v * 5)]
        return [0.029 + r * Math.cos(tau * u), y, z + r * Math.sin(tau * u)]
      },
      0x101215,
      23,
      true,
    )
  }
  if (full(m)) {
    // A crumpled tissue and a couple of wrappers from the reference.
    padded(
      m,
      [0.029, 0.312, -0.095],
      [0.021, 0.018, 0.024],
      0xe0e0d6,
      28,
      0.57,
      ([x, y, z], u, v, w) => [
        x + 0.008 * Math.sin(8 * v + 4 * w),
        y + 0.005 * Math.sin(10 * u + 7 * w),
        z - 0.005 * Math.sin(5 * v),
      ],
      16,
    )
    m.box([0.04, 0.337, 0.324], 0.066, 0.003, 0.096, 0x1687a4, 23, -0.087)
    for (let i = 0; i < 5; i++)
      m.box([0.026, 0.339, 0.3 + i * 0.008], 0.025, 0.002, 0.003, 0xdfd6a4, 23, -0.087)
    padded(m, [0.065, 0.346, 0.309], [0.019, 0.013, 0.032], 0x643229, 23, 0.36, undefined, 12)
    for (const s of [-1, 1])
      padded(
        m,
        [0.065, 0.347, 0.309 + s * 0.032],
        [0.016, 0.01, 0.012],
        0xc99536,
        13,
        0.5,
        ([x, y, z], u) => [x, y + 0.006 * Math.sin(5 * u), z],
        12,
      )
  }
  padded(m, [-0.093, 0.306, -0.17], [0.027, 0.032, 0.123], black, 23, 0.46)
  sweep(
    m,
    [
      [-0.102, 0.311, -0.259, 0.023, 0.02],
      [-0.106, 0.344, -0.206, 0.021, 0.019],
      [-0.107, 0.364, -0.131, 0.018, 0.015],
      [-0.107, 0.386, -0.043, 0.019, 0.016],
      [-0.107, 0.387, -0.035, 0.017, 0.013],
      [-0.107, 0.388, -0.033, 0.003],
    ],
    leather,
    23,
    14,
  )
  padded(m, [-0.107, 0.39, -0.026], [0.009, 0.009, 0.011], 0x737779, 13, 0.68, undefined, 12)
  padded(m, [0, 0.344, -0.395], [0.108, 0.115, 0.133], graphite, 23, 0.38)
  padded(m, [0, 0.452, -0.396], [0.111, 0.036, 0.142], 0x424247, 28, 0.37)
}

export function kaddyTunnel(m: Batch) {
  // Carpeted toe board and continuous returns along the sills.
  padded(
    m,
    [0, 0.35, 0.699],
    [0.763, 0.175, 0.087],
    0x17191e,
    28,
    0.25,
    ([x, y, z], _, v) => [x, y, z - 0.059 * v],
    16,
  )
  padded(m, [0, 0.489, 0.605], [0.744, 0.083, 0.078], consoleBlack, 23, 0.32, undefined, 16)
  padded(m, [0, 0.232, 0.027], [0.139, 0.077, 0.493], consoleBlack, 23, 0.27, undefined, 24)
  padded(m, [0, 0.281, 0.182], [0.131, 0.054, 0.234], 0x313236, 23, 0.34, undefined, 24)
  for (const side of [-1, 1]) {
    padded(
      m,
      [side * 0.134, 0.359, 0.382],
      [0.013, 0.103, 0.115],
      trimColour,
      23,
      0.37,
      ([x, y, z], _, v) => [x, y, z + 0.094 * v],
    )
    padded(m, [side * 0.731, 0.234, 0.001], [0.064, 0.064, 0.825], 0x1d1e23, 28, 0.31, undefined, 16)
    if (full(m)) {
      // Only the top of the stamped rubber ribs can be seen.
      const rib = (x: number, z: number, w: number, d: number) =>
        m.quad(
          [x - w, 0.224, z - d],
          [x + w, 0.224, z - d],
          [x + w, 0.224, z + d],
          [x - w, 0.224, z + d],
          0x36383c,
          28,
        )
      for (let j = 0; j <= 17; j++) rib(side * 0.39, 0.003 + j * 0.024, 0.202, 0.001)
      for (let i = -8; i <= 8; i++) rib(side * 0.39 + i * 0.024, 0.207, 0.001, 0.205)
    }
  }
  padded(m, [0, 0.325, 0.335], [0.103, 0.005, 0.082], black, 23, 0.34, undefined, 12)
  for (let i = 0; i < 4; i++) {
    m.box([(i - 1.5) * 0.041, 0.34, 0.243], 0.04, 0.012, 0.032, 0x222327, 23)
  }
  printKey(m, 'OFF', -0.0615, 0.347, 0.243, 0.021, 0.012, 0xbfbcbb, graphite, Math.PI / 2)
  receiver(m)
  shifter(m)
  bins(m)
  lead(m)
}
