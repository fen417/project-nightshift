import { lampColour } from './nightPhotometry'
import { StreetLights } from './streetLights'
import type { Scene } from '@babylonjs/core/scene'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Pose } from '../../shared/roads'

import { lightSpan as span, roofLeft as left, roofBottom as bottom } from '../../shared/shelter'

export const lightSize = 2304
export const atlasSize = (tier: number, max: number) => Math.min(max, [1152, 1664, lightSize, 3328][tier])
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
  pixels: Uint8Array
  private stamps: number[] = []
  constructor(public size = lightSize, public photographic = false) {
    this.lamps.photographic = photographic
    this.pixels = new Uint8Array(size * size * 4)
  }
  resize(size: number, photographic = this.photographic) {
    if (size === this.size && photographic === this.photographic) return
    this.lamps.photographic = this.photographic = photographic
    this.size = size
    this.pixels = new Uint8Array(size * size * 4)
    const data = this.stamps
    for (let i = 0; i < data.length; i += 8)
      this.paint(
        { x: data[i], z: data[i + 1], yaw: data[i + 2] },
        data[i + 3],
        data[i + 4],
        data[i + 5],
        data[i + 6],
        data[i + 7],
      )
  }
  spot(p: Pose, width: number, depth: number, color: number, power: number, shade = 0) {
    this.stamps.push(p.x, p.z, p.yaw, width, depth, color, power, shade)
    this.paint(p, width, depth, color, power, shade)
  }
  private paint(p: Pose, width: number, depth: number, color: number, power: number, shade: number) {
    const size = this.size,
      scale = size / span
    const x = (p.x - left) * scale - 0.5,
      z = (p.z - bottom) * scale - 0.5
    const max = Math.max(width, depth) * scale
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    // A real street luminaire has a bright near pool and a softer outer falloff.
    // Stamps are recalculated only on quality changes, never per frame.
    const lamp = this.photographic && color < 0
    color = lampColour(color, this.photographic)
    if (lamp) power *= 1.47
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
        const k = lamp ? f * f * f * (.085 + .915 * f * f * f) : f * f * f,
          idx = (i * size + j) * 4
        this.pixels[idx] = Math.min(255, this.pixels[idx] + r * k + 0.5)
        this.pixels[idx + 1] = Math.min(255, this.pixels[idx + 1] + g * k + 0.5)
        this.pixels[idx + 2] = Math.min(255, this.pixels[idx + 2] + b * k + 0.5)
        this.pixels[idx + 3] = Math.max(this.pixels[idx + 3], Math.min(255, 255 * shade * k))
      }
    }
  }
  texture(scene: Scene) {
    const size = this.size
    const t = RawTexture.CreateRGBATexture(
      this.pixels,
      size,
      size,
      scene,
      false,
      false,
      Constants.TEXTURE_BILINEAR_SAMPLINGMODE,
    )
    t.anisotropicFilteringLevel = 1
    t.name = 'Liora · ground light'
    t.wrapU = t.wrapV = Constants.TEXTURE_CLAMP_ADDRESSMODE
    return t
  }
}
