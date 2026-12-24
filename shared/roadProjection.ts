// Immutable XZ bounds, including every spline sample (not just control points).
// Keep station values in the original samples: fork courses can rescale them.
type Point = { x: number; z: number; s: number }
type Box = {
  minX: number
  maxX: number
  minZ: number
  maxZ: number
  begin: number
  end: number
  a: number
  b: number
}
const lowerBound = (b: Box, x: number, z: number) => {
  const dx = Math.max(0, b.minX - x, x - b.maxX)
  const dz = Math.max(0, b.minZ - z, z - b.maxZ)
  return dx * dx + dz * dz
}
export class RoadProjection {
  private readonly boxes: Box[] = []
  private readonly stack: Int32Array

  constructor(private readonly points: Point[]) {
    const build = (begin: number, end: number): number => {
      const b: Box = {
        begin,
        end,
        a: -1,
        b: -1,
        minX: Infinity,
        maxX: -Infinity,
        minZ: Infinity,
        maxZ: -Infinity,
      }
      const id = this.boxes.push(b) - 1
      if (end - begin <= 12) {
        for (let i = begin; i <= end; i++) {
          const p = points[i]
          b.minX = Math.min(b.minX, p.x)
          b.maxX = Math.max(b.maxX, p.x)
          b.minZ = Math.min(b.minZ, p.z)
          b.maxZ = Math.max(b.maxZ, p.z)
        }
      } else {
        const mid = (begin + end) >> 1
        b.a = build(begin, mid)
        b.b = build(mid, end)
        const a = this.boxes[b.a],
          c = this.boxes[b.b]
        b.minX = Math.min(a.minX, c.minX)
        b.maxX = Math.max(a.maxX, c.maxX)
        b.minZ = Math.min(a.minZ, c.minZ)
        b.maxZ = Math.max(a.maxZ, c.maxZ)
      }
      return id
    }
    build(0, points.length - 1)
    // One pending sibling per level; queries are synchronous and have no callbacks.
    this.stack = new Int32Array(2 + Math.ceil(Math.log2(Math.max(1, points.length))))
  }

  project(x: number, z: number) {
    let ds = Infinity,
      station = 0,
      segment = Infinity,
      n = 1
    const stack = this.stack,
      boxes = this.boxes,
      pts = this.points
    stack[0] = 0
    while (n) {
      const b = boxes[stack[--n]]
      if (lowerBound(b, x, z) > ds + 1e-10) continue
      if (b.a >= 0) {
        const da = lowerBound(boxes[b.a], x, z),
          db = lowerBound(boxes[b.b], x, z)
        // Near child first yields a true distance bound for the far subtree.
        if (da <= db) {
          if (db <= ds + 1e-10) stack[n++] = b.b
          if (da <= ds + 1e-10) stack[n++] = b.a
        } else {
          if (da <= ds + 1e-10) stack[n++] = b.a
          if (db <= ds + 1e-10) stack[n++] = b.b
        }
        continue
      }
      for (let i = b.begin + 1; i <= b.end; i++) {
        const a = pts[i - 1],
          c = pts[i]
        const dx = c.x - a.x,
          dz = c.z - a.z
        const t = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)))
        const d = (a.x + t * dx - x) ** 2 + (a.z + t * dz - z) ** 2
        // Seams, vertices and self-crossings keep canonical first-segment wins.
        if (d < ds || (d === ds && i < segment)) {
          segment = i
          ds = d
          station = a.s + (c.s - a.s) * t
        }
      }
    }
    return { s: station, d: Math.sqrt(ds) }
  }
}
