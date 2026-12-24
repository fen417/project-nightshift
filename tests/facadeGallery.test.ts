import test from 'node:test'
import assert from 'node:assert/strict'
import { roads, ground } from '../shared/roads'
import { roadCouldBeCloser } from '../shared/roadBounds'
import { lumenParcels } from '../shared/lumenParcels'
import { lumenBlocks } from '../shared/lumen'
import { lumenStreetParcels, registerLumen } from '../src/rendering/scenery/lumenQuarter'
import { Batch, type Point } from '../src/rendering/geometry'
import { Front } from '../src/rendering/frontage'
import { retailBays } from '../src/rendering/scenery/lumenRetailDesign'
import { buildRetailBayShell, registerDistrictRetail } from '../src/rendering/scenery/retailArcade'
import {
  galleryRoom,
  galleryReveal,
  recessedEntry,
  galleryCanopy,
  galleryStreet,
} from '../src/rendering/scenery/facadeGallery'
import { mirageHotel } from '../src/rendering/scenery/mirage'
import { resortLots } from '../src/rendering/scenery/coastalResort'
import { registerCoast } from '../src/rendering/scenery/coastalRemaster'
import { collectRecipes, encodeTile } from '../scripts/bake-districts'
import type { DetailRecipe } from '../src/rendering/detailStream'
import { unpackTile } from '../src/rendering/detailPack'
import { DetailStream } from '../src/rendering/detailStream'

const parcels = lumenParcels(lumenBlocks),
  bays = parcels.flatMap(retailBays).filter((b) => !b.service && galleryStreet(b.parcel))
const pos = (b: Batch, i: number): Point => [b.pos[3 * i], b.pos[3 * i + 1], b.pos[3 * i + 2]]
// First intersection of a ray cast in frontage-local +Z. Unlike an area or
// alpha metric, this detects an opaque wall accidentally left in the window.
function firstHit(b: Batch, a: Front, x: number, y: number) {
  const c = Math.cos(a.p.yaw),
    s = Math.sin(a.p.yaw),
    local = (i: number): Point => {
      const [X, Y, Z] = pos(b, i),
        dx = X - a.p.x,
        dz = Z - a.p.z
      return [dx * c - dz * s, Y - a.y, dx * s + dz * c]
    }
  let depth = Infinity
  for (let i = 0; i < b.idx.length; i += 3) {
    const [p, q, r] = b.idx.slice(i, i + 3).map(local),
      det = (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0])
    if (Math.abs(det) < 1e-7) continue
    const u = ((x - p[0]) * (r[1] - p[1]) - (y - p[1]) * (r[0] - p[0])) / det
    const v = ((q[0] - p[0]) * (y - p[1]) - (q[1] - p[1]) * (x - p[0])) / det
    if (u >= -1e-8 && v >= -1e-8 && u + v <= 1 + 1e-8) {
      const z = p[2] + u * (q[2] - p[2]) + v * (r[2] - p[2])
      if (z >= -3.8) depth = Math.min(depth, z)
    }
  }
  return depth
}
test('all revised corridor shells have genuinely deep open windows in Low; Mirage is carved, not a decal', () => {
  const families = new Set<string>()
  for (const b of bays) {
    families.add(galleryStreet(b.parcel)!)
    const mesh = new Batch(),
      a = new Front(mesh, b.front, b.parcel.baseY)
    buildRetailBayShell(a, b)
    for (const angle of [-0.29, 0.21]) {
      const x = -b.w * 0.14 + b.w * angle
      const d = firstHit(mesh, a, x, 2.15)
      assert.ok(d >= 1.8 && d <= 2.42, b.parcel.id + ': ' + d)
    }
  }
  assert.equal(families.size, 3)
  for (const l of resortLots) {
    const b = new Batch(),
      a = new Front(b, { x: -1100, z: l.z, yaw: Math.PI / 2 }, ground(-1100, l.z))
    mirageHotel(a, l)
    for (const side of [-1, 1]) {
      const inner = l.main ? 5.81 : 4.52,
        w = l.width / 2 - inner - 4,
        c = side * (inner + w * 0.5)
      for (const across of [-0.24, 0.24]) {
        const d = firstHit(b, a, c + w * across, 2.85)
        assert.ok(d > 1.8 && d < 2.5, 'hotel ' + l.id + ' blocked opening: ' + d)
      }
    }
  }
  console.log('open display galleries:', bays.length + 2 * resortLots.length)
})
// A recursive disc bound encloses an entire projected triangle. The nearest
// polyline metric is Lipschitz; subdivide only ambiguous ones, so no check is
// restricted to the three vertices. All 54 roads, including new branches.
function verifyMargin(b: Batch) {
  let margin = Infinity
  function audit(p: Point, q: Point, r: Point, depth = 0) {
    const x = (p[0] + q[0] + r[0]) / 3,
      z = (p[2] + q[2] + r[2]) / 3,
      query = { x, z, yaw: 0 }
    const radius = Math.max(...[p, q, r].map((v) => Math.hypot(x - v[0], z - v[2])))
    let safe = 6
    for (const [i, road] of roads.entries())
      if (roadCouldBeCloser(i, query, road.halfWidth + 6 + radius))
        safe = Math.min(safe, road.nearest(query).d - road.halfWidth - radius)
    if (safe >= 1.0) {
      margin = Math.min(margin, safe)
      return
    }
    assert.ok(depth < 7, 'art envelope near pavement: ' + JSON.stringify(query) + ' ' + safe)
    const mid = (a: Point, b: Point): Point => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]
    const a = mid(p, q),
      b = mid(q, r),
      c = mid(r, p)
    audit(p, a, c, depth + 1)
    audit(a, q, b, depth + 1)
    audit(c, b, r, depth + 1)
    audit(a, b, c, depth + 1)
  }
  for (let i = 0; i < b.idx.length; i += 3)
    audit(pos(b, b.idx[i]), pos(b, b.idx[i + 1]), pos(b, b.idx[i + 2]))
  return margin
}
test('showcase gallery additions stay outside every road and use no new batches or unconditional fine LODs', () => {
  const b = new Batch()
  for (const bay of bays) {
    const a = new Front(b, bay.front, bay.parcel.baseY),
      g = galleryStreet(bay.parcel)!
    galleryRoom(a, g, -bay.w * 0.13, bay.w * 0.69, 3.29, 2.25, bay.key)
    galleryReveal(a, g, -bay.w * 0.14, bay.w * 0.68, 0.31, 2.99, 0.04, bay.key)
    recessedEntry(a, bay, g)
    if (g !== 'theatre') galleryCanopy(a, bay, g)
  }
  for (const l of resortLots) {
    const a = new Front(b, { x: -1100, z: l.z, yaw: Math.PI / 2 })
    for (const side of [-1, 1]) {
      const inner = l.main ? 5.81 : 4.52,
        w = l.width / 2 - inner - 4,
        c = side * (inner + w * 0.5)
      galleryRoom(a, 'mirage', c, w, 4.7, 2.28, l.id)
      galleryReveal(a, 'mirage', c, w, 0.22, 4.48, 0.035, l.id)
    }
  }
  const margin = verifyMargin(b)
  assert.ok(margin >= 1)
  console.log(roads.length + ' roads: guaranteed minimum gallery clearance ' + margin.toFixed(3) + ' m')
  const recipes: DetailRecipe[] = []
  registerDistrictRetail({ detail: (r) => recipes.push(r) }, parcels)
  registerCoast({
    detail: (r) => {
      if (r.id.startsWith('mirage-')) recipes.push(r)
    },
  })
  assert.equal(recipes.length, 452)
  const stream = new DetailStream(() => {
    throw Error('Low built fine facade detail')
  })
  for (const r of recipes) stream.register(r)
  for (const r of recipes) stream.update(r.x, r.z, 0, 1000)
  assert.equal(stream.stats().resident, 0)
})

test('runtime/baked gallery recipes produce the same geometry and upload counts', () => {
  const rs: DetailRecipe[] = []
  // Use the actual registration path (physical parcel reservations included),
  // and require identical retail recipe IDs in the production bake, not just a
  // subset that happens to survive the service passages.
  registerLumen({ detail: (r) => { if(r.id.startsWith('lumen-retail-')) rs.push(r) } })
  const physical: DetailRecipe[]=[]
  registerDistrictRetail({ detail: (r)=>physical.push(r) }, lumenStreetParcels())
  assert.deepEqual(rs.map(r=>r.id),physical.map(r=>r.id))
  assert.equal(parcels.length-lumenStreetParcels().length,5)
  registerCoast({
    detail: (r) => {
      if (r.id.startsWith('mirage-')) rs.push(r)
    },
  })
  const baked = new Map(collectRecipes().map((r) => [r.id, r]))
  assert.deepEqual(
    rs.filter(r=>r.id.startsWith('lumen-retail-')).map(r=>r.id).sort(),
    [...baked.keys()].filter(id=>id.startsWith('lumen-retail-')).sort(),
  )
  // Compare all revised packs in bounded chunks, using the exact encoder
  // that production npm run build runs, not an alternate triangle estimator.
  for (let i = 0; i < rs.length; i += 24) {
    const group = rs.slice(i, i + 24),
      other = group.map((r) => baked.get(r.id)!)
    assert.ok(other.every(Boolean))
    for (const [j, r] of group.entries())
      assert.deepEqual(
        [r.x, r.z, r.radius, r.minTier, r.reach],
        [other[j].x, other[j].z, other[j].radius, other[j].minTier, other[j].reach],
      )
    const x = encodeTile(group),
      y = encodeTile(other)
    assert.equal(x.compare(y), 0)
    assert.equal(unpackTile(Uint8Array.from(x).buffer).size, group.length)
  }
})
