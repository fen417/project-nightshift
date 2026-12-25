import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import { warmGrid, type GridWarmup, type WarmStage } from '../src/multiplayer/gridWarmup'
import { lobbyShell, rosterImage } from '../src/ui/lobbyGrid'
import { models } from '../shared/catalog'
import { starterMetrics } from '../src/profiles/starterSpecs'
const harness = () => {
  let time = 0,
    alive = true,
    modelAt = 600,
    readyAt = 940,
    fallback = false,
    draws = 0
  const stages: WarmStage[] = []
  const w: GridWarmup = {
    current: () => alive,
    now: () => time,
    models: () => ({ total: 6, pending: time < modelAt && !fallback ? 2 : 0 }),
    fallback: () => {
      fallback = true
    },
    stage: (phase) => {
      stages.push(phase)
    },
    draw: () => {
      assert.ok(time >= modelAt || fallback)
      draws++
      return time >= readyAt
    },
    next: async () => {
      time += 20
    },
  }
  return {
    w,
    stages,
    get time() {
      return time
    },
    get draws() {
      return draws
    },
    get fallback() {
      return fallback
    },
    cancel() {
      alive = false
    },
    setReady(t: number) {
      readyAt = t
    },
    setModels(t: number) {
      modelAt = t
    },
  }
}
test('a slow model and a compiling frame both hold the local ready signal', async () => {
  const h = harness()
  assert.ok(await warmGrid(h.w))
  assert.ok(h.draws > 1 && !h.fallback && h.time >= 940)
  assert.ok(h.stages.includes('cars') && h.stages.includes('materials'))
})
test('loading acknowledgement waits for stable actual draws and optional queue drain with a bounded fallback', async () => {
  const h = harness()
  h.setModels(0);h.setReady(0)
  let draws=0
  const draw=h.w.draw
  h.w.draw=()=>{draws++;return draw() && draws!==2}
  h.w.settled=()=>h.time>=220
  assert.ok(await warmGrid(h.w,120,500,250))
  assert.ok(h.time>=220 && draws>=4)
  const slow=harness()
  slow.setModels(0);slow.setReady(0)
  slow.w.settled=()=>false
  assert.ok(await warmGrid(slow.w,120,500,100))
  assert.ok(slow.time>=100&&slow.time<250)
})
test('on asset timeout the built-in model must still draw; shader timeout is a failure, never a ready', async () => {
  const h = harness()
  h.setModels(1e6)
  assert.ok(await warmGrid(h.w, 120, 1000))
  assert.ok(h.fallback && h.draws > 1)
  const bad = harness()
  bad.setModels(0)
  bad.setReady(1e6)
  await assert.rejects(warmGrid(bad.w, 100, 500), /Графика/)
  assert.ok(bad.draws > 1)
})
test('leaving the room during a slow load cancels pending draws without acknowledgement', async () => {
  const h = harness(),
    advance = h.w.next
  h.w.next = async () => {
    await advance()
    if (h.time === 60) h.cancel()
  }
  assert.equal(await warmGrid(h.w), false)
  assert.equal(h.draws, 0)
})
test('six lobby seats, ten stock choices with four genuine comparable metrics and actual WebP previews', () => {
  const html = lobbyShell('ROOM1234', true)
  assert.equal((html.match(/<li>/g) ?? []).length, 6)
  assert.equal((html.match(/class="pit-model"/g) ?? []).length, models.length)
  const ids = models.map((_, i) => i)
  for (const [id, m] of models.entries()) {
    assert.ok(html.includes(m.name))
    for (const metric of starterMetrics(id, ids)) assert.ok(html.includes(metric.value))
    const bytes = readFileSync(rosterImage(id, 'public/'))
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP')
  }
})
