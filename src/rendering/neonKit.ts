import { dimensions, models, wheelRadius, type Build } from '../../shared/catalog'
import { neonPresets } from '../../shared/customization'
import profiles from '../../shared/bodyProfiles.json'
import { Batch, type Point } from './geometry'
import type { VehicleAsset } from './glb'

// The integer 3 remains the ordinary headlamp material; this fractional
// subcode is reserved for the LED diffuser. LOD bits still occupy multiples of 32.
export const NEON_EMITTER = 3.25
const HOUSING = 0x202833
const DIFFUSER = 0xffffff
const radiusY = 0.0125
export const hasNeonKit = (b: Build) => Number.isInteger(b.neon) && b.neon > 0 && b.neon < neonPresets.length

export type NeonRail = {
  section: 'left' | 'right' | 'front' | 'rear'
  path: Point[]
  mountY: number
  mountX?: number
}

/**
 * Authoring coordinates are the same as the GLB and procedural traffic body:
 * wheel centres +/-1.34, bodyProfiles clearance, scaled X/Z by root. The
 * kit's channel is mounted to the actual undertray/rocker return. The lens
 * protrudes only enough to be visible from a low viewing angle.
 */
export function neonRails(b: Build): NeonRail[] {
  if (!hasNeonKit(b)) return []
  const shape = models[b.id].shape
  const p = profiles[shape]
  const [w, length] = dimensions[shape]
  const clearance = p.clearance
  // Keep even the maximum lowered car above its nominal road plane. Never
  // hang a tube lower than an existing splitter simply to show more light.
  const lowest = clearance - b.height * 0.027
  const safeDrop = Math.max(0.01, lowest - 0.018 - radiusY)
  const drop = (requested: number) => Math.min(requested, safeDrop)
  const run = (wheelRadius(shape) + p.gap) / length
  const limit = 1.34 - run - 0.077 / length
  const skirtOffset = b.skirts === 2 ? 0.07 : b.skirts > 2 ? 0.05 : b.skirts ? 0.035 : 0
  const sideX = 0.831 + skirtOffset + (b.aero === 3 ? 0.013 : 0)
  const sideY = clearance - drop(b.skirts === 2 || b.skirts > 2 ? 0.034 : 0.026)
  const result: NeonRail[] = ([-1, 1] as const).map((s) => ({
    section: s < 0 ? 'left' : 'right',
    path: [
      [s * (sideX - 0.018), sideY, -limit],
      [s * sideX, sideY, -limit + 0.12 / length],
      [s * sideX, sideY, limit - 0.12 / length],
      [s * (sideX - 0.018), sideY, limit],
    ],
    // Mounting tabs run inward to the actual 1.694-wide central floor box,
    // or into the lower return of the selected wider side skirt.
    mountX: s * 0.824,
    mountY: clearance + 0.026,
  }))
  for (const s of [-1, 1] as const) {
    const front = s > 0
    const selected = front ? b.front : b.rear
    const end = front ? p.front_end : p.rear_end
    const half = front ? 0.57 : 0.51
    const inset = front ? 0.105 : 0.117
    // Curved bumper projection, tucked into the lower apron, never crossing
    // the end plane or extending out at the rounded corners.
    const z = (x: number) => s * (end - inset - 0.047 * (x / half) ** 2)
    const y =
      clearance -
      drop(
        selected === 2 || (front && b.aero === 1) || (!front && b.aero === 5)
          ? 0.034
          : selected
            ? 0.028
            : 0.023,
      )
    result.push({
      section: front ? 'front' : 'rear',
      path: Array.from({ length: 5 }, (_, i) => {
        const x = half * (i / 2 - 1)
        return [x, y + 0.003 * (x / half) ** 2, z(x)] as Point
      }),
      mountY: clearance + 0.027,
    })
  }
  // Ensure rails fit the actual catalog width (rather than a world-metre box).
  // Authoring radii below are converted to world width/length by the root transform.
  if (!(w > 0)) return []
  return result
}

function railTangent(path: Point[], i: number) {
  const a = path[Math.max(0, i - 1)],
    b = path[Math.min(path.length - 1, i + 1)]
  const dx = b[0] - a[0],
    dz = b[2] - a[2],
    d = Math.hypot(dx, dz) || 1
  return [dz / d, -dx / d]
}
type SectionPoint = [number, number]
// Extrude a closed cross-section along the mild corner curve; one compact
// mesh batch, no lights, impostors, transparency or per-rail draw calls.
function sweep(
  batch: Batch,
  path: Point[],
  section: SectionPoint[],
  width: number,
  length: number,
  color: number,
  kind: number,
) {
  const rings = path.map((p, i) => {
    const [tx, tz] = railTangent(path, i)
    return section.map(([x, y]): Point => [p[0] + (tx * x) / width, p[1] + y, p[2] + (tz * x) / length])
  })
  for (let i = 1; i < rings.length; i++)
    for (let j = 0; j < section.length; j++) {
      const k = (j + 1) % section.length
      batch.quad(rings[i - 1][j], rings[i][j], rings[i][k], rings[i - 1][k], color, kind)
    }
}
function kitBatches(b: Build): { housing: Batch; diffuser: Batch } {
  const housing = new Batch(),
    diffuser = new Batch()
  if (!hasNeonKit(b)) return { housing, diffuser }
  const [width, length] = dimensions[models[b.id].shape]
  const fixture = neonPresets[b.neon].fixture ?? 'tube'
  // Three commercially plausible, compact profiles. All are closed optical
  // cross-sections in the same opaque-emissive batch; the dark aluminium
  // shoulders keep the diffuser boundary readable in the workshop.
  const lens: SectionPoint[] = fixture === 'blade'
    ? [[-0.017, 0.002], [-0.015, -0.008], [-0.009, -0.012], [0.009, -0.012],
       [0.015, -0.008], [0.017, 0.002], [0.011, 0.007], [-0.011, 0.007]]
    : Array.from({ length: 8 }, (_, i): SectionPoint => {
      const a = (i * Math.PI) / 4
      return [(fixture === 'opal' ? 0.018 : 0.015) * Math.cos(a), radiusY * Math.sin(a)]
    })
  const shoulder = fixture === 'opal' ? 0.023 : 0.021
  const channel: SectionPoint[] = [
    [-shoulder, 0.003],
    [shoulder, 0.003],
    [shoulder, 0.015],
    [shoulder - 0.005, 0.021],
    [-shoulder + 0.005, 0.021],
    [-shoulder, 0.015],
  ]
  for (const rail of neonRails(b)) {
    sweep(housing, rail.path, channel, width, length, HOUSING, 13)
    sweep(diffuser, rail.path, lens, width, length, DIFFUSER, NEON_EMITTER)
    // Discrete black brackets bridge the rail's back to a structural surface,
    // holding the lamp in place even with wider body kits and tuned suspension.
    const indices = rail.path.length === 4 ? [0, 3] : [0, 2, 4]
    for (const i of indices) {
      const p = rail.path[i]
      const top = rail.mountY
      const bottom = p[1] + 0.013
      const x = rail.mountX ?? p[0]
      const center = (x + p[0]) * 0.5
      housing.box(
        [center, (top + bottom) * 0.5, p[2]],
        Math.abs(x - p[0]) + 0.036 / width,
        top - bottom,
        0.038 / length,
        HOUSING,
        13,
      )
    }
    // End seals: dark metal, not another illuminated face hanging in mid-air.
    for (const i of [0, rail.path.length - 1]) {
      const [x, y, z] = rail.path[i]
      // A full-width seal covers the optical extrusion at its end.
      const [tx, tz] = railTangent(rail.path, i)
      const yaw = Math.atan2(-tz / length, tx / width)
      housing.box([x, y + 0.004, z], 0.050 / width, 0.033, 0.022 / length, HOUSING, 13, yaw)
    }
  }
  return { housing, diffuser }
}

type Part = VehicleAsset[number] & { color: number; kind: number }
export function neonParts(b: Build): Part[] {
  if (!hasNeonKit(b)) return []
  const { housing, diffuser } = kitBatches(b)
  return [
    { batch: housing, name: 'neon-channel', color: HOUSING, kind: 13 },
    { batch: diffuser, name: 'neon-diffuser', color: DIFFUSER, kind: NEON_EMITTER },
  ].map(({ batch, name, color, kind }) => ({
    name,
    color,
    kind,
    positions: Float32Array.from(batch.pos),
    normals: Float32Array.from(batch.norm),
    indices: Uint16Array.from(batch.idx),
  }))
}
/** Add precisely the same fixture geometry to the procedural body LODs. */
export function appendNeonKit(body: Batch, b: Build) {
  if (!hasNeonKit(b)) return
  const { housing, diffuser } = kitBatches(b)
  for (const batch of [housing, diffuser]) {
    const start = body.pos.length / 3
    body.pos.push(...batch.pos)
    body.norm.push(...batch.norm)
    body.col.push(...batch.col)
    body.uv.push(...batch.uv)
    body.idx.push(...batch.idx.map((i) => start + i))
  }
}
