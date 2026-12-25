import { signalized } from '../../shared/roadGraph'
import { connections, ground, offset, type Pose } from '../../shared/roads'
import { sidewalkOffset } from '../../shared/sidewalks'
import { edge } from '../../shared/curbs'
import { Batch, pt } from './geometry'
import { clearance } from './streetscape'

export interface Signal {
  node: number
  primary: boolean
  road: number
  at: number
  dir: number
  post: Pose
  head: Pose
}

// Asphalt quads carry the station of the nearby junction in vertex
// alpha. Leave zero for open roads; negative values denote a road end.
// The bias clears the animation tags shared by the vertex shader.
export function junctionPaint(signals: Signal[], ri: number, station: number) {
  const nearest = signals.find((s) => s.road === ri && Math.abs(s.at - station) < 35)
  if (!nearest) return 0
  const through = signals.some((s) => s.road === ri && s.node === nearest.node && s.dir !== nearest.dir)
  return (100 + nearest.at) * (through ? 1 : -1)
}

// Keep each signal above the incoming lane just past the AI stop line. Move
// only the post back along the real shoulder where another lane cuts across.
export function planSignals(): Signal[] {
  const result: Signal[] = []
  for (const { node, primary, road, ri, s } of connections.flat()) {
    if (!signalized[node]) continue
    for (const dir of [-1, 1]) {
      if (!road.loop && (dir > 0 ? s < 1 : s > road.length - 1)) continue
      const at = s - 14.6 * dir
      const head = road.at(at, dir * road.halfWidth * 0.608)
      if (dir < 0) head.yaw += Math.PI
      let post: Pose | undefined
      for (let setback = 0; setback <= 20; setback += 1) {
        const pos = at - setback * dir
        const q = road.at(pos, edge(ri, pos, dir) + dir * (0.78 + sidewalkOffset(ri,pos,dir)))
        if (clearance(q) > 0.43) {
          post = q
          break
        }
      }
      if (!post) throw new Error('No safe pavement at junction ' + node + ' on street ' + ri)
      result.push({ node, primary, road: ri, at: s, dir, post, head })
    }
  }
  return result
}

export function drawSignal(b: Batch, { post, head, node, primary }: Signal) {
  const top = ground(head.x, head.z) + 6.37,
    foot = ground(post.x, post.z)
  b.box(pt(post, (foot + top) * 0.5), 0.195, top - foot + 0.24, 0.195, 0x5e7289, 0, post.yaw)
  b.box(pt(post, foot + 0.58), 0.37, 1.18, 0.4, 0x334056, 0, post.yaw)
  b.beam(pt(post, top), pt(head, top), 0.112, 0x516075)
  b.beam(
    pt(post, top - 1.29),
    pt({ ...post, x: (head.x + post.x) * 0.5, z: (head.z + post.z) * 0.5 }, top),
    0.062,
    0x506280,
  )
  b.box(pt(head, top - 0.7), 0.85, 1.73, 0.43, 0x16202c, 0, head.yaw)
  for (const on of [false, true]) {
    const p = offset(head, 0, -0.244)
    const h = top - (on ? 1.08 : 0.39)
    b.box(pt(p, h + 0.26), 0.62, 0.064, 0.34, 0x19273f, 0, p.yaw)
    // Pack an index into R, the road priority into G and the lamp colour into B.
    // Both lenses and the pole share the block material, including in reflections.
    const color = (node << 16) | (Number(primary) << 8) | Number(on)
    const v = (i: number) =>
      pt(p, h + Math.sin((i * Math.PI) / 6) * 0.244, Math.cos((i * Math.PI) / 6) * 0.244)
    for (let i = 0; i < 12; i += 2) b.quad(v(i), v(i + 1), v(i + 2), pt(p, h), color, 17)
  }
}
