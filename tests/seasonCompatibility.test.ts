import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { coursesFixture } from '../scripts/season-courses'
import { compatiblePhysics } from '../shared/network'
import { stockTrace } from '../scripts/season-baseline'
import { Career } from '../src/career'
import { parseSave, exportSave } from '../src/profiles/codec'
const file = (name: string) => readFileSync(new URL('fixtures/' + name + '.json', import.meta.url), 'utf8')
const before = JSON.parse(file('season-net-0234'))
test('expanded city retains the exact 0.23.4 courses, 32 legacy race IDs, record version and original 10 online venues', () => {
  const { networkVersion, ...courses } = coursesFixture()
  const { networkVersion: previous, ...oldCourses } = before.courses
  assert.equal(networkVersion, 19)
  assert.equal(previous, 8)
  assert.ok(compatiblePhysics(networkVersion))
  for (const bad of [previous, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, undefined, null, '12']) assert.equal(compatiblePhysics(bad), false)
  assert.deepEqual(
    { ...courses, roads: courses.roads.slice(0, 22), venues: courses.venues.slice(0, 10) },
    oldCourses,
  )
})
test('protocol 19 stock drivers and four bots reproduce the 0.34.0 physics trace while old course records stay compatible', async () => {
  const trace = await stockTrace()
  assert.deepEqual(await stockTrace(), trace)
  const reference = JSON.parse(file('season-net-0250'))
  const currentFixture = JSON.parse(file('season-net-0261'))
  const latest = JSON.parse(file('season-net-0320'))
  const physics = JSON.parse(file('season-net-0340'))
  assert.deepEqual(trace, physics.net)
  assert.deepEqual(coursesFixture(), physics.courses)
  assert.notDeepEqual(trace, latest.net, 'the changed suspension and contact model require protocol 19')
  assert.equal(latest.courses.networkVersion, 15)
  assert.deepEqual({ ...coursesFixture(), networkVersion: 15 }, latest.courses)
  assert.notDeepEqual(trace, currentFixture.net, 'the deliberate high-speed steering change requires protocol 15')
  const expanded = coursesFixture()
  // The two legacy Lumen avenues were extended at their far endpoints. Their original
  // stations are separately covered by lumenWings.test; every other existing road is unchanged.
  assert.deepEqual(expanded.roads.slice(0, 22), currentFixture.courses.roads.slice(0, 22))
  assert.deepEqual(expanded.roads.slice(24, 33), currentFixture.courses.roads.slice(24, 33))
  assert.deepEqual(expanded.events, currentFixture.courses.events)
  assert.deepEqual(expanded.venues.slice(0, 10), currentFixture.courses.venues)
  assert.equal(expanded.courseVersion, currentFixture.courses.courseVersion)
  assert.notDeepEqual(trace, reference.net, 'new high-speed physics are not wire-compatible with v9/v10')
  const current = coursesFixture()
  assert.deepEqual(reference.courses, {
    ...current,
    networkVersion: 9,
    roads: current.roads.slice(0, 22),
    venues: current.venues.slice(0, 10),
  })
  assert.notDeepEqual(trace, before.net)
})
test('migrating a real-format 0.23.4 garage preserves progress, ownership, parts, wear and records after export/reload', () => {
  const src = file('career-0234-pilot'),
    old = JSON.parse(src).profile,
    p = parseSave(src)!
  assert.ok(p)
  const twice = parseSave(exportSave(p))!
  assert.deepEqual(twice, p)
  for (const key of [
    'credits',
    'rep',
    'difficulty',
    'car',
    'wins',
    'races',
    'topSpeed',
    'street',
    'selected',
    'records',
    'name',
  ] as const)
    assert.deepEqual(twice[key], old[key], key)
  old.cars.forEach((b: Record<string, unknown>, i: number) => {
    for (const [k, v] of Object.entries(b))
      assert.deepEqual(twice.cars[i][k as keyof (typeof p.cars)[number]], v, k)
  })
  const c = new Career(twice)
  assert.deepEqual(
    [0, 1, 2, 3].map((a) => c.controls(a)),
    [true, false, false, false],
  )
  assert.equal(c.areaOpen(1), true)
})
