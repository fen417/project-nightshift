import test from 'node:test'
import assert from 'node:assert/strict'
import { events, districts, finale, Run } from '../shared/race'
import { challenges } from '../shared/challenges'
import { routeSegments } from '../shared/roadGraph'
import { venues } from '../shared/network'
import { roads } from '../shared/roads'
import { starts, numberOf } from '../src/world/venues'
import { Career } from '../src/career'
import { readCrowns } from '../src/careerKings'
import { parseSave, exportSave } from '../src/profiles/codec'
import type { Car } from '../shared/physics'

const ids = events.flatMap((e,id) => e.lumen ? [id] : [])
test('Lumen is an optional series with real GPS starts, not a fifth territory or a shortcut to Vega', () => {
  const c = new Career()
  assert.equal(finale, 11)
  assert.equal(districts.length, 4)
  assert.deepEqual(ids,[32,33,34,35,36,37,38])
  assert.deepEqual(ids.map(i=>events[i].kind),['sprint','sprint','circuit','circuit','drift','time','drag'])
  assert.deepEqual(venues.filter(id => events[id].lumen).sort((a,b)=>a-b),ids)
  assert.equal(challenges.length,events.length)
  for (const id of ids) {
    const place = starts[id], e = events[id], street = roads[place.ri].at(place.s)
    assert.ok(c.open(id))
    assert.ok(numberOf(place) > 97)
    assert.equal(place.id,id)
    assert.ok(Math.hypot(street.x-place.point.x,street.z-place.point.z)<2)
    for (const origin of [{ri:0,s:300},{ri:17,s:350}]){
      const legs = routeSegments(origin,place)
      assert.ok(legs.length>1)
      assert.equal(legs.at(-1)?.ri,place.ri)
    }
    const run = new Run(e)
    run.tick({...run.route.at(e.start+run.gates[1]),speed:25,lateral:0} as Car, .01)
    assert.equal(run.gate,0)
  }
  c.p.wins = [...ids]
  assert.equal(c.victories(3),0)
  assert.equal(c.territory,0)
  assert.deepEqual(c.qualifying(3),{wins:0,rivals:0,ready:false})
  assert.equal(c.open(finale),false)
  assert.deepEqual(readCrowns(undefined,c.p),[])
  assert.deepEqual(readCrowns([{area:3,after:7,best:30}],c.p),[])
  const save = parseSave(exportSave(c.p))!
  assert.deepEqual(save.wins,ids)
  assert.equal(new Career(save).next,0)
})
