import { hideouts, facilities, facilityModel } from './curbs'
import { clamp, mix, offset, roads, type Pose } from './roads'

// Two independent quantities. Rainfall stops at the portal, but tyres carry
// water several metres inside. A short overpass never dries like a tunnel.
export const pipeBridges = [1372, 1715, 1954, 2174]
export const bridges = [40, 336, 940, 1440, 1940]
export const tunnelStart = 700,
  tunnelEnd = 828
export const roofSize = 3328,
  roofLeft = -1456,
  roofBottom = -1808
export const roofs = new Uint8Array(roofSize * roofSize * 2)
// No roofed roads beyond the old pass. Keep the drainage texture at its
// original resolution and expand only the projection of the lighting atlases.
export const lightSpan = 5120
function stamp(p: Pose, w: number, d: number, drainage: number) {
  const co = Math.cos(p.yaw),
    si = Math.sin(p.yaw)
  const x0 = p.x - roofLeft - 0.5,
    z0 = p.z - roofBottom - 0.5
  const rx = (Math.abs(co) * w) / 2 + (Math.abs(si) * d) / 2 + 1
  const rz = (Math.abs(si) * w) / 2 + (Math.abs(co) * d) / 2 + 1
  for (let i = Math.ceil(z0 - rz); i <= z0 + rz; i++) {
    for (let j = Math.ceil(x0 - rx); j <= x0 + rx; j++) {
      const x = j - x0,
        z = i - z0
      const k = clamp(
        0.5 + Math.min(w * 0.5 - Math.abs(x * co - z * si), d * 0.5 - Math.abs(x * si + z * co)),
      )
      if (k <= 0) continue
      const idx = (i * roofSize + j) * 2
      roofs[idx] = Math.max(roofs[idx], Math.round(255 * k))
      roofs[idx + 1] = Math.max(roofs[idx + 1], Math.round(255 * k * drainage))
    }
  }
}
for (let s = tunnelStart; s <= tunnelEnd; s += 4) {
  const inside = clamp(Math.min(s - tunnelStart, tunnelEnd - s) / 24)
  stamp(roads[0].at(s), 32, 5.4, 0.13 + 0.73 * inside * inside * (3 - 2 * inside))
}
for (const s of pipeBridges) stamp(roads[17].at(s), 40, 5.19, 0.19)
for (const s of bridges) stamp(roads[0].at(s), 105, 11.3, 0.32)
for (let s = 20; s < roads[2].length - 24; s += 4) stamp(roads[2].at(s + 2), 6, 5, 0.21)
for (const y of hideouts) stamp(y.point, 8.65, 21.4, 0.45)
for (const f of facilities)
  if (!f.shop) stamp(offset(facilityModel(f.ri, f.s, f.side), 0, -6), 21.68, 9.66, 0.45)

// Bilinear interpolation at the same texel centres as the GPU RG8 sampler.
export function shelter(x: number, z: number, drainage = false) {
  const u = x - roofLeft - 0.5,
    v = z - roofBottom - 0.5
  const i = Math.floor(u),
    j = Math.floor(v)
  if (i < 0 || i >= roofSize - 1 || j < 0 || j >= roofSize - 1) return 0
  const a = (j * roofSize + i) * 2 + +drainage,
    b = a + roofSize * 2
  return mix(mix(roofs[a], roofs[a + 2], u - i), mix(roofs[b], roofs[b + 2], u - i), v - j) / 255
}
export const localWet = (x: number, z: number, wet: number) => wet * (1 - shelter(x, z, true))
export const tunnelDepth = (x: number, z: number) => clamp((shelter(x, z, true) - 0.46) / 0.4)
