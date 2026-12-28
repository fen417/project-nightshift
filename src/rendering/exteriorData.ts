import { fitBumperTips } from './bumperFit'
import { stickerUvRect } from '../../shared/stickerAtlas'
import type { VehicleAsset } from './glb'
import type { Build, Model } from '../../shared/catalog'

export type PanelSelection = {
  b: Build
  shape: Model['shape']
  fitted: boolean
  enabled: Set<string>
  palette: Record<string, [number, number]>
}
type Part = VehicleAsset[number] & { kind: number; color: number }

// Identical part selection for the garage, player and background traffic.
export function exteriorPanels(
  partsSource: VehicleAsset,
  windows: boolean,
  translucent: boolean,
  layout: PanelSelection,
): Part[] {
  const { b, fitted, enabled, palette } = layout
  return partsSource.flatMap((g) => {
    const [option, name] = g.name.includes('__') ? g.name.split('__') : ['', g.name]
    if (!enabled.has(option) || (name === 'tint' || name === 'opticglass') !== windows) return []
    // Every vented or raised bonnet replaces the entire panel.
    // The contrast option alone reuses the stock die.
    if (fitted && b.hood >= 2 && g.name === 'hood') return []
    if (fitted && b.hood === 7 && name === 'hood') return [{ ...g, kind: 14, color: palette.carbon[0] }]
    // Civilian LODs share an opaque material with the body.
    if (name === 'opticglass' && !translucent) return []
    const [color, mode] = palette[name]
    if (layout.shape === 'kaddy' && name === 'sticker') {
      // This legacy emblem fits entirely on the fixed front door.
      const rect = stickerUvRect(b.sticker)
      if (!rect) return []
      const uvs = new Float32Array((g.positions.length / 3) * 2)
      for (let i = 0, j = 0; i < g.positions.length; i += 3) {
        const u = 0.5 + Math.sign(g.positions[i]) * (g.positions[i + 2] - 0.407) / 0.78
        const v = (g.positions[i + 1] - 0.391) / 0.203
        uvs[j++] = rect[0] + rect[2] * u
        uvs[j++] = rect[1] + rect[3] * v
      }
      return [{ ...g, uvs, kind: 22.25, color }]
    }
    const kind = (option === 'vinyl' || option === 'slideVinyl') && b.vinyl === 2 ? 3 : mode
    return [{ ...g, kind, color }]
  })
}

export type ExteriorBuffers = ReturnType<typeof packExterior>
export function packExterior(parts: Part[], shape: Model['shape']) {
  const count = parts.reduce((n, p) => n + p.positions.length / 3, 0)
  const positions = new Float32Array(3 * count),
    uvs = new Float32Array(2 * count),
    normals = new Float32Array(3 * count),
    colors = new Float32Array(4 * count)
  const total = parts.reduce((n, p) => n + p.indices.length, 0)
  const indices = count > 65535 ? new Uint32Array(total) : new Uint16Array(total)
  let start = 0,
    it = 0
  for (const p of parts) {
    positions.set(p.positions, start * 3)
    if ('uvs' in p && p.uvs instanceof Float32Array) uvs.set(p.uvs, start * 2)
    if (p.kind === 27) {
      let y0 = Infinity,
        y1 = -Infinity
      for (let i = 1; i < p.positions.length; i += 3) {
        y0 = Math.min(y0, p.positions[i])
        y1 = Math.max(y1, p.positions[i])
      }
      const dy = y1 - y0
      for (let i = 0; i < p.positions.length; i += 3) {
        const x = p.positions[i]
        const offset = x - Math.sign(x) * (shape === 'kaddy' ? 1.047 : 1.028)
        uvs[2 * (start + i / 3)] = 0.5 - Math.sign(x) * 0.333 - offset * (shape === 'kaddy' ? 1.4 : 1.53)
        uvs[2 * (start + i / 3) + 1] = 0.06 + (0.88 * (p.positions[i + 1] - y0)) / dy
      }
    }
    // Front and rear plates share a livery but have different stamping sizes
    // and mounting heights, including a high hatch mount on the two MPVs.
    if (p.kind === 26 || p.kind === 21) {
      let y0 = Infinity
      for (let i = 1; i < p.positions.length; i += 3) y0 = Math.min(y0, p.positions[i])
      const front = p.kind === 26
      const width = front ? -0.463 : shape === 'coupe' ? 0.414 : 0.517
      const height = front ? 0.12 : shape === 'coupe' ? 0.17 : 0.146
      for (let i = 0; i < p.positions.length; i += 3) {
        uvs[2 * (start + i / 3)] = 0.5 + p.positions[i] / width
        uvs[2 * (start + i / 3) + 1] = 0.75 + (0.25 * (p.positions[i + 1] - y0)) / height
      }
    }
    normals.set(p.normals, start * 3)
    if (/^(front|rear)\d+__/.test(p.name))
      fitBumperTips(shape, positions, normals, start * 3, start * 3 + p.positions.length)
    const c = [(p.color >> 16) / 255, ((p.color >> 8) & 255) / 255, (p.color & 255) / 255, p.kind + 32]
    const contact = p.contact
    if (contact) {
      // Baked cavity shading is part of the existing colour buffer. Keep
      // the material selector in alpha and all moving lights untouched.
      for (let i = 0; i < contact.length; i++) {
        const fade = contact[i] / 255,
          offset = 4 * (i + start)
        colors[offset] = c[0] * fade
        colors[offset + 1] = c[1] * fade
        colors[offset + 2] = c[2] * fade
        colors[offset + 3] = c[3]
      }
    } else {
      // A traffic car can arrive between two animation frames. Converting
      // a JS colour array with TypedArray.set for every single vertex
      // dominated this path on fitted bodies. Write the four scalars once.
      const end = 4 * (start + p.positions.length / 3)
      for (let j = 4 * start; j < end; j += 4) {
        colors[j] = c[0]
        colors[j + 1] = c[1]
        colors[j + 2] = c[2]
        colors[j + 3] = c[3]
      }
    }
    for (let j = 0; j < p.indices.length; j++) indices[it++] = start + p.indices[j]
    start += p.positions.length / 3
  }
  return { positions, normals, colors, indices, uvs }
}
