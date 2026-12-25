// Horizontal rays against the actual distant wall quads. The shader pairs this
// slowly varying horizon/material field with the already baked directional street radiance.
// One packed RGBA8 atlas, no cubemaps rendered while racing.
import { directions, probeLeft, probeSouth, probeSpan, skylinePages } from './surfaceBake'

/** Only surfaces authored with window/glass material codes can emit window
 * structure in the car reflection. Solid masonry remains solid. */
export function facadeWindows(material: number) {
  const k = ((Math.round(material) % 32) + 32) % 32
  return k === 22 ? 1 : k === 1 ? .82 : k === 13 ? .70 : k === 8 ? .60 : k === 20 ? .38 : 0
}
export function wallSegments(pos: ArrayLike<number>, col: ArrayLike<number>, out: number[], facades?: number[]) {
  for (let j = 0; j + 11 < pos.length; j += 12) {
    const y0 = Math.min(pos[j + 1], pos[j + 4], pos[j + 7], pos[j + 10])
    const y1 = Math.max(pos[j + 1], pos[j + 4], pos[j + 7], pos[j + 10])
    if (y1 - y0 < 3) continue
    let far = 0,
      d2 = 0
    for (let k = 3; k <= 9; k += 3) {
      const q = (pos[j + k] - pos[j]) ** 2 + (pos[j + k + 2] - pos[j + 2]) ** 2
      if (q > d2) {
        d2 = q
        far = k
      }
    }
    if (d2 < 9) continue
    const rgb =
      (Math.round(255 * col[(j / 3) * 4]) << 16) |
      (Math.round(255 * col[(j / 3) * 4 + 1]) << 8) |
      Math.round(255 * col[(j / 3) * 4 + 2])
    out.push(pos[j], pos[j + 2], pos[j + far], pos[j + far + 2], y1 - y0, rgb)
    facades?.push(facadeWindows(col[(j / 3) * 4 + 3]))
  }
}
// Build-only and runtime fallback extract identical, fixed base-wall quads.
// Do not weld or reorder vertices in these source batches.
export function worldProbeWalls(scene: Pick<import('@babylonjs/core/scene').Scene, 'meshes'>) {
  const values: number[] = [], facades: number[] = []
  for (const mesh of scene.meshes) {
    if (mesh.name !== 'Liora · distant block' && !mesh.name.startsWith('Люмен · lumen-r')) continue
    const pos = mesh.getVerticesData('position'), col = mesh.getVerticesData('color')
    if (pos && col) wallSegments(pos, col, values, facades)
  }
  return { walls: new Float32Array(values), facades: new Float32Array(facades) }
}
export function skylineMap(cells: number, walls: Float32Array, facades?: Float32Array) {
  const count = cells * cells * directions,
    // First page is byte-identical to the existing skyline. A second page
    // stores real nearest hit distance, facade tangent and window eligibility.
    bytes = new Uint8Array(count * 4 * (facades ? skylinePages : 1))
  const depth = new Float32Array(count).fill(Infinity),
    step = probeSpan / cells,
    reach = 95
  const dirs = Array.from({ length: directions }, (_, i) => [
    Math.cos((i * 2 * Math.PI) / directions),
    Math.sin((i * 2 * Math.PI) / directions),
  ])
  for (let i = 0; i < walls.length; i += 6) {
    const [x, z, X, Z, h, rgb] = walls.subarray(i, i + 6)
    const dx = X - x,
      dz = Z - z
    const direction = dx < 0 || (dx === 0 && dz < 0) ? -1 : 1
    const inverse = direction / Math.max(.001, Math.hypot(dx, dz))
    const tangentX = Math.round(127.5 * (1 + dx * inverse))
    const tangentZ = Math.round(127.5 * (1 + dz * inverse))
    const fromX = Math.max(0, Math.ceil((Math.min(x, X) - reach - probeLeft) / step - 0.5))
    const toX = Math.min(cells - 1, Math.floor((Math.max(x, X) + reach - probeLeft) / step - 0.5))
    const fromZ = Math.max(0, Math.ceil((Math.min(z, Z) - reach - probeSouth) / step - 0.5))
    const toZ = Math.min(cells - 1, Math.floor((Math.max(z, Z) + reach - probeSouth) / step - 0.5))
    for (let v = fromZ; v <= toZ; v++)
      for (let u = fromX; u <= toX; u++) {
        const ox = x - (probeLeft + (u + 0.5) * step),
          oz = z - (probeSouth + (v + 0.5) * step)
        for (let d = 0; d < directions; d++) {
          const [rx, rz] = dirs[d],
            den = rx * dz - rz * dx
          if (Math.abs(den) < 1e-5) continue
          const l = (ox * dz - oz * dx) / den,
            s = (ox * rz - oz * rx) / den
          const index = (d * cells + v) * cells + u
          if (l < 0.3 || l > reach || s < 0 || s > 1) continue
          const elev = Math.atan2(Math.max(0, h - 1.35), l) / (Math.PI / 2)
          bytes[index * 4 + 3] = Math.max(bytes[index * 4 + 3], Math.round(255 * elev))
          if (l >= depth[index]) continue
          depth[index] = l
          bytes[index * 4] = rgb >> 16
          bytes[index * 4 + 1] = (rgb >> 8) & 255
          bytes[index * 4 + 2] = rgb & 255
          if (facades) {
            const j = (count + index) * 4
            bytes[j] = Math.max(1, Math.round(255 * l / reach))
            bytes[j + 1] = tangentX
            bytes[j + 2] = tangentZ
            bytes[j + 3] = Math.round(255 * (facades[i / 6] ?? 0))
          }
        }
      }
  }
  return bytes
}
