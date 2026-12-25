import { Batch } from '../geometry'

/**
 * A distant block consists of just the large walls and roofs from the fitted
 * parcels. Reuse the exact source corners, primary UVs and colour so paired
 * coverage masks meet without offsets, duplicated lights or shifted windows.
 */
export class BlockShells {
  readonly tiles = new Map<number, Batch>()
  collect(b: Batch, start: number) {
    const { pos, col, uv, norm } = b
    for (let j = start; j < pos.length; j += 12) {
      const i = j / 3,
        k = col[i * 4 + 3]
      // The new steel and gable wood subtags remain in the original
      // opaque proxy family. FP16 has coarser steps above +128, where the
      // old flat base-0 material is sufficient beyond the close scan range.
      const opaque = k === .4375 || k === .3125 ? 0 : k
      if (opaque !== 0 && k !== 1 && k !== 11 && k !== 13 && k !== 22 && k !== 23) continue
      const dx = pos[j + 3] - pos[j],
        dy = pos[j + 4] - pos[j + 1],
        dz = pos[j + 5] - pos[j + 2]
      if (dx * dx + dy * dy + dz * dz < 49) continue
      const ax = pos[j + 9] - pos[j],
        ay = pos[j + 10] - pos[j + 1],
        az = pos[j + 11] - pos[j + 2]
      if (ax * ax + ay * ay + az * az < 49) continue
      const key = Math.floor(pos[j] / 256) * 32 + Math.floor(pos[j + 2] / 256)
      let tile = this.tiles.get(key)
      if (!tile) {
        tile = new Batch()
        this.tiles.set(key, tile)
      }
      const first = tile.pos.length / 3
      for (let n = 0; n < 4; n++) {
        const p = i + n
        tile.pos.push(pos[p * 3], pos[p * 3 + 1], pos[p * 3 + 2])
        tile.norm.push(norm[p * 3], norm[p * 3 + 1], norm[p * 3 + 2])
        tile.uv.push(uv[p * 2], uv[p * 2 + 1])
        // visible() adds another 32. Reserve [128,160) for the skyline.
        tile.col.push(col[p * 4], col[p * 4 + 1], col[p * 4 + 2], opaque + 96)
      }
      tile.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
    }
  }
}
