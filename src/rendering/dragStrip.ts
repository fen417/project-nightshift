import type { Material } from '@babylonjs/core/Materials/material'
import type { Scene } from '@babylonjs/core/scene'
import type { Event, Run } from '../../shared/race'
import { strip } from '../../shared/drag'
import { ground } from '../../shared/roads'
import { Batch } from './geometry'
import { dragConvoy } from './dragConvoy'

// Build only the active strip. An online race has its own Event object,
// launch point and traffic plan, even when its title matches a career race.
function buildStrip(scene: Scene, mat: Material, event: Event) {
  const b = new Batch()
  const road = event.route!
  const box = (
    s: number,
    x: number,
    y: number,
    w: number,
    h: number,
    d: number,
    ink: number,
    lit = false,
  ) => {
    const p = road.at(event.start + s, x)
    b.box([p.x, ground(p.x, p.z) + y, p.z], w, h, d, ink, lit ? 2 : 0, p.yaw)
  }
  // Staggered light strips and the four staging cells are part of each
  // closed course, with the same lateral offsets as the lane controller.
  for (const x of strip) {
    for (const side of [-1, 1]) box(1.3, x + 1.48 * side, 0.058, 0.105, 0.024, 2.6, 0x85cbd9, true)
    box(2.6, x, 0.058, 3, 0.024, 0.21, 0xd8f9ea, true)
  }
  for (let s = 10; s < event.length; s += 14) {
    for (const side of [-1, 1])
      box(s, 8.9 * side, 0.084, 0.16, 0.082, 3.8, s > event.length - 90 ? 0xffba42 : 0x0ad7ce, true)
    for (const x of [-4, 0, 4]) box(s, x, 0.06, 0.105, 0.023, 1.54, 0xcbd7d9, true)
  }
  for (const q of event.closures ?? []) {
    if (q.vehicle) continue
    for (const lane of q.lanes) {
      const at = q.at,
        x = strip[lane]
      for (const side of [-1, 1]) {
        box(at, x + side * 1.3, 0.13, 0.5, 0.28, 1.08, 0x151925)
        box(at, x + side * 1.3, 0.94, 0.14, 1.77, 0.16, 0xed6331)
        box(at, x + side * 1.3, 1.9, 0.26, 0.28, 0.26, 0xffaa1c, true)
        for (let i = 0; i < 3; i++)
          box(at - i * 2.6 - 2.2, x + side * 1.5, 0.064, 0.17, 0.06, 1.09, 0xff512d, true)
      }
      box(at, x, 0.68, 3.32, 0.76, 0.42, 0xd94122)
      for (let j = -3; j <= 3; j++) box(at - 0.23, x + j * 0.48, 0.69, 0.24, 0.56, 0.085, 0xffdfac, true)
      box(at, x, 1.75, 2.16, 1.41, 0.23, 0x111321)
      for (let j = -4; j <= 4; j++)
        for (const side of [-1, 1])
          box(at - 0.18, x + j * 0.154, 1.75 + side * j * 0.13, 0.23, 0.2, 0.12, 0xff382a, true)
    }
  }
  // This batch is only enabled for the active straight. Keep long-distance
  // lane warnings visible even on the short scenery preset.
  for (let i = 3; i < b.col.length; i += 4) b.col[i] += 32
  const mesh = b.mesh('drag-strip', scene, mat)
  const traffic = dragConvoy(scene, mat, event)
  return {
    event,
    update: traffic.update,
    dispose() {
      mesh.dispose()
      traffic.dispose()
    },
  }
}

export function dragStrip(scene: Scene, mat: Material) {
  let active: ReturnType<typeof buildStrip> | undefined
  const tree = new Batch()
  for (const side of [-1, 1]) {
    tree.box([side * 9.2, 3.27, 0], 0.38, 6.55, 0.42, 0x304050)
    tree.box([side * 8.15, 4.13, 0], 1.35, 4.88, 0.52, 0x141824)
    tree.box([side * 8.15, 4.13, 0.16], 2.25, 0.26, 0.2, 0x536070)
    for (let i = 0; i < 4; i++) tree.box([side * 8.15, 5.86 - i * 1.14, -0.285], 0.87, 0.86, 0.12, 0x353b42)
  }
  tree.box([0, 6.6, 0], 18.8, 0.41, 0.48, 0x405068)
  const lights = tree.mesh('staging', scene, mat)
  const lamps = Array.from({ length: 4 }, (_, i) => {
    const b = new Batch()
    for (const side of [-1, 1])
      b.box([side * 8.15, 5.86 - i * 1.14, -0.41], 0.73, 0.72, 0.17, i === 3 ? 0x29ff8c : 0xff933d, 2)
    const lamp = b.mesh('start-light', scene, mat)
    lamp.parent = lights
    return lamp
  })
  return (run?: Run) => {
    const event = run?.drag ? run.event : undefined
    if (active?.event !== event) {
      active?.dispose()
      active = event ? buildStrip(scene, mat, event) : undefined
    }
    if (run) active?.update(run.time)
    const show = !!run?.drag && run.progress < 45
    lights.setEnabled(show)
    if (!show) return
    const p = run!.route.at(run!.event.start + 14)
    lights.position.set(p.x, ground(p.x, p.z), p.z)
    lights.rotation.y = p.yaw
    const phase = run!.time > 0 ? 3 : run!.drag!.lights
    lamps.forEach((l, i) => l.setEnabled(i === 3 ? phase === 3 : phase < 3 && i <= phase))
  }
}
