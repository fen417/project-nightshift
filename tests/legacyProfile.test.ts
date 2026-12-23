import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { Career } from '../src/career'
import { exportSave, parseSave } from '../src/profiles/codec'
import { finale } from '../shared/race'

test('genuine 0.19 exporter: retain solo-captured districts, garage, records and splits', () => {
  const raw = readFileSync(new URL('./fixtures/career-019-solo.json', import.meta.url), 'utf8')
  const baseline = JSON.parse(raw).profile
  const migrated = parseSave(raw)!
  assert.ok(migrated)
  const { legacyDistricts, crowns, ...unchanged } = migrated
  assert.deepEqual(crowns.map(q=>q.area),[0,1,2,3])
  assert.deepEqual(unchanged, baseline)
  assert.deepEqual(legacyDistricts, [0, 1, 2, 3])
  assert.ok(new Career(migrated).open(finale))
  assert.deepEqual(parseSave(exportSave(migrated)), migrated)
  // A new profile on the same wins must obey the new territory rules.
  assert.equal(new Career({ ...migrated, legacyDistricts: [], crowns: [] }).open(finale), false)
})
