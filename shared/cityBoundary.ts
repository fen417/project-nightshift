import ClipperLib from 'clipper-lib'
import { edge } from './curbs'
import { lumenBendArcs, lumenBends, lumenWalk } from './lumen'
import { mix, roads } from './roads'
import { alleyAt, serviceAlleys } from './serviceAlleys'
import { sidewalkOffset, walkLane } from './sidewalks'

type Point = { x: number; z: number }
export type Wall = { a: Point; b: Point }
const scale = 1000
const integer = (p: Point) => ({ X: Math.round(p.x * scale), Y: Math.round(p.z * scale) })

// Union the complete ribbons, not just their visible curb fragments. Each
// intersection then shares an exact vertex, including shallow Ys, alley
// mouths and roads that continue under another ID. Coordinates are in mm.
function contours() {
  const clip = new ClipperLib.Clipper()
  function add(points: Point[], hole = false) {
    const path = points.map(integer)
    if (ClipperLib.Clipper.Orientation(path) === hole) path.reverse()
    clip.AddPath(path, ClipperLib.PolyType.ptSubject, true)
  }
  for (const [ri, r] of roads.entries()) {
    const sides = [-1, 1].map((side) => {
      const line: Point[] = []
      for (let s = 0; ; s = Math.min(s + 4, r.length)) {
        line.push(r.at(s, edge(ri, s, side) + side * sidewalkOffset(ri, s, side)))
        if (s === r.length) break
      }
      return line
    })
    if (r.loop) {
      const area = (line: Point[]) => Math.abs(ClipperLib.Clipper.Area(line.map(integer)))
      const outer = area(sides[0]) > area(sides[1]) ? 0 : 1
      add(sides[outer])
      add(sides[1 - outer], true)
    } else add(sides[0].concat(sides[1].reverse()))
  }
  for (const a of serviceAlleys)
    add([
      alleyAt(a, 0, -a.width),
      alleyAt(a, a.length, -a.width),
      alleyAt(a, a.length, a.width),
      alleyAt(a, 0, a.width),
    ])
  for (const bend of lumenBends) {
    const arcs = lumenBendArcs.filter((c) => c.bend === bend)
    const rim = (p: Point, q: Point) => ({
      x: mix(p.x, q.x, walkLane / lumenWalk),
      z: mix(p.z, q.z, walkLane / lumenWalk),
    })
    add([bend, rim(arcs[0].a, arcs[0].outerA), ...arcs.map((c) => rim(c.b, c.outerB))])
  }
  const rings: ClipperLib.Paths = []
  const fill = ClipperLib.PolyFillType.pftPositive
  if (!clip.Execute(ClipperLib.ClipType.ctUnion, rings, fill, fill)) throw Error('City boundary union failed')
  return rings
}

const cells = new Map<number, Wall[]>()
const cell = (x: number) => Math.floor(x / 16)
const key = (x: number, z: number) => x * 65536 + z
let walls: Wall[] | undefined
export function cityBoundary() {
  if (walls) return walls
  const rings = contours()
  walls = []
  for (const ring of rings) {
    // Clipping coalesces long, straight edges. Split them again to follow
    // ground height and keep broad-phase and sweep queries local.
    for (let i = 0; i < ring.length; i++) {
      const p = ring[i],
        q = ring[(i + 1) % ring.length]
      const n = Math.ceil(Math.hypot(q.X - p.X, q.Y - p.Y) / (4.5 * scale))
      let a = { x: p.X / scale, z: p.Y / scale }
      for (let j = 1; j <= n; j++) {
        const b = { x: mix(p.X, q.X, j / n) / scale, z: mix(p.Y, q.Y, j / n) / scale }
        const wall = { a, b }
        walls.push(wall)
        for (let x = cell(Math.min(a.x, b.x)); x <= cell(Math.max(a.x, b.x)); x++)
          for (let z = cell(Math.min(a.z, b.z)); z <= cell(Math.max(a.z, b.z)); z++) {
            const k = key(x, z),
              list = cells.get(k) ?? []
            list.push(wall)
            cells.set(k, list)
          }
        a = b
      }
    }
  }
  return walls
}

// Last line of defence if CCD misses a thin face or a jump clears it.
// Positive winding puts drivable space to the left of every directed edge.
// Test only outward crossings, so a separating car can always drive back in.
export function crossedWall(p: Point, q: Point) {
  if (!Number.isFinite(p.x + p.z + q.x + q.z)) return
  const dx = q.x - p.x,
    dz = q.z - p.z
  let first = Infinity,
    hit: Wall | undefined
  for (let x = cell(Math.min(p.x, q.x)); x <= cell(Math.max(p.x, q.x)); x++)
    for (let z = cell(Math.min(p.z, q.z)); z <= cell(Math.max(p.z, q.z)); z++) {
      const list = cells.get(key(x, z))
      if (!list) continue
      for (const wall of list) {
        const { a, b } = wall,
          ex = b.x - a.x,
          ez = b.z - a.z
        const det = dx * ez - dz * ex
        if (det <= 0) continue
        const ax = a.x - p.x,
          az = a.z - p.z
        const t = (ax * ez - az * ex) / det
        if (t < 0 || t > 1 || t >= first) continue
        const u = (ax * dz - az * dx) / det
        if (u >= -1e-8 && u <= 1 + 1e-8) {
          first = t
          hit = wall
        }
      }
    }
  return hit
}
