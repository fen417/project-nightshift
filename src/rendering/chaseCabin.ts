import { dimensions } from '../../shared/catalog'
import profiles from '../../shared/bodyProfiles.json'
import { baseHeight, steeringPose, type Shape } from './cabinLayout'
import { Batch, type Point } from './geometry'

// Top and longitudinal position of the headrests, in the same unscaled
// chassis frame as the model-specific seats. A zero rear height means two seats.
const rows: Record<Shape, [front: number, rear: number, z: number, fabric: number]> = {
  coupe: [1.162, 1.028, -1.093, 0x191f28],
  fastback: [1.2, 1.088, -1.163, 0x1f2025],
  hatch: [1.282, 1.187, -1.304, 0x202736],
  sedan: [1.266, 1.131, -1.127, 0x48352f],
  sport: [1.05, 0, 0, 0x1a1d24],
  gt: [1.154, 0, 0, 0x814428],
  suv: [1.442, 1.348, -1.318, 0x3f302a],
  yarix: [1.296, 1.211, -1.27, 0x465361],
  volf: [1.35, 1.355, -1.385, 0x2e3541],
  kaddy: [1.35, 1.34, -1.143, 0x41454a],
  verto: [1.38, 1.28, -1.082, 0x353b42],
}

/** One opaque draw through the glass. No instrument atlas, keycaps, trim,
 * moving parts or upholstery bake. Switching camera only toggles meshes. */
export function chaseCabin(shape: Shape) {
  const b = new Batch(),
    p = profiles[shape]
  const [front, rear, station, fabric] = rows[shape]
  const bucket = shape === 'sport' || shape === 'gt' || shape === 'coupe' || shape === 'fastback'
  const plastic = 0x171d24
  const seat = (x: number, z: number, top: number, width: number, driver: boolean) => {
    const high = top - (driver ? 0.177 : 0.15)
    // Tapered, reclined backs. Chamfered corners still read at a few pixels.
    const ring = (y: number, w: number, depth: number, shift: number): Point[] =>
      [
        [-1, -0.52],
        [-0.82, -1],
        [0.82, -1],
        [1, -0.52],
        [1, 0.52],
        [0.82, 1],
        [-0.82, 1],
        [-1, 0.52],
      ].map(([a, d]) => [x + w * a, y, z + shift + d * depth])
    const cushion = (a: Point[], c: Point[], cap = false) => {
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8
        b.quad(a[i], a[j], c[j], c[i], fabric, 23)
      }
      if (cap) for (let i = 0; i < 3; i++) b.quad(c[i], c[i + 1], c[6 - i], c[7 - i], fabric, 23)
    }
    const shoulder = ring(high - 0.045, width * 0.94, 0.067, 0.017)
    cushion(ring(0.48, width, 0.093, 0.125), shoulder)
    cushion(shoulder, ring(high, width * 0.74, 0.052, 0.012), true)
    const rest = driver ? 0.135 : 0.112
    cushion(ring(high - 0.012, rest, 0.061, 0.01), ring(top - 0.027, rest, 0.07, -0.01))
    cushion(ring(top - 0.027, rest, 0.07, -0.01), ring(top, rest * 0.72, 0.048, -0.01), true)
  }
  for (const sign of [-1, 1]) {
    seat(sign * 0.404, shape === 'sport' ? -0.423 : -0.49, front, 0.245, true)
    if (rear) seat(sign * (bucket ? 0.29 : 0.444), station, rear, bucket ? 0.258 : 0.213, false)
    if (shape === 'kaddy' || shape === 'verto')
      seat(sign * 0.262, shape === 'kaddy' ? -1.79 : -1.715, rear - 0.012, 0.233, false)
  }
  if (rear && !bucket) seat(0, station, rear - 0.04, 0.208, false)
  const y = 0.89 + baseHeight[shape]
  b.box([0, y - 0.121, 0.572], 1.373, 0.228, 0.47, plastic, 23)
  b.box([0, 0.39, -0.538], 1.34, 0.195, 1.94, plastic, 23)
  if (shape === 'sport') b.box([0, 0.775, -0.705], 1.21, 0.62, 0.087, plastic, 23)
  b.box([0, p.height - p.front_drop - 0.088, p.crown - 0.128], 0.242, 0.074, 0.036, plastic, 23)
  const wheel = steeringPose(shape),
    [w, l] = dimensions[shape]
  const rim = (i: number, r: number): Point => {
    const a = (i * Math.PI) / 8,
      h = Math.sin(a) * r
    return [
      wheel.x + (Math.cos(a) * r) / w,
      wheel.y + h * Math.cos(wheel.angle),
      wheel.z + (h * Math.sin(wheel.angle)) / l,
    ]
  }
  for (let i = 0; i < 16; i++)
    b.quad(rim(i, 0.19), rim(i + 1, 0.19), rim(i + 1, 0.155), rim(i, 0.155), plastic, 23)
  b.box([wheel.x, wheel.y, wheel.z], 0.348 / w, 0.038, 0.032, plastic, 23)
  b.box([wheel.x, wheel.y, wheel.z], 0.136 / w, 0.107, 0.064, plastic, 23)
  return b
}
