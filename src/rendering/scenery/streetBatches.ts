import '@babylonjs/core/Meshes/thinInstanceMesh'
import { Matrix, Quaternion, Vector3 } from '@babylonjs/core/Maths/math.vector'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { StreetPropIndex } from '../../../shared/police/contact'
import { debrisSeconds } from '../../../shared/network'
import type { Breakable } from '../../../shared/police/sites'
import { clamp, ground, roads, type Pose } from '../../../shared/roads'
import { pavementLift } from '../../../shared/vehicle/roadSkin'
import { item } from './impactProps'
import { trafficSign } from './trafficSigns'

type Group = {
  mesh: Mesh
  data: Float32Array
  count: number
  changed: boolean
  grow: boolean
}
type Street = { objects: Breakable[]; streetIndex: StreetPropIndex; now: number }
type Eye = Pick<Pose, 'x' | 'z'>

const matrix = Matrix.Identity()
const spin = Quaternion.Identity(),
  attitude = Quaternion.Identity()
const axis = new Vector3()

// All new bodies rotate about the foot, with their fall direction taken
// from the contact normal. The lower edge rests on the local raised deck.
function knocked(o: Breakable, age: number) {
  const { x, z, yaw } = o.point,
    vx = o.vx ?? 0,
    vz = o.vz ?? 0
  const speed = Math.hypot(vx, vz)
  const amount = clamp(speed / 21)
  const post = o.kind === 'sign' || o.kind === 'bollard'
  const size =
    o.kind === 'sign'
      ? 3.24
      : o.kind === 'bollard'
        ? 0.89
        : o.kind === 'board'
          ? 1.13
          : o.kind === 'cone'
            ? 0.72
            : o.kind === 'bin'
              ? 1.09
              : o.kind === 'tyres'
                ? 0.74
                : 1.08
  const t = clamp(age / (post ? 0.68 - amount * 0.34 : 1.05))
  const ease = t * (2 - t)
  const rebound = post ? Math.max(0, age - (0.68 - amount * 0.34)) : Math.max(0, age - 1.05)
  const contact = Math.abs(Math.sin(rebound * 13)) * Math.exp(-rebound * 5)
  const angle = post
    ? ((t * (0.27 + 0.73 * t) - 0.09 * contact) * Math.PI) / 2
    : (o.kind === 'crate' ? 2 : o.kind === 'tyres' ? 4 : 3) * Math.PI * 0.5 * ease
  // Once the socket shears, the foot is pushed ahead of the bumper.
  // Give it a short slide with constant deceleration. A fixed pivot makes
  // the upright tube pass back through the windscreen before it falls.
  const slide = Math.min(0.78, 11 / Math.max(1, speed))
  const travel = post
    ? slide * (1 - (1 - clamp(age / (slide * 1.4))) ** 2)
    : ease * Math.min(0.56, 7.6 / Math.max(1, speed))
  const dx = x + vx * travel,
    dz = z + vz * travel
  const s = speed || 1
  axis.set(speed ? vz / s : 1, 0, -vx / s)
  Quaternion.RotationAxisToRef(axis, angle, spin)
  // A wide guide struck side-on rolls onto a flat face after the lower
  // corner touches down. Fold by the nearest half turn, never through the deck.
  const diff = Math.atan2(vx, vz) - yaw
  const twist =
    o.kind === 'sign' && speed
      ? Math.atan2(Math.sin(2 * diff), Math.cos(2 * diff)) * 0.5 * clamp((t - 0.43) / 0.55) ** 2
      : post
        ? 0
        : ease * 2.14
  Quaternion.RotationYawPitchRollToRef(yaw + twist, 0, 0, attitude)
  spin.multiplyToRef(attitude, attitude)
  Matrix.FromQuaternionToRef(attitude, matrix)
  const m = matrix.m
  const a = Math.abs(m[1]),
    c = Math.abs(m[9])
  const contactHeight =
    o.kind === 'sign'
      ? Math.max(0.14 * (a + c), (o.site?.turn ? 1.37 : 0.57) * a + 0.117 * c - 2.12 * m[5])
      : o.kind === 'board'
        ? 0.373 * a + 0.309 * c
        : o.kind === 'crate'
          ? 0.56 * a + 0.61 * c
          : (o.kind === 'bin' ? 0.322 : o.kind === 'bollard' ? 0.145 : o.kind === 'tyres' ? 0.366 : 0.239) *
            Math.hypot(a, c)
  const floor = ground(dx, dz) + pavementLift(dx, dz)
  const bounce =
    amount *
    (post
      ? 0.22 * Math.sin(t * Math.PI) + 0.12 * contact
      : Math.max(0, 4.8 * age - 5.4 * age * age) + 0.31 * contact)
  const h = floor + contactHeight + Math.max(0, -m[5] * size) + bounce
  const centre = o.kind === 'crate' ? 0.538 : 0
  matrix.setTranslationFromFloats(
    dx + m[4] * centre,
    h + m[5] * centre - clamp(age - 3.36) * 1.58,
    dz + m[6] * centre,
  )
}

// Legacy drums and crates use their centre of mass as the pivot. Keep the
// same release arc for the two loads in a race and for the police cordon.
export function loadMatrix(o: Breakable, age: number) {
  const { kind } = o
  const speed = Math.hypot(o.vx ?? 0, o.vz ?? 0)
  const scale = Math.min(1, speed / 18)
  const k = clamp(age / 1.4),
    delta = k * (2 - k),
    t = age - 0.8
  const up =
    age < 0.8 ? Math.max(0, 4.7 * age - 6.2 * age ** 2) : Math.abs(Math.sin(t * 12)) * Math.exp(-t * 4) * 0.33
  const travel = delta * Math.min(0.7, 8 / Math.max(0.1, speed))
  const x = o.point.x + travel * (o.vx ?? 0),
    z = o.point.z + travel * (o.vz ?? 0)
  const pitch = delta * o.dir * Math.PI * (kind === 'crate' ? 1 : kind === 'barrier' ? 0.5 : 1.5)
  const roll = Math.sin(Math.PI * delta) * 0.31
  const a = Math.abs(Math.cos(pitch)),
    b = Math.abs(Math.sin(pitch))
  const u = a * Math.abs(Math.sin(roll)),
    y = a * Math.abs(Math.cos(roll))
  const contact =
    kind === 'drums'
      ? 0.538 * y + 0.46 * Math.hypot(u, b)
      : kind === 'crate'
        ? 0.55 * u + 0.538 * y + 0.606 * b
        : 1.06 * u + 0.5 * y + 0.105 * b
  const h = ground(x, z) + contact
  Matrix.RotationYawPitchRollToRef(o.point.yaw + delta * 2.69, pitch, roll, matrix)
  matrix.setTranslationFromFloats(x, h + up * scale - clamp(age - 3.34) * 1.33, z)
  return matrix
}

// One batch per shape and sign face, not one Babylon node per address.
// Geometric growth only when a new dense block exceeds the previous high
// water mark. While cruising, unchanged batches do not upload their buffer.
export class StreetBatches {
  private readonly nearby: number[] = []
  private readonly groups: Group[] = []
  private readonly bySlot: Group[] = []
  constructor(parent: TransformNode, city: ShaderMaterial, source: Street) {
    const prototypes = new Map<string, Group>()
    for (const o of source.objects) {
      const s = o.site,
        face = s?.face
      const speed = face === 'limit' ? roads[s!.ri].speedLimit : 0
      const mirror = face === 'crossing' && s!.side !== s!.dir
      const key = face
        ? face +
          (s?.turn ? s.turn.exit + '-' + s.turn.arrow : speed || '') +
          (mirror ? '-left' : '') +
          (s?.overhead ? '-hung' : '')
        : o.kind
      let group = prototypes.get(key)
      if (!group) {
        const b = face
          ? trafficSign(face, speed, mirror, !!s?.overhead, s?.turn?.exit, s?.turn?.arrow)
          : item(o.kind)
        const mesh = b.mesh('Roadside / ' + key, parent.getScene(), city, 'static')
        mesh.parent = parent
        mesh.setEnabled(false)
        mesh.doNotSyncBoundingInfo = true
        group = { mesh, data: new Float32Array(16 * 8), count: 0, changed: false, grow: true }
        prototypes.set(key, group)
        this.groups.push(group)
      }
      this.bySlot.push(group)
    }
  }

  update(eye: Eye, source: Street) {
    const { streetIndex, objects, now } = source
    streetIndex.collect(eye.x, eye.z, 188, this.nearby)
    for (const g of this.groups) g.count = 0
    for (const i of this.nearby) {
      const o = objects[i],
        p = o.point
      if (o.closed) continue
      const d2 = (p.x - eye.x) ** 2 + (p.z - eye.z) ** 2
      const age = o.broken < 0 ? 0 : Math.max(0, now - o.broken)
      if (age >= debrisSeconds || d2 > (o.kind === 'sign' ? 188 ** 2 : 128 ** 2)) continue
      const g = this.bySlot[i]
      const j = g.count++ * 16
      if (j >= g.data.length) {
        const data = new Float32Array(g.data.length * 2)
        data.set(g.data)
        g.data = data
        g.grow = true
      }
      if (!o.site) loadMatrix(o, age)
      else if (age > 0) knocked(o, age)
      else {
        Matrix.RotationYToRef(p.yaw, matrix)
        matrix.setTranslationFromFloats(p.x, o.site.base + (o.kind === 'crate' ? 0.538 : 0), p.z)
      }
      if (!g.changed) {
        for (let n = 0; n < 16; n++)
          if (g.data[j + n] !== matrix.m[n]) {
            g.changed = true
            break
          }
      }
      if (g.changed) matrix.copyToArray(g.data, j)
    }
    for (const g of this.groups) {
      const m = g.mesh
      if (!g.count) {
        if (m.isEnabled()) m.setEnabled(false)
        continue
      }
      if (!m.isEnabled()) m.setEnabled(true)
      if (!g.changed && !g.grow && m.thinInstanceCount === g.count) continue
      if (g.grow) m.thinInstanceSetBuffer('matrix', g.data, 16, false)
      m.thinInstanceCount = g.count
      if (!g.grow && g.changed) m.thinInstanceBufferUpdated('matrix')
      m.thinInstanceRefreshBoundingInfo()
      g.changed = g.grow = false
    }
  }
}
