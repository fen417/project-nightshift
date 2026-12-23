import test, { before } from 'node:test'
import assert from 'node:assert/strict'
import R from '#rapier'
import { stock } from '../shared/catalog'
import { lumenBendArcs } from '../shared/lumen'
import { curbs } from '../shared/curbs'
import { Session } from '../shared/session'
import { angle, connections, distance, junctions, offset, roads, type Pose } from '../shared/roads'
import { exits, lanePose, signalized, stops } from '../shared/roadGraph'
import { Traffic, green, trafficIndicator } from '../shared/traffic'
import { laneCentre, options, stopLine } from '../shared/traffic/paths'
import { aheadOf, overlap } from '../shared/traffic/spacing'

before(async () => {
  await R.init()
})
function setup(traffic: Traffic, index: number, ri: number, dir: number, s: number, speed = 6) {
  const d = traffic.drivers[index]
  const lane = laneCentre(ri)
  Object.assign(d, {
    ri,
    road: roads[ri],
    s,
    dir,
    lane,
    next: undefined,
    approach: undefined,
    crossing: undefined,
    turn: 0,
    pass: undefined,
    covered: 0,
    wait: 0,
    indicator: 0,
    cruise: 0.83,
  })
  d.c.reset(lanePose(d, lane))
  d.c.speed = speed
  return d
}
function example(count: number, run: (traffic: Traffic, session: Session) => void) {
  const game = new Session(stock(), 'Balanced', 2, undefined, true)
  try {
    const traffic = game.traffic!
    traffic.drivers.splice(count)
    run(traffic, game)
  } finally {
    game.dispose()
  }
}

function checkCurb(p: Pose, walls: (typeof curbs)[number], label = '') {
  // Segment against the oriented box of the largest model plus clearance.
  const cos = Math.cos(p.yaw),
    sin = Math.sin(p.yaw)
  for (const { a, b } of walls) {
    let lo = 0,
      hi = 1
    const axis = (x: number, z: number, r: number) => {
      const v = (a.x - p.x) * x + (a.z - p.z) * z
      const d = (b.x - a.x) * x + (b.z - a.z) * z
      if (Math.abs(d) < 1e-8) return Math.abs(v) <= r
      const p0 = (-r - v) / d,
        p1 = (r - v) / d
      lo = Math.max(lo, Math.min(p0, p1))
      hi = Math.min(hi, Math.max(p0, p1))
      return lo <= hi
    }
    assert.ok(
      !axis(cos, -sin, 1.25) || !axis(sin, cos, 2.65),
      'body crossed a barrier ' +
        label +
        ' at ' +
        [p.x.toFixed(2), p.z.toFixed(2)] +
        ' wall ' +
        JSON.stringify(a),
    )
  }
}

test('all legal movements wait behind the light, signal, complete the turn and clear every curb', () => {
  example(1, (tr, s) => {
    s.player.reset({ x: -600, z: 0, yaw: 0 })
    assert.equal(trafficIndicator(s.player), undefined)
    let moves = 0,
      arms = 0
    for (let node = 0; node < connections.length; node++) {
      const walls = [
        ...curbs.flat(),
        ...lumenBendArcs.map(({ a, b }) => ({ a, b, side: 1, start: 0, end: 1 })),
      ].filter((k) => distance(junctions[node], k.a) < 29)
      for (const incoming of exits(node)) {
        arms++
        const choices = options(node, incoming.ri, -incoming.dir)
        assert.equal(choices.length, exits(node).length - 1)
        for (const path of choices) {
          moves++
          const { input, output } = path
          assert.ok(input.ri !== output.ri || input.dir === output.dir)
          for (const p of path.points) checkCurb(p, walls, node + ':' + input.ri + '→' + output.ri)
          const a = setup(tr, 0, input.ri, input.dir, input.s - 29 * input.dir, 7)
          a.next = path
          const start = (input.primary ? 9.2 : 0.2) + 72 - node * 3
          const change = angle(lanePose(output).yaw - lanePose(input).yaw)
          const expected = Math.abs(change) < 0.43 ? 0 : Math.sign(change)
          let entered = false,
            waited = false
          for (let i = 0; i < 2100 && a.turn === 0; i++) {
            const t = start + i * 0.01,
              prev = { x: a.c.x, z: a.c.z, yaw: a.c.yaw }
            tr.tick(t, 0.01, s.player)
            assert.equal(trafficIndicator(a.c), expected)
            assert.ok(distance(a.c, prev) < 0.14 && Math.abs(angle(a.c.yaw - prev.yaw)) < 0.014)
            if (!entered && a.crossing) {
              assert.ok(green(node, t, input.primary))
              entered = true
            }
            if (!entered) {
              assert.ok(aheadOf(a, input.s) >= stopLine - 0.001)
              if (a.c.speed < 0.06 && a.c.braking) waited = true
            }
          }
          assert.ok(entered && (signalized[node] ? waited : !waited) && a.turn === 1, 'junction ' + node)
          assert.deepEqual([a.ri, a.dir], [output.ri, output.dir])
          assert.ok(distance(a.c, lanePose(a, a.lane)) < 0.03)
        }
      }
    }
    assert.equal(
      arms,
      connections.reduce((n, _, i) => n + exits(i).length, 0),
    )
    assert.equal(
      moves,
      connections.reduce((n, _, i) => n + exits(i).length * (exits(i).length - 1), 0),
    )
  })
})

test('a queue goes around a parked car in both directions of every street and signals its return', () => {
  example(3, (tr, s) => {
    for (let ri = 0; ri < roads.length; ri++)
      for (const dir of [-1, 1]) {
        const road = roads[ri]
        const stretch = stops[ri]
          .slice(1)
          .map((p, i) => ({
            centre: (p.s + stops[ri][i].s) * 0.5,
            length: p.s - stops[ri][i].s,
          }))
          .sort((a, b) => b.length - a.length)[0]
        const at = stretch.centre
        // The two approach zones occupy 38.5m of an 88–94m city block.
        // Seed the queue inside this block, not beyond its previous signal.
        const gap = stretch.length < 128 ? 28 : 43
        const point = lanePose({ ri, dir, s: at }, laneCentre(ri))
        s.player.reset(point)
        const a = setup(tr, 0, ri, dir, at - gap * dir, 8)
        const b = setup(tr, 1, ri, dir, at - (gap + 11) * dir, 8)
        const opposite = setup(tr, 2, ri, -dir, at + gap * dir, 8)
        const indicators = new Set<number>()
        const walls = curbs.flat().filter((k) => distance(point, k.a) < 35)
        let last = 0
        for (let i = 0; i < 1300; i++) {
          tr.tick(i * 0.01, 0.01, s.player)
          if (a.pass) indicators.add(trafficIndicator(a.c)!)
          for (const driver of tr.drivers) {
            assert.ok(!overlap(driver.c, s.player, 0.12))
            for (const other of tr.drivers) if (other !== driver) assert.ok(!overlap(driver.c, other.c, 0.1))
            if (driver.pass) {
              assert.ok(driver.lane >= 1.9 && driver.lane <= road.halfWidth - 1.55)
              if (!(i % 10)) checkCurb(driver.c, walls)
            }
          }
          if (a.pass) last = a.c.speed
          if (a.covered > gap + 27 && b.covered > gap + 37 && opposite.covered > gap + 23) break
        }
        assert.ok(
          indicators.has(-1) && indicators.has(1) && last > 0,
          ri +
            ' dir ' +
            dir +
            ' indicators ' +
            Array.from(indicators) +
            '; at ' +
            at +
            ' delta ' +
            a.covered +
            ' length ' +
            stretch.length,
        )
        assert.ok(!a.pass && !b.pass, ri + ' and ' + dir + ' insufficient passing distance')
        assert.ok(
          a.covered > gap + 23 && b.covered > gap + 27 && opposite.covered > gap + 21,
          ri + ' dir ' + dir + ': ' + [a.covered, b.covered, opposite.covered],
        )
        assert.equal(a.lane, laneCentre(ri))
      }
  })
})

test('a sideways obstruction on a narrow street causes a queue instead of forcing traffic into oncoming cars', () => {
  example(2, (tr, s) => {
    const ri = 6,
      at = 89
    const pose = lanePose({ ri, s: at, dir: 1 }, laneCentre(ri))
    s.player.reset({ ...pose, yaw: pose.yaw + Math.PI / 2 })
    const a = setup(tr, 0, ri, 1, at - 43)
    const b = setup(tr, 1, ri, 1, at - 54)
    for (let i = 0; i < 1200; i++) {
      tr.tick(i * 0.01, 0.01, s.player)
      assert.ok(!a.pass && !b.pass)
      assert.ok(!overlap(a.c, s.player) && !overlap(a.c, b.c))
    }
    assert.ok(a.wait > 2 && b.wait > 2 && a.c.braking && b.c.braking)
    s.player.reset(offset(pose, 6, 0))
    for (let i = 1200; i < 2100; i++) tr.tick(i * 0.01, 0.01, s.player)
    assert.ok(a.covered > 60 && b.covered > 60)
  })
})
