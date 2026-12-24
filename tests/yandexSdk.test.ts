import assert from 'node:assert/strict'
import test from 'node:test'
import { gameLocale, loadYandexSdk, YandexPlatform, type YandexSdk } from '../src/platform/yandex'

function fixture(ads = true) {
  let now = 0
  const events: string[] = []
  const holds: boolean[] = []
  const handlers = new Map<string, () => void>()
  let callbacks: Parameters<NonNullable<YandexSdk['adv']>['showFullscreenAdv']>[0]['callbacks'] | undefined
  const sdk: YandexSdk = {
    environment: { i18n: { lang: 'en-US' } },
    features: {
      LoadingAPI: { ready: () => events.push('ready') },
      GameplayAPI: { start: () => events.push('start'), stop: () => events.push('stop') },
    },
    on: (name, fn) => handlers.set(name, fn),
    off: (name, fn) => {
      assert.equal(handlers.get(name), fn)
      handlers.delete(name)
    },
    adv: {
      showFullscreenAdv: (opts) => {
        events.push('ad')
        callbacks = opts.callbacks
      },
    },
  }
  const p = new YandexPlatform(sdk, { ads, now: () => now, blocked: (b) => holds.push(b) })
  return {
    p,
    events,
    holds,
    sdk,
    handlers,
    pause: () => handlers.get('game_api_pause')?.(),
    resume: () => handlers.get('game_api_resume')?.(),
    after: (dt: number) => {
      now += dt
    },
    callbacks: () => callbacks!,
  }
}
test('language comes from SDK; single supported Russian locale has honest fallback', () => {
  assert.deepEqual(gameLocale('RU'), { detected: 'ru', language: 'ru' })
  assert.deepEqual(gameLocale('en-US'), { detected: 'en', language: 'ru' })
  assert.deepEqual(gameLocale('tr'), { detected: 'tr', language: 'ru' })
  assert.equal(gameLocale(undefined).language, 'ru')
  assert.deepEqual(fixture().p.locale, { detected: 'en', language: 'ru' })
})
test('ready is emitted once, marks match actual driving state, not menu/replay', () => {
  const f = fixture()
  f.p.gameplay(false)
  f.p.ready()
  f.p.ready()
  assert.deepEqual(f.events, ['ready'])
  f.p.gameplay(true)
  f.p.gameplay(true)
  f.p.gameplay(false)
  f.p.gameplay(false)
  f.pause()
  f.resume()
  assert.deepEqual(f.events, ['ready', 'start', 'stop'])
  f.p.gameplay(true)
  f.p.dispose()
  assert.deepEqual(f.events, ['ready', 'start', 'stop', 'start', 'stop'])
  assert.equal(f.handlers.size, 0)
})
test('SDK + browser focus/visibility overlap; no resume before the last hold', () => {
  const f = fixture()
  f.p.ready()
  f.p.gameplay(true)
  f.pause()
  f.p.hold('focus', true)
  f.p.hold('hidden', true)
  f.pause()
  f.resume()
  f.p.hold('hidden', false)
  assert.equal(f.p.blocked, true)
  assert.deepEqual(f.events, ['ready', 'start', 'stop'])
  f.p.hold('focus', false)
  assert.deepEqual(f.events, ['ready', 'start', 'stop', 'start'])
  assert.deepEqual(f.holds, [true, false])
  // User pause or leaving a room during the interruption prevents restart.
  f.pause()
  f.p.gameplay(false)
  f.resume()
  assert.deepEqual(f.events, ['ready', 'start', 'stop', 'start', 'stop'])
})
test('startup pause arriving before ready holds gameplay until resume; menu stays stopped', () => {
  const f = fixture()
  f.pause()
  f.p.ready()
  assert.deepEqual(f.events, ['ready'])
  f.resume()
  assert.deepEqual(f.events, ['ready'])
  f.pause()
  f.p.gameplay(true)
  assert.deepEqual(f.events, ['ready'])
  f.resume()
  assert.deepEqual(f.events, ['ready', 'start'])
})
test('ads off by default; explicitly enabled only after completed solo race user action and 3 minute gap', () => {
  const context = { manual: true, soloRaceFinished: true, online: false },
    f = fixture(false)
  f.p.ready()
  f.after(999_999)
  assert.equal(
    f.p.interstitial(context, () => assert.fail()),
    false,
  )
  const g = fixture()
  g.p.ready()
  assert.equal(
    g.p.interstitial(context, () => assert.fail()),
    false,
  )
  g.after(180_000)
  for (const disallowed of [
    { ...context, manual: false },
    { ...context, soloRaceFinished: false },
    { ...context, online: true },
  ])
    assert.equal(
      g.p.interstitial(disallowed, () => assert.fail()),
      false,
    )
  g.p.gameplay(true)
  assert.equal(
    g.p.interstitial(context, () => assert.fail()),
    false,
  )
  g.p.gameplay(false)
  g.pause()
  assert.equal(
    g.p.interstitial(context, () => assert.fail()),
    false,
  )
  g.resume()
  let count = 0
  assert.equal(
    g.p.interstitial(context, () => count++),
    true,
  )
  assert.equal(g.p.blocked, true)
  assert.equal(
    g.p.interstitial(context, () => assert.fail()),
    false,
  )
  g.callbacks().onOpen()
  g.pause()
  g.callbacks().onClose(true)
  assert.equal(count, 0)
  assert.equal(g.p.blocked, true)
  g.resume()
  assert.equal(count, 1)
  g.callbacks().onClose(true)
  g.callbacks().onError(Error('duplicate'))
  assert.equal(count, 1)
  assert.equal(
    g.p.interstitial(context, () => assert.fail()),
    false,
  )
  assert.deepEqual(g.events, ['ready', 'start', 'stop', 'ad'])
  assert.equal(g.p.blocked, false)
})
test('ad error/throw exits once; disposal drops pending continuation', () => {
  const f = fixture(),
    c = { manual: true, soloRaceFinished: true, online: false }
  f.p.ready()
  f.after(180_000)
  let called = 0
  f.p.interstitial(c, () => called++)
  f.callbacks().onError(Error('no fill'))
  f.callbacks().onClose(false)
  assert.equal(called, 1)
  assert.equal(f.p.blocked, false)
  f.after(180_000)
  f.sdk.adv!.showFullscreenAdv = () => {
    throw Error('unavailable')
  }
  assert.equal(
    f.p.interstitial(c, () => called++),
    true,
  )
  assert.equal(called, 2)
  const g = fixture()
  g.p.ready()
  g.after(180_000)
  g.p.interstitial(c, () => assert.fail('disposed callback'))
  g.p.dispose()
  g.callbacks().onClose(true)
})
test('archive loader requests /sdk.js before init, errors and init timeout fail explicitly', async () => {
  const sdk = fixture().sdk
  type Args = Parameters<typeof loadYandexSdk>
  const win = {} as NonNullable<Args[0]>
  const script = { src: '', async: false, onload: () => {}, onerror: () => {}, remove: () => {} }
  const doc = {
    createElement: () => script,
    head: {
      append: () => {
        assert.equal(script.src, '/sdk.js')
        assert.equal(script.async, true)
        win.YaGames = { init: async () => sdk }
        script.onload()
      },
    },
  } as unknown as NonNullable<Args[1]>
  assert.equal(await loadYandexSdk(win, doc, 40), sdk)
  delete win.YaGames
  const expected = 'https://sdk.games.s3.yandex.net/sdk.js'
  const hosted = {
    createElement: () => script,
    head: {
      append: () => {
        assert.equal(script.src, expected)
        win.YaGames = { init: async () => sdk }
        script.onload()
      },
    },
  } as unknown as NonNullable<Args[1]>
  assert.equal(await loadYandexSdk(win, hosted, 40, expected), sdk)
  win.YaGames = { init: () => new Promise(() => {}) }
  await assert.rejects(loadYandexSdk(win, doc, 5), /init timeout/)
  delete win.YaGames
  const bad = {
    createElement: () => script,
    head: { append: () => script.onerror() },
  } as unknown as NonNullable<Args[1]>
  await assert.rejects(loadYandexSdk(win, bad, 30), /script unavailable/)
})
