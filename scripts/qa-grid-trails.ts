// Headless deterministic graphics workload; not a browser, network or measured GPU FPS test.
// Replays the real authoritative launch with the production tyre-effect emitter and contact geometry.
import assert from 'node:assert/strict'
import R from '#rapier'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Mesh } from '@babylonjs/core/Meshes/mesh'
import { RaceHost } from '../shared/host'
import { autopilot } from '../shared/race'
import { distance, roads } from '../shared/roads'
import { TyreTrails } from '../src/rendering/tyreTrails'
import { walkRoadRibbon } from '../src/rendering/roadRibbon'

await R.init()
const host = new RaceHost(0, () => {}, 147)
const seats = ['a', 'b', 'c', 'd']
try {
  seats.forEach((id, i) => assert.ok(host.join(id, i)))
  assert.ok(host.setBots(seats[0], 2))
  seats.forEach((id) => host.toggle(id))
  seats.forEach((id) => assert.ok(host.loaded(id)))
  const session = host.game!,
    engine = new NullEngine(),
    scene = new Scene(engine),
    origin = { ...session.cars[0] }
  // Same tarmac triangle positions within 650m of the grid, not a flat stand-in.
  for (const [ri, road] of roads.entries()) {
    const verts: number[] = []
    walkRoadRibbon(ri, Math.ceil(road.length / (ri >= 22 && ri <= 30 ? 4 : 2)), (_i, _a, _b, p, q) => {
      if (Math.hypot(p[3][0] - origin.x, p[3][2] - origin.z) > 650) return
      for (let k = 0; k < 6; k++) verts.push(...p[k], ...p[k + 1], ...q[k + 1], ...q[k])
    })
    if (verts.length) new Mesh('tarmac', scene).setVerticesData('position', new Float32Array(verts))
  }
  const effects = new TyreTrails(scene),
    grade = 2
  const buffers = new Map<unknown, { old: number; once: number }>()
  let bytes = 0,
    legacyBytes = 0,
    frame = 0,
    dry = 1,
    wet = 0,
    peak = 0
  for (const car of session.cars) effects.wheel(car, 0, session.weather.wet, grade)
  for (const name of ['tread', 'tyre mist']) {
    const mesh = scene.getMeshByName(name)!
    for (const kind of mesh.getVerticesDataKinds()) {
      const vb = mesh.getVertexBuffer(kind)!
      buffers.set(vb.getBuffer(), { old: (vb.getData() as Float32Array).byteLength, once: -1 })
    }
  }
  engine.updateDynamicVertexBuffer = (buffer, data) => {
    const e = buffers.get(buffer)
    if (e) {
      assert.ok(ArrayBuffer.isView(data))
      bytes += data.byteLength
      if (e.once !== frame) {
        e.once = frame
        legacyBytes += e.old
      }
    }
  }
  for (frame = 1; session.time < 15 && frame <= 1200; frame++) {
    for (const [i, id] of seats.entries()) {
      const s = session.runs[i]
      host.drive(id, { ...autopilot(session.cars[i], s, i, 1), seq: frame, sent: frame * 20 })
    }
    host.advance(0.02)
    for (const car of session.cars) {
      const d = distance(car, session.cars[0])
      if (d >= 84 || !car.body.isEnabled()) continue
      const away = Math.hypot(car.x - origin.x, car.z - origin.z)
      peak = Math.max(peak, away)
      effects.wheel(car, 0.02 * frame, session.weather.wet, grade)
    }
    effects.draw(0.02 * frame)
    dry = Math.min(dry, session.weather.wet)
    wet = Math.max(wet, session.weather.wet)
  }
  assert.ok(peak < 600 && session.time >= 15 && bytes > 0 && legacyBytes > bytes)
  console.log(
    JSON.stringify({
      cars: session.runs.length,
      civilians: session.street?.cars.length ?? 0,
      grade,
      frames: frame - 1,
      raceSeconds: session.time,
      maxDistanceFromStart: peak,
      wetRange: [dry, wet],
      actualBytes: bytes,
      previousFullArrayBytes: legacyBytes,
    }),
  )
  scene.dispose()
  engine.dispose()
} finally {
  host.dispose()
}
