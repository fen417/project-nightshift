import { Batch, type Point } from './geometry'
import { vertoTunnel } from './vertoTunnel'
import { soraTunnel } from './soraCabin'
import { oriaTunnel } from './oriaCabin'
import { ionTunnel } from './ionCabin'
import { velisTunnel } from './velisCabin'
import { volfTunnel } from './volfTunnel'
import { kaddyTunnel } from './kaddyTunnel'
import { printKey } from './keycaps'
import { panel, padded, sweep, surface, curve } from './trimGeometry'
import { black, graphite, satin } from './dashControls'
import { baseHeight, family, type Shape } from './cabinLayout'

export function tunnel(m: Batch, shape: Shape, trim: number) {
  const small = shape === 'yarix'
  pedals(m, shape, trim)
  if (shape === 'volf') return volfTunnel(m)
  if (shape === 'kaddy') return kaddyTunnel(m)
  if (shape === 'verto') return vertoTunnel(m)
  if (shape === 'coupe') return soraTunnel(m, trim)
  if (shape === 'gt') return velisTunnel(m, trim)
  if (shape === 'sport') return ionTunnel(m)
  if (shape === 'sedan') return oriaTunnel(m)
  const top = small ? 0.325 : 0.469
  const x = 0,
    z = small ? 0.067 : 0.142
  const skin = small ? 0x4f5764 : 0x272a30
  padded(m, [0, (top + 0.164) * 0.5, 0.09], [0.122, (top - 0.164) * 0.5, 0.434], skin, 23, 0.33)
  if (!small) {
    const face = (u: number, v: number): Point => [
      (u - 0.5) * (0.218 + 0.091 * v),
      top - 0.016 + (0.533 - top + 0.016) * v,
      0.228 + 0.166 * v,
    ]
    surface(m, 8, 3, face, graphite)
    for (const u of [0, 1]) {
      surface(
        m,
        1,
        5,
        (t, v) => {
          const [x, y, z] = face(u, v)
          return [x, y - 0.19 * t, z]
        },
        skin,
      )
      sweep(
        m,
        [
          [...face(u, 0), 0.004],
          [...face(u, 0.5), 0.005],
          [...face(u, 1), 0.005],
        ],
        satin,
        13,
      )
    }
  }
  // Keep the pleated boot profile separate from the cup recesses below.
  {
    const gaiter = (u: number, w: number, d: number, h: number, pinch: number): Point => {
      const a = 2 * Math.PI * u,
        f = 1 + pinch * Math.cos(a * 6 + h * 34)
      return [x + w * curve(Math.cos(a), 0.638) * f, top + h, z + d * curve(Math.sin(a), 0.638) * f]
    }
    padded(m, [x, top, z], [0.092, 0.012, 0.109], small ? skin : 0xb9b9bc, small ? 23 : 29, 0.41)
    padded(m, [x, top + 0.01, z], [0.08, 0.008, 0.096], black, 23, 0.44)
    const profile = [
      [0.073, 0.089, 0.015, 0],
      [0.064, 0.076, 0.021, 0.041],
      [0.05, 0.061, 0.043, 0.112],
      [0.035, 0.049, 0.053, 0.09],
      [0.018, 0.022, 0.089, 0.016],
    ]
    surface(
      m,
      36,
      profile.length - 1,
      (u, v) => {
        const [w, d, h, f] = profile[Math.round(v * (profile.length - 1))]
        return gaiter(u, w, d, h, f)
      },
      0x171b21,
      23,
      true,
    )
    sweep(
      m,
      [
        [x, top + 0.081, z, 0.017],
        [x, top + 0.132, z - 0.008, 0.014],
      ],
      satin,
      13,
      16,
      [1, 0, 0],
    )
    padded(
      m,
      [x, top + 0.138, z - 0.006],
      [0.036, 0.041, small ? 0.045 : 0.061],
      small ? 0x6d7280 : graphite,
      23,
      small ? 0.794 : 0.61,
    )
    if (small) {
      // Short rounded five-speed knob above the pleated boot.
      padded(m, [x, top + 0.172, z - 0.006], [0.028, 0.009, 0.031], 0x51585f, 23, 0.73)
      printKey(m, '1 3 5', x, top + 0.182, z + 0.003, 0.037, 0.012, 0xd2d5d7, 0x51585f, Math.PI / 2)
      printKey(m, '2 4 R', x, top + 0.182, z - 0.016, 0.037, 0.012, 0xd2d5d7, 0x51585f, Math.PI / 2)
      for (const offset of [-0.015, 0, 0.015]) {
        m.beam([offset, top + 0.182, z - 0.011], [offset, top + 0.182, z - 0.002], 0.00085, 0xabadb1, 23)
      }
      m.beam([-0.015, top + 0.182, z - 0.007], [0.015, top + 0.182, z - 0.007], 0.00085, 0xabadb1, 23)
    } else {
      padded(m, [x + 0.082, top + 0.009, z], [0.016, 0.004, 0.079], black, 23, 0.36, undefined, 12)
      for (let i = 0; i < 4; i++) {
        printKey(
          m,
          'DNRP'[i],
          x + 0.082,
          top + 0.014,
          z - 0.045 + i * 0.03,
          0.021,
          0.021,
          0xd3dbe6,
          black,
          Math.PI / 2,
        )
      }
      padded(m, [x, top + 0.17, z - 0.006], [0.028, 0.011, 0.047], satin, 29, 0.548, undefined, 16)
      padded(m, [x - 0.032, top + 0.14, z - 0.003], [0.009, 0.016, 0.021], 0x242830, 23, 0.55, undefined, 12)
    }
    if (!family(shape)) {
      for (const s of [-1, 1])
        sweep(
          m,
          [
            [x + s * 0.029, top + 0.012, z - 0.075, 0.001],
            [x + s * 0.019, top + 0.038, z - 0.061, 0.0012],
            [x + s * 0.012, top + 0.077, z - 0.024, 0.001],
          ],
          trim,
          23,
          6,
        )
    }
  }
  if (small) {
    for (const s of [-1, 1]) {
      const cx = 0.054 * s,
        cz = 0.254
      const profile = [
        [0.05, -0.016],
        [0.051, 0.018],
        [0.049, 0.023],
        [0.046, 0.025],
        [0.042, 0.022],
        [0.04, 0.017],
        [0.039, 0.002],
        [0.001, 0.002],
      ]
      const cup = (u: number, i: number): Point => {
        const [r, dy] = profile[i]
        return [cx + r * Math.cos(u * 2 * Math.PI), top + dy, cz + r * Math.sin(u * 2 * Math.PI)]
      }
      surface(m, 24, 4, (u, t) => cup(u, Math.round(t * 4)), skin, 23, true)
      surface(m, 24, 3, (u, t) => cup(u, 4 + Math.round(t * 3)), black, 0, true)
    }
  }
  if (family(shape)) {
    sweep(
      m,
      [
        [-0.084, top - 0.027, -0.262, 0.024],
        [-0.086, top + 0.044, -0.181, 0.018],
        [-0.086, top + 0.067, -0.058, 0.018],
        [-0.086, top + 0.068, -0.043, 0.008],
      ],
      black,
      23,
      12,
    )
    padded(m, [-0.086, top + 0.067, -0.045], [0.008, 0.009, 0.014], satin, 13, 0.61, undefined, 12)
  } else padded(m, [0, top + 0.014, -0.18], [0.115, 0.048, 0.156], skin, 23, 0.454)
}

// The toe board is the lower portion of the dash. Suspend both the pedal
// arms and their pivots from it, above the carpet in every seat position.
function pedals(m: Batch, shape: Shape, trim: number) {
  const sport = ['sport', 'gt', 'coupe', 'fastback', 'sedan'].includes(shape)
  const base = 0.264 - baseHeight[shape] * 0.48
  const pedal = (x: number, w: number, h: number, offset: number, rest = false) => {
    const z = 0.514 + offset
    const y = base + 0.094 + (rest ? 0.009 : 0)
    if (!rest)
      sweep(
        m,
        [
          [x + 0.015, 0.562, 0.566, 0.015, 0.011],
          [x, 0.469, z + 0.037, 0.011, 0.008],
          [x, y, z + 0.012, 0.012, 0.008],
        ],
        0x282b34,
        23,
        7,
        [1, 0, 0],
        0.5,
      )
    const tilt = rest ? 0.73 : 0.418
    const before = m.pos.length,
      start = m.norm.length
    panel(m, [x, 0, 0], w, h, 0.019, 0.011, black)
    panel(m, [x, 0, -0.003], w - 0.006, h - 0.007, 0.007, 0.009, sport ? satin : 0x272b30, sport ? 29 : 23)
    const longitudinal = shape === 'sport' && x > -0.3
    const n = Math.floor(h / 0.015)
    if (longitudinal) {
      for (const j of [-1, 0, 1])
        panel(m, [x + j * 0.013, 0, -0.005], 0.007, h - 0.024, 0.004, 0.003, black)
    } else for (let i = 0; i < n; i++) {
      const py = (i - (n - 1) * 0.5) * 0.014
      if (shape === 'sport' || shape === 'sedan') m.box([x, py, -0.005], w * 0.75, 0.007, 0.004, black)
      else if (sport) {
        for (let k = -1; k <= 1; k++) m.box([x + w * k * 0.251, py, -0.005], w * 0.145, 0.006, 0.004, black)
      } else m.box([x, py, -0.005], w * 0.75, 0.006, 0.004, 0x11151a)
    }
    for (const [v, index] of [
      [m.pos, before],
      [m.norm, start],
    ] as const)
      for (let i = index; i < v.length; i += 3) {
        const dy = v[i + 1],
          dz = v[i + 2]
        v[i + 1] = dy * Math.cos(tilt) - dz * Math.sin(tilt) + (v === m.pos ? y : 0)
        v[i + 2] = dy * Math.sin(tilt) + dz * Math.cos(tilt) + (v === m.pos ? z : 0)
      }
  }
  if (shape === 'kaddy') {
    // The automatic has a wide suspended brake and a floor-hinged accelerator.
    pedal(-0.388, 0.112, 0.072, 0)
    padded(m, [-0.245, base + 0.032, 0.51], [0.037, 0.021, 0.049], black, 23, 0.39, undefined, 12)
    padded(m, [-0.245, base + 0.095, 0.541], [0.031, 0.078, 0.009], 0x24272a, 23, 0.32,
      ([x,y,z],_,t) => [x,y,z + t * 0.039], 12)
    for (let i = -2; i <= 2; i++)
      m.beam([-0.245 + i * 0.01, base + 0.039, 0.503],
        [-0.245 + i * 0.01, base + 0.16, 0.564], 0.0024, black, 23)
  } else pedal(-0.243, 0.052, 0.134, 0.037)
  if (shape === 'volf' || shape === 'verto') {
    pedal(-0.369, 0.078, 0.073, 0)
    pedal(-0.502, 0.076, 0.076, -0.004)
    pedal(-0.616, 0.081, 0.151, 0.066, true)
  } else if (shape !== 'kaddy') {
    pedal(-0.388, 0.105, 0.07, 0)
    pedal(-0.581, 0.078, 0.151, 0.066, true)
  }
  // Heel pad, bound mat and rubber traction ribs.
  padded(m, [-0.395, base + 0.037, 0.302], [0.163, 0.007, 0.114], black, 23, 0.46, undefined, 12)
  for (let j = 0; j < 9; j++)
    m.box([-0.395, base + 0.044, 0.226 + j * 0.019], 0.27, 0.003, 0.005, 0x282832, 23)
  for (const s of [-1, 1])
    sweep(
      m,
      [
        [s * 0.18, base + 0.027, 0.435, 0.002],
        [s * 0.187, base + 0.026, 0.096, 0.002],
        [s * 0.228, base + 0.027, -0.086, 0.002],
        [s * 0.422, base + 0.031, -0.104, 0.002],
        [s * 0.59, base + 0.028, -0.071, 0.002],
        [s * 0.6, base + 0.027, 0.407, 0.002],
      ],
      sport ? trim : 0x3c3d44,
      23,
      5,
    )
}
