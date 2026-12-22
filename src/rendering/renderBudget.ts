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
export const pixelBudgets = [1280 * 720, 1920 * 1080, 2560 * 1440, 6300000]
/** Conservative initial suggestion only. Never overwrite a player's explicitly saved tier. */
export function firstRunTier(renderer: string, textureLimit: number, defaultTier = 2) {
  if (textureLimit < 4096 || /(?:UHD|HD) Graphics (?:6[01]0|50[05])\b|SwiftShader|llvmpipe/i.test(renderer))
    return 0
  if (/(?:Vega\s*8|GTX\s*1050|Intel.*(?:Iris|UHD))/i.test(renderer)) return 1
  if (textureLimit >= 8192 && /RTX\s*(?:[345]0[789]0|[45]060 Ti)\b(?!.*Laptop)/i.test(renderer)) return 3
  return defaultTier
}
export function renderScale(quality: number, width: number, height: number, maxSize: number) {
  return Math.max(1, Math.sqrt((width * height) / pixelBudgets[quality]), width / maxSize, height / maxSize)
}

// Multi-sample colour and depth are additional full-size renderbuffers.
// Bound their combined cost to about 96 MiB for RGBA16F + depth24.
export function sceneSamples(quality: number, pixels: number, supported: readonly number[]) {
  if (quality < 2 || pixels <= 0) return 1
  for (const samples of quality === 3 ? [4, 2] : [2]) {
    if (pixels * samples <= 8_380_000 && supported.includes(samples)) return samples
  }
  return 1
}
// Use ratios so 720p still has headroom on a 1440p/4K desktop. Hysteresis
// keeps scaling from oscillating when a driver crosses an overpass.
export function adaptScale(quality: number, base: number, current: number, averageMs: number) {
  const slow = [32, 23, 19.5, 19.5][quality]
  const fast = [24, 17.5, 15, 15][quality]
  const step = averageMs > slow ? 0.105 : averageMs < fast ? -0.0525 : 0
  const limit = [1.39, 1.32, 1.26, 1.21][quality]
  return Math.max(base, Math.min(base * limit, current + base * step))
}
export const resolutionNames = [
  'По профилю',
  'Экран (родное)',
  '540p',
  '720p',
  '900p',
  '1080p',
  '1440p',
  '2160p',
  'Масштаб экрана',
]
const targets = [0, 0, 540, 720, 900, 1080, 1440, 2160]
/** Fixed p refers to short side; preserves camera aspect for ultrawide and portrait. UI is CSS layout.
 * Explicit modes use the actual device pixel ratio, allow supersampling, and never auto-drop. */
export function displayScale(
  mode: number,
  percent: number,
  q: number,
  w: number,
  h: number,
  dpr: number,
  glLimit: number,
) {
  w = Math.max(1, w)
  h = Math.max(1, h)
  const max = Math.max(1, glLimit),
    safety = Math.max(w / max, h / max, Math.sqrt((w * h) / 12_500_000))
  if (!Number.isInteger(mode) || mode < 1 || mode > 8) return renderScale(q, w, h, max)
  const native = Math.max(0.25, Math.min(4, dpr || 1)),
    mult = Math.max(0.5, Math.min(1.5, (percent || 100) / 100))
  return Math.max(
    safety,
    mode === 1 ? 1 / native : mode === 8 ? 1 / (native * mult) : Math.min(w, h) / targets[mode],
  )
}
