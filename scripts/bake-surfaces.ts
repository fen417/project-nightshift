// Build-only small, exact probe/skyline atlases. No GPU/readback/asset changes;
// use the identical authored base geometry and lamp placements as the client.
import '@babylonjs/core/Meshes/instancedMesh'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
import { buildCity } from '../src/rendering/city'
import { GroundLight } from '../src/rendering/groundLight'
import { bakeSurface } from '../src/rendering/surfaceBake'
import { packSurfaceProbes, unpackSurfaceProbes } from '../src/rendering/surfacePack'
import { bakeReflections } from './bake-reflection'
import { bakeBounce } from './bake-bounce'
import { withGantryLights } from '../src/rendering/gantryLights'
import { worldProbeWalls } from '../src/rendering/skylineBake'

export function bakeSurfaceFiles(version: string) {
  const dir = resolve('dist', 'surfaces', version)
  mkdirSync(dir, { recursive: true })
  const engine = new NullEngine(), scene = new Scene(engine)
  const materials = Array.from({ length: 5 }, (_, i) => new StandardMaterial('bake' + i, scene) as unknown as ShaderMaterial)
  try {
    // Only the authored light placements matter, not the ground atlas pixels.
    const light = new GroundLight(1)
    const city=buildCity(scene, materials[0], materials[1], materials[2], materials[3], light, materials[4])
    const walls = worldProbeWalls(scene)
    const axes:number[]=[]
    const sources=withGantryLights(light.lamps.directSources(axes),city.gantryIds(),3)
    const reflection=bakeReflections(walls.walls,sources,axes)
    const spec=gzipSync(reflection.pixels,{level:8})
    writeFileSync(resolve(dir,'reflect.nsg'),spec)
    console.log(JSON.stringify({reflectionBytes:spec.length,litDirections:reflection.lit}))
    const bounce=bakeBounce(walls.walls,sources)
    const file=gzipSync(bounce.pixels,{level:8})
    writeFileSync(resolve(dir,'bounce.nsg'),file)
    console.log(JSON.stringify({bounceBytes:file.length,lit:bounce.lit,peak:bounce.peak,patches:bounce.patches}))
    let bytes = 0
    for (const cells of [48, 96, 192]) {
      const job = { size: 0, cells, lamps: light.lamps.snapshot(true), ...walls }
      const maps = bakeSurface(job), pack = packSurfaceProbes(job, maps)
      const restored = unpackSurfaceProbes(pack.buffer, job)
      if (Buffer.compare(Buffer.from(restored.probes!), Buffer.from(maps.probes!)) ||
          Buffer.compare(Buffer.from(restored.skyline!), Buffer.from(maps.skyline!))) throw Error('probe roundtrip')
      const zipped = gzipSync(pack, { level: 8 })
      writeFileSync(resolve(dir, cells + '.nsg'), zipped)
      bytes += zipped.length
    }
    console.log(JSON.stringify({ surfacePacks: 3, compressed: bytes, lamps: light.lamps.snapshot().length / 4, wallSegments: walls.facades.length }))
  } finally {
    scene.dispose()
    engine.dispose()
  }
}
