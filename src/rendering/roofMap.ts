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
export function roofMap(scene: Scene) {
  const t = new RawTexture(
    roofs,
    roofSize,
    roofSize,
    Constants.TEXTUREFORMAT_RG,
    scene,
    false,
    false,
    Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
  )
  t.name = 'Liora · rain cover'
  t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
  return t
}
