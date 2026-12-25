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

// Cold driver compilation of the full wet road can outlast the old four-second
// deadline on entry-level GPUs. Keep loading rather than exposing an incomplete
// street; return as soon as the real road, vehicle and lens are ready. Preserve
// the short cap for the garage and modest profiles, including a custom Low.
const advancedStreetWarmupMs = 24_000
const ultraWarmupGraceMs = 8_000
export function surfaceWarmupMs(
  gfx: { base: number; asphalt: number; environment: number; lightHaze: boolean },
  garage: boolean,
) {
  return !garage && (gfx.base >= 2 || gfx.asphalt >= 2 || gfx.environment >= 2 || gfx.lightHaze)
    ? advancedStreetWarmupMs
    : 4000
}

/** Ultra cold-start window. Only first-time readiness of a primary program
 * in the final eight seconds of the normal window can earn one extension.
 * Repeated effect churn cannot renew it. The caller still verifies all effects
 * and the actual bound road submeshes before exposing the game. */
export class UltraStreetWarmup {
  readonly normalUntil: number
  readonly hardUntil: number
  until: number
  private seen: number
  constructor(started: number, initialReady: number) {
    this.normalUntil = started + advancedStreetWarmupMs
    this.hardUntil = this.normalUntil + ultraWarmupGraceMs
    this.until = this.normalUntil
    this.seen = initialReady
  }
  observe(now: number, ready: number) {
    const gained = ready & ~this.seen
    this.seen |= ready
    // A driver call begun inside the normal window can return just after it.
    // Count confirmed progress in that call, but never beyond the hard cap.
    if (
      gained &&
      this.until === this.normalUntil &&
      now >= this.normalUntil - ultraWarmupGraceMs &&
      now < this.hardUntil
    ) this.until = this.hardUntil
  }
}

// Advanced street preparation exceeded the bounded driver warmup. The
// single-player menu can recover without exposing incomplete road geometry.
export class StreetWarmupTimeout extends Error {
  constructor() {
    super('Street shader warmup timed out')
    this.name = 'StreetWarmupTimeout'
  }
}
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
  const step = averageMs > slow ? (quality === 0 && averageMs > 70 ? 0.21 : 0.105) : averageMs < fast ? -0.0525 : 0
  const limit = [1.39, 1.32, 1.26, 1.21][quality]
  return Math.max(base, Math.min(base * limit, current + base * step))
}
/** The simulator caps dt at 120 ms. That is appropriate for physics but
 * unsuitable as a clock for adaptive rendering on a very slow desktop.
 * Require actual advancing frames and a wall-time interval; reject a hidden
 * tab, initial frame, focus/resize reset or a resumed pause. This controller
 * is used only on automatic-resolution Low, never explicit/native settings. */
export class LowFrameClock {
  private last = -1
  private checked = -1
  private samples = 0
  private mean = 16
  reset() {
    this.last = this.checked = -1
    this.samples = 0
    this.mean = 16
  }
  sample(now: number, dt: number, visible: boolean): number | undefined {
    if (!visible || dt <= 0 || !Number.isFinite(now)) {
      this.reset()
      return
    }
    const ms = now - this.last
    // A resume resets the game's dt, while a saturated renderer keeps
    // sending the capped dt. Discard such pauses rather than downscale.
    if (this.last < 0 || ms <= 0 || (ms > 250 && dt < 0.105)) {
      this.reset()
      this.last = this.checked = now
      return
    }
    this.last = now
    this.samples++
    this.mean += (Math.min(500, ms) - this.mean) * 0.22
    if (this.samples < 3 || now - this.checked < 1000) return
    this.checked = now
    return this.mean
  }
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

type ScaleSample = {
  quality: number; base: number; current: number
  clock: number; dt: number; wall: number
  visible: boolean; enabled: boolean; stable: boolean
}

/** Adaptive resolution only consumes advancing, visible frames. A session
 * warmup / countdown or pause resets the sample window so stale GPU times
 * are never applied to the first race frame. The caller commits the result
 * before drawing, since changing canvas width/height clears its framebuffer. */
export class AdaptiveScaleClock {
  private readonly low = new LowFrameClock()
  private mean = 16
  private checked: number | undefined
  reset(clock?: number) {
    this.low.reset()
    this.mean = 16
    this.checked = clock
  }
  sample(s: ScaleSample) {
    if (!s.enabled || !s.stable || !s.visible || !(s.dt > 0) || !Number.isFinite(s.clock)) {
      this.reset(s.clock)
      return s.current
    }
    if (s.quality === 0) {
      const measured = this.low.sample(s.wall, s.dt, s.visible)
      return measured === undefined ? s.current : adaptScale(0, s.base, s.current, measured)
    }
    this.low.reset()
    this.mean += (s.dt * 1000 - this.mean) * .03
    if (this.checked === undefined || s.clock < this.checked) this.checked = s.clock
    if (s.clock - this.checked <= 2) return s.current
    this.checked = s.clock
    return adaptScale(s.quality, s.base, s.current, this.mean)
  }
}
