import { mix } from '../../shared/roads'
import { baseHeight, displays } from './cabinLayout'
import { black, graphite, satin, ring, rotary, button, roundVent } from './dashControls'
import { type Batch, type Point } from './geometry'
import { TrimBatch, printKey } from './keycaps'
import { padded, panel, surface, sweep, outline, type Joint } from './trimGeometry'
import profiles from '../../shared/bodyProfiles.json'

const skin = 0x525356,
  trim = 0x2d2e31,
  ivory = 0xdddcd6,
  led = 0xffa122
const tau = 2 * Math.PI
const closeUp = (m: Batch) => !(m instanceof TrimBatch && m.roadLod)

// Cut the passenger tray out of the same parametric pad as the demisters.
// Its walls follow the rake of the top instead of floating on a flat patch.
export function kaddyPad(m: Batch, at: (u: number, t: number, h?: number) => Point) {
  const l = 0.647,
    r = 0.907,
    a = 0.23,
    b = 0.447
  for (const [x0, x1, z0, z1, nx, nz] of [
    [0, l, 0, 1, 30, 14],
    [r, 1, 0, 1, 5, 14],
    [l, r, 0, a, 12, 4],
    [l, r, b, 1, 12, 8],
  ]) {
    surface(m, nx, nz, (u, v) => at(mix(x0, x1, u), mix(z0, z1, v)), skin)
  }
  const corners = [
    [l, a],
    [r, a],
    [r, b],
    [l, b],
  ]
  for (let i = 0; i < 4; i++) {
    const [x, z] = corners[i],
      [dx, dz] = corners[(i + 1) % 4]
    surface(
      m,
      12,
      4,
      (u, v) => {
        const inset = [0, 0.003, 0.004, 0.011, 0.014][Math.round(v * 4)]
        return at(
          mix(mix(x, dx, u), (l + r) / 2, inset * 8),
          mix(mix(z, dz, u), (a + b) / 2, inset * 14),
          [0, -0.002, -0.009, -0.039, -0.042][Math.round(v * 4)],
        )
      },
      0x34363c,
    )
  }
  surface(m, 12, 6, (u, v) => at(mix(l, r, u), mix(a, b, v), -0.042), 0x191b20)
  const [x, y, z] = at(l + 0.051, (a + b) / 2, -0.019)
  padded(m, [x, y, z], [0.004, 0.018, 0.068], trim, 23, 0.28, undefined, 12)
  // Folded paper tucked behind the partition.
  for (const [k, colour] of [0x909395, 0x626670, 0x777b82].entries())
    m.box(
      [x + 0.127 + k * 0.009, y - 0.009 + k * 0.003, z],
      0.16,
      0.002,
      0.084,
      colour,
      23,
      -0.13 + 0.056 * k,
    )
  const lid = (u: number, h: number): Point => {
    const [x, z] = outline(u, 0.291, 0.142, 0.019)
    return at(0.5 + x / 1.564, 0.34 + z / 0.713, h)
  }
  sweep(
    m,
    Array.from({ length: 21 }, (_, i): Joint => [...lid(i / 20, 0.0018), 0.0013]),
    0x26272a,
    23,
    5,
  )
  padded(m, at(0.5, 0.256, 0.001), [0.032, 0.003, 0.007], trim, 23, 0.4, undefined, 12)
  padded(m, at(0.5, 0.815, 0.004), [0.026, 0.008, 0.021], trim, 23, 0.37, undefined, 12)
}

function vents(m: Batch) {
  // A continuous rolled crown over the two central vent housings.
  padded(
    m,
    [0.006, 0.818, 0.482],
    [0.157, 0.077, 0.075],
    skin,
    23,
    0.37,
    ([a, b, c], u, v, w) => [a, b - v * v * (0.012 * u * u + 0.013 * Math.max(0, w)), c + 0.013 * u * u],
    36,
  )
  for (const side of [-1, 1]) {
    for (const outer of [false, true]) {
      const x = outer ? 0.684 * side : 0.006 + 0.074 * side
      const y = outer ? 0.784 : 0.831
      const z = outer ? 0.444 : 0.393
      const r = outer ? 0.045 : 0.051
      padded(
        m,
        [x, y, z + 0.048],
        [r * 1.19, r * 1.185, 0.031],
        skin,
        23,
        0.88,
        ([a, b, c], _, v) => [a, b, c + 0.004 * v],
        20,
      )
      roundVent(m, x, y, z, r)
      if (closeUp(m))
        for (const offset of [-0.53, -0.22, 0.22, 0.53]) {
          const l = r * Math.sqrt(0.718 - offset * offset)
          m.box([x + offset * r, y, z + 0.0074], 0.0024, 2 * l, 0.004, 0x26292c, 23)
        }
      // A light rim on each dark louvre catches the cabin light at an
      // oblique angle. The five blades remain visible from the driver's eye.
      for (let j = -2; j <= 2; j++) {
        const step = j * 0.303
        const edge = r * Math.sqrt(0.79 - step * step),
          h = y + r * step
        m.quad(
          [x - edge, h - 0.0004, z + 0.002],
          [x + edge, h - 0.0004, z + 0.002],
          [x + edge, h + 0.0029, z + 0.0017],
          [x - edge, h + 0.0029, z + 0.0017],
          0xc5c6c8,
          23,
        )
      }
      // Low knurled closure thumbwheel and the silver directional tab.
      ring(
        m,
        x,
        y,
        z,
        r,
        [
          [1.055, -0.001],
          [1.034, -0.002],
          [0.99, -0.002],
          [0.947, 0.001],
        ],
        0x83858a,
        23,
        36,
      )
      panel(m, [x, y - 0.033, z - 0.003], 0.049, 0.012, 0.01, 0.004, graphite)
      m.box([x, y - 0.033, z - 0.004], 0.031, 0.009, 0.007, black)
      if (closeUp(m))
        for (let i = -5; i <= 5; i++)
          m.box([x + 0.0025 * i, y - 0.033, z - 0.008], 0.00095, 0.007, 0.0016, 0x5c5f63, 23)
      padded(m, [x, y + 0.001, z - 0.001], [0.016, 0.004, 0.0032], 0x979a9c, 23, 0.4, undefined, 12)
      m.box([x, y + 0.0035, z - 0.004], 0.029, 0.0015, 0.001, 0xe1e1e1, 23)
    }
  }
  const x = 0.006,
    y = 0.792,
    z = 0.382
  const triangle = (r: number, h: number, k: number): Point => [
    x + r * Math.sin((k * tau) / 3),
    y + r * Math.cos((k * tau) / 3),
    z + h,
  ]
  for (const [r, h, colour, mode] of [
    [0.023, 0, 0x242328, 23],
    [0.021, -0.002, 0xd8162b, 23],
    [0.008, -0.003, 0xffeee9, 3],
    [0.004, -0.004, 0xbe2733, 23],
  ]) {
    for (let i = 0; i < 3; i++) {
      const a = triangle(r, h, i),
        b = triangle(r, h, i + 1)
      m.quad(a, b, triangle(0.0003, h, i + 1), triangle(0.0003, h, i), colour, mode)
      m.beam(a, b, 0.0014, colour, mode)
    }
  }
}

function silverLip(m: Batch, x: number, y: number, z: number, r: number) {
  ring(
    m,
    x,
    y,
    z,
    r,
    [
      [0.942, -0.015],
      [0.919, -0.0175],
      [0.807, -0.0176],
    ],
    0xe0e2e1,
    23,
    24,
  )
}

function climate(m: Batch) {
  const x = 0.006,
    y = 0.713,
    z = 0.365
  panel(m, [x, y, z + 0.01], 0.284, 0.117, 0.085, 0.018, 0x1e2024)
  panel(m, [x, y, z + 0.007], 0.272, 0.106, 0.013, 0.013, 0x5d5e60)
  panel(m, [x, y, z + 0.005], 0.269, 0.103, 0.011, 0.012, trim)
  panel(m, [x, y - 0.001, z + 0.002], 0.226, 0.082, 0.01, 0.011, black)
  for (const s of [-1, 1]) {
    const cx = x + s * 0.083
    rotary(m, cx, y - 0.005, z, 0.022, 0x27292b, 0xd5d9df)
    silverLip(m, cx, y - 0.005, z, 0.022)
    for (const k of [-1, 1]) {
      const line: Joint[] = []
      for (let i = 0; i <= 6; i++) {
        const a = k * (0.037 + i * 0.103)
        line.push([cx + 0.026 * Math.sin(a), y - 0.005 + 0.026 * Math.cos(a), z - 0.0013, 0.0014])
      }
      sweep(m, line, k < 0 ? 0x3880d0 : 0xc52834, 23, 5)
    }
    printKey(m, 'HI', cx, y - 0.034, z - 0.004, 0.016, 0.009, led, black)
  }
  for (const [i, label] of ['MAX', '↻', '↓', '↗', '▤', '▥'].entries()) {
    const cx = x + (i - 2.5) * 0.024
    button(m, cx, y + 0.035, z - 0.002, 0.023, 0.014, [label, ivory])
    if (i === 1 || i === 3) m.box([cx + 0.005, y + 0.031, z - 0.0035], 0.007, 0.0024, 0.001, led, 3)
  }
  for (const s of [-1, 1]) {
    const cx = x + s * 0.036
    button(m, cx, y + 0.011, z - 0.001, 0.033, 0.014, [s < 0 ? 'AUTO' : 'A/C', ivory])
    button(m, cx, y - 0.019, z - 0.001, 0.033, 0.014, [s < 0 ? 'OFF' : 'SYNC', ivory])
    if (s > 0)
      for (const oy of [0.014, -0.023]) m.box([cx + 0.011, y + oy, z - 0.0025], 0.007, 0.0023, 0.001, led, 3)
  }
  for (let i = 0; i < 7; i++) {
    const cx = x + 0.0096 * (i - 3)
    m.box([cx, y - 0.004, z], 0.0084, 0.004, 0.004, i < 3 ? led : 0x3e4042, i < 3 ? 3 : 23)
    m.box([cx, y - 0.011, z], 0.008, 0.003, 0.006, trim, 23)
  }
  for (const s of [-1, 1]) m.box([x + s * 0.045, y - 0.005, z], 0.014, 0.014, 0.007, 0x55585b, 23)
}

function headUnit(m: Batch) {
  const { x, y, z, w, h } = displays('kaddy').radio
  panel(m, [x, y - 0.006, z + 0.014], 0.291, 0.169, 0.106, 0.023, trim)
  panel(m, [x, y - 0.005, z + 0.008], 0.264, 0.157, 0.025, 0.014, 0x72767a, 13)
  panel(m, [x, y - 0.005, z + 0.005], 0.261, 0.155, 0.016, 0.013, black)
  panel(m, [x, y + 0.004, z + 0.002], 0.229, 0.113, 0.012, 0.008, 0x151b21, 29)
  panel(m, [x, y, z + 0.001], w + 0.009, h + 0.006, 0.009, 0.004, black)
  m.box([x, y - h / 2 - 0.003, z - 0.002], 0.159, 0.0021, 0.005, 0x90969c, 13)
  // Slot loader above the touch panel with an eject key and seek rocker.
  panel(m, [x, y + 0.059, z - 0.001], 0.187, 0.009, 0.008, 0.003, 0x73787e, 13)
  panel(m, [x, y + 0.059, z - 0.003], 0.181, 0.006, 0.008, 0.002, 0x030508)
  for (const s of [-1, 1]) {
    const a = x + s * 0.107
    panel(m, [a, y, z - 0.003], 0.036, 0.08, 0.014, 0.005, 0xb9bdc4, 13)
    const labels = s < 0 ? ['RADIO', 'MEDIA', 'PHONE'] : ['NAV', 'TRAFFIC', 'SETUP']
    for (const [i, label] of labels.entries())
      button(m, a, y + (1 - i) * 0.0248, z - 0.007, 0.032, 0.024, [label, ivory], 0x242729)
    button(m, a, y + 0.059, z - 0.005, 0.024, 0.013, [s < 0 ? '◀ ▶' : '▲', ivory])
    rotary(m, a, y - 0.065, z + 0.001, 0.012, graphite, 0xc6cbcd)
    silverLip(m, a, y - 0.065, z + 0.001, 0.012)
    printKey(m, s < 0 ? '⏻' : '↶', a, y - 0.065, z - 0.019, 0.011, 0.011, ivory, graphite)
    button(m, x + s * 0.044, y - 0.064, z, 0.039, 0.015, 0xc7cbc6)
  }
  rotary(m, x, y - 0.065, z, 0.015, graphite, 0xd0d4d3)
  silverLip(m, x, y - 0.065, z, 0.015)
  ring(
    m,
    x + 0.079,
    y - 0.065,
    z,
    0.006,
    [
      [1, 0.004],
      [1, 0],
      [0.7, -0.001],
      [0.63, 0.003],
      [0.01, 0.003],
    ],
    satin,
    13,
    14,
  )
}

function glovebox(m: Batch) {
  panel(m, [0.447, 0.595, 0.418], 0.522, 0.224, 0.207, 0.026, black)
  panel(m, [0.447, 0.59, 0.415], 0.515, 0.208, 0.032, 0.021, 0x363639)
  panel(m, [0.372, 0.636, 0.411], 0.15, 0.053, 0.011, 0.008, 0x111317)
  panel(m, [0.351, 0.636, 0.403], 0.093, 0.046, 0.014, 0.006, 0x343536)
  ring(
    m,
    0.332,
    0.636,
    0.399,
    0.012,
    [
      [1, 0.003],
      [1, 0],
      [0.91, -0.002],
      [0.003, -0.002],
    ],
    0xd1d1d0,
    23,
  )
  m.box([0.332, 0.636, 0.396], 0.01, 0.002, 0.001, black)
  padded(
    m,
    [0.457, 0.714, 0.436],
    [0.299, 0.018, 0.034],
    0x171a1d,
    23,
    0.41,
    ([x, y, z], u) => [x, y - 0.006 * u, z + 0.036 * u * u],
    28,
  )
  printKey(m, 'AIRBAG', 0.268, 0.746, 0.433, 0.048, 0.011, 0x848486, skin)
}

// The small zip pouch sits along the left windscreen foot. Model the
// depth, seam, tab and folded strap so it also reads from outside.
function pouch(m: Batch) {
  const c: Point = [-0.589, 0.919, 0.815]
  const at = (x: number, y: number, z: number): Point => [
    c[0] + 0.989 * x - 0.147 * z,
    c[1] + y + 0.038 * z + 0.027 * x,
    c[2] + 0.147 * x + 0.989 * z,
  ]
  const warp = ([x, y, z]: Point, u: number, _v: number, w: number): Point =>
    at(x, y - 0.006 * u * u + 0.003 * w * w, z)
  padded(m, [0, -0.033, 0], [0.12, 0.019, 0.083], 0x111417, 23, 0.48, warp, 24)
  padded(m, [0, 0.002, 0], [0.114, 0.032, 0.078], 0x212226, 23, 0.32, warp, 32)
  padded(m, [0, 0.029, -0.001], [0.113, 0.013, 0.077], 0x343538, 23, 0.36, warp, 32)
  padded(m, [0, 0.041, -0.001], [0.098, 0.006, 0.056], 0x292a2e, 23, 0.33, warp, 24)
  const seam = (h: number, w: number, d: number, colour: number, r: number) => {
    const pts = Array.from({ length: 21 }, (_, i): Joint => {
      const [x, z] = outline(i / 20, w, d, 0.017)
      return [...at(x, h - 0.006 * (x / 0.114) ** 2 + 0.003 * (z / 0.078) ** 2, z), r]
    })
    sweep(m, pts, colour, 23, 7)
  }
  seam(0.018, 0.229, 0.157, 0x0e1013, 0.0044)
  seam(0.019, 0.232, 0.16, 0x858684, 0.00135)
  seam(0.04, 0.205, 0.136, 0x73716c, 0.0011)
  if (!closeUp(m)) return
  for (let i = 0; i < 27; i++) {
    const x = 0.0035 * i - 0.09
    m.box(at(x, 0.021 - 0.006 * (x / 0.114) ** 2, -0.08), 0.0018, 0.0022, 0.0027, 0x96918a, 13, 0.147)
  }
  padded(m, at(0.071, 0.021, -0.079), [0.009, 0.004, 0.006], satin, 13, 0.49, undefined, 12)
  const loop: Joint[] = []
  for (let i = 0; i <= 16; i++) {
    const a = (tau * i) / 16
    loop.push([
      ...at(0.084 + 0.013 * Math.cos(a), 0.028 + 0.008 * Math.cos(a), -0.079 + 0.004 * Math.sin(a)),
      0.0017,
    ])
  }
  sweep(m, loop, 0xcdccbf, 13, 6)
  sweep(
    m,
    [
      [...at(-0.102, 0.012, -0.02), 0.011, 0.0035],
      [...at(-0.135, 0.036, -0.011), 0.011, 0.0035],
      [...at(-0.152, 0.03, -0.021), 0.011, 0.0035],
      [...at(-0.161, -0.011, -0.074), 0.011, 0.0035],
      [...at(-0.145, -0.035, -0.122), 0.011, 0.0035],
      [...at(-0.094, -0.035, -0.136), 0.011, 0.0035],
      [...at(-0.081, -0.03, -0.074), 0.011, 0.0035],
    ],
    0x17191a,
    28,
    8,
    [0, 0, 1],
    0.43,
  )
  m.box(at(-0.147, -0.022, -0.087), 0.023, 0.006, 0.012, 0x99958a, 13, 0.28)
}

function permit(m: Batch) {
  const p = profiles.kaddy
  const v = 0.16,
    x = 0.613
  const z = mix(p.screen, p.crown, v) - 0.009
  const y =
    mix(p.belt, p.height - 0.036 - p.front_drop, v) +
    p.lift * Math.sin(Math.PI * v) +
    (1 - (x / 0.827) ** 2) * mix(0.03, 0.045, v) -
    baseHeight.kaddy
  const at = (u: number, h: number, d: number): Point => [
    x + u,
    y + 0.586 * h - 0.059 * u + d,
    z - 0.81 * h + d,
  ]
  for (const [r, h, colour] of [
    [0.043, 0, 0xd7dcd3],
    [0.04, -0.00075, 0x26865e],
  ]) {
    surface(
      m,
      32,
      1,
      (a, b) => at(r * Math.cos(tau * a) * (1 - 0.99 * b), r * Math.sin(tau * a) * (1 - 0.99 * b), h),
      colour,
      23,
      true,
    )
  }
  // Printed sticker, with no personal registration or expiry information.
  m.quad(
    at(-0.028, -0.02, -0.001),
    at(0.028, -0.02, -0.001),
    at(0.028, -0.011, -0.001),
    at(-0.028, -0.011, -0.001),
    0xf1e5c6,
    23,
  )
  const p4 = at(0, 0.008, -0.002)
  printKey(m, '4', ...p4, 0.019, 0.028, 0x0e2b27, 0x3b986c, -0.944)
}

function driverControls(m: Batch) {
  const x = -0.658,
    y = 0.646,
    z = 0.439
  padded(m, [x, y, 0.513], [0.082, 0.082, 0.066], skin, 23, 0.47, undefined, 18)
  ring(
    m,
    x,
    y,
    z,
    0.049,
    [
      [1.13, 0.051],
      [1.11, 0.01],
      [1.02, 0.003],
      [0.93, 0],
      [0.64, 0],
      [0.01, 0.009],
    ],
    0x1d2127,
    23,
    36,
  )
  ring(
    m,
    x,
    y,
    z,
    0.048,
    [
      [1.019, 0.001],
      [1.007, -0.001],
      [0.983, -0.001],
      [0.968, 0.001],
    ],
    0x666b6d,
    23,
    36,
  )
  rotary(m, x, y, z, 0.029, 0x414348, 0x292b30)
  const grip = (u: number, v: number, d: number): Point => [
    x + u * 0.85 - v * 0.527,
    y + v * 0.85 + u * 0.527,
    z - 0.018 - d,
  ]
  padded(m, [0, 0, 0], [0.008, 0.026, 0.006], 0x202226, 23, 0.46, ([a, b, c]) => grip(a, b, c), 16)
  m.beam(grip(0, 0.015, 0.006), grip(0, 0.023, 0.006), 0.0011, 0xe2e1dd, 23)
  if (!closeUp(m)) return
  // Lamp positions around the rotary switch, drawn in relief.
  ring(
    m,
    x - 0.02,
    y + 0.033,
    z - 0.001,
    0.003,
    [
      [1, 0],
      [0.65, 0],
    ],
    ivory,
    23,
    12,
  )
  for (const [dx, dy] of [
    [0, 0.039],
    [0.019, 0.033],
    [-0.038, 0.004],
    [-0.036, -0.012],
  ]) {
    const cx = x + dx,
      cy = y + dy
    for (const k of [-1, 0, 1])
      m.beam(
        [cx - 0.006, cy + 0.002 * k, z - 0.001],
        [cx - 0.001, cy + 0.002 * k, z - 0.001],
        0.00045,
        ivory,
        23,
      )
    ring(
      m,
      cx + 0.002,
      cy,
      z - 0.001,
      0.0032,
      [
        [1, 0],
        [0.73, 0],
      ],
      ivory,
      23,
      12,
    )
  }
  // Ignition key, metal shoulders, ring and the black folding fob.
  m.beam([-0.329, 0.689, 0.331], [-0.293, 0.677, 0.318], 0.011, satin, 13)
  padded(m, [-0.286, 0.675, 0.318], [0.024, 0.019, 0.011], 0x14161b, 23, 0.43, undefined, 16)
  const loop = Array.from({ length: 19 }, (_, i): Joint => {
    const t = (i * tau) / 18
    return [-0.271 + 0.014 * Math.cos(t), 0.655 + 0.015 * Math.sin(t), 0.318 + 0.006 * Math.cos(t), 0.0018]
  })
  sweep(m, loop, 0xe1ded8, 13, 7)
  padded(
    m,
    [-0.264, 0.619, 0.319],
    [0.014, 0.025, 0.007],
    0x17181c,
    23,
    0.42,
    ([a, b, c], _, v) => [a - 0.006 * v, b, c],
    14,
  )
  for (const h of [0.611, 0.621, 0.631])
    m.box([-0.264 - (h - 0.619) * 0.24, h, 0.311], 0.011, 0.006, 0.001, 0x393b41, 23)
}

export function kaddyDash(m: Batch) {
  // Thermoformed fascia with a shallow stepped return around both DIN units.
  panel(m, [0.006, 0.643, 0.388], 0.306, 0.292, 0.173, 0.025, 0x202226)
  panel(m, [0.006, 0.643, 0.384], 0.299, 0.289, 0.077, 0.022, skin)
  panel(m, [0.006, 0.545, 0.369], 0.289, 0.191, 0.18, 0.018, 0x232428)
  glovebox(m)
  vents(m)
  climate(m)
  headUnit(m)
  driverControls(m)
  pouch(m)
  permit(m)
}
