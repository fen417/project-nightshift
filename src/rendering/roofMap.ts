import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Scene } from '@babylonjs/core/scene'
import { roofBottom, roofLeft, roofs, roofSize } from '../../shared/shelter'

export const roofLibrary = `
uniform sampler2D overhangs;
vec2 cover(vec2 p){
  return texture2D(overhangs,(p-vec2(${roofLeft}.,${roofBottom}.))/${roofSize}.).rg;
}
`
export function roofTextureSize(tier: number, max: number) {
  return tier === 0 || max < roofSize ? roofSize / 2 : roofSize
}
// Physics always samples the original one-metre grid. On Low retain area
// coverage at roof edges using a two-metre box filter on upload.
export function roofMap(scene: Scene, size = roofSize) {
  let data = roofs
  if (size !== roofSize) {
    const row = roofSize * 2
    data = new Uint8Array(size * size * 2)
    for (let z = 0, j = 0; z < size; z++)
      for (let x = 0; x < size; x++) {
        const i = z * row * 2 + x * 4
        for (let k = i; k <= i + 1; k++)
          data[j++] = (roofs[k] + roofs[k + 2] + roofs[k + row] + roofs[k + row + 2] + 2) >>> 2
      }
  }
  const t = new RawTexture(
    data,
    size,
    size,
    Constants.TEXTUREFORMAT_RG,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
  )
  t.anisotropicFilteringLevel = 1
  t.name = 'Liora · rain cover'
  t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
  return t
}
