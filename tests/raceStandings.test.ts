import { test } from 'node:test'
import assert from 'node:assert/strict'
import { approximateGap, gapUnit, standingsRows, type Entrant } from '../src/ui/raceStandingsModel'

const entrant = (fields: Partial<Entrant> = {}): Entrant => ({
  name: 'Яр',
  position: 1,
  progress: 300,
  time: 10,
  speed: 30,
  score: 0,
  done: false,
  failed: false,
  ...fields,
})

test('board trusts classified rank, retains stable own seat and alternates signed seconds/metres', () => {
  const a = entrant({ position: 2, name: 'Аслан', progress: 300 })
  const b = entrant({ position: 1, name: 'Мика', progress: 360, time: 12 })
  const c = entrant({ position: 3, name: 'Раф', progress: 240, time: 8 })
  const field = [a, b, c]
  const secs = standingsRows(field, 'circuit', 2.98, false)
  assert.equal(secs.unit, 'time')
  assert.deepEqual(
    secs.rows.map((r) => r.name),
    ['Мика', 'Аслан', 'Раф'],
  )
  assert.deepEqual(
    secs.rows.map((r) => r.gap),
    ['+2,0 с', 'ВЫ', '−2,0 с'],
  )
  assert.equal(secs.rows[1].seat, 0)
  assert.ok(secs.rows[1].own)
  const metres = standingsRows(field, 'circuit', 3, false)
  assert.equal(metres.unit, 'distance')
  assert.deepEqual(
    metres.rows.map((r) => r.gap),
    ['+60 м', 'ВЫ', '−60 м'],
  )
  assert.equal(gapUnit(6), 'time')
  assert.equal(gapUnit(9), 'distance')
})

test('approximation is finite at the lights, after reset and across lap seams', () => {
  const own = entrant({ progress: 899, time: 0, speed: 0 })
  const other = entrant({ progress: 905, time: 0, speed: 0 })
  assert.equal(approximateGap(other, own, 'distance'), 6)
  assert.ok(Number.isFinite(approximateGap(other, own, 'time')))
  const grid = standingsRows([own, other], 'drag', 0, true)
  assert.deepEqual(
    grid.rows.map((r) => r.gap),
    ['ВЫ', '—'],
  )
  assert.equal(
    standingsRows([own, entrant({ progress: own.progress - 0.001 })], 'circuit', 3, false).rows[1].gap,
    '0 м',
  )
})

test('classification keeps eliminated and finishing participants, real finish time gaps and scores', () => {
  const own = entrant({ name: 'Гончик', position: 2, done: true, time: 60.1 })
  const first = entrant({ name: 'Друг', position: 1, done: true, time: 58.6 })
  const out = entrant({ name: 'Бот', position: 3, done: true, failed: true })
  const rows = standingsRows([own, first, out], 'knockout', 6, false).rows
  assert.deepEqual(
    rows.map((r) => r.status),
    ['Финиш', 'Финиш', 'Выбыл'],
  )
  assert.deepEqual(
    rows.map((r) => r.gap),
    ['+1,5 с', 'ВЫ', '—'],
  )
  const drift = standingsRows(
    [
      entrant({ position: 2, score: 2915.8, progress: 500 }),
      entrant({ position: 1, score: 3900.9, progress: 300 }),
    ],
    'drift',
    3,
    false,
  ).rows
  assert.deepEqual(
    drift.map((r) => r.score),
    ['3900 очк.', '2915 очк.'],
  )
  assert.equal(drift[0].gap, '−200 м') // score leader can trail on the road
  assert.equal(drift[0].position, 1)
  const trap = standingsRows([entrant({ score: 120.15 })], 'trap', 0, false)
  assert.equal(trap.rows[0].score, '120,2 км/ч')
})
