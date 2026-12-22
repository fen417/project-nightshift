import '@babylonjs/core/Meshes/thinInstanceMesh'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { random } from '../../../shared/roads'
import { Batch } from '../geometry'
import { sign } from '../cityAtlas'
import { clearance } from '../streetscape'
import { terrainBed } from './uplands'

const excluded = [
  [155, 1272, 130],
  [-259, 1297, 113],
  [481, 1251, 114],
  [-1109, 1080, 145],
  [804, 1517, 65],
  [977, 1501, 65],
  [1132, 1486, 65],
  [1292, 1348, 65],
  [1397, 1278, 65],
  [1372, 1564, 65],
]

/** Keep the middle distance between rock cuts and the horizon populated.
 * An entire stand clears both sides of every road before jitter is applied. */
export function standSites() {
  const rng = random(95721),
    tiles = new Map<number, number[]>()
  for (let x = -1220; x < 1180; x += 57)
    for (let z = 736; z < 1640; z += 54) {
      const cx = x + 22 * rng(),
        cz = z + 20 * rng()
      if (
        (cx > 675 && cz < 1110) ||
        (cx < -923 && cz < 968) ||
        (cx > -100 && cx < 556 && cz > 1160 && cz < 1330)
      )
        continue
      if (excluded.some(([px, pz, r]) => (cx - px) ** 2 + (cz - pz) ** 2 < r * r)) continue
      const margin = clearance({ x: cx, z: cz, yaw: 0 })
      if (margin < 142 || margin > 460) continue
      const id = Math.floor(cx / 340) * 10 + Math.floor(cz / 340)
      let tile = tiles.get(id)
      if (!tile) {
        tile = []
        tiles.set(id, tile)
      }
      const count = 4 + Math.floor(rng() * 7)
      for (let i = 0; i < count; i++) {
        const angle = i * 2.39996,
          radius = 5.8 * Math.sqrt(i) + rng() * 4
        const xx = cx + radius * Math.sin(angle),
          zz = cz + radius * Math.cos(angle)
        const h = 10 + 11 * rng(),
          yaw = Math.PI * rng(),
          s = Math.sin(yaw) * h,
          c = Math.cos(yaw) * h
        tile.push(c, 0, -s, 0, 0, h, 0, 0, s, 0, c, 0, xx, terrainBed(xx, zz) - 0.36, zz, 1)
      }
    }
  return tiles
}
export function forestLine(
  scene: Scene,
  city: ShaderMaterial,
  register: (m: ReturnType<Batch['mesh']>) => void,
) {
  for (const [key, matrices] of standSites()) {
    const b = new Batch()
    for (const yaw of [0, Math.PI / 2])
      sign(b, { x: 0, z: 0, yaw }, 0.5, 0.57, 52 + (Math.abs(key) % 2), 1, 41)
    const m = b.mesh('Pine ridge · tree line', scene, city)
    m.thinInstanceSetBuffer('matrix', new Float32Array(matrices), 16, true)
    m.thinInstanceRefreshBoundingInfo()
    register(m)
  }
}
