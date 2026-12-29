import { lampColour } from './nightPhotometry'
import { StreetLights } from './streetLights'
import type { Scene } from '@babylonjs/core/scene'
import { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import { Constants } from '@babylonjs/core/Engines/constants'
import type { Pose } from '../../shared/roads'
import type { Breakable } from '../../shared/police/sites'
import { FootprintGrid } from './spatialVisibility'
import type { ThinEngine } from '@babylonjs/core/Engines/thinEngine'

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
  private owners = new Map<number, number>()
  private visibility = new Map<number, (on: boolean) => void>()
  private source?: readonly Breakable[]
  private fixtures: Breakable[] = []
  private changes: number[] = []
  private tiles?: FootprintGrid<number>
  private byLamp = new Map<number, number[]>()
  private dirty = new Set<number>()
  constructor(public size = lightSize, public photographic = false) {
    this.lamps.photographic = photographic
    this.pixels = new Uint8Array(size * size * 4)
  }
  // A socket owns the geometry callback, the painted pool and any strips
  // used for highlights. All are restored together on restart or replay.
  fixture(id: number, emit: () => void, visible?: (on: boolean) => void) {
    if (visible) this.visibility.set(id, visible)
    this.lamps.fixture = id
    try {
      emit()
    } finally {
      this.lamps.fixture = undefined
    }
  }

  sync(objects: readonly Breakable[] | undefined, texture: Pick<RawTexture, 'getInternalTexture'>) {
    const off = this.lamps.off, changes = this.changes
    changes.length = 0
    if (objects !== this.source) {
      this.source = objects
      this.fixtures = objects?.filter(o => o.site?.lamp) ?? []
      const keep = new Set(this.fixtures.filter(o => o.closed || o.broken >= 0).map(o => o.site!.lamp!.id))
      for (const id of off) if (!keep.has(id)) {
        off.delete(id)
        changes.push(id)
      }
    }
    for (const o of this.fixtures) {
      const id = o.site!.lamp!.id, dark = !!o.closed || o.broken >= 0
      if (off.has(id) === dark) continue
      if (dark) off.add(id)
      else off.delete(id)
      changes.push(id)
    }
    if (!changes.length) return changes
    // Build a sparse index once, only if a fixture was actually removed.
    // Repaint overlapping stamps in their original order (saturated RGB
    // and max occlusion cannot be reversed by subtracting one light).
    const tile = 16, size = this.size, scale = size / span
    if (!this.tiles) {
      this.tiles = new FootprintGrid(tile)
      const data = this.stamps
      for (let i = 0; i < data.length; i += 8) {
        const x = (data[i] - left) * scale - 0.5, z = (data[i + 1] - bottom) * scale - 0.5
        const radius = Math.max(data[i + 3], data[i + 4]) * scale
        this.tiles.insert(i, x - radius, z - radius, x + radius, z + radius)
        const id = this.owners.get(i)
        if (id === undefined) continue
        const list = this.byLamp.get(id) ?? []
        for (let u = Math.max(0, Math.floor((x - radius) / tile)); u * tile <= x + radius && u * tile < size; u++)
          for (let v = Math.max(0, Math.floor((z - radius) / tile)); v * tile <= z + radius && v * tile < size; v++)
            list.push((v * size + u) * tile)
        this.byLamp.set(id, list)
      }
    }
    for (const id of changes) {
      this.visibility.get(id)?.(!off.has(id))
      for (const at of this.byLamp.get(id) ?? []) this.dirty.add(at)
    }
    const internal = texture.getInternalTexture()
    for (const at of this.dirty) {
      const x = at % size, z = Math.floor(at / size)
      const width = Math.min(size - x, tile), height = Math.min(size - z, tile)
      for (let j = 0; j < height; j++) this.pixels.fill(0, (at + j * size) * 4, (at + j * size + width) * 4)
      for (const i of this.tiles.at(x, z)) this.restore(i, x, z, x + width, z + height)
      if (!internal) continue
      const block = new Uint8Array(width * height * 4)
      for (let j = 0; j < height; j++) {
        const k = (at + j * size) * 4
        block.set(this.pixels.subarray(k, k + width * 4), j * width * 4)
      }
      const engine = internal.getEngine() as ThinEngine
      engine.updateTextureData(internal, block, x, z, width, height)
    }
    this.dirty.clear()
    return changes
  }

  private restore(i: number, x = 0, z = 0, right = this.size, end = this.size) {
    const data = this.stamps, id = this.owners.get(i)
    if (id !== undefined && this.lamps.off.has(id)) return
    this.paint(
      { x: data[i], z: data[i + 1], yaw: data[i + 2] },
      data[i + 3], data[i + 4], data[i + 5], data[i + 6], data[i + 7], x, z, right, end,
    )
  }
  resize(size: number, photographic = this.photographic) {
    if (size === this.size && photographic === this.photographic) return
    this.lamps.photographic = this.photographic = photographic
    this.size = size
    this.pixels = new Uint8Array(size * size * 4)
    this.tiles = undefined
    this.byLamp.clear()
    for (let i = 0; i < this.stamps.length; i += 8) this.restore(i)
  }
  spot(p: Pose, width: number, depth: number, color: number, power: number, shade = 0) {
    if (this.lamps.fixture !== undefined) this.owners.set(this.stamps.length, this.lamps.fixture)
    this.stamps.push(p.x, p.z, p.yaw, width, depth, color, power, shade)
    this.paint(p, width, depth, color, power, shade)
  }
  private paint(p: Pose, width: number, depth: number, color: number, power: number, shade: number,
    x0 = 0, z0 = 0, x1 = this.size, z1 = this.size) {
    const size = this.size,
      scale = size / span
    const x = (p.x - left) * scale - 0.5,
      z = (p.z - bottom) * scale - 0.5
    const max = Math.max(width, depth) * scale
    const c = Math.cos(p.yaw),
      s = Math.sin(p.yaw)
    // A real street luminaire has a bright near pool and a softer outer falloff.
    // Repaint only on quality or fixture changes.
    const lamp = this.photographic && color < 0
    color = lampColour(color, this.photographic)
    if (lamp) power *= 1.47
    const r = (color >> 16) * power,
      g = ((color >> 8) & 255) * power,
      b = (color & 255) * power
    for (let i = Math.max(z0, Math.ceil(z - max)); i <= Math.min(z1 - 1, z + max); i++) {
      for (let j = Math.max(x0, Math.ceil(x - max)); j <= Math.min(x1 - 1, x + max); j++) {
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
