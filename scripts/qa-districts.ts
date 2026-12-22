// Offline geometry and streaming audit. Tests emitted vertices against a one-metre
// sampling of the vehicle corridor, not triangle intersections or screenshots.
import assert from 'node:assert/strict'
import type { Landscape } from '../src/rendering/scenery/kit'
import type { Parcel } from '../src/rendering/scenery/urbanPlan'
import type { DetailRecipe } from '../src/rendering/detailStream'
import { roads, ground } from '../shared/roads'
import { edge } from '../shared/curbs'
import { Batch, roadLayer } from '../src/rendering/geometry'
import { lot } from '../src/rendering/streetscape'
import { registerCoast, registerQuayLot } from '../src/rendering/scenery/coastalRemaster'
import { meridian } from '../src/rendering/scenery/meridian'
import { registerCityDetail, type CityPlot } from '../src/rendering/scenery/urbanDetail'
import { observatory } from '../src/rendering/scenery/observatory'
import { airfield } from '../src/rendering/scenery/airfield'
import { mirage } from '../src/rendering/scenery/mirage'
import { foundry } from '../src/rendering/scenery/foundry'
import { connections } from '../src/rendering/scenery/links'
import { shoulder } from '../src/rendering/scenery/shoulder'
import { crossing } from '../shared/roads'
import { facilityAt, yardAt } from '../shared/curbs'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js'
import { Scene } from '@babylonjs/core/scene.js'
import '@babylonjs/core/Meshes/instancedMesh.js'
import { DetailStream, worldBudgets } from '../src/rendering/detailStream'
const details: DetailRecipe[] = [],
  ctx = {
    detail(r: DetailRecipe) {
      details.push(r)
    },
  }
const worksites: CityPlot[] = []
const urban = registerCityDetail(ctx)
registerCoast(ctx)
const b0: Array<{ id: string; b: Batch }> = [],
  parcels: Parcel[] = []
let checked = 0
for (const [ri, r] of roads.entries())
  for (let s = 0; s < r.length; s += 24)
    for (const side of [-1, 1]) {
      const b = new Batch()
      const kind = lot(b, ri, s, side, (plot) => {
        urban(plot)
        if (plot.kind === 'worksite') worksites.push(plot)
        if (plot.parcel) parcels.push(plot.parcel)
      })
      if (kind) b0.push({ id: [kind, ri, s, side].join('/'), b })
      registerQuayLot(ctx, ri, s, side, kind)
    }
const bounds: unknown[] = [],
  overlap: unknown[] = [],
  entries = new Map<string, { triangles: number; bytes: number }>()
interface Sample {
  x: number
  z: number
  sign: number
  w: number
  ri: number
  s: number
  dx: number
  dz: number
  h: number
}
const xyMap = new Map<number, Sample[]>()
const station = (x: number, z: number) => Math.floor(x / 8) * 1024 + Math.floor(z / 8)
for (const [ri, r] of roads.entries())
  for (let s = 0; s <= r.length; s += 1) {
    const p = r.at(s)
    for (const sign of [-1, 1]) {
      const w = Math.abs(edge(ri, s, sign))
      for (let i = -Math.ceil(w / 8); i <= Math.ceil(w / 8); i++)
        for (let j = -Math.ceil(w / 8); j <= Math.ceil(w / 8); j++) {
          const key = station(p.x + i * 8, p.z + j * 8)
          if (!xyMap.has(key)) xyMap.set(key, [])
          xyMap
            .get(key)!
            .push({ ...p, sign, w, ri, s, dx: Math.cos(p.yaw), dz: -Math.sin(p.yaw), h: ground(p.x, p.z) })
        }
    }
  }
function measure(id: string, b: Batch, x: number, z: number, radius: number) {
  checked += b.pos.length / 3
  assert.ok(b.norm.every(Number.isFinite) && b.uv.every(Number.isFinite) && b.col.every(Number.isFinite), id)
  assert.equal(b.pos.length, b.norm.length, id)
  assert.equal(b.uv.length * 3, b.pos.length * 2, id)
  assert.ok(
    b.idx.every((i) => i >= 0 && i < b.pos.length / 3),
    id,
  )
  let reach = 0,
    n = 0,
    worst = 0,
    ex: number[] = []
  for (let j = 0; j < b.pos.length; j += 3) {
    const a = b.pos[j],
      y = b.pos[j + 1],
      c = b.pos[j + 2],
      k = b.col[(j / 3) * 4 + 3]

    if (!Number.isFinite(a + y + c + k)) throw Error(id)
    reach = Math.max(reach, Math.hypot(x - a, z - c))
    for (const p of xyMap.get(station(a, c)) ?? []) {
      if (y > p.h + 6 || y < p.h - 3) continue
      const u = p.dx * (a - p.x) + p.dz * (c - p.z),
        d = Math.hypot(p.x - a, p.z - c)
      if (d > p.w - 0.03 || u * p.sign < 0) continue
      const dy = y - ground(a, c) - roadLayer(p.ri)
      if (dy < -0.04 || dy > 3.4) continue
      n++
      if (p.w - d > worst) {
        worst = p.w - d
        ex = [p.ri, p.s, +a.toFixed(2), +c.toFixed(2), +dy.toFixed(2), k]
      }
    }
  }
  if (n) overlap.push([id, +worst.toFixed(2), ...ex, n])
  if (reach > radius + 0.001) bounds.push([id, radius, +reach.toFixed(2)])
}
for (const { id, b } of b0) {
  measure(id, b, 0, 0, Infinity)
}
for (const [i, a] of parcels.entries())
  for (let j = i + 1; j < parcels.length; j++) {
    if (a === parcels[j]) continue
    assert.ok(a.overlap(parcels[j]) <= 0.001, JSON.stringify([a.front, parcels[j].front]))
  }
const eng = new NullEngine(),
  scene = new Scene(eng)
const official = {
  scene,
  ...ctx,
  far(b: Batch, name: string, glow: boolean) {
    if (!glow) measure(name, b, 0, 0, Infinity)
  },
  light: { lamps: { add() {} }, spot() {} },
} as unknown as Landscape
if (worksites.length !== 1) throw Error('Meridian site missing or duplicated')
meridian(official, worksites[0])
for (const fn of [airfield, mirage, foundry, connections, observatory]) fn(official)
for (let ri = 14; ri < 22; ri++)
  for (let s = 0; s < roads[ri].length; s += 4)
    for (const side of [-1, 1]) {
      const p = roads[ri].at(s)
      if (crossing(p, 4) || yardAt(ri, s, side) || facilityAt(ri, s, side, 27)) continue
      const b = new Batch()
      shoulder(b, new Batch(), official.light, ri, s, side)
      measure('shoulder-' + ri + '-' + s + '-' + side, b, 0, 0, Infinity)
    }
scene.dispose()
eng.dispose()
for (const r of details) {
  const b = new Batch(),
    g = new Batch()
  r.build(b, g)
  let size = (b.idx.length + g.idx.length) / 3
  const bytes = size * 86
  assert.ok(size > 0, r.id + ' geometry ' + size)
  measure(r.id, b, r.x, r.z, r.radius)
  if (g.pos.length) measure(r.id + '/g', g, r.x, r.z, r.radius)
  entries.set(r.id, { triangles: size, bytes })
}
console.log(
  JSON.stringify({
    roads: roads.length,
    km: roads.reduce((n, r) => n + r.length, 0) / 1000,
    lots: b0.length,
    parcels: parcels.length,
    recipes: details.length,
    peakTriangles: Math.max(...[...entries.values()].map((e) => e.triangles)),
    checked,
    corridorHits: overlap.length,
    outOfBounds: bounds.length,
  }),
)
if (bounds.length) console.log('bounds', JSON.stringify(bounds.slice(0, 20)))
if (overlap.length) console.log('corridor', JSON.stringify(overlap.slice(0, 20)))
for (const tier of [1, 2, 3]) {
  let stat = {
      peak: 0,
      pc: 0,
      mb: 0,
      queue: 0,
      missed: 0,
      total: 0,
      first: null as null | (number | string)[],
    },
    highest = 0
  const loaded = new Set<string>()
  const sim = new DetailStream((r) => ({
    ...entries.get(r.id)!,
    show(b) {
      if (b) loaded.add(r.id)
      else loaded.delete(r.id)
    },
    dispose() {
      loaded.delete(r.id)
    },
  }))
  for (const r of details) sim.register(r)
  for (const [ri, road] of roads.entries()) {
    sim.clear()
    let t = 0
    const stride = 300 / 3.6 / 30
    for (let frame = -90; frame < road.length / stride; frame++) {
      const p = road.at(Math.max(0, frame) * stride)
      sim.update(p.x, p.z, tier, (t += 1000 / 30))
      if (frame < 0) continue
      const s = sim.stats()
      stat.peak = Math.max(stat.peak, s.resident)
      stat.pc = Math.max(stat.pc, s.triangles)
      stat.mb = Math.max(stat.mb, s.geometryBytes)
      stat.queue = Math.max(stat.queue, s.queued)
      let desired = 0
      for (const r of details)
        if (r.minTier <= tier) {
          const d = Math.hypot(p.x - r.x, p.z - r.z)
          if (d < r.radius + Math.min(worldBudgets[tier].detailReach, r.reach)) desired++
          if (d < Math.min(worldBudgets[tier].detailReach, r.reach) * 0.77) {
            stat.total++
            if (!loaded.has(r.id)) {
              stat.missed++
              stat.first ??= [ri, frame * stride, r.id, d]
            }
          }
        }
      highest = Math.max(highest, desired)
    }
  }
  console.log(JSON.stringify({ tier, ...stat, demand: highest }))
  assert.ok(stat.mb <= worldBudgets[tier].bytes && stat.peak <= worldBudgets[tier].groups)
  assert.equal(stat.missed, 0)
}

assert.equal(bounds.length, 0)
assert.equal(overlap.length, 0)
