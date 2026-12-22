import { Batch, type Point } from '../geometry'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { InstancedMesh } from '@babylonjs/core/Meshes/instancedMesh'
import { circle, duct, night, rail, steel, visible, type Landscape } from './kit'
import { axleDrop, mainAxle, wheelRadius } from './vectorFlight'

const alloy = 88
const gearRoot = -0.38
const noseAxle = 12.37
// Hinge-local struts and tyres. Sidewalls close the original open tubes.
// All ten main bogies (including the parked fleet) share one vertex buffer.
export function undercarriage(nose: boolean) {
  const b = new Batch()
  const y = -axleDrop - gearRoot
  duct(b, [0, 0, 0], [0, y + 0.8, 0], 0.16, steel, 6, alloy)
  duct(b, [0, y + 0.83, 0], [0, y, 0], 0.105, 0xc7cbd3, 6, alloy)
  b.beam([0, 0, nose ? -1.11 : 1.08], [0, y + 0.55, 0], 0.081, rail, alloy)
  for (const s of [-1, 1]) {
    const rim = (i: number, x: number, r: number): Point => [
      s * x,
      y + r * Math.cos((circle * i) / 12),
      r * Math.sin((circle * i) / 12),
    ]
    for (let j = 0; j < 12; j++) {
      b.quad(
        rim(j, 0.08, wheelRadius),
        rim(j + 1, 0.08, wheelRadius),
        rim(j + 1, 0.44, wheelRadius),
        rim(j, 0.44, wheelRadius),
        night,
      )
      for (const x of [0.08, 0.44]) {
        const lip = x === 0.44 ? 0.49 : 0.03
        b.quad(
          rim(j, x, wheelRadius),
          rim(j, lip, 0.275),
          rim(j + 1, lip, 0.275),
          rim(j + 1, x, wheelRadius),
          0x252b34,
        )
        b.quad(
          rim(j, lip, 0.275),
          rim(j, lip, 0),
          rim(j + 1, lip, 0),
          rim(j + 1, lip, 0.275),
          j % 2 ? rail : steel,
          alloy,
        )
      }
    }
  }
  b.box([0, y, 0], 1.02, 0.29, 0.29, rail, alloy)
  return b
}

// Trailing edge hinges run through the wing rear spar. The panel tapers
// towards each winglet and separate fairings stay on its underside.
export function flapPair() {
  const b = new Batch()
  for (const side of [-1, 1]) {
    const p = (x: number, f: number, dy = 0): Point => [
      side * x,
      (x - 1.1) * 0.0454 - 0.04 * f + dy,
      (x - 1.1) * 0.0096 - f * (1.26 - 0.039 * x),
    ]
    for (let j = 0; j < 4; j++) {
      const x = 2 + j * 3.66,
        end = x + 3.61
      b.quad(p(x, 0), p(x, 1), p(end, 1), p(end, 0), 0xadb6c4, alloy)
      b.quad(p(x, 0, -0.14), p(x, 1, -0.14), p(end, 1, -0.14), p(end, 0, -0.14), rail)
      b.quad(p(x, 1), p(x, 1, -0.14), p(end, 1, -0.14), p(end, 1), steel)
      duct(b, p(x + 0.32, 0, -0.13), p(x + 0.32, 1.15, -0.13), 0.096, rail, 6, alloy)
    }
  }
  return b
}

export function flightSurfaces(ctx: Landscape, jet: InstancedMesh, parked: (InstancedMesh | Mesh)[]) {
  const joint = (name: string, b: Batch, mounts: Point[]) => {
    const source = visible(b).mesh('Вектор · ' + name, ctx.scene, ctx.city)
    const attach = (m: Mesh | InstancedMesh, plane: Mesh | InstancedMesh, p: Point) => {
      m.parent = plane
      m.position.set(...p)
      return m
    }
    // Use a parked reference so a departure leaving the scene never
    // disables the detail on the remaining four airliners.
    const planes = [parked[0], ...parked.slice(1), jet]
    const moving: (Mesh | InstancedMesh)[] = []
    for (const plane of planes)
      for (const p of mounts) {
        const m = attach(
          plane === parked[0] && p === mounts[0] ? source : source.createInstance(name),
          plane,
          p,
        )
        if (plane === jet) moving.push(m)
      }
    return moving
  }
  const main = joint('основные стойки', undercarriage(false), [
    [-3, gearRoot, mainAxle],
    [3, gearRoot, mainAxle],
  ])
  const [nose] = joint('носовая стойка', undercarriage(true), [[0, gearRoot, noseAxle]])
  const [flaps] = joint('закрылки', flapPair(), [[0, -0.4, -5.73]])
  return (extension: number, angle: number) => {
    const swing = ((1 - extension) * Math.PI) / 2
    nose.rotation.x = swing
    main[0].rotation.z = swing
    main[1].rotation.z = -swing
    flaps.rotation.x = -angle
    for (const m of main) m.setEnabled(extension > 0)
    nose.setEnabled(extension > 0)
  }
}
