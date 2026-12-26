// Bake the same deterministic art callbacks used by the runtime fallback. No GPU, no world/physics mutation.
import { mkdirSync, writeFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { Batch, packedNormals } from '../src/rendering/geometry'
import type { DetailRecipe } from '../src/rendering/detailStream'
import { detailTile, unpackTile } from '../src/rendering/detailPack'
import { roads } from '../shared/roads'
import { registerLumen } from '../src/rendering/scenery/lumenQuarter'
import { registerOuterFacadeProfiles } from '../src/rendering/scenery/facadeDistricts'
import { isLumenRoad } from '../shared/lumen'
import { registerCityDetail } from '../src/rendering/scenery/urbanDetail'
import { registerCoast, registerQuayLot } from '../src/rendering/scenery/coastalRemaster'
import { registerVectorDetail } from '../src/rendering/scenery/vectorDetail'
import { registerFoundryDetail } from '../src/rendering/scenery/foundryDetail'
import { observatory } from '../src/rendering/scenery/observatory'
import { registerWindDetail } from '../src/rendering/scenery/windViaduct'
import { quarryDetail } from '../src/rendering/scenery/worksQuarry'
import { lot, frontageLotSeed } from '../src/rendering/streetscape'
import { registerRoadsideHardware } from '../src/rendering/scenery/roadsideHardware'
export function collectRecipes() {
  const all: DetailRecipe[] = [],
    ctx = { detail: (r: DetailRecipe) => all.push(r), far: () => {} }
  const urban = registerCityDetail(ctx)
  registerLumen({ detail: ctx.detail })
  registerOuterFacadeProfiles(ctx)
  registerCoast(ctx)
  registerRoadsideHardware(ctx)
  registerVectorDetail(ctx)
  registerFoundryDetail(ctx)
  observatory(ctx)
  registerWindDetail(ctx)
  quarryDetail(ctx)
  for (const [ri, r] of roads.entries()) {
    // Lumen registers its own recipes; the new old-city links still have normal street lots.
    if (isLumenRoad(ri)) continue
    for (let s = 0; s < r.length; s += 24)
      for (const side of [-1, 1]) {
        const kind = lot(new Batch(), ri, s, side, urban)
        if (kind === 'crane' || kind === 'port')
          registerQuayLot(ctx, ri, s, side, kind, frontageLotSeed(ri, s, side))
      }
  }
  return all
}
// NSL2 stores the original RGB bytes plus a lossless material code.
// Keep in sync with the DISTRICT decoder in shaders.ts.
const subtags = [12.0625, 14.125, 22.25, 29.984375, 30.015625]
function packColors(colors: number[]) {
  const out = new Uint8Array(colors.length)
  for (let i = 0; i < colors.length; i += 4) {
    for (let j = i; j < i+3; j++) {
      const c = colors[j]*255
      if (!(c >= 0 && c <= 255 && Math.abs(c-Math.round(c)) < .0001)) throw Error('non-byte district colour '+c)
      out[j] = Math.round(c)
    }
    const k = colors[i+3]
    if (Number.isInteger(k) && k >= 0 && k <= 88) out[i+3] = 160+k
    else {
      const code = subtags.indexOf(k)
      if (code < 0) throw Error('unmapped district tag '+k)
      out[i+3] = 249+code
    }
  }
  return out
}
export function encodeTile(recipes: DetailRecipe[]) {
  const table: unknown[] = [],
    payload: Buffer[] = []
  for (const r of recipes) {
    const b = new Batch(),
      g = new Batch()
    r.build(b, g)
    table.push([r.id, b.pos.length / 3, b.idx.length, g.pos.length / 3, g.idx.length])
    for (const m of [b, g]) {
      if (!m.idx.length) continue
      const idx = m.pos.length / 3 < 65536 ? new Uint16Array(m.idx) : new Uint32Array(m.idx)
      for (const a of [
        new Float32Array(m.pos),
        packedNormals(m.norm),
        new Float32Array(m.uv),
        packColors(m.col),
        idx,
      ])
        payload.push(Buffer.from(a.buffer, a.byteOffset, a.byteLength))
      if (idx.byteLength % 4) payload.push(Buffer.alloc(4 - (idx.byteLength % 4)))
    }
  }
  const text = Buffer.from(JSON.stringify(table)),
    header = Buffer.alloc(8 + ((text.length + 3) & ~3))
  header.writeUInt32LE(0x324c534e, 0)
  header.writeUInt32LE(text.length, 4)
  text.copy(header, 8)
  return Buffer.concat([header, ...payload])
}
if (process.argv[1]?.endsWith('bake-districts.ts')) {
  const version = JSON.parse(readFileSync('package.json', 'utf8')).version
  const dir = resolve('dist', 'districts', version)
  mkdirSync(dir, { recursive: true })
  const recipes = collectRecipes(),
    ids = new Set<string>(),
    tiles = new Map<string, DetailRecipe[]>()
  for (const r of recipes) {
    if (ids.has(r.id)) throw Error('duplicate ' + r.id)
    ids.add(r.id)
    const key = detailTile(r)
    if (!tiles.has(key)) tiles.set(key, [])
    tiles.get(key)!.push(r)
  }
  let size = 0,
    max = 0
  for (const [key, rs] of tiles) {
    const raw = encodeTile(rs)
    const decoded = unpackTile(Uint8Array.from(raw).buffer)
    if (decoded.size !== rs.length) throw Error('missing district')
    const gz = gzipSync(raw, { level: 8 })
    writeFileSync(resolve(dir, key + '.nsg'), gz)
    size += gz.length
    max = Math.max(max, gz.length)
  }
  console.log(JSON.stringify({ recipes: recipes.length, tiles: tiles.size, compressed: size, largest: max }))
  // Do not load the build-only NullEngine for callers importing encodeTile/collectRecipes in tests.
  const { bakeSurfaceFiles } = await import('./bake-surfaces')
  bakeSurfaceFiles(version)
}
