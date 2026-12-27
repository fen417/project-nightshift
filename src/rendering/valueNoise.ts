import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'

// A single R8 page of the existing lattice hash. The first half of each
// axis is positive, the second negative so the origin is continuous too.
// Only smooth fields use this table. Alpha tests, window IDs, lane markings,
// film grain and LOD dissolves still use their original non-repeating hash.
export function valueNoise(scene: Scene) {
  const size = 256
  const pixels = new Uint8Array(size * size)
  const f = Math.fround
  const fract = (x: number) => f(x - Math.floor(x))
  const a = f(0.1031),
    b = f(0.103),
    c = f(0.0973),
    d = f(33.33)
  for (let row = 0; row < size; row++) {
    const y = row < size / 2 ? row : row - size
    const v = fract(f(y * b))
    for (let col = 0; col < size; col++) {
      const x = col < size / 2 ? col : col - size
      const u = fract(f(x * a)),
        w = fract(f(x * c))
      const t = f(f(f(u * f(v + d)) + f(v * f(w + d))) + f(w * f(u + d)))
      pixels[row * size + col] = Math.round(255 * fract(f(f(f(u + t) + f(v + t)) * f(w + t))))
    }
  }
  const tex = new RawTexture(
    pixels,
    size,
    size,
    Constants.TEXTUREFORMAT_RED,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
  )
  tex.name = 'Liora · value noise'
  tex.anisotropicFilteringLevel = 1
  tex.wrapU = tex.wrapV = Constants.TEXTURE_WRAP_ADDRESSMODE
  return tex
}
