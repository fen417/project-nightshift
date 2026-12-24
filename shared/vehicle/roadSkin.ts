// Asphalt meshes use a small height stagger to avoid z fighting at crossings.
// Return the top ribbon at a contact point, not the nearest road centre (which
// may be a different height or a gated shoulder). Index once, not per racer.
import { lumenCornerRoad } from '../lumen'
import { sidewalkLift } from '../sidewalks'
import { edge } from '../curbs'
import { serviceAlleyLift } from '../serviceAlleys'
import { clamp, roadLayer, roads } from '../roads'

type Span = {
  x: number
  z: number
  dx: number
  dz: number
  inv: number
  left: number
  right: number
  dl: number
  dr: number
  layer: number
  end: number
}
const cells = new Map<number, Span[]>()
const key = (x: number, z: number) => x * 65536 + z
const cell = (n: number) => Math.floor(n / 24)
let ready = false
function build() {
  ready = true
  for (let i = 1; i < roads.length; i++) {
    const road = roads[i],
      n = Math.ceil(road.length / 8),
      layer = roadLayer(i)
    let p = road.at(0),
      left = -edge(i, 0, -1),
      right = edge(i, 0, 1)
    for (let j = 1; j <= n; j++) {
      const s = (j * road.length) / n,
        q = road.at(s),
        l = -edge(i, s, -1),
        r = edge(i, s, 1)
      const dx = q.x - p.x,
        dz = q.z - p.z,
        len = Math.hypot(dx, dz),
        pad = Math.max(left, right, l, r) + 1
      if (len > 0.001) {
        const span = {
          x: p.x,
          z: p.z,
          dx,
          dz,
          inv: 1 / (len * len),
          left,
          right,
          dl: l - left,
          dr: r - right,
          layer,
          end: road.loop ? 0 : j === 1 ? -1 : j === n ? 1 : 0,
        }
        for (let x = cell(Math.min(p.x, q.x) - pad); x <= cell(Math.max(p.x, q.x) + pad); x++)
          for (let z = cell(Math.min(p.z, q.z) - pad); z <= cell(Math.max(p.z, q.z) + pad); z++) {
            const k = key(x, z),
              list = cells.get(k)
            if (list) list.push(span)
            else cells.set(k, [span])
          }
      }
      p = q
      left = l
      right = r
    }
  }
}
export function pavementLift(x: number, z: number) {
  const walk = sidewalkLift(x,z)
  if (walk !== undefined) return walk
  if (!ready) build()
  const candidates = cells.get(key(cell(x), cell(z)))
  const corner = lumenCornerRoad(x, z)
  let top = Math.max(serviceAlleyLift(x, z), corner < 0 ? 0 : roadLayer(corner))
  if (!candidates) return top
  for (const s of candidates) {
    if (s.layer <= top) continue
    const ax = x - s.x,
      az = z - s.z,
      along = (ax * s.dx + az * s.dz) * s.inv
    if ((s.end === -1 && along < 0) || (s.end === 1 && along > 1)) continue
    const t = clamp(along)
    const dx = ax - t * s.dx,
      dz = az - t * s.dz,
      d2 = dx * dx + dz * dz
    const w = ax * s.dz - az * s.dx < 0 ? s.left + s.dl * t : s.right + s.dr * t
    if (d2 <= w * w) top = s.layer
    // Feather only the outer half metre, without a vertical kick at a seam.
    else if (d2 < (w + 0.5) * (w + 0.5)) {
      const f = 1 - 2 * (Math.sqrt(d2) - w)
      top = Math.max(top, s.layer * f * f * (3 - 2 * f))
    }
  }
  return top
}
