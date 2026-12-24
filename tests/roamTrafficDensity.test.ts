import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { Traffic } from '../shared/traffic'
import { cityLink, distance, roads } from '../shared/roads'
import { isLumenRoad } from '../shared/lumen'
import { stops } from '../shared/roadGraph'
import { stopLine } from '../shared/traffic/paths'
import { aheadOf, overlap } from '../shared/traffic/spacing'

before(async () => {
  await R.init()
})

test('free roam redistributes civilian density toward the urban grid within the existing population budget', () => {
  const world = new R.World({ x: 0, y: -9.8, z: 0 })
  try {
    const { drivers } = new Traffic(world)
    const lumen = drivers.filter((d) => isLumenRoad(d.ri))
    const links = drivers.filter((d) => cityLink(d.ri))
    // The 0.28 baseline had 144 civilians, including 23 in Lumen and 10 on the old-city additions.
    assert.ok(drivers.length >= 138 && drivers.length <= 148)
    assert.ok(lumen.length >= 32 && links.length >= 18)
    assert.ok(drivers.filter((d) => d.ri < 14 && d.ri !== 3 && d.ri !== 7).length >= 52)
    assert.equal(new Set(drivers.map((d) => d.ri)).size, roads.length)
    for (const [ri, road] of roads.entries()) {
      const local = drivers.filter((d) => d.ri === ri)
      if ((isLumenRoad(ri) || cityLink(ri)) && road.length >= 500)
        assert.ok(new Set(local.map((d) => d.dir)).size === 2, 'both directions on avenue ' + ri)
    }
    for (const [i, d] of drivers.entries()) {
      assert.ok(stops[d.ri].every((q) => Math.abs(aheadOf(d, q.s)) > stopLine + 1))
      for (let j = 0; j < i; j++) {
        assert.ok(distance(d.c, drivers[j].c) > 7, 'spawn headway')
        assert.ok(!overlap(d.c, drivers[j].c), 'overlapping initial stock-car hulls')
      }
    }
  } finally {
    world.free()
  }
})

test('free roam leaves the player spawn clear; pursuit keeps its original lightweight allocation', () => {
  const world = new R.World({ x: 0, y: -9.8, z: 0 })
  const pursuitWorld = new R.World({ x: 0, y: -9.8, z: 0 })
  const spawnedWorld = new R.World({ x: 0, y: -9.8, z: 0 })
  try {
    const initially = new Traffic(world)
    const p = initially.drivers.find((d) => isLumenRoad(d.ri))!.c
    const populated = new Traffic(spawnedWorld, p)
    assert.ok(populated.drivers.length < initially.drivers.length)
    assert.ok(populated.drivers.every((d) => distance(d.c, p) >= 21))
    const light = new Traffic(pursuitWorld, undefined, true)
    for (const [ri, road] of roads.entries())
      assert.equal(
        light.drivers.filter((d) => d.ri === ri).length,
        Math.max(1, Math.round(road.length / 980)),
      )
  } finally {
    world.free()
    pursuitWorld.free()
    spawnedWorld.free()
  }
})
