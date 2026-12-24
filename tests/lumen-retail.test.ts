import test from 'node:test'
import assert from 'node:assert/strict'
import { lumenBlocks, lumenHalfX, lumenHalfZ, lumenX, lumenZ } from '../shared/lumen'
import { lumenParcels } from '../shared/lumenParcels'
import { Batch } from '../src/rendering/geometry'
import { retailBays, tenants } from '../src/rendering/scenery/lumenRetailDesign'
import { registerDistrictRetail } from '../src/rendering/scenery/retailArcade'
import type { DetailRecipe } from '../src/rendering/detailStream'
import { GroundLight } from '../src/rendering/groundLight'

test('Lumen retail uses reachable shop slots, original signs, real fixture positions and additive street LODs', () => {
  const parcels = lumenParcels(lumenBlocks),
    bays = parcels.flatMap(retailBays),
    shops = bays.filter((b) => !b.service)
  assert.equal(new Set(shops.map((b) => b.t.use)).size, tenants.length)
  assert.ok(new Set(shops.map((b) => b.t.word)).size > 42)
  assert.ok(bays.filter((b) => b.service).length >= 8)
  assert.ok(bays.filter((b) => b.shelter).length >= 2)
  assert.ok(parcels.some((p) => p.forecourt >= 6))
  const recipes: DetailRecipe[] = [],
    resident: string[] = []
  const light = new GroundLight(16),
    totals = [0, 0, 0, 0]
  let nearest = Infinity,
    worst = 0,
    residentBytes = 0,
    worstRecipeBytes = 0
  const measure = (b: Batch, r?: DetailRecipe) => {
    assert.ok(b.pos.length % 12 === 0)
    assert.ok((b.pos.length / 3) * 4 === b.col.length)
    for (let i = 0; i < b.pos.length; i += 3) {
      const x = b.pos[i],
        y = b.pos[i + 1],
        z = b.pos[i + 2]
      assert.ok(Number.isFinite(x + y + z))
      // Roads in the grid are axis aligned; measuring against their infinite
      // extensions also protects the two gateway approaches and corner mouths.
      const edgeX = Math.min(...lumenX.map((v, j) => Math.abs(x - v) - lumenHalfX[j]))
      const edgeZ = Math.min(...lumenZ.map((v, j) => Math.abs(z - v) - lumenHalfZ[j]))
      nearest = Math.min(nearest, edgeX, edgeZ)
      assert.ok(edgeX >= 1.05 && edgeZ >= 1.05, (r?.id ?? 'base') + ' intersects a curb: ' + [x, z])
      if (r) assert.ok(Math.hypot(x - r.x, z - r.z) < r.radius, r.id + ' escapes streaming sphere')
      assert.ok(y > 3.38 && y < 8.2)
    }
    return (b.pos.length / 3) * 32 + b.idx.length * 2
  }
  registerDistrictRetail(
    {
      detail: (r) => recipes.push(r),
      light,
      far: (b, id, g) => {
        assert.ok(!g)
        resident.push(id)
        totals[0] += b.idx.length / 3
        residentBytes += measure(b)
      },
    },
    parcels,
  )
  assert.equal(resident.length, 30) // garden-only block has no retail
  assert.equal(new Set(recipes.map((r) => r.id)).size, recipes.length)
  assert.ok(light.lamps.snapshot().length / 4 >= 30 && light.lamps.snapshot().length / 4 <= 34)
  for (const r of recipes) {
    const b = new Batch(),
      glow = new Batch()
    r.build(b, glow)
    assert.equal(glow.pos.length, 0, 'one opaque batch per cell')
    worstRecipeBytes = Math.max(worstRecipeBytes, measure(b, r))
    const n = b.idx.length / 3
    worst = Math.max(n, worst)
    totals[r.minTier] += n
  }
  assert.ok(totals.every((v) => v > 0))
  assert.ok(worst < 15000)
  assert.ok(residentBytes < 8 * 1024 * 1024 && worstRecipeBytes < 1.6 * 1024 * 1024)
  console.log(
    'Lumen retail QA: parcels/bays/occupied/service/shelters',
    parcels.length,
    bays.length,
    shops.length,
    bays.length - shops.length,
    bays.filter((b) => b.shelter).length,
    'room types / sign identities',
    new Set(shops.map((b) => b.t.use)).size,
    new Set(shops.map((b) => b.t.word)).size,
    'local analytic strips',
    light.lamps.snapshot().length / 4,
    'recipes',
    recipes.length,
    'resident/medium/high/ultra additive possible triangles',
    totals.join('/'),
    'largest single recipe',
    worst,
    'resident packed MiB',
    (residentBytes / 2 ** 20).toFixed(2),
    'largest recipe MiB',
    (worstRecipeBytes / 2 ** 20).toFixed(2),
    'min curb clearance',
    nearest.toFixed(3),
  )
  for (const [r, c] of [
    [1, 2],
    [2, 3],
    [0, 1],
  ]) {
    const b = shops.find(
      (b) => b.parcel.row === r && b.parcel.col === c && b.parcel.side === 'north' && b.parcel.index === 1,
    )!
    assert.ok(b)
    console.log(
      'driver-side retail anchor',
      b.t.word,
      b.front.x.toFixed(1),
      b.front.z.toFixed(1),
      'street',
      b.parcel.block,
    )
  }
})
