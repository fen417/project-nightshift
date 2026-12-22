import { StreetLights } from './streetLights'
import type { Scene } from '@babylonjs/core/scene'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Pose } from '../../shared/roads'

import { roofSize as span, roofLeft as left, roofBottom as bottom } from '../../shared/shelter'

export const lightSize = 2304
const size = lightSize,
  scale = size / span
// One continuous atlas shared by every road. UVs do not restart where two
// roads meet. RGB stores light from static fixtures, A is local occlusion.
export const lightLibrary = `
uniform sampler2D groundLight;
vec4 irradiance(vec3 p){
 return texture2D(groundLight,(p.xz-vec2(${left}.,${bottom}.))/${span}.);
}
`
export class GroundLight {
  readonly lamps = new StreetLights()
  readonly pixels = new Uint8Array(size * size * 4)
  spot(p: Pose, width: number, depth: number, color: number, power: number, shade = 0) {
    const x = (p.x - left) * scale - 0.5,
      z = (p.z - bottom) * scale - 0.5
    const max = Math.max(width, depth) * scale
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    const r = (color >> 16) * power,
      g = ((color >> 8) & 255) * power,
      b = (color & 255) * power
    for (let i = Math.max(0, Math.ceil(z - max)); i <= Math.min(size - 1, z + max); i++) {
      for (let j = Math.max(0, Math.ceil(x - max)); j <= Math.min(size - 1, x + max); j++) {
        const dx = j - x,
          dz = i - z
        const u = (dx * c - dz * s) / (width * scale),
          v = (dx * s + dz * c) / (depth * scale)
        const f = 1 - u * u - v * v
        if (f <= 0) continue
        const k = f * f * f,
          idx = (i * size + j) * 4
        this.pixels[idx] = Math.min(255, this.pixels[idx] + r * k + 0.5)
        this.pixels[idx + 1] = Math.min(255, this.pixels[idx + 1] + g * k + 0.5)
        this.pixels[idx + 2] = Math.min(255, this.pixels[idx + 2] + b * k + 0.5)
        this.pixels[idx + 3] = Math.max(this.pixels[idx + 3], Math.min(255, 255 * shade * k))
      }
    }
  }
  texture(scene: Scene) {
    const t = RawTexture.CreateRGBATexture(
      this.pixels,
      size,
      size,
      scene,
      false,
      false,
      Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    )
    t.name = 'Liora · ground light'
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
    return t
  }
}
