// Keep one source of truth for who owns each frontage (shell, fittings and sidewalk).
// All dimensions are metres. In frontage space +Z is into the lot, +X along its face.
import { ground, offset, type Pose } from './roads'

export interface LumenBlockLike {
  id: string
  row: number
  col: number
  x0: number
  x1: number
  z0: number
  z1: number
}
export type BuildingType = 'lantern' | 'blade' | 'terrace' | 'weave' | 'exchange' | 'loft' | 'court'
export type FrontSide = 'north' | 'south' | 'west' | 'east'
export interface LumenParcel {
  id: string
  block: string
  row: number
  col: number
  side: FrontSide
  index: number
  front: Pose
  width: number
  depth: number
  baseY: number
  forecourt: number
  style: BuildingType
  height: number
  seed: number
  shop: boolean
}
const sides: FrontSide[] = ['south', 'north', 'west', 'east']
const hash = (i: number) => {
  i = Math.imul(i ^ (i >>> 16), 0x45d9f3b)
  return (Math.imul(i ^ (i >>> 16), 0x45d9f3b) >>> 0) % 1000003
}
function design(b: LumenBlockLike, side: FrontSide, i: number, seed: number): [BuildingType, number] {
  // Two genuinely distinct landmarks, not a random spire at each junction.
  if (b.row === 1 && b.col === 1 && side === 'north' && i === 1) return ['lantern', 104]
  if (b.row === 1 && b.col === 2 && side === 'east' && i === 0) return ['blade', 88]
  // The new wings change scale by street use, not a fresh roll at each lot.
  if (b.row >= 4 || b.col >= 4) {
    if (b.row === 4 && b.col === 2 && side === 'south' && i === 0) return ['weave', 122]
    if (b.row === 4 && b.col === 3 && side === 'north' && i === 0) return ['blade', 81]
    if (b.col === 5 || (b.col === 4 && b.row === 0))
      return [seed % 3 ? 'loft' : 'exchange', 16.5 + 3.3 * (seed % 4)]
    if (b.col < 2 || b.row === 6) return [seed % 3 ? 'court' : 'terrace', 24.5 + 3.25 * (seed % 6)]
    if (b.row === 5) return [seed % 2 ? 'exchange' : 'loft', 21 + 3.5 * (seed % 5)]
    return [seed % 3 === 1 ? 'weave' : seed % 3 === 0 ? 'blade' : 'terrace', 46 + 3.6 * (seed % 10)]
  }
  const centre = b.col === 1 || b.col === 2
  const artisan = b.row === 2 && b.col === 3
  const plaza = b.row === 1 && b.col === 2 && side === 'north'
  if (artisan || plaza)
    return [seed % 3 === 1 ? 'court' : seed % 3 === 0 ? 'loft' : 'exchange', 14 + 3.3 * (seed % 4)]
  const options: BuildingType[] = centre
    ? ['terrace', 'court', 'blade', 'exchange', 'weave', 'lantern', 'court', 'terrace']
    : ['loft', 'weave', 'exchange', 'court', 'terrace', 'exchange', 'court', 'loft']
  const style = options[seed % options.length]
  const height =
    style === 'lantern' || style === 'blade'
      ? 42 + 3.6 * (seed % 8)
      : style === 'terrace' || style === 'weave'
        ? 26 + 3.45 * (seed % (centre ? 8 : 5))
        : 15.8 + 3.4 * (seed % 5)
  return [style, height]
}
export function lumenParcels(blocks: readonly LumenBlockLike[]): LumenParcel[] {
  const out: LumenParcel[] = []
  for (const b of blocks) {
    const w = b.x1 - b.x0,
      h = b.z1 - b.z0,
      cx = (b.x1 + b.x0) / 2,
      cz = (b.z1 + b.z0) / 2
    // N/S occupy two strips, side parcels only the remaining band. Adjacent
    // lots leave narrow reveals rather than shoving their meshes into each other.
    const d = Math.min(20.6, Math.max(13, h * 0.29))
    for (const [si, side] of sides.entries()) {
      // The opera forecourt opens to Theatrical Line; the garden terraces
      // open to three streets. Their civic architecture owns the free space.
      if ((b.row === 5 && b.col === 3 && side !== 'north') || (b.row === 6 && b.col === 0 && side !== 'east'))
        continue
      const extension = b.row >= 4 || b.col >= 4
      const long = si < 2
      const span = long ? w : h - 2 * d - 1.45
      // Fewer, wider addresses in the hotel, office and converted mill wings.
      const n = extension
        ? long
          ? Math.max(2, Math.round(span / 52))
          : 1
        : long
          ? Math.max(2, Math.min(4, Math.round(span / 32)))
          : span >= 49
            ? 2
            : 1
      const edge: Pose =
        side === 'south'
          ? { x: cx, z: b.z0, yaw: 0 }
          : side === 'north'
            ? { x: cx, z: b.z1, yaw: Math.PI }
            : side === 'west'
              ? { x: b.x0, z: cz, yaw: Math.PI / 2 }
              : { x: b.x1, z: cz, yaw: -Math.PI / 2 }
      const seed0 = 101 + 157 * b.row + 1049 * b.col + 503 * si
      const weights = Array.from({ length: n }, (_, i) => 0.85 + 0.003 * (hash(seed0 + 19 * i) % 101))
      const total = weights.reduce((s, t) => s + t, 0)
      let left = -span / 2 + 0.23
      for (let i = 0; i < n; i++) {
        const pitch = ((span - 0.46) * weights[i]) / total
        const seed = hash(seed0 + 3 + i * 17)
        const forecourt =
          b.row === 1 && b.col === 2 && side === 'north'
            ? i === 1
              ? 6.8
              : 2.2
            : b.row === 4 && b.col === 3 && side === 'north' && i === 0
              ? 4.8
              : 0
        const front = offset(edge, left + pitch / 2, forecourt)
        const [style, height] = design(b, side, i, seed)
        out.push({
          id: b.id + '-' + side + '-' + i,
          block: b.id,
          row: b.row,
          col: b.col,
          side,
          index: i,
          front,
          width: pitch - 0.66,
          depth: (long ? d : Math.min(27, w * 0.31)) - forecourt,
          baseY: ground(front.x, front.z) + 0.202,
          forecourt,
          style,
          height,
          seed,
          shop: !extension || side === 'south' || side === 'north' || (b.col > 1 && b.col < 5),
        })
        left += pitch
      }
    }
  }
  return out
}
