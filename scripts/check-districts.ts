import assert from 'node:assert/strict'
import { facilityAt, yardAt } from '../shared/curbs'
import { offset, roads } from '../shared/roads'
import { alleyHitsRect } from '../shared/serviceAlleys'
import { Batch } from '../src/rendering/geometry'
import { GroundLight } from '../src/rendering/groundLight'
import { clearance } from '../src/rendering/streetscape'
import { apronBuildings, apronParking } from '../src/rendering/scenery/apron'
import { districtLandmarks, landmarks } from '../src/rendering/scenery/districtLandmarks'
import { neighborhood } from '../src/rendering/scenery/neighborhood'
import { footprints, plots } from '../src/rendering/scenery/neighborhoodPlan'
import { facade, type Site } from '../src/rendering/scenery/plot'
import { Parcel } from '../src/rendering/scenery/urbanPlan'
import { vectorFlight, vectorFlightDuration } from '../src/rendering/scenery/vectorFlight'

// Surveyed addresses must stay valid when a road, bay or shortcut changes.
const sites: Site[] = plots.map(([ri, s, side, setback, kind]) => [ri, s, side, setback, ...footprints[kind]])
sites.push(...landmarks.map(([, site]) => site))
const checked: Parcel[] = []
let closest = Infinity
for (const [ri, s, side, setback, w, d] of sites) {
  const id = [ri, s, side].join('/')
  const p = facade(ri, s, side, setback)
  assert(s >= 0 && s < roads[ri].length, id)
  assert(!facilityAt(ri, s, side, w / 2 + 25) && !yardAt(ri, s, side, w / 2 + 22), id)
  assert(!alleyHitsRect(p, w, d, 5), id)
  const block = new Parcel(p, w, d)
  assert(!checked.some((other) => other.overlap(block) > -0.5), id)
  checked.push(block)
  const nx = Math.ceil(w / 3),
    nz = Math.ceil(d / 3)
  for (let i = 0; i <= nx; i++)
    for (let j = 0; j <= nz; j++) {
      const gap = clearance(offset(p, (i / nx - 0.5) * w, (j / nz) * d))
      assert(gap >= 5, id + ' encroaches on a road or bay')
      closest = Math.min(closest, gap)
    }
}

let vertices = 0
const light = new GroundLight(128)
const far = (b: Batch, name: string) => {
  assert(b.pos.length && b.idx.length && b.pos.every(Number.isFinite) && b.norm.every(Number.isFinite), name)
  vertices += b.pos.length / 3
}
for (let ri = 0; ri < roads.length; ri++) {
  for (let s = 0; s < roads[ri].length; s += 128) {
    const b = new Batch()
    neighborhood(b, light, ri, s)
    if (b.pos.length) far(b, 'block ' + ri + '/' + s)
  }
}
districtLandmarks({ far, light })
let easternWing = 0
for (let t = 0; t <= vectorFlightDuration; t += 0.1) {
  const f = vectorFlight(t)
  if (f.visible && Math.abs(f.z) < 862) easternWing = Math.max(easternWing, f.x + 23)
}
for (const stand of apronParking) {
  assert(stand.x - 22 > easternWing && clearance({ ...stand }) > 22)
}
apronBuildings({
  light,
  far(b, name) {
    far(b, name)
    for (let i = 0; i < b.pos.length; i += 12) {
      for (let j = 0; j < 4; j++) {
        const x = b.pos[i + j * 3],
          z = b.pos[i + j * 3 + 2]
        assert(x > easternWing && (x < 1490 || x > 1512), name + ' on runway or taxiway')
        assert(clearance({ x, z, yaw: 0 }) > 5, name + ' on public road')
      }
    }
  },
})
console.log(
  plots.length,
  'plots,',
  landmarks.length,
  'landmarks,',
  apronParking.length,
  'apron stands, closest verge',
  closest.toFixed(2),
  'm,',
  vertices,
  'vertices',
)
