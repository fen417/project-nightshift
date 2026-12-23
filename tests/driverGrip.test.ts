import assert from 'node:assert/strict'
import { test } from 'node:test'
import { NullEngine } from '@babylonjs/core/Engines/nullEngine'
import { Scene } from '@babylonjs/core/scene'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { VertexBuffer } from '@babylonjs/core/Buffers/buffer'
import { armPose, Driver, gripHasPaddles, handwheelAngle } from '../src/rendering/driver'
import {
  appendHand,
  digitNames,
  fingerBones,
  fingerShell,
  thumbBones,
  gripPoint,
} from '../src/rendering/driverGrip'
import { Batch } from '../src/rendering/geometry'
import { wheelRadius } from '../src/rendering/steering'

test('four distinct finger arcs wrap the rim with graded length, separated tips, and finite capped geometry', () => {
  assert.equal(new Set(digitNames).size, 4)
  const lengths: number[] = []
  for (let i = 0; i < 4; i++) {
    const b = fingerBones(i),
      point = (k: number) => gripPoint(1, b[k][0], b[k][1], b[k][2])
    let length = 0
    for (let k = 1; k < b.length; k++) {
      const a = point(k),
        prev = point(k - 1)
      length += Math.hypot(...a.map((v, j) => v - prev[j]))
      if (k < 2) continue
      // The production rim is 17–21.7 mm thick. A soft glove can touch the
      // leather, but its joint centres cannot pass through the steering hoop.
      const distance = Math.hypot(Math.hypot(a[0], a[1]) - wheelRadius, a[2])
      assert.ok(distance >= 0.0255 && distance < 0.033)
      if (i < 3) {
        const next = fingerBones(i + 1)[k],
          other = gripPoint(1, next[0], next[1], next[2])
        assert.ok(Math.hypot(...a.map((v, j) => v - other[j])) >= (b[k][3] + next[3]) * 0.96)
      }
    }
    assert.ok(point(0)[2] < -0.031 && point(b.length - 1)[2] > 0.008)
    lengths.push(length)
    const mesh = fingerShell(i),
      end = (b.length - 1) * 14
    assert.ok(mesh.pos.every(Number.isFinite) && mesh.norm.every(Number.isFinite))
    assert.equal(
      Array.from({ length: mesh.idx.length / 3 }, (_, j) => mesh.idx.slice(j * 3, j * 3 + 3)).filter((t) =>
        t.every((v) => v >= end && v < end + 14),
      ).length,
      12,
      'non-open rounded end cap',
    )
  }
  assert.ok(
    lengths[1] > Math.max(lengths[2], lengths[0]) &&
      Math.abs(lengths[0] - lengths[2]) < 0.006 &&
      lengths[3] < lengths[1] * 0.8,
  )
})
test('thenar root is buried and the flexed thumb ends inside the rim without merging with the index', () => {
  assert.ok(thumbBones[0][3] < 0.004)
  const p = thumbBones.at(-1)!,
    ip = thumbBones[7],
    end = gripPoint(1, p[0], p[1], p[2]),
    index = fingerBones(0).at(-1)!
  const finger = gripPoint(1, index[0], index[1], index[2])
  assert.ok(
    p[0] < 0 && p[2] - ip[2] > 3 * (p[1] - ip[1]),
    'distal pad curls forward, not straight up the rim',
  )
  assert.ok(Math.hypot(...end.map((n, i) => n - finger[i])) > p[3] + index[3] + 0.003)
  assert.ok(Math.hypot(p[0], p[2]) >= 0.022 && Math.hypot(p[0], p[2]) < 0.027)
})
test('left mesh reflects right vertices and normals and reverses every triangle winding', () => {
  const raw = fingerShell(2),
    left = new Batch()
  appendHand(left, raw, -1)
  for (let j = 0; j < raw.pos.length; j += 3) {
    assert.equal(left.pos[j], -raw.pos[j])
    assert.equal(left.norm[j], -raw.norm[j])
    for (const k of [1, 2]) {
      assert.equal(left.pos[j + k], raw.pos[j + k])
      assert.equal(left.norm[j + k], raw.norm[j + k])
    }
  }
  for (let i = 0; i < left.idx.length; i += 3)
    assert.deepEqual(left.idx.slice(i, i + 3), [raw.idx[i], raw.idx[i + 2], raw.idx[i + 1]])
})
test('paddle gearbox moves only its correct fingertip; two wrists follow wheel locks; static rims do not fake shifting', () => {
  const engine = new NullEngine(),
    scene = new Scene(engine)
  try {
    for (const shape of ['coupe', 'gt', 'fastback', 'yarix']) {
      const shaft = new TransformNode('shaft', scene),
        wheel = new TransformNode('wheel', scene)
      wheel.parent = shaft
      const d = new Driver(shaft, wheel, undefined!, gripHasPaddles(shape))
      const mid = d.hands.getChildMeshes(),
        position = () => mid.map((m) => Array.from(m.getVerticesData(VertexBuffer.PositionKind)!))
      assert.equal(mid.length, gripHasPaddles(shape) ? 2 : 0)
      d.update(true, 0, 2, 1)
      const rest = position()
      for (const steer of [-0.6, 0.6]) {
        const angle = handwheelAngle(steer)
        d.update(true, angle, 2, 1.05)
        for (const [j, arm] of d.arms.entries()) {
          const pose = armPose(j ? 1 : -1, angle)
          assert.equal(arm.position.x, pose.wx)
          assert.equal(arm.position.y, pose.wy)
        }
      }
      d.update(true, 0, 3, 2)
      d.update(true, 0, 3, 2.12)
      const pull = position()
      assert.deepEqual(pull[0], rest[0])
      if (gripHasPaddles(shape)) {
        assert.notDeepEqual(pull[1], rest[1])
        assert.deepEqual(pull[1].slice(0, 42 * 4), rest[1].slice(0, 42 * 4), 'proximal joints stay planted')
        d.update(true, 0, 3, 2.35)
        assert.deepEqual(position(), rest)
        d.update(true, 0, 2, 2.4)
        d.update(true, 0, 2, 2.52)
        assert.notDeepEqual(position()[0], rest[0])
        assert.deepEqual(position()[1], rest[1])
      } else assert.deepEqual(pull, rest)
      d.update(false, 0, 2, 3)
      assert.ok(mid.every((m) => !m.isEnabled()))
    }
  } finally {
    scene.dispose()
    engine.dispose()
  }
})
