import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { Vector3 } from '@babylonjs/core/Maths/math.vector'
import { Texture } from '@babylonjs/core/Materials/Textures/texture'
import type { RawTexture } from '@babylonjs/core/Materials/Textures/rawTexture'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Rain } from '../src/rendering/rain'
import { rainBudget, weatherSites } from '../src/rendering/weatherField'
import type { Car } from '../shared/physics'
import { shelter } from '../shared/shelter'

test('weather anchors remain outdoor, deterministic, and reference physical roadside sites', () => {
  const sites = weatherSites()
  assert.deepEqual(sites, weatherSites())
  assert.ok(sites.filter((s) => s.kind === 0).length >= 3)
  assert.equal(sites.filter((s) => s.kind === 4).length, 4)
  assert.deepEqual([...new Set(sites.map((s) => s.kind))].sort(), [0, 1, 2, 3, 4])
  for (const s of sites) {
    assert.ok([s.x, s.y, s.z, s.kind, s.reach].every(Number.isFinite))
    if (s.kind < 4) assert.ok(shelter(s.x, s.z) <= 0.16)
  }
})

test('weather allocates no Ultra rain on Low and frees high-tier buffers/field when switching back', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  const ghost = new Texture(null, scene) as RawTexture // sampler placeholder, never rendered by NullEngine
  try {
    const rain = new Rain(scene, ghost, ghost)
    const site = weatherSites().find((s) => s.kind === 0)!
    const eye = new Vector3(site.x, site.y + 1.5, site.z)
    const car = { x: site.x, z: site.z, yaw: 0, speed: 16, lateral: 0 } as Car
    assert.equal(rain.mesh.getTotalVertices(), 0)
    for (const q of [0, 1, 3, 2, 0]) {
      rain.update(car, eye, 12, 0.8, q, 0.8, 0.3, true)
      assert.equal(rain.mesh.getTotalVertices(), 4 * rainBudget[q])
      assert.equal(rain.mesh.getTotalIndices(), 6 * rainBudget[q])
      assert.equal(scene.getMeshByName('weather wisps') !== null, q > 0)
    }
    rain.update(car, eye, 15, 0.8, 3, 0.7, 0.6, true)
    rain.update(car, eye, 16, 0, 0, 0, 0, false)
    assert.equal(rain.mesh.getTotalVertices(), 0)
    assert.equal(scene.getMeshByName('weather wisps'), null)
    assert.equal(rain.mesh.isEnabled(), false)
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
