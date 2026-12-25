import test from 'node:test'
import assert from 'node:assert/strict'
import { venues, raceCapacity } from '../shared/network'
import { events, kinds } from '../shared/race'
import { sortedRaceIds, raceOptions, raceDistance } from '../src/ui/raceOptions'

test('race picker groups all original venue IDs by mode and descending distance', () => {
  const original = [...venues], ids = sortedRaceIds(venues)
  assert.deepEqual(venues, original)
  assert.deepEqual([...ids].sort((a,b)=>a-b), [...original].sort((a,b)=>a-b))
  const modes = Object.keys(kinds)
  for (let i=1;i<ids.length;i++) {
    const a=events[ids[i-1]], b=events[ids[i]]
    if (a.kind===b.kind) assert.ok(a.length>=b.length)
    else assert.ok(modes.indexOf(a.kind)<modes.indexOf(b.kind))
  }
  const html = raceOptions(venues,raceCapacity)
  assert.deepEqual([...html.matchAll(/<option value="(\d+)"/g)].map(m=>Number(m[1])), ids)
  assert.equal((html.match(/<optgroup /g)||[]).length, new Set(ids.map(i=>events[i].kind)).size)
  assert.match(html,/км · до \d пил\./)
  assert.equal(raceDistance(402), '0,40 км')
})
