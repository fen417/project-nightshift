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

// Cold driver compilation of the remastered street can outlast the old
// four-second deadline even on Medium. All non-Low street profiles must wait
// for the actual road, city, vehicle and lens; the loader returns as soon as
// these are ready. Switching between dry and general asphalt on Low can
// also require a cold link. Keep the shorter budget for ordinary Low loads.
const advancedStreetWarmupMs = 24_000
const coldStreetWarmupMs = 48_000
const coldLinkGraceMs = 8_000
export function surfaceWarmupMs(
  gfx: { base: number; asphalt: number; environment: number; lightHaze: boolean },
  garage: boolean,
  changingRoad = false,
) {
  return !garage && (changingRoad || gfx.base >= 1 || gfx.asphalt >= 2 || gfx.environment >= 2 || gfx.lightHaze)
    ? advancedStreetWarmupMs
    : 4000
}

// Drivers link the lens, car and street programs in different orders. On
// a cold UHD 610 the first program took up to 38 s, the second up to 40 s
// and the last up to 53 s. Grant the final window on the second ready bit.
// Repeated polls of an unchanged set never move either deadline.
export class StreetProgramWarmup {
  readonly normalUntil: number
  readonly hardUntil: number
  until: number
  private seen: number
  constructor(started: number, initialReady: number, cold = true) {
    this.normalUntil = started + (cold ? coldStreetWarmupMs : advancedStreetWarmupMs)
    this.hardUntil = this.normalUntil + 2 * coldLinkGraceMs
    this.until = this.normalUntil
    this.seen = initialReady
  }
  observe(now: number, ready: number) {
    const gained = ready & ~this.seen
    this.seen |= ready
    if (!gained || now >= this.hardUntil) return
    const linked = this.seen & 15
    const twoOrMore = (linked & (linked - 1)) !== 0
    this.until = twoOrMore ? this.hardUntil : this.normalUntil + coldLinkGraceMs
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
export const entryIntel = (renderer: string) => /(?:UHD|HD) Graphics (?:6[01]0|50[05])\b/i.test(renderer)
export function firstRunTier(renderer: string, textureLimit: number, defaultTier = 2) {
  if (textureLimit < 4096 || entryIntel(renderer) || /SwiftShader|llvmpipe/i.test(renderer))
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

// A saturated iGPU can accept a burst of stale frames and then stall the
// browser. Poll completion without blocking. Never wait on a broken fence.
export class DriveFrameQueue {
  private pending: WebGLSync[] = []
  private last = -Infinity
  constructor(private gl: WebGL2RenderingContext) {}
  ready(now: number) {
    const gl = this.gl
    if (gl.isContextLost()) {
      this.pending.length = 0
      return true
    }
    while (this.pending.length) {
      const status = gl.clientWaitSync(this.pending[0], 0, 0)
      if (status === gl.TIMEOUT_EXPIRED) break
      gl.deleteSync(this.pending.shift()!)
    }
    if (this.pending.length < 2) return true
    if (now - this.last < 55) return false
    this.clear()
    return true
  }
  submitted(now: number) {
    const fence = this.gl.fenceSync(this.gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence) this.pending.push(fence)
    this.last = now
  }
  clear() {
    for (const fence of this.pending) this.gl.deleteSync(fence)
    this.pending.length = 0
  }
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
