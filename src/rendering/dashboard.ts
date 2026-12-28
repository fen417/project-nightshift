import glazing from '../../shared/glazing.json'
import profiles from '../../shared/bodyProfiles.json'
import { mix } from '../../shared/roads'
import { Batch, type Point } from './geometry'
import { displays, baseHeight, type Shape, family } from './cabinLayout'
import { padded, curve, surface, sweep, type Joint } from './trimGeometry'
import { black, graphite } from './dashControls'
import { touring } from './touringCabins'
import { yarixDash } from './yarixCabin'
import { cityCabin } from './cityCabins'
import { oriaDash } from './oriaDash'
import { ionDash } from './ionDash'
import { kaddyDash, kaddyPad } from './kaddyDash'

const tau = Math.PI * 2
type StandardDash = Exclude<Shape, 'yarix'>
const skins: Record<StandardDash, number> = {
  volf: 0x36383d,
  verto: 0x3b3d42,
  kaddy: 0x525356,
  sedan: 0x3a302e,
  suv: 0x40312d,
  hatch: 0x2f3440,
  coupe: 0x232832,
  sport: 0x1f222b,
  fastback: 0x2a2a2c,
  gt: 0x211e23,
}

function pad(m: Batch, shape: StandardDash) {
  const p = profiles[shape],
    skin = skins[shape],
    lift = baseHeight[shape]
  const half = 0.782
  const at = (u: number, t: number, h = 0): Point => {
    const x = 2 * u - 1,
      end = p.screen - 0.017 + (shape === 'verto' ? glazing.vertoCowl * (1 - x * x) : 0)
    const z = mix(0.488 + 0.046 * x * x, end, t)
    const y = mix(0.86, p.belt - lift - 0.026 + 0.03 * (1 - x * x), t)
    return [x * half, y + 0.021 * Math.sin(Math.PI * t) - 0.021 * x * x * (1 - t) + h, z]
  }
  if (shape === 'kaddy') kaddyPad(m, at)
  else surface(m, 44, 13, at, skin)
  // Roll down from the demister pad into the dash face and the kick panels.
  const ribs = [
    [0.488, 0.86],
    [0.469, 0.857],
    [0.451, 0.849],
    [0.44, 0.833],
    [0.435, 0.812],
    [0.437, 0.744],
    [0.449, 0.711],
    [0.49, 0.698],
    [0.529, 0.61],
    [0.725, 0.334],
    [0.83, 0.236],
  ]
  surface(
    m,
    42,
    ribs.length - 1,
    (u, v) => {
      const x = 2 * u - 1,
        [z, y] = ribs[Math.round(v * (ribs.length - 1))]
      const swell = 0.007 * Math.cos(x * 6)
      return [x * half, y - 0.021 * x * x * (1 - v) + swell * Math.sin(Math.PI * v), z + 0.046 * x * x]
    },
    skin,
  )
  for (const s of [-1, 1]) {
    surface(
      m,
      ribs.length - 1,
      1,
      (u, v) => {
        const [z, y] = ribs[Math.round(u * (ribs.length - 1))]
        return [
          s * (half - 0.071 * v),
          mix(y - 0.028, 0.79 - 0.52 * u, v),
          mix(z + 0.046, 0.715 + 0.141 * u, v),
        ]
      },
      plastic,
    )
    const duct = (u: number, t: number) => at(0.5 + s * (0.074 + 0.308 * u), t, 0.0027)
    for (const index of [0, 1]) {
      const t = 0.761 + index * 0.062
      surface(m, 20, 1, (u, v) => duct(u, t + v * 0.034), black, 0)
    }
    for (let j = 0; j < 12; j++) m.beam(duct(j / 12, 0.754), duct(j / 12, 0.862), 0.0016, skin)
    // Side demister vent near the door mirror.
    const a = at(0.5 + s * 0.435, 0.314, 0.003)
    padded(m, a, [0.061, 0.007, 0.033], black, 15, 0.57, undefined, 12)
    for (let j = -2; j <= 2; j++)
      m.box([a[0], a[1] + 0.006, a[2] + 0.009 * j], 0.082, 0.002, 0.003, graphite, 23)
  }
  if (!family(shape)) {
    for (let j = 0; j < 45; j++) {
      const u = 0.623 + j * 0.0075
      m.beam(at(u, 0.101, 0.002), at(u + 0.0048, 0.101, 0.002), 0.00105, 0x858383)
    }
  }
  surface(
    m,
    36,
    1,
    (u, t) => {
      const [x, y, z] = at(u, 1)
      return [x, y + t * 0.021, z + 0.013 * t]
    },
    black,
    0,
  )
}
const plastic = 0x22272d

function hood(m: Batch, shape: StandardDash) {
  const f = displays(shape).cluster
  const skin = skins[shape]
  const co = Math.cos(f.yaw ?? 0),
    si = Math.sin(f.yaw ?? 0)
  const point = (dx: number, dy: number, dz: number): Point => [
    f.x + dx * co + dz * si,
    f.y + dy,
    f.z + dz * co - dx * si,
  ]
  // The lip, inner shadow, and outside of the binnacle follow one section.
  // The opening is deliberately asymmetric above the three analogue dials.
  const section = (u: number, wide: number, high: number, depth: number, dy: number): Point => {
    const a = tau * u,
      upper = Math.sin(a) >= 0
    const power = upper ? (shape === 'verto' ? 0.722 : 0.64) : 0.39
    const x = curve(Math.cos(a), power)
    const y = curve(Math.sin(a), power)
    const w = f.w * 0.5 + 0.009 + wide
    const h = f.h * 0.5 + 0.009 + high
    return point(w * x, h * y + dy, depth + Math.max(0, -depth) * (0.28 * x * x + 0.31 * Math.max(0, -y)))
  }
  const loft = (stations: number[][], color: number) => {
    surface(
      m,
      48,
      stations.length - 1,
      (u, t) => {
        const [w, h, z, d] = stations[Math.round(t * (stations.length - 1))]
        return section(u, w, h, z, d)
      },
      color,
      23,
      true,
    )
  }
  // Shadow behind the glass, fitted to the yaw of the centre instrument.
  surface(
    m,
    48,
    1,
    (u, v) => section(u, v ? 0.004 : -0.495 * f.w - 0.009, v ? 0.004 : -0.495 * f.h - 0.009, 0.003, 0),
    black,
    0,
    true,
  )
  const reach = 0.041
  loft(
    [
      [0, 0, 0.004, 0],
      [0.001, 0.002, -0.009, 0],
      [0.003, 0.006, -reach * 0.8, 0.001],
      [0.007, 0.011, -reach, 0.002],
    ],
    0x11161c,
  )
  loft(
    [
      [0.007, 0.011, -reach, 0.002],
      [0.01, 0.014, -reach - 0.002, 0.002],
      [0.017, 0.019, -reach + 0.001, 0.003],
      [0.025, 0.024, -reach + 0.012, 0.004],
      [0.03, 0.029, -reach + 0.044, 0.006],
      [0.031, 0.029, 0.049, 0.001],
      [0.026, 0.023, 0.128, -0.018],
      [0.018, 0.008, 0.186, -0.043],
      [0.012, 0.005, 0.231, -0.099],
    ],
    skin,
  )
  const line: Joint[] = []
  for (let i = 0; i <= 32; i++) line.push([...section(i / 64, 0.012, 0.016, -reach - 0.002, 0.002), 0.0019])
  sweep(m, line, shape === 'sedan' || shape === 'suv' ? 0x9b7c60 : 0x4e535b)
}
export function dashboard(m: Batch, shape: Shape, trim: number) {
  if (shape === 'yarix') yarixDash(m)
  else if (shape === 'sport') ionDash(m)
  else if (shape === 'sedan') oriaDash(m)
  else {
    pad(m, shape)
    hood(m, shape)
    if (shape === 'kaddy') kaddyDash(m)
    else if (family(shape)) cityCabin(m, shape)
    else touring(m, shape, trim, skins[shape])
  }
  // Back of the column and its two fixed stalks.
  padded(m, [-0.405, 0.713, 0.398], [0.09, 0.048, 0.109], graphite, 23, 0.519)
  sweep(
    m,
    [
      [-0.405, 0.709, 0.458, 0.05],
      [-0.405, 0.749, 0.328, 0.053],
      [-0.405, 0.792, 0.216, 0.041],
    ],
    black,
    23,
    20,
  )
  for (const s of [-1, 1]) {
    const x = -0.405
    sweep(
      m,
      [
        [x + s * 0.051, 0.757, 0.33, 0.012],
        [x + s * 0.14, 0.778, 0.333, 0.011],
        [x + s * 0.176, 0.791, 0.326, 0.014],
        [x + s * 0.194, 0.798, 0.324, 0.018],
        [x + s * 0.211, 0.803, 0.318, 0.017],
        [x + s * 0.217, 0.802, 0.316, 0.009],
        [x + s * 0.219, 0.802, 0.316, 0.001],
      ],
      black,
      23,
      12,
    )
    for (let j = 0; j < 3; j++) {
      const a = x + s * (0.184 + 0.011 * j)
      m.box([a, 0.803, 0.306], 0.002, 0.011, 0.002, 0x9cabae, 23)
    }
  }
}
