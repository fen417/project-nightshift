import assert from 'node:assert/strict'
import test from 'node:test'
import { SceneMusic, type SceneDeck, type MusicScene } from '../src/audio/sceneMusic'
function setup(garage = true) {
  let created = 0,
    paused = true,
    disposed = false,
    url = '',
    level = -1
  let error: ((blocked: boolean) => void) | undefined
  const starts: string[] = [],
    timers = new Set<() => void>()
  const deck: SceneDeck = {
    start(src, onFail) {
      starts.push(src)
      paused = false
      url = src
      error = onFail
    },
    level(value) {
      level = value
    },
    stop() {
      paused = true
      level = 0
    },
    dispose() {
      disposed = true
    },
  }
  const controller = new SceneMusic(
    {
      menu: { url: 'A', gain: 0.8 },
      garage: garage ? { url: 'B', gain: 0.7 } : undefined,
    },
    () => {
      ++created
      return deck
    },
    (_, fn) => {
      timers.add(fn)
      return () => {
        timers.delete(fn)
      }
    },
  )
  const scene = (s?: MusicScene) => controller.scene(s)
  const tick = () => {
    for (const fn of [...timers]) {
      timers.delete(fn)
      fn()
    }
  }
  const state = () => ({ paused, url, level, starts: [...starts], timers: timers.size, created, disposed })
  return { controller, scene, state, tick, fail: (b: boolean) => error!(b) }
}
test('no stream until a gesture, music gain follows volume and master mute', () => {
  const { controller: c, scene, state } = setup()
  c.levels(0.5, false)
  scene('menu')
  assert.equal(state().created, 0)
  c.gesture()
  assert.equal(state().level, 0.4)
  assert.deepEqual(state().starts, ['A'])
  c.gesture()
  scene('menu')
  c.levels(0.25, false)
  assert.deepEqual(state().starts, ['A'])
  assert.equal(state().level, 0.2)
  c.levels(0.25, true)
  assert.equal(state().paused, true)
  c.levels(0, false)
  assert.equal(state().paused, true)
  c.levels(0.5, false)
  assert.equal(state().paused, false)
})
test('one deck switches after fade, rapid route changes never resurrect a menu song in a race or replay', () => {
  const { controller: c, scene, state, tick } = setup()
  c.levels(1, false)
  c.gesture()
  scene('menu')
  scene('garage')
  assert.deepEqual([state().url, state().level, state().timers], ['A', 0, 1])
  scene('menu')
  tick()
  assert.deepEqual([state().starts, state().level], [['A'], 0.8])
  scene('garage')
  scene('garage')
  tick()
  assert.deepEqual([state().starts, state().level], [['A', 'B'], 0.7])
  scene('garage')
  scene('menu')
  scene(undefined)
  tick()
  assert.equal(state().paused, true)
  assert.deepEqual(state().starts, ['A', 'B'])
  scene('menu')
  c.visibility(false)
  assert.equal(state().paused, true)
  c.visibility(true)
  assert.equal(state().paused, false)
  c.dispose()
  scene('garage')
  tick()
  assert.equal(state().disposed, true)
  assert.equal(state().paused, true)
})
test('missing, broken and autoplay-blocked assets do not loop requests or block other scenes', () => {
  const { controller: c, scene, state, fail } = setup(false)
  c.levels(1, false)
  c.gesture()
  scene('garage')
  assert.equal(state().created, 0)
  scene('menu')
  fail(true)
  c.levels(0.9, false)
  assert.deepEqual(state().starts, ['A'])
  assert.equal(state().paused, true)
  c.gesture()
  assert.deepEqual(state().starts, ['A', 'A'])
  fail(false)
  c.gesture()
  scene('menu')
  assert.deepEqual(state().starts, ['A', 'A'])
  const next = setup()
  next.controller.levels(1, false)
  next.controller.gesture()
  next.scene('menu')
  next.fail(false)
  next.scene('garage')
  assert.deepEqual(next.state().starts, ['A', 'B'])
})

test('a driving handoff fades to zero and resolves only after the stream is paused', async () => {
  const { controller, scene, tick, state } = setup()
  controller.levels(1, false)
  controller.gesture()
  scene('menu')
  const handoff = controller.leaveForDrive()
  assert.deepEqual([state().level, state().paused], [0, false])
  tick()
  await handoff
  assert.equal(state().paused, true)
  scene('garage')
  const cancelled = controller.leaveForDrive()
  scene('garage')
  tick()
  await cancelled
  assert.deepEqual([state().url, state().paused], ['B', false])
})
