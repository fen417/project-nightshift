import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { edge } from '../shared/curbs'
import { Car, idle, worldForCity } from '../shared/physics'
import { ground, roads } from '../shared/roads'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { sidewalkAccessAt, sidewalkDeck, sidewalkOffset, sidewalkPockets, sidewalkReserved } from '../shared/sidewalks'
before(async () => await R.init())

test('selective drive-up aprons taper to the untouched road edge, without changing lane width', () => {
  for (const {ri,s,side} of sidewalkPockets) {
    assert.equal(sidewalkOffset(ri,s-32,side),0)
    assert.equal(sidewalkOffset(ri,s+32,side),0)
    assert.equal(sidewalkOffset(ri,s,-side),0)
    assert.equal(sidewalkOffset(ri,s,side),3.6)
    assert.ok(sidewalkOffset(ri,s+28,side) > 0 && sidewalkOffset(ri,s+28,side) < 1)
    assert.ok(!sidewalkAccessAt(ri,s+34,side))
    const p = roads[ri].at(s, edge(ri,s,side)+side*2)
    assert.ok(sidewalkReserved(p))
    const q = roads[ri].at(s,edge(ri,s,side))
    const y = ground(p.x,p.z)+pavementLift(p.x,p.z)
    assert.ok(Math.abs(y-ground(q.x,q.z)-sidewalkDeck(ri)) < .06, 'supported on visible deck '+ri)
  }
})
test('actual driver crosses lowered curbs but remains bounded by pedestrian strip and normal curbs', () => {
  const world = worldForCity()
  try {
    const c = new Car(world,stock(5),roads[5].at(556))
    for (const {ri,s,side} of sidewalkPockets) {
      for (const sign of [side,-side]) {
        const p = roads[ri].at(s,edge(ri,s,sign)-sign*2.5)
        p.yaw += sign*Math.PI/2
        c.reset(p)
        c.speed = 8
        c.body.setLinvel({x:Math.sin(p.yaw)*8,y:0,z:Math.cos(p.yaw)*8},true)
        let outer = -Infinity, peak=0
        for(let i=0;i<125;i++) {
          c.before({...idle,gas:.4},0);world.step();c.after()
          const n = roads[ri].nearest(c)
          outer = Math.max(outer,sign*(n.lane-edge(ri,n.s,sign)))
          peak = Math.max(peak,c.y-ground(c.x,c.z))
        }
        assert.ok(outer < (sign===side ? 3.7:.15), 'containment '+[ri,s,sign,outer])
        if(sign===side) assert.ok(outer>.95, 'curb crossing '+[ri,s,sign,outer])
        assert.ok(peak<2.5, 'spurious ramp launch '+[ri,s,sign,peak])
      }
    }
  } finally {world.free()}
})
