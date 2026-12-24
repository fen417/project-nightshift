import { gain } from './mixer'
import { SceneMusic, type SceneDeck } from './sceneMusic'

// Only the named files present in this build get a URL. A partial installation
// remains quiet on the missing scene instead of fetching an HTML fallback.
const media = import.meta.glob<string>(
  ['../../assets/music/nocturnal-air.ogg', '../../assets/music/tuner-culture.ogg'],
  { eager: true, import: 'default', query: '?url' },
)
const tune = (file: string, level: number) => {
  const url = media['../../assets/music/' + file + '.ogg']
  return url ? { url, gain: level } : undefined
}
function createDeck(): SceneDeck {
  const player = new Audio()
  player.loop = true
  player.preload = 'none'
  const ctx = new AudioContext(),
    fader = gain(ctx.destination)
  const source = ctx.createMediaElementSource(player)
  source.connect(fader)
  let url = '',
    generation = 0
  let from = 0,
    to = 0,
    begin = 0,
    end = 0
  function level(value: number, seconds: number) {
    const now = ctx.currentTime
    const fraction = end > begin ? Math.max(0, Math.min(1, (now - begin) / (end - begin))) : 1
    from += (to - from) * fraction
    to = value
    begin = now
    end = now + seconds
    fader.gain.cancelScheduledValues(now)
    fader.gain.setValueAtTime(seconds ? from : to, now)
    if (seconds) fader.gain.linearRampToValueAtTime(to, end)
  }
  function stop() {
    ++generation
    player.onerror = null
    level(0, 0)
    player.pause()
    // The street owns its own mixer. Don't leave a second rendering graph
    // running in the background throughout a race.
    if (ctx.state === 'running') void ctx.suspend().catch(() => {})
  }
  return {
    level,
    stop,
    start(next, fail) {
      const ticket = ++generation
      const reject = (e?: unknown) => {
        if (ticket === generation) fail(e instanceof DOMException && e.name === 'NotAllowedError')
      }
      player.onerror = () => {
        if (player.error) reject()
      }
      if (url !== next) {
        url = next
        player.src = next
      }
      // Invoke both APIs in the gesture task; do not wait for the stream before
      // unlocking the context. Repeated resume is safe during a pending suspend.
      void ctx.resume().catch(reject)
      void player.play().catch(reject)
    },
    dispose() {
      stop()
      player.removeAttribute('src')
      player.load()
      source.disconnect()
      fader.disconnect()
      void ctx.close().catch(() => {})
    },
  }
}
export function menuSoundtrack() {
  const music = new SceneMusic(
    {
      menu: tune('nocturnal-air', 0.82),
      garage: tune('tuner-culture', 0.69),
    },
    createDeck,
  )
  const gesture = (e: Event) => {
    // Let the menu action choose its destination first: a first click on
    // "drive" must not briefly start downloading the home track.
    if (e.isTrusted && !document.hidden) music.gesture()
  }
  const visibility = () => music.visibility(!document.hidden)
  window.addEventListener('click', gesture)
  window.addEventListener('keyup', gesture)
  document.addEventListener('visibilitychange', visibility)
  window.addEventListener('pageshow', visibility)
  window.addEventListener('pagehide', (e) => {
    music.visibility(false)
    if (!e.persisted) {
      music.dispose()
      window.removeEventListener('click', gesture)
      window.removeEventListener('keyup', gesture)
      document.removeEventListener('visibilitychange', visibility)
      window.removeEventListener('pageshow', visibility)
    }
  })
  visibility()
  return music
}
