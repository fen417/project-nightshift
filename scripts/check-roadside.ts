import assert from 'node:assert/strict'
import { forecourts } from '../shared/forecourts'
import { parkingBays } from '../shared/gardenParking'
import { cityBoundary, crossedWall } from '../shared/cityBoundary'
import { chevron } from '../shared/chevron'
import { curbs, edge, facilities, facilityAt, yardAt } from '../shared/curbs'
import { lumenBendArcs, lumenBlocks, lumenWalk } from '../shared/lumen'
import { pier } from '../shared/miragePier'
import { maxStreetSlots } from '../shared/network'
import { materials as fixtureSizes, StreetPropIndex } from '../shared/police/contact'
import { streetItems } from '../shared/police/sites'
import { angle, ground, offset, roads, type Pose } from '../shared/roads'
import { exits, lanePose, signalApproaches, zebraCentre } from '../shared/roadGraph'
import { alleyClearance } from '../shared/serviceAlleys'
import { pockets, sidewalkLift, pavingWidth } from '../shared/sidewalks'
import { tunnelStart, tunnelEnd } from '../shared/shelter'
import { Batch } from '../src/rendering/geometry'
import { GroundLight } from '../src/rendering/groundLight'
import { roadEdge } from '../src/rendering/scenery/roadEdge'
import type { Car } from '../shared/physics'
import { hullSize } from '../shared/vehicle/hull'
import { closeStreetItems, RaceFurniture } from '../shared/raceFurniture'
import { events } from '../shared/race'
import { onlineEvent } from '../shared/onlineCourses'
import { raceClosures } from '../shared/routeClosures'

type XZ = Pick<Pose, 'x' | 'z'>
export function checkRims(ray: (a: XZ, b: XZ, only: boolean) => unknown) {
  cityBoundary()
  // Inspect the actual uploaded quad vertices. Using only the physics width
  // to determine the ray length cannot detect a wall partway across a slab.
  const geo = new Batch()
  let strips = 0,
    probes = 0,
    open = 0
  for (const [ri, section] of curbs.entries()) {
    const road = roads[ri]
    for (const c of section) {
      const { start, end, side } = c
      geo.pos.length = geo.norm.length = geo.idx.length = geo.uv.length = geo.col.length = 0
      roadEdge(geo, ri, c, [])
      for (let j = 0; j < geo.col.length; j += 16) {
        const k = geo.col[j + 3]
        if (k < 10 || k > 10.45 || geo.uv[j / 2] !== 0.19) continue
        const n = (j / 16) * 12 + 3
        strips++
        for (const t of [0.05, 0.5, 0.95]) {
          const s = start * (1 - t) + end * t
          const p = road.at(s)
          const x = geo.pos[n] * (1 - t) + geo.pos[n + 3] * t
          const z = geo.pos[n + 2] * (1 - t) + geo.pos[n + 5] * t
          const d = Math.hypot(x - p.x, z - p.z)
          const probe = (m: number) => ({ x: x + ((p.x - x) * m) / d, z: z + ((p.z - z) * m) / d })
          const q = probe(0.025)
          assert.ok(!crossedWall(p, q) && !ray(p, q, true), 'Wall across rendered slab ' + [ri, s, side])
          probes++
          if (d - road.halfWidth < 1 || facilityAt(ri, s, side, 27) || yardAt(ri, s, side, 31)) continue
          const m = probe(0.28)
          assert.ok(sidewalkLift(m.x, m.z) !== undefined, 'No wheel support ' + [ri, s, side])
          open++
        }
      }
    }
    // Check nominal widths independently, including the separately drawn
    // Lumen islands. Exclude only recessed entrances and the visible rails.
    for (let s = 2; s < road.length - 1; s += 2)
      for (const side of [-1, 1]) {
        if (ri === 0 && ((s > tunnelStart - 29 && s < tunnelEnd + 29) || (s > 1611 && s < 1821))) continue
        if (facilityAt(ri, s, side, 30) || yardAt(ri, s, side, 34)) continue
        const p = road.at(s),
          q = road.at(s, side * (road.halfWidth + pavingWidth(ri, s, side) - 0.25))
        assert.ok(!crossedWall(p, q) && !ray(p, q, true), 'Truncated sidewalk ' + [ri, s, side])
      }
  }
  for (const court of forecourts) {
    const { p, samples, y, end, id } = court
    for (const x of [-6.78, 0, 6.78]) {
      const dest = offset(p, x, end - 0.03)
      const road = offset(p, x, -20)
      assert.ok(!crossedWall(road, dest) && !ray(road, dest, true), 'Service apron ' + id)
      for (let u = -14.75; u < end; u += 0.125) {
        const point = offset(p, x, u)
        const lift = sidewalkLift(point.x, point.z)
        if (u >= court.edgeZ)
          assert.ok(lift !== undefined && Math.abs(lift + ground(point.x, point.z) - y - 0.16) < 0.001)
      }
    }
    // Follow both outer seams, 4 cm inside the surface. Straight shots
    // down the middle cannot detect a wall shaving the outer triangles.
    const { ri, s, side } = facilities[id]
    for (const flank of [-1, 1]) {
      const i = flank < 0 ? 0 : samples.length - 1
      const inset = (a: XZ, b: XZ) => ({ x: a.x + (b.x - a.x) * 0.02, z: a.z + (b.z - a.z) * 0.02 })
      const lip = inset(samples[i].lip, samples[i - flank].lip)
      const deck = inset(samples[i].deck, samples[i - flank].deck)
      const path = [roads[ri].at(s - 12 * flank * side), lip, deck, offset(p, flank * 11.44, end - 0.03)]
      for (let k = 1; k < path.length; k++) {
        const a = path[k - 1],
          b = path[k]
        assert.ok(!crossedWall(a, b) && !ray(a, b, true), 'Apron corner ' + [id, flank, k])
      }
    }
    for (const { lip, deck } of samples.slice(1, -1)) {
      const x = (lip.x + deck.x) / 2,
        z = (lip.z + deck.z) / 2
      assert.ok(Math.abs(ground(x, z) + sidewalkLift(x, z)! - (lip.y + deck.y) / 2) < 0.001)
    }
  }
  // A ray toward the middle of the pier must hit the ticket office.
  // Both paths alongside it stay drivable to the railing at the far end.
  const point = (x: number, dz: number) => ({ x, z: pier.z + dz })
  for (const dz of [-5.6, -4.4, -3.2, 3.2, 4.4, 5.6]) {
    const a = point(pier.lip + 1, dz)
    const b = point(pier.west + 0.15, dz)
    const c = point(pier.west - 0.15, dz)
    assert.ok(!crossedWall(a, b) && !ray(a, b, false), 'Pier passage ' + dz)
    assert.ok(crossedWall(b, c) && ray(b, c, true))
    for (let x = pier.lip; x >= b.x; x -= 0.25) {
      const y = ground(x, a.z) + sidewalkLift(x, a.z)!
      const f = Math.min(1, (pier.lip - x) / (pier.lip - pier.east))
      assert.ok(Math.abs(y - (pier.lipY + (pier.deckY - pier.lipY) * f)) < 0.001)
    }
  }
  for (const side of [-1, 1]) {
    const end = point(pier.x, side * (pier.width + 0.1))
    assert.ok(ray(point(pier.x, side * (pier.width - 0.1)), end, true))
    assert.ok(ray(point(pier.lip, 6.95 * side), point(pier.east, 6.95 * side), false))
    for (const dx of [-25, 25]) assert.ok(ray(point(pier.x + dx, 0), point(pier.x + dx, 13 * side), false))
    assert.ok(ray(point(pier.x, 0), point(pier.x, 18 * side), false))
  }
  for (const dx of [-45, 46]) {
    const a = point(pier.x, 0),
      b = point(pier.x + dx, 0)
    assert.ok(!ray(a, b, true) && ray(a, b, false))
  }
  for (const { a, b, p, occupied } of parkingBays) {
    const s = (a.station + b.station) / 2
    const entry = roads[5].at(s, occupied ? -14.46 : -4)
    const far = roads[5].at(s, -31.6)
    assert.ok(!crossedWall(entry, far) && !ray(entry, far, true))
    assert.equal(Boolean(ray(entry, p, false)), occupied, 'Parking obstruction ' + s)
    for (let z = 14.4; z < 31.7; z += 0.5) {
      const t = roads[5].at(s, -z)
      assert.ok(sidewalkLift(t.x, t.z) !== undefined)
    }
  }
  for (const { bend, outerA: a, outerB: b } of lumenBendArcs) {
    const q = { x: (a.x + b.x) * 0.499 + bend.x * 0.002, z: (a.z + b.z) * 0.499 + bend.z * 0.002 }
    assert.ok(!crossedWall(bend, q) && !ray(bend, q, true))
    assert.ok(sidewalkLift(q.x, q.z) !== undefined)
  }
  assert.ok(open > 80000 && lumenBlocks.length > 20 && lumenWalk === 6)
  console.log(
    strips,
    'rendered strips,',
    probes,
    'rim samples,',
    open,
    'wheel supports,',
    lumenBendArcs.length,
    'round corners',
  )
}

export function checkRoadside(car: Car) {
  const entries = streetItems(),
    index = new StreetPropIndex(entries)
  const signs = entries.filter((o) => o.kind === 'sign')
  assert.ok(entries.length < maxStreetSlots)
  assert.equal(new Set(signs.map((s) => s.site?.ri)).size, roads.length)
  const faces = new Set(signs.map((o) => o.site!.face))
  for (const face of [
    'parking',
    'repair',
    'fuel',
    'lights',
    'crossing',
    'tunnel',
    'direction',
    'chevron',
    'left',
    'right',
    'limit',
  ] as const)
    assert.ok(faces.has(face))
  for (const { ri, s, side, shop } of facilities)
    assert.ok(
      signs.some(
        ({ site: a }) =>
          a!.ri === ri && a!.target === s && a!.side === side && a!.face === (shop ? 'repair' : 'fuel'),
      ),
    )
  const signals = signs.filter(({ site }) => site?.signal)
  const lamps = signs.filter(({ site }) => site?.lamp)
  assert.equal(new Set(lamps.map(o => o.site!.lamp!.id)).size, lamps.length)
  assert.equal(new Set(lamps.map(o => o.site!.lamp!.style)).size, 10)
  assert.ok(lamps.length > 1500 && lamps.some(o => o.site!.ri >= 54))
  // Overlapping pools saturate the original atlas. Knocking one light out
  // must expose the other, including after a settings resize and a rewind.
  const post = lamps[0], lamp = post.site!.lamp!, p = post.point
  const pool = new GroundLight(512), other = new GroundLight(512)
  const texture = { getInternalTexture: () => null }
  const visibility: boolean[] = []
  for (const atlas of [pool, other]) atlas.spot(p, 18, 18, 0xffbb33, 0.75, 0.3)
  pool.fixture(lamp.id, () => {
    pool.spot(p, 18, 18, 0xffeecc, 1.25)
    pool.lamps.add(p, 5, 2, 0.4, 0xffeecc)
  }, on => visibility.push(on))
  const eye = { ...p, y: 1 }
  pool.lamps.update(eye, true)
  assert(pool.lamps.data[3] > 0)
  const lit = pool.pixels.slice()
  post.broken = 1
  assert.deepEqual(pool.sync(entries, texture), [lamp.id])
  assert.deepEqual(pool.sync(entries, texture), [])
  pool.lamps.update(eye, true)
  assert.equal(pool.lamps.data[3], 0)
  assert.deepEqual(pool.pixels, other.pixels)
  pool.resize(768, true)
  other.resize(768, true)
  assert.deepEqual(pool.pixels, other.pixels)
  pool.resize(512, false)
  post.broken = -1
  assert.deepEqual(pool.sync(entries, texture), [lamp.id])
  assert.deepEqual(pool.pixels, lit)
  assert.deepEqual(visibility, [false, true])
  assert.equal(signals.length, signalApproaches.length)
  for (const { ri, s, dir, node, primary, road } of signalApproaches) {
    const signal = signals.find(({ site: a }) => a!.ri === ri && a!.dir === dir && a!.target === s)?.site?.signal
    assert.ok(signal && signal.node === node && signal.primary === primary)
    const head = road.at(s - 14.6 * dir, dir * road.halfWidth * 0.608)
    assert.ok(Math.hypot(head.x - signal.head.x, head.z - signal.head.z) < 0.001)
    assert.ok(Math.cos(head.yaw - signal.head.yaw) * dir > 0.999)
    assert.ok(
      signal.crossing || signs.some(
        ({ site: a }) => a!.ri === ri && a!.face === 'crossing' && a!.dir === dir && a!.target === s,
      ),
      'Missing zebra ' + [ri, s, dir],
    )
  }
  assert.ok(signs.some(({ site: a }) => a!.face === 'parking' && a!.ri === 5 && a!.side === -1 && a!.s > 638))
  for (const bay of pockets)
    assert.ok(
      signs.some(
        ({ site: a }) =>
          a!.face === 'parking' && a!.ri === bay.ri && a!.target === bay.s && a!.dir === bay.side,
      ),
    )
  let loose = 0,
    hung = 0
  const contacts = new Set<string>()
  for (const [id, o] of entries.entries()) {
    const { point: p, site: a } = o
    if (!a) continue
    const { ri, s, side, dir, face, target } = a
    const r = roads[ri]
    if (face) {
      assert.equal(o.kind, 'sign')
      const tilt = face === 'chevron' ? side * chevron.yaw : 0
      assert.ok(Math.cos(p.yaw - tilt - r.at(a.overhead && face !== 'crossing' ? target! : s).yaw) * dir > 0.999)
      if (face === 'chevron') {
        assert.ok(ground(p.x, p.z) <= a.base)
        assert.ok(angle(r.at(target!).yaw - r.at(s).yaw) * side < -0.112)
        assert.ok(!a.overhead && !a.turn)
      }
      const lead = (target! - s) * dir
      const ahead = r.loop && lead < 0 ? lead + r.length : lead
      if (face === 'crossing') assert.ok(Math.abs(ahead - zebraCentre) <= 6.3)
      if (face === 'direction') {
        const turn = a.turn!
        const options = exits(turn.node).filter((q) => q.ri === turn.exit)
        assert.equal(options.length, 1)
        const lane = options[0]
        const delta = angle(
          lanePose({ ...lane, s: lane.s + 12 * lane.dir }).yaw -
            lanePose({ ri, s: target! - 12 * dir, dir }).yaw,
        )
        assert.ok(Math.sign(delta) === turn.arrow && Math.abs(delta) > 0.57 && ahead >= 30 && ahead < 115)
      }
      if (face === 'lights') {
        assert.ok(r.speedLimit >= 70 && ahead >= 58 && ahead <= 160)
        assert.ok(signalApproaches.some((a) => a.ri === ri && a.dir === dir && a.s === target))
      }
      if (face === 'tunnel')
        assert.ok(ri === 0 && target === (dir > 0 ? tunnelStart : tunnelEnd) && ahead > 45 && ahead < 85)
      if (face === 'parking' || face === 'repair' || face === 'fuel') {
        assert.ok(ahead > 0 && ahead < 60)
        if (face === 'repair')
          assert.ok(facilities.some((f) => f.shop && f.ri === ri && f.side === side && f.s === target))
      }
      if (face === 'left' || face === 'right' || face === 'windingLeft' || face === 'windingRight') {
        const turn = angle(r.at(target! + 22).yaw - r.at(target! - 22).yaw) * dir
        assert.ok(
          (face === 'left' || face === 'windingLeft' ? -turn : turn) >= 0.41 && ahead >= 30 && ahead < 123,
        )
        for (let d = 8; d < ahead - 28; d += 4) {
          const y = s + dir * d
          assert.ok(
            angle(r.at(y + 8).yaw - r.at(y - 8).yaw) * dir * Math.sign(turn) > -0.27,
            'Reverse bend before warning target',
          )
        }
      }
    }
    if (a.overhead) {
      hung++
      continue
    }
    assert.ok(!facilityAt(ri, s, side, 27) && !yardAt(ri, s, side, 31) && alleyClearance(p) > 0.6)
    assert.ok(!crossedWall(r.at(s), p))
    if (ri === 5 && side < 0)
      for (const bay of parkingBays)
        if (!bay.occupied) assert.ok(Math.abs((bay.a.station + bay.b.station) / 2 - s) > 1.6)
    const dimensions = a.lamp?.profile ?? fixtureSizes[a.signal ? 'signal' : o.kind]
    for (const [j, road] of roads.entries()) {
      const loc = road.nearest(p)
      const gap = loc.d - Math.abs(edge(j, loc.s, Math.sign(loc.lane) || 1))
      assert.ok(
        gap > Math.hypot(dimensions.w, dimensions.d),
        'Overhang ' + [id, ri, s, side, gap],
      )
    }
    loose++
    if (face === 'chevron') {
      // Side-swipe only one foot at a time from either direction. Hitting
      // the same panel again must not produce a second debris slot.
      for (const post of [-chevron.post, chevron.post]) {
        const q = offset(p, post)
        assert.ok(!crossedWall(r.at(s), q))
        assert.ok(sidewalkLift(q.x, q.z) !== undefined)
        for (const sign of [1, -1]) {
          const yaw = p.yaw + (sign < 0 ? Math.PI : 0)
          const from = offset({ ...q, yaw }, sign * Math.sign(post) * 0.5, -hullSize(car.spec.shape).front - 0.02)
          car.reset(from)
          car.body.setLinvel({ x: Math.sin(yaw) * 33, y: 0, z: Math.cos(yaw) * 33 }, true)
          index.hit(car, 1)
          assert.equal(o.broken, 1, 'Unbreakable chevron ' + [ri, s, post, sign])
          index.hit(car, 2)
          assert.equal(o.broken, 1)
          for (const j of index.indices) entries[j].broken = -1
        }
      }
    }
    const driver = offset(p, 0, -hullSize(car.spec.shape).front - 0.02)
    car.reset(driver)
    car.body.setLinvel({ x: Math.sin(p.yaw) * 33, y: 0, z: Math.cos(p.yaw) * 33 }, true)
    index.hit(car, 1)
    assert.ok(o.broken === 1, 'Missing prop contact ' + [id, ri, s, o.kind])
    if (a.lamp) {
      index.hit(car, 2)
      assert.equal(o.broken, 1, 'Second impulse after lamp fell')
    }
    contacts.add(o.kind)
    for (const j of index.indices) entries[j].broken = -1
  }
  assert.ok(contacts.size === 7 && signs.length > 1000 && loose > 4000)
  console.log(
    signs.length,
    'signs including',
    signals.length,
    'traffic lights,',
    lamps.length,
    'breakaway lamps and',
    hung,
    'overhead,',
    loose,
    'breakaway contacts,',
    signalApproaches.length,
    'zebras',
  )
}

export function checkRaceFurniture() {
  let largest = 0,
    layouts = 0,
    blocked = 0
  const pursuit = streetItems()
  for (const [i, career] of events.entries())
    for (const e of [career, onlineEvent(i)]) {
      const gates = raceClosures(e, e === career)
      closeStreetItems(pursuit, gates)
      const hidden = pursuit.filter((o) => o.closed)
      blocked += hidden.length
      for (const o of pursuit) {
        const t = o.site?.turn
        if (t && gates.some((g) => g.ri === t.exit && g.node === t.node)) assert.ok(o.closed)
      }
      if (hidden.length) hidden[0].broken = 3
      closeStreetItems(pursuit, [])
      assert.ok(!pursuit.some((o) => o.closed))
      if (hidden.length) {
        assert.equal(hidden[0].broken, 3)
        hidden[0].broken = -1
      }
      const a = RaceFurniture.for(e, [], gates)!,
        b = RaceFurniture.for(e, [], gates)!
      assert.ok(a && b && a.objects.length < maxStreetSlots && a.objects.some((o) => o.kind === 'sign'))
      assert.equal(a.objects.length, b.objects.length)
      assert.ok(a.objects.filter((o) => !o.site).length <= 2)
      for (const [index, o] of a.objects.entries()) {
        assert.notEqual(o, b.objects[index])
        assert.notEqual(o.point, b.objects[index].point)
        assert.deepEqual(o.point, b.objects[index].point)
        if (!o.site) continue
        if (o.closed) {
          assert(o.site.lamp && b.objects[index].closed)
          continue
        }
        for (const gate of gates) {
          const turn = o.site.turn
          assert.ok(!turn || gate.node !== turn.node || gate.ri !== turn.exit)
          const p = o.point,
            x = p.x - gate.x,
            z = p.z - gate.z
          const side = x * Math.cos(gate.yaw) - z * Math.sin(gate.yaw)
          const along = x * Math.sin(gate.yaw) + z * Math.cos(gate.yaw)
          assert.ok(side < gate.left - 0.97 || side > gate.right + 0.97 || Math.abs(along) > 1.35)
        }
      }
      largest = Math.max(largest, a.objects.length)
      layouts++
    }
  assert.ok(blocked > 0)
  console.log(
    layouts,
    'race layouts,',
    blocked,
    'temporary removals,',
    largest,
    'max slots. Driver and replica state independent',
  )
}
