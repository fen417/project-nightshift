// Asphalt meshes use a small height stagger to avoid z fighting at crossings.
// Return the top ribbon at a contact point, not the nearest road centre (which
// may be a different height or a gated shoulder). Index once, not per racer.
import { lumenCornerRoad } from '../lumen'
import { sidewalkLift } from '../sidewalks'
import { edge } from '../curbs'
import { serviceAlleyLift } from '../serviceAlleys'
import { clamp, roadLayer, roads } from '../roads'

type Span = {
  station: number
  length: number
  shoulder: number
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
  // Ring road 0 is flush with ground but its tyres still run on tarmac.
  for (let i = 0; i < roads.length; i++) {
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
        pad = Math.max(left, right, l, r) + 2
      if (len > 0.001) {
        const span = {
          station: ((j - 1) * road.length) / n,
          length: road.length / n,
          shoulder: road.halfWidth - 1.14,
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
// Sample narrow markings over a tyre footprint rather than toggling grip
// at a point. Match the principal centre/edge stripes and lanes in shaders.ts.
function paint(s: Span, station: number, d: number, x: number, z: number) {
  const runway = x > 1525 && Math.abs(z) < 834
  const staging = runway || (x < -1103 && z > -353 && z < 580) || (z < -1250 && x > -513 && x < 518)
  const centre = runway ? (Math.abs((station % 22) - 11) > 6 ? d : 9) : Math.abs(d - 0.14)
  const lane =
    (staging || s.shoulder >= 7.8) && station % 9 < 3.8 ? Math.abs(d - (staging ? 4 : s.shoulder * 0.5)) : 9
  const distance = Math.min(centre, lane, Math.abs(d - s.shoulder))
  return 0.045 * clamp(1 - distance / 0.22)
}
export function pavementLift(x: number, z: number, grip?: Float64Array, wheel = 0) {
  const walk = sidewalkLift(x, z)
  if (walk !== undefined) {
    if (grip) grip[wheel] = 0.925
    return walk
  }
  if (!ready) build()
  const candidates = cells.get(key(cell(x), cell(z)))
  const corner = lumenCornerRoad(x, z)
  const alley = serviceAlleyLift(x, z)
  let top = Math.max(alley, corner < 0 ? 0 : roadLayer(corner))
  // Preserve legal alleys and corner fillets even where no road span exists.
  let coverage = top > 0 ? 1 : 0
  const loose = 0.785
  if (grip) grip[wheel] = alley > 0 ? 0.975 : corner >= 0 ? 1 : loose
  if (!candidates) return top
  for (const s of candidates) {
    if (s.layer <= top && (!grip || coverage === 1)) continue
    const ax = x - s.x,
      az = z - s.z,
      along = (ax * s.dx + az * s.dz) * s.inv
    if ((s.end === -1 && along < 0) || (s.end === 1 && along > 1)) continue
    const t = clamp(along)
    const dx = ax - t * s.dx,
      dz = az - t * s.dz,
      d2 = dx * dx + dz * dz
    const w = ax * s.dz - az * s.dx < 0 ? s.left + s.dl * t : s.right + s.dr * t
    if (grip && d2 < (w + 1.6) ** 2) {
      const d = Math.sqrt(d2)
      const blend = clamp(1 - (d - w) / 1.6)
      if (blend > coverage || (blend === 1 && s.layer > top)) {
        coverage = blend
        const material = 1 - paint(s, s.station + s.length * t, d, x, z)
        grip[wheel] = loose + (material - loose) * blend * blend * (3 - 2 * blend)
      }
    }
    // Sampling grip may also visit a lower ribbon at an overlap; it must
    // never lower the accepted height of the upper surface.
    if (d2 <= w * w) top = Math.max(top, s.layer)
    // Feather only the outer half metre, without a vertical kick at a seam.
    else if (d2 < (w + 0.5) * (w + 0.5)) {
      const f = 1 - 2 * (Math.sqrt(d2) - w)
      top = Math.max(top, s.layer * f * f * (3 - 2 * f))
    }
  }
  return top
}
