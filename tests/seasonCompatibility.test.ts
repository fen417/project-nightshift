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
test('current physics retains the exact 0.23.4 courses, 32 race IDs, record version and 10 online venues', () => {
  const { networkVersion, ...courses } = coursesFixture()
  const { networkVersion: previous, ...oldCourses } = before.courses
  assert.equal(networkVersion, 11)
  assert.equal(previous, 8)
  assert.ok(compatiblePhysics(networkVersion))
  for (const bad of [previous, 9, 10, undefined, null, '11']) assert.equal(compatiblePhysics(bad), false)
  assert.deepEqual({ ...courses, roads: courses.roads.slice(0, 22) }, oldCourses)
})
test('two stock drivers and four network bots replay the frozen v11 authoritative trace twice', async () => {
  const trace = await stockTrace()
  assert.deepEqual(await stockTrace(), trace)
  const reference = JSON.parse(file('season-net-0250'))
  const currentFixture = JSON.parse(file('season-net-0261'))
  assert.deepEqual(trace, currentFixture.net)
  assert.deepEqual(currentFixture.courses, coursesFixture())
  assert.notDeepEqual(trace, reference.net, 'new high-speed physics are not wire-compatible with v9/v10')
  const current = coursesFixture()
  assert.deepEqual(reference.courses, { ...current, networkVersion: 9, roads: current.roads.slice(0, 22) })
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
