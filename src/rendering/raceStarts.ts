import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { distance, ground, roads, type Pose } from '../../shared/roads'
import { events, finale } from '../../shared/race'
import { starts } from '../world/venues'
import { capturedColor, crewColors } from '../world/teams'
import type { Roam } from '../world/roam'
import { Batch, pt, RGB } from './geometry'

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
    return { p, id, open: make(crewColors[events[id].area]), won: make(capturedColor) }
  })
  return (player: Pose, r?: Roam) => {
    for (const marker of groups) {
      const { p, id, open, won } = marker
      const show = !!r && !r.delivery && distance(p, player) < 134 && r.career.open(id)
      const taken = show && (r.career.p.wins.includes(id) || r.career.controls(events[id].area))
      open.setEnabled(show && !taken)
      won.setEnabled(taken)
    }
  }
}
