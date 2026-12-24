/** Optional archive-hosted Yandex Games integration. No SDK requests in Pages builds.
 * https://yandex.com/dev/games/doc/en/sdk/sdk-about
 * https://yandex.com/dev/games/doc/en/sdk/sdk-events
 * https://yandex.com/dev/games/doc/en/sdk/sdk-game-events
 */
export interface YandexSdk {
  environment: { i18n: { readonly lang: string } }
  features?: {
    LoadingAPI?: { ready(): void }
    GameplayAPI?: { start(): void; stop(): void }
  }
  on(event: PlatformEvent, handler: () => void): unknown
  off(event: PlatformEvent, handler: () => void): unknown
  adv?: {
    showFullscreenAdv(options: {
      callbacks: { onOpen(): void; onClose(wasShown: boolean): void; onError(error: unknown): void }
    }): void
  }
}
type PlatformEvent = 'game_api_pause' | 'game_api_resume'
type Hold = 'sdk' | 'focus' | 'hidden' | 'page' | 'ad'

export const supportedLanguages = ['ru'] as const
export function gameLocale(lang: unknown) {
  const detected = typeof lang === 'string' ? lang.trim().toLowerCase().split(/[-_]/)[0] : ''
  // Only Russian currently has a complete UI, career, and HUD translation.
  // Never claim to have loaded an English (or any other) locale.
  return { detected, language: supportedLanguages.find((v) => v === detected) ?? ('ru' as const) }
}

interface InitWindow extends Window {
  YaGames?: { init(): Promise<YandexSdk> }
}
function until<T>(pending: Promise<T>, ms: number, reason: string) {
  let timeout: ReturnType<typeof setTimeout>
  return Promise.race([
    pending,
    new Promise<never>((_, reject) => {
      timeout = setTimeout(() => reject(new Error(reason)), ms)
    }),
  ]).finally(() => clearTimeout(timeout))
}

/** Yandex supplies /sdk.js when a ZIP is hosted on the platform. Do not bundle a copy. */
export async function loadYandexSdk(
  win: InitWindow = window,
  doc = document,
  timeout = 8000,
  scriptSrc = '/sdk.js',
) {
  if (!win.YaGames) {
    const script = doc.createElement('script')
    script.src = scriptSrc
    script.async = true
    try {
      await until(
        new Promise<void>((resolve, reject) => {
          script.onload = () => resolve()
          script.onerror = () => reject(new Error('Yandex SDK script unavailable'))
          doc.head.append(script)
        }),
        timeout,
        'Yandex SDK script timeout',
      )
    } catch (error) {
      script.remove()
      throw error
    }
  }
  if (!win.YaGames) throw new Error('YaGames.init unavailable')
  return until(win.YaGames.init(), timeout, 'Yandex SDK init timeout')
}

export interface AdContext {
  manual: boolean
  soloRaceFinished: boolean
  online: boolean
}
export interface PlatformOptions {
  ads?: boolean
  now?: () => number
  blocked: (value: boolean) => void
  warn?: (error: unknown) => void
}
const adGap = 180_000

/** A reason-set, NOT a toggled boolean. Browser focus, platform startup
 * ads and our own advert callbacks may arrive in either order. A user
 * pause/menu never becomes active gameplay merely because one hold ends. */
export class YandexPlatform {
  readonly locale
  private holds = new Set<Hold>()
  private wanted = false
  private marked = false
  private loaded = false
  private disposed = false
  private continuation?: () => void
  private closeAd?: () => void
  private requestedAt: number
  private now: () => number
  private sdkPause = () => this.hold('sdk', true)
  private sdkResume = () => this.hold('sdk', false)
  constructor(
    private sdk: YandexSdk,
    private options: PlatformOptions,
  ) {
    this.locale = gameLocale(sdk.environment?.i18n?.lang)
    this.now = options.now ?? Date.now
    this.requestedAt = this.now()
    if (
      typeof sdk.features?.LoadingAPI?.ready !== 'function' ||
      typeof sdk.features?.GameplayAPI?.start !== 'function' ||
      typeof sdk.features?.GameplayAPI?.stop !== 'function' ||
      typeof sdk.on !== 'function' ||
      typeof sdk.off !== 'function'
    ) {
      throw new Error('Yandex SDK lifecycle APIs unavailable')
    }
    sdk.on('game_api_pause', this.sdkPause)
    try {
      sdk.on('game_api_resume', this.sdkResume)
    } catch (error) {
      this.call(() => sdk.off('game_api_pause', this.sdkPause))
      throw error
    }
  }
  get blocked() {
    return this.holds.size > 0
  }
  ready() {
    if (this.disposed || this.loaded) return
    this.loaded = true
    this.call(() => this.sdk.features?.LoadingAPI?.ready())
    this.sync()
  }
  gameplay(wanted: boolean) {
    if (this.disposed) return
    this.wanted = wanted
    this.sync()
  }
  hold(reason: Hold, enabled: boolean) {
    if (this.disposed) return
    const before = this.blocked
    if (enabled) this.holds.add(reason)
    else this.holds.delete(reason)
    if (before !== this.blocked) this.options.blocked(this.blocked)
    this.sync()
  }
  private call(fn: () => void) {
    try {
      fn()
    } catch (error) {
      this.options.warn?.(error)
    }
  }
  private sync() {
    const mark = !this.disposed && this.loaded && !this.blocked && this.wanted
    if (this.marked !== mark) {
      this.marked = mark
      this.call(() => {
        if (mark) this.sdk.features?.GameplayAPI?.start()
        else this.sdk.features?.GameplayAPI?.stop()
      })
    }
    if (!this.disposed && !this.blocked && this.continuation) {
      const next = this.continuation
      this.continuation = undefined
      next()
    }
  }
  /** Explicit user action at a completed solo race's results only.
   * Disabled unless built with a separate monetization opt-in. Never run on
   * an automatic result countdown, during gameplay, or in a network room. */
  interstitial(context: AdContext, next: () => void): boolean {
    if (
      this.disposed ||
      !this.loaded ||
      this.blocked ||
      this.wanted ||
      !this.options.ads ||
      !context.manual ||
      !context.soloRaceFinished ||
      context.online ||
      !this.sdk.adv ||
      this.now() - this.requestedAt < adGap
    )
      return false
    this.requestedAt = this.now()
    this.continuation = next
    this.hold('ad', true)
    let completed = false
    let timeout: ReturnType<typeof setTimeout> | undefined
    // If SDK refuses to even open (no terminal callback), fail open. Once
    // open, do not interrupt the ad. A second SDK hold also guards resume.
    const done = () => {
      if (completed) return
      completed = true
      clearTimeout(timeout)
      this.closeAd = undefined
      this.hold('ad', false)
    }
    this.closeAd = done
    timeout = setTimeout(done, 12000)
    try {
      this.sdk.adv.showFullscreenAdv({
        callbacks: {
          onOpen: () => clearTimeout(timeout),
          onClose: () => done(),
          onError: (error) => {
            this.options.warn?.(error)
            done()
          },
        },
      })
    } catch (error) {
      this.options.warn?.(error)
      done()
    }
    return true
  }
  dispose() {
    if (this.disposed) return
    this.disposed = true
    this.continuation = undefined
    this.closeAd?.()
    this.sync()
    this.call(() => this.sdk.off('game_api_pause', this.sdkPause))
    this.call(() => this.sdk.off('game_api_resume', this.sdkResume))
  }
}
