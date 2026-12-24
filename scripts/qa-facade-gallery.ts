import { gzipSync } from 'node:zlib'
import { collectRecipes, encodeTile } from './bake-districts'
import { registerDistrictRetail } from '../src/rendering/scenery/retailArcade'
import { lumenParcels } from '../shared/lumenParcels'
import { lumenBlocks } from '../shared/lumen'
import { mirageBoulevard } from '../src/rendering/scenery/mirage'
import { GroundLight } from '../src/rendering/groundLight'
import { detailTile } from '../src/rendering/detailPack'
import { Batch } from '../src/rendering/geometry'
import type { DetailRecipe } from '../src/rendering/detailStream'

function report(label: string, filter: (name: string) => boolean, prefix: string) {
  const light = new GroundLight(512),
    recipes: DetailRecipe[] = [],
    base = [0, 0]
  const far = (b: Batch, id: string) => {
    if (filter(id)) {
      base[0]++
      base[1] += b.idx.length / 3
    }
  }
  if (label === 'Lumen')
    registerDistrictRetail({ far, detail: (r) => recipes.push(r), light }, lumenParcels(lumenBlocks))
  else mirageBoulevard({ far, light })
  const rs = collectRecipes().filter((r) => r.id.startsWith(prefix))
  let add = [0, 0, 0],
    bytes = 0,
    peak = 0
  const tiles = new Map<string, DetailRecipe[]>()
  for (const r of rs) {
    const b = new Batch(),
      g = new Batch()
    r.build(b, g)
    add[r.minTier - 1] += (b.idx.length + g.idx.length) / 3
    const key = detailTile(r)
    if (!tiles.has(key)) tiles.set(key, [])
    tiles.get(key)!.push(r)
  }
  for (const tile of tiles.values()) {
    const zipped = gzipSync(encodeTile(tile), { level: 8 }).length
    bytes += zipped
    peak = Math.max(peak, zipped)
  }
  console.log(
    JSON.stringify({
      label,
      baseDraws: base[0],
      baseTriangles: base[1],
      analyticEmitters: light.lamps.snapshot().length / 4,
      streamedRecipes: rs.length,
      tiers: add,
      compressedBytes: bytes,
      largestTile: peak,
    }),
  )
}
report('Lumen', (n) => n.startsWith('Люмен · витрины ·'), 'lumen-retail-')
report('Mirage', (n) => n === 'Мираж · отели', 'mirage-')
