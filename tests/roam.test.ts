import test from 'node:test'
import assert from 'node:assert/strict'
import { Career, repair } from '../src/career'
import type { Car } from '../shared/physics'
import { Roam } from '../src/world/roam'
import { jobs, depots, contracts, starts } from '../src/world/venues'
import { parseSave, exportSave } from '../src/profiles/codec'
test('local delivery uses the correct pickup, stop order, deadline, fragile load and repeat pay', () => {
  const c = new Career()
  let writes = 0
  const drive = new Roam(
    c,
    () => {},
    () => {
      writes++
    },
  )
  let time = 0
  const stop = (i: number, speed = 0, impact = 0) =>
    drive.update({ ...depots[i].point, speed, lateral: 0, impact } as Car, ++time)
  assert.ok(!drive.available(starts[11]))
  drive.set(jobs[0])
  stop(4, 16)
  assert.ok(!drive.start(jobs[0]))
  stop(4)
  assert.ok(drive.start(jobs[0]))
  stop(0)
  drive.arrive()
  assert.deepEqual(c.p.jobs, [])
  stop(1)
  drive.arrive()
  drive.arrive()
  assert.deepEqual(c.p.jobs, ['delivery-0'])
  assert.equal(c.p.credits, 6500 + contracts[0].pay)
  drive.set(jobs[0])
  stop(4)
  drive.start(jobs[0])
  stop(1)
  drive.arrive()
  const pay = c.p.credits
  assert.equal(pay, 6500 + contracts[0].pay + Math.floor(contracts[0].pay * 0.25))
  drive.set(jobs[2])
  stop(6)
  assert.ok(drive.start(jobs[2]))
  stop(6, 4, 0.3)
  assert.equal(drive.delivery, undefined)
  drive.set(jobs[5])
  stop(8)
  assert.ok(drive.start(jobs[5]))
  stop(5)
  drive.arrive()
  assert.equal(drive.destination, depots[4])
  time += contracts[5].time
  stop(4)
  drive.arrive()
  assert.equal(drive.delivery, undefined)
  assert.equal(c.p.credits, pay)
  assert.ok(writes >= 4)
  const p = parseSave(exportSave(c.p))!
  assert.deepEqual(p.jobs, ['delivery-0'])
  assert.ok(p.discovered.includes(8))
})
test('station repair requires stopping at that site and charges once', () => {
  const c = new Career()
  const r = new Roam(
    c,
    () => {},
    () => {},
  )
  const station = depots[0]
  c.build.wear = [1, 0, 0.2, 0.3]
  const cost = repair(c.build)
  assert.ok(!r.service(station))
  r.update({ ...station.point, speed: 0, lateral: 0 } as Car, 0)
  assert.ok(r.service(station))
  assert.equal(repair(c.build), 0)
  assert.ok(r.service(station))
  assert.equal(c.p.credits, 6500 - cost)
})
test('unknown depot and order ids are excluded from the journal on import', () => {
  const c = new Career()
  c.p.discovered.push(0, 9, 10, 16, 17, 212, 9)
  c.p.jobs.push('delivery-6', 'delivery-13', 'delivery-01', 'delivery-1', 'a', 'delivery-1')
  const p = parseSave(exportSave(c.p))!
  assert.deepEqual(p.discovered, [0, 9, 10, 16])
  assert.deepEqual(p.jobs, ['delivery-6', 'delivery-1'])
})
