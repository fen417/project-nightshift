import { before, test } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { RaceHost } from '../shared/host'
import { type Snapshot } from '../shared/network'
import { edge } from '../shared/curbs'
import { dimensions, wheelSites } from '../shared/catalog'
import { idle } from '../shared/physics'
import { angle, clamp, ground, offset, roads } from '../shared/roads'
import { pavementLift } from '../shared/vehicle/roadSkin'
import { Link } from '../src/client'

before(async () => {
  await R.init()
})

for (const wallHit of [false, true])
  test('delayed owner correction respects ' + (wallHit ? 'city walls' : 'the landed tyre contact'), () => {
    // Real host snapshots at 25 Hz and 80 ms in flight. No fabricated below-road
    // authoritative state; both peers drive the same 100 Hz descent/approach.
    const lag = 80,
      pending: { ms: number; value: Snapshot }[] = []
    let ms = 1000
    const link = new Link({ start() {}, grid() {}, finish() {}, disconnected() {} }, () => ms)
    const host = new RaceHost(0, (n) => {
      if (n.type === 'frame') pending.push({ ms: ms + lag, value: n.body })
      else link.receive('test', 'a', n)
    })
    try {
      host.join('a', wallHit ? 5 : 0)
      host.join('b', 3)
      host.toggle('a')
      host.toggle('b')
      host.loaded('a')
      host.loaded('b')
      const road = wallHit ? 3 : 16,
        at = wallHit ? 1122 : 34,
        r = roads[road]
      const p = r.at(at, wallHit ? edge(road, at, 1) - 3.7 : 0)
      if (wallHit) p.yaw += Math.PI / 12
      const a = r.at(at - 0.1),
        b = r.at(at + 0.1)
      const grade = (ground(b.x, b.z) - ground(a.x, a.z)) / 0.2
      for (const s of [host.game!, link.s!]) {
        s.countdown = 0
        s.cars[1].reset(r.at(at + 380))
        const c = s.player
        c.reset(p)
        for (let i = 0; i < 100; i++) {
          c.before(idle, 0)
          s.world.step()
          c.after()
        }
        const v = wallHit ? 92 : 50
        c.speed = v
        c.body.setLinvel({ x: Math.sin(p.yaw) * v, y: wallHit ? 0 : grade * v, z: Math.cos(p.yaw) * v }, true)
        c.after()
      }
      const c = link.s!.player,
        [sx, sz] = dimensions[c.spec.shape]
      let wall!: R.Collider
      c.world.forEachCollider((q) => {
        if (!q.parent()) wall = q
      })
      const depth = () =>
        Math.max(
          0,
          -(
            wall.contactShape(c.body.collider(0).shape, c.body.translation(), c.body.rotation(), 0)
              ?.distance ?? 0
          ),
        )
      let beforeDepth = 0,
        addedDepth = 0,
        tyreDip = 0,
        peakHeight = 0,
        impact = 0
      const after = c.after.bind(c)
      c.after = () => {
        after()
        if (wallHit) beforeDepth = depth()
      }
      for (let tick = 0; tick < 210; tick++, ms += 10) {
        const owner = host.game!.player,
          target = r.at(r.nearest(owner).s + Math.max(6, owner.speed * 0.48))
        const input = wallHit
          ? idle
          : {
              ...idle,
              gas: 0.7,
              steer: clamp(
                2.4 * angle(Math.atan2(target.x - owner.x, target.z - owner.z) - owner.yaw),
                -1,
                1,
              ),
            }
        if (tick % 3 === 0) host.drive('a', { ...input, seq: tick + 1, sent: ms - lag })
        if (tick % 4 === 0) host.advance(0.04)
        while (pending.length && pending[0].ms <= ms)
          link.receive('test', 'a', { type: 'frame', body: pending.shift()!.value })
        if (!link.latest) continue
        link.predict(input)
        peakHeight = Math.max(peakHeight, c.y - ground(c.x, c.z))
        impact = Math.max(impact, owner.impact)
        if (wallHit) addedDepth = Math.max(addedDepth, depth() - beforeDepth)
        else {
          for (const [i, [x, z]] of wheelSites.entries()) {
            const q = offset(c, x * sx, z * sz)
            tyreDip = Math.max(tyreDip, ground(q.x, q.z) + pavementLift(q.x, q.z) - c.y - c.wheels[i])
          }
        }
      }
      if (wallHit) {
        assert.ok(impact > 0.3, 'genuine bumper impact on host')
        assert.ok(addedDepth < 0.002, 'network update added wall penetration: ' + addedDepth)
      } else {
        assert.ok(peakHeight > 0.35, 'did not preserve genuine crest airtime')
        // The game tyre's intentional road roughness spans 15 mm.
        assert.ok(tyreDip < 0.022, 'network update put a tyre below pavement: ' + tyreDip)
      }
    } finally {
      link.leave()
      link.s?.world.free()
      host.game?.world.free()
    }
  })
