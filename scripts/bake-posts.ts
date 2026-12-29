// Bake world-space posts from the same static batches as the street renderer.
// Only run this offline. The server and headless physics don't import Babylon.
import '@babylonjs/core/Meshes/instancedMesh'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { writeFileSync, readFileSync } from 'node:fs'
import { cityBoundary, type Wall } from '../shared/cityBoundary'
import { pierLift } from '../shared/miragePier'
import { forecourtLift } from '../shared/forecourts'
import { parkingBays } from '../shared/gardenParking'
import { models } from '../shared/catalog'
import { hullSize } from '../shared/vehicle/coachworkEnvelope'
import { offset, ground } from '../shared/roads'
import { buildCity } from '../src/rendering/city'
import { GroundLight } from '../src/rendering/groundLight'
import { Batch } from '../src/rendering/geometry'

// Query the closed playable envelope, including intersections, alley cuts
// and driveways. A sidewalk-only lookup misses posts from the adjoining road.
const rows = new Map<number, Wall[]>()
const row = (z: number) => Math.floor(z / 6)
for (const wall of cityBoundary()) {
  const { a, b } = wall
  for (let j = row(Math.min(a.z, b.z)); j <= row(Math.max(a.z, b.z)); j++) {
    const spans = rows.get(j) ?? []
    spans.push(wall)
    rows.set(j, spans)
  }
}
function inside(x: number, z: number) {
  let odd = false
  for (const { a, b } of rows.get(row(z)) ?? []) {
    if (a.z > z !== b.z > z && x < a.x + ((z - a.z) * (b.x - a.x)) / (b.z - a.z)) odd = !odd
  }
  return odd
}

// Retain the exact orientation and both the head and foot dimensions.
// Do not promote an entire signal pole to the width of its concrete plinth.
// Parcel.conform can scale a whole shop after the individual boxes are
// emitted. Take the footprint from the final bottom quad of each box.
const shapes = new WeakMap<Batch, number[]>()
function bake(b: Batch, n: number) {
  const v = b.pos
  const x = (v[n] + v[n + 6]) / 2,
    z = (v[n + 2] + v[n + 8]) / 2
  const h = v[n + 13] - v[n + 1],
    y = v[n + 1] + h / 2
  const dx = v[n + 3] - v[n],
    dz = v[n + 5] - v[n + 2]
  const yaw = Math.atan2(-dz, dx)
  const w = Math.hypot(dx, dz),
    d = Math.hypot(v[n + 9] - v[n], v[n + 11] - v[n + 2])
  const pad = pierLift(x, z) ?? forecourtLift(x, z)
  const floor = ground(x, z) + (pad ?? 0)
  if (v[n + 1] > floor + 0.78 || v[n + 13] < floor + (pad === undefined ? 0.32 : 0.18)) return
  // Wide counters can overlap the drivable envelope at just one end.
  if (!inside(x, z) && ![0, 3, 6, 9].some((i) => inside(v[n + i], v[n + i + 2]))) return
  output.push([x, y, z, w, h, d, yaw].map((a, i) => Math.round(a * (i === 6 ? 100000 : 1000))))
}
const output: number[][] = []
const { box, mesh } = Batch.prototype
const engine = new NullEngine(),
  scene = new Scene(engine)
const mats = Array.from(
  { length: 5 },
  (_, i) => new StandardMaterial('bake' + i, scene) as unknown as ShaderMaterial,
)
try {
  Batch.prototype.box = function (...args: Parameters<typeof box>) {
    box.apply(this, args)
    const [, w, h, d, , k, , solid] = args
    if (
      !solid &&
      (Math.min(w, d) < 0.045 ||
        Math.min(w, d) > 0.85 ||
        Math.max(w, d) > 2.5 ||
        h < 0.49 ||
        h < Math.min(w, d) * 1.06)
    )
      return
    // Rail uprights abut the continuous wall. Avoid tiny catch points.
    if (k === 88 && ((w === 0.138 && d === 0.139) || (w === 0.218 && d === 0.234))) return
    const list = shapes.get(this) ?? []
    list.push(this.pos.length - 24)
    shapes.set(this, list)
  }
  Batch.prototype.mesh = function (...args: Parameters<typeof mesh>) {
    const [name, , material] = args
    if (material === mats[0]) {
      if (
        name === 'block' ||
        name.startsWith('service/') ||
        name === 'Мираж · пирс' ||
        name === 'Мираж · отели' ||
        name.startsWith('Люмен · ')
      )
        for (const n of shapes.get(this) ?? []) bake(this, n)
    }
    return mesh.apply(this, args)
  }
  // These lamps share static render batches only. Their narrow contact
  // volumes belong to StreetPropIndex and must give way after an impact.
  const light = new GroundLight(1)
  light.fixture = () => {}
  buildCity(scene, mats[0], mats[1], mats[2], mats[3], light, mats[4])
} finally {
  Batch.prototype.box = box
  Batch.prototype.mesh = mesh
  scene.dispose()
  engine.dispose()
}
// The parked body is a traffic mesh, not a box emitted by a street batch.
for (const { p, model, occupied } of parkingBays)
  if (occupied) {
    const { front, rear, width } = hullSize(models[model].shape)
    const q = offset(p, 0, (front - rear) * 0.5)
    output.push(
      [q.x, ground(p.x, p.z) + 0.814, q.z, width * 2, 1.12, front + rear, p.yaw].map((v, i) =>
        Math.round(v * (i === 6 ? 100000 : 1000)),
      ),
    )
  }
const unique = [...new Set(output.map((q) => JSON.stringify(q)))].sort()
if (!unique.length) throw Error('Empty sidewalk support bake')
const code =
  '// Generated by npm run bake:posts. Millimetres and yaw in 1e-5 rad.\nexport const sidewalkPosts: readonly number[][] = [\n  ' +
  unique.join(',\n  ') +
  ',\n]\n'
const dest = 'shared/sidewalkPosts.ts'
if (process.argv.includes('--check')) {
  if (readFileSync(dest, 'utf8').replaceAll('\r', '') !== code)
    throw Error('Street posts changed. Run npm run bake:posts')
} else writeFileSync(dest, code)
console.log(
  unique.length,
  'static shapes from',
  new Set(output.map((p) => p[0] + ',' + p[2])).size,
  'reachable sidewalk supports',
)
