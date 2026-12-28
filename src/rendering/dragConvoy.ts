import type { Scene } from '@babylonjs/core/scene'
import type { Material } from '@babylonjs/core/Materials/material'
import { convoy, carrierAt, obstaclePose, type Carrier } from '../../shared/drag'
import type { Event } from '../../shared/race'
import { convoyCar } from './trafficShell'
import { roadAttitude } from '../../shared/traffic/attitude'
import { pavementLift } from '../../shared/vehicle/roadSkin'
import { Batch, type Point } from './geometry'
import { circle, duct, visible } from './scenery/kit'

const rubber = 0x10141a,
  iron = 0x424b57,
  trim = 0x919da8,
  cream = 0xffebc8
function tyre(b: Batch, side: number, width: number, z: number, r: number) {
  const x = side * (width / 2 - 0.18)
  const wheel = (offset: number, angle: number, radius: number): Point => [
    x + side * offset,
    r + radius * Math.sin(angle),
    z + radius * Math.cos(angle),
  ]
  for (let i = 0; i < 12; i++) {
    const a = (circle * i) / 12,
      c = (circle * (i + 1)) / 12
    b.quad(wheel(-0.16, a, r), wheel(-0.16, c, r), wheel(0.16, c, r), wheel(0.16, a, r), rubber)
    b.quad(wheel(0.16, a, r), wheel(0.16, c, r), wheel(0.162, c, r * 0.58), wheel(0.162, a, r * 0.58), rubber)
    b.quad(wheel(0.162, a, r * 0.58), wheel(0.162, c, r * 0.58), wheel(0.164, c, 0), wheel(0.164, a, 0), trim)
  }
  b.box([x + side * 0.178, r, z], 0.06, r * 0.45, r * 0.45, iron)
}
function cargo(b: Batch) {
  b.box([0, 1.26, -1.22], 2.54, 0.24, 6.74, iron)
  for (const side of [-1, 1]) {
    b.box([side * 1.248, 1.41, -1.23], 0.06, 0.13, 6.7, 0xf56929)
    for (let i = 0; i < 10; i++) b.box([side * 1.273, 1.26, 0.8 - i * 0.53], 0.026, 0.12, 0.29, 0xffb735, 2)
    for (const z of [-3.91, -1.47, 1.28]) b.box([side * 1.16, 2.33, z], 0.14, 2.07, 0.14, 0xd05220)
  }
  // Two strapped layers of hollow steel pipe.
  for (let row = 0; row < 2; row++)
    for (let i = 0; i < 3 - row; i++) {
      const x = (i - 1 + 0.5 * row) * 0.71,
        y = 1.75 + row * 0.62
      duct(b, [x, y, -4.55], [x, y, 1.91], 0.35, 0x944a31, 12)
      for (const end of [-4.56, 1.92]) {
        const p = (j: number, r: number): Point => [
          x + r * Math.cos((circle * j) / 12),
          y + r * Math.sin((circle * j) / 12),
          end,
        ]
        for (let j = 0; j < 12; j++) {
          b.quad(p(j, 0.35), p(j + 1, 0.35), p(j + 1, 0.29), p(j, 0.29), 0xff9550)
          b.quad(p(j, 0.29), p(j + 1, 0.29), p(j + 1, 0), p(j, 0), rubber)
        }
      }
    }
  for (const z of [-3.34, 0.62])
    for (const side of [-1, 1]) b.beam([side * 1.1, 1.35, z], [side * 0.62, 2.75, z], 0.058, 0xffb04d)
  for (const z of [-3.34, 0.62]) b.box([0, 2.75, z], 1.32, 0.12, 0.12, 0xffb04d)
}
function sweeper(b: Batch) {
  b.box([0, 1.47, -1.17], 2.22, 1.41, 2.8, 0xdca40b)
  b.box([0, 2.18, -1.17], 2.31, 0.13, 2.86, trim)
  for (const side of [-1, 1]) {
    for (let j = 0; j < 6; j++) b.box([side * 1.12, 1.55, -2.15 + 0.175 * j], 0.05, 0.68, 0.083, rubber)
    for (let j = 0; j < 4; j++)
      for (let row = 0; row < 2; row++)
        b.box(
          [side * 1.12, 1.41 + row * 0.29, -0.85 + j * 0.29],
          0.045,
          0.29,
          0.29,
          (j + row) % 2 ? rubber : cream,
        )
    b.box([side * 1.13, 0.97, -1.16], 0.06, 0.1, 2.79, cream, 2)
    b.beam([side * 0.76, 0.89, 2.11], [side * 0.64, 0.32, 2.56], 0.097, iron)
  }
  duct(b, [-1.14, 0.25, 2.46], [1.14, 0.25, 2.46], 0.244, 0x292b36, 10)
  b.box([0, 0.48, 2.49], 2.4, 0.21, 0.42, 0xe89415)
  for (let i = -5; i <= 5; i++) b.box([0.21 * i, 0.49, 2.704], 0.105, 0.16, 0.034, cream, 2)
}
const fleet = {
  compact: { id: 8, paints: [0xffb43a, 0x4092b6, 0xd3dfdd] },
  sedan: { id: 3, paints: [0xa3b7c7, 0xb33228, 0xe1d2a2] },
  suv: { id: 4, paints: [0x548989, 0xc5bfab, 0xb75b30] },
}

function vehicle(kind: Carrier, scene: Scene, material: Material, paintIndex: number) {
  if (kind !== 'hauler' && kind !== 'sweeper') {
    const { id, paints } = fleet[kind]
    const b = new Batch()
    convoyCar(b, id, paints[paintIndex % paints.length])
    return { mesh: visible(b).mesh('drag-' + kind, scene, material), flashes: [] }
  }
  const { width: w, length: l } = convoy[kind]
  const heavy = kind === 'hauler',
    b = new Batch()
  const front = l / 2 - (heavy ? 0.08 : 0.42),
    depth = heavy ? 2.43 : 2,
    z = front - depth / 2
  const roof = heavy ? 3.52 : 2.66,
    sill = heavy ? 1.94 : 1.42,
    waist = heavy ? 1.25 : 1
  const color = heavy ? 0xb34021 : 0xffbe19
  b.box([0, 0.63, -0.07], w - 0.42, 0.56, l - 0.56, rubber)
  b.box([0, waist, z], w - 0.05, (sill - waist) * 2, depth, color)
  b.box([0, (sill + roof) / 2, z - 0.024], w - 0.19, roof - sill, depth - 0.14, 0x23364c)
  b.box([0, roof, z], w, 0.17, depth + 0.08, color)
  b.box([0, roof - 0.27, front + 0.02], w - 0.14, 0.28, 0.12, iron)
  b.box([0, waist - 0.035, front + 0.01], w * 0.55, 0.51, 0.04, rubber)
  for (let i = -1; i <= 1; i++) b.box([0, waist + i * 0.118, front + 0.04], w * 0.51, 0.037, 0.036, trim)
  for (const side of [-1, 1]) {
    for (const d of [-1, 1])
      b.box(
        [side * (w / 2 - 0.092), (roof + sill) / 2, z + d * (depth / 2 - 0.09)],
        0.14,
        roof - sill,
        0.14,
        color,
      )
    b.box([side * (w / 2 - 0.13), sill + 0.72, z + 0.06], 0.23, 0.086, 0.096, trim)
    b.beam(
      [side * (w / 2 - 0.15), sill + 0.73, z + 0.06],
      [side * (w / 2 + 0.13), sill + 0.64, z + 0.49],
      0.031,
      iron,
    )
    b.box([side * (w / 2 + 0.13), sill + 0.59, z + 0.49], 0.125, 0.44, 0.233, rubber)
    b.box([side * 0.92, waist, front + 0.038], 0.41, 0.29, 0.087, cream, 2)
    b.box([side * 1.15, waist, front + 0.049], 0.094, 0.27, 0.082, 0xff7a1b, 2)
    b.box([side * 0.88, 0.78, -l / 2 + 0.13], 0.37, 0.2, 0.12, 0xff3716, 2)
    for (const axle of heavy ? [3.34, -3.39, -2.1] : [1.34, -1.78])
      tyre(b, side, w, axle, heavy ? 0.56 : 0.46)
  }
  b.box([0, 0.76, front + 0.059], w, 0.19, 0.122, trim)
  for (let i = -4; i <= 4; i++) b.box([0.239 * i, 0.768, front + 0.13], 0.12, 0.15, 0.025, 0xffb839, 2)
  if (heavy) cargo(b)
  else sweeper(b)
  b.box([0, roof + 0.21, z], 1.69, 0.25, 0.39, iron)
  const mesh = visible(b).mesh(kind, scene, material)
  const flashes = [-1, 1].map((side) => {
    const l = new Batch()
    l.box([side * 0.44, roof + 0.327, z], 0.74, 0.221, 0.37, 0xff9e21, 2)
    l.box([side * 0.44, roof + 0.33, z + 0.19], 0.37, 0.134, 0.033, 0xffeb91, 2)
    const lamp = visible(l).mesh('warning', scene, material)
    lamp.parent = mesh
    return lamp
  })
  return { mesh, flashes }
}

export function dragConvoy(scene: Scene, material: Material, event: Event) {
  const tilt = { pitch: 0, roll: 0 }, wheels = [0, 0, 0, 0]
  const props = (event.closures ?? []).flatMap((q, i) => {
    return q.vehicle ? q.lanes.map(lane => ({
      q, lane, ...vehicle(carrierAt(q, lane)!, scene, material, i + lane),
    })) : []
  })
  return {
    update(time: number) {
      for (const { q, lane, mesh, flashes } of props) {
        const p = obstaclePose(event, q, lane, time)
        const y = roadAttitude(p, 0.9, 1.65, wheels, tilt)
        mesh.position.set(p.x, y + pavementLift(p.x, p.z), p.z)
        mesh.rotation.set(-tilt.pitch, p.yaw + Math.PI, -tilt.roll)
        const pulse = Math.floor(time * 5 + lane) % 2
        for (let j = 0; j < flashes.length; j++) flashes[j].setEnabled(j === pulse)
      }
    },
    dispose() {
      for (const p of props) p.mesh.dispose()
    },
  }
}
