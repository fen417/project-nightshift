import { Matrix } from '@babylonjs/core/Maths/math.vector'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { distance, ground, roads, type Pose } from '../../shared/roads'
import { gateMid } from '../../shared/raceGates'
import { events, finale, type CourseGate, gateRadius } from '../../shared/race'
import { starts, tint } from '../world/venues'
import { capturedColor, crewColors } from '../world/teams'
import type { Roam } from '../world/roam'
import { Batch, pt, RGB, roadLayer } from './geometry'

// Align the feet with both verges independently. Shear only the crossbeam
// in the vertical plane so the two posts stay upright on a banked road.
export function gateTransform(p: CourseGate) {
  const s = Math.sin(p.yaw),
    c = Math.cos(p.yaw)
  const scale = p.halfWidth / gateRadius
  const foot = (side: number) => ground(p.x + side * c, p.z - side * s)
  const left = foot(p.left),
    right = foot(p.right),
    mid = gateMid(p)
  return Matrix.FromValues(
    scale * c,
    (right - left) / (2 * gateRadius),
    -scale * s,
    0,
    0,
    1,
    0,
    0,
    s,
    0,
    c,
    0,
    mid.x,
    (left + right) * 0.5 + roadLayer(p.ri),
    mid.z,
    1,
  )
}

// Prebuild a few light ribbons rather than placing collision geometry at
// junctions. Inside and outside edges follow the bank of the street.
export function raceStarts(scene: Scene, glow: ShaderMaterial) {
  const groups = starts.map(({ point: p, ri, id }) => {
    const make = (tone: string) => {
      const b = new Batch(),
        color = RGB(tone)
      const width = roads[ri].halfWidth - 0.86
      const v = (x: number, y: number, z = 0) => {
        const q = pt(p, 0, x, z)
        q[1] = ground(q[0], q[2]) + y
        return q
      }
      for (const side of [-1, 1]) {
        const x = width * side
        const h = id === finale ? 11 : 6
        b.quad(v(x - 1.5, 0.09), v(x + 1.5, 0.09), v(x + 1.5, h), v(x - 1.5, h), color, 25)
        b.quad(v(x, 0.09, -1.5), v(x, 0.09, 1.5), v(x, h, 1.5), v(x, h, -1.5), color, 25)
        for (let k = 0; k < 3; k++) {
          const y = 1.52 + k * 0.74
          b.beam(v(x - side * 0.51, y + 0.44), v(x, y), 0.095, color, 2)
          b.beam(v(x, y), v(x + side * 0.51, y + 0.44), 0.095, color, 2)
        }
        for (let k = 0; k < 6; k++) {
          const t = k / 6
          b.quad(
            v(x * t, 0.096, -0.14),
            v(x * (t + 0.131), 0.096, -0.14),
            v(x * (t + 0.131), 0.096, 0.14),
            v(x * t, 0.096, 0.14),
            color,
            2,
          )
        }
      }
      const mesh = b.mesh('street-start', scene, glow)
      mesh.freezeWorldMatrix()
      mesh.setEnabled(false)
      return mesh
    }
    return { p, id, open: make(events[id].lumen ? tint.landmark : crewColors[events[id].area]), won: make(capturedColor) }
  })
  return (player: Pose, r?: Roam) => {
    for (const marker of groups) {
      const { p, id, open, won } = marker
      const show = !!r && !r.delivery && distance(p, player) < 134 && r.career.open(id)
      const taken = show && (r.career.p.wins.includes(id) || !events[id].lumen && r.career.controls(events[id].area))
      open.setEnabled(show && !taken)
      won.setEnabled(taken)
    }
  }
}
