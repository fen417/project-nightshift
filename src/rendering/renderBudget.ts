import type { EngineCapabilities } from '@babylonjs/core/Engines/engineCapabilities'

type HDRCaps = Pick<
  EngineCapabilities,
  'textureHalfFloat' | 'textureHalfFloatLinearFiltering' | 'textureHalfFloatRender'
>
export function hdrAvailable(quality: number, caps: HDRCaps) {
  return (
    quality >= 2 &&
    !!(caps.textureHalfFloat && caps.textureHalfFloatLinearFiltering && caps.textureHalfFloatRender)
  )
}
// Restrict all resolution-dependent allocations together, also on large,
// ultrawide or rotated displays. Dimensions are CSS pixels in this engine.
export const pixelBudgets = [1400000, 2100000, 3700000, 6300000]
export function renderScale(quality: number, width: number, height: number, maxSize: number) {
  return Math.max(
    [1.5, 1.18, 1, 0.83][quality],
    Math.sqrt((width * height) / pixelBudgets[quality]),
    width / maxSize,
    height / maxSize,
  )
}
