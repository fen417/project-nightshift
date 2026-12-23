import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import { ground, offset, roads, type Pose } from '../../shared/roads'
import { armDirection, crewSize, readableFacing, type MeetSite, type MeetMood } from '../world/eventStaging'
import { Batch, type Point } from './geometry'
import { parkedCar } from './trafficShell'

const paints = [0xb63c58, 0xb27c39, 0x477f83, 0x7765a5]
const coats = [0x486880, 0x98434b, 0x606146, 0x987148, 0x353b4c, 0x476a58]
const skins = [0xb88768, 0x845b48, 0xc99c7a, 0x976a55]
type Ring = [number, number, number, number]
// Bevelled elliptical sections keep jaw, jacket shoulders and hips distinct under a side light.
function loft(b: Batch, rings: Ring[], color: number) {
  const p = ([y, x, z, cz]: Ring, a: number): Point => [Math.sin(a) * x, y, cz + Math.cos(a) * z]
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) * Math.PI) / 4,
      k = a + Math.PI / 4
    for (let j = 1; j < rings.length; j++)
      b.quad(p(rings[j - 1], a), p(rings[j - 1], k), p(rings[j], k), p(rings[j], a), color)
    const last = rings.at(-1)!
    b.quad(p(last, a), p(last, k), [0, last[0] + 0.012, last[3]], [0, last[0] + 0.012, last[3]], color)
  }
}
function person(i: number, area: number) {
  const body = new Batch(),
    arm = new Batch(),
    coat = coats[(i + area) % coats.length],
    skin = skins[(i + area) % skins.length]
  const right = i % 2 ? -1 : 1,
    left = -right
  for (const sign of [-1, 1]) {
    const toe = sign * 0.137,
      shift = sign * 0.055
    body.beam([sign * 0.112, 0.94, 0], [sign * 0.132, 0.52, shift + 0.022], 0.11, 0x2a3543)
    body.beam([sign * 0.132, 0.52, shift + 0.022], [toe, 0.105, shift], 0.089, 0x333d47)
    body.box([toe, 0.077, shift + 0.058], 0.178, 0.124, 0.309, 0x26292f)
    body.box([toe, 0.031, shift + 0.065], 0.181, 0.052, 0.315, 0x878687)
  }
  loft(
    body,
    [
      [0.83, 0.184, 0.134, 0],
      [1.03, 0.197, 0.139, 0],
      [1.35, 0.239, 0.154, 0.007],
      [1.43, 0.19, 0.121, 0.012],
    ],
    coat,
  )
  body.box([0, 1.405, 0.017], 0.14, 0.139, 0.117, skin)
  loft(
    body,
    [
      [1.46, 0.084, 0.085, 0.043],
      [1.53, 0.111, 0.108, 0.026],
      [1.64, 0.115, 0.115, 0.012],
      [1.71, 0.09, 0.09, 0],
    ],
    skin,
  )
  loft(
    body,
    [
      [1.615, 0.117, 0.119, -0.014],
      [1.695, 0.119, 0.123, -0.006],
      [1.75, 0.076, 0.082, -0.012],
    ],
    i % 3 === 1 ? 0x84624c : 0x29262c,
  )
  if (i % 3 === 2) body.box([0, 1.66, 0.101], 0.188, 0.029, 0.115, coat)
  body.box([0, 1.572, 0.132], 0.048, 0.061, 0.047, skin)
  body.beam([left * 0.2, 1.367, 0.014], [left * 0.277, 1.118, -0.012], 0.069, coat)
  body.beam([left * 0.277, 1.118, -0.012], [left * 0.18, 1.01, 0.135], 0.055, coat)
  body.box([left * 0.18, 1.016, 0.147], 0.089, 0.104, 0.083, skin)
  const shoulder: Point = [right * 0.204, 1.363, 0.016]
  arm.beam([0, 0, 0], [right * 0.07, -0.23, 0.015], 0.072, coat)
  arm.beam([right * 0.07, -0.23, 0.015], [right * 0.052, -0.376, 0.173], 0.057, coat)
  arm.box([right * 0.052, -0.387, 0.18], 0.086, 0.097, 0.088, skin)
  if (i % 3 === 1) {
    arm.box([right * 0.054, -0.406, 0.218], 0.088, 0.144, 0.016, 0x202836)
    arm.box([right * 0.054, -0.406, 0.208], 0.071, 0.122, 0.004, 0x77b5c0, 2)
  } else if (i === 0) {
    arm.beam([right * 0.052, -0.37, 0.16], [right * 0.07, -0.65, 0.2], 0.019, 0xd3ceba)
    arm.quad(
      [right * 0.07, -0.5, 0.2],
      [right * 0.4, -0.53, 0.18],
      [right * 0.34, -0.72, 0.2],
      [right * 0.07, -0.65, 0.2],
      paints[area % 4],
    )
  }
  return { body, arm, shoulder }
}
const chairs = [
  [-0.28, -1.4],
  [0.18, -0.38],
  [-0.38, 1.12],
  [0.16, 2.31],
  [0.0, 3.5],
  [0.49, 4.88],
] as const
export class MeetPeople {
  private bodies: { base: TransformNode; arm: TransformNode; p: Pose; rest: Pose; i: number }[] = []
  private root: TransformNode
  private deckHeight: (q: Pose) => number
  constructor(
    scene: Scene,
    mat: ShaderMaterial,
    readonly site: MeetSite,
    readonly grade: number,
  ) {
    const props = new Batch(),
      { p, side, area, id } = site
    this.root = new TransformNode('street gathering', scene)
    const road = roads[site.ri],
      station = road.nearest(p).s
    const curb = (dz: number) => road.at(station + dz, side * road.halfWidth)
    const a = curb(-6),
      b = curb(6),
      mid = curb(0)
    const slope = (ground(b.x, b.z) - ground(a.x, a.z)) / 12
    const sin = Math.sin(p.yaw),
      cos = Math.cos(p.yaw)
    const base = Math.max(ground(mid.x, mid.z) + 0.205, ground(p.x, p.z) + 0.11)
    this.deckHeight = (q) => base + slope * ((q.x - p.x) * sin + (q.z - p.z) * cos)
    const car = offset(p, 0.03 * side, -4.2)
    if (id % 2) car.yaw += Math.PI
    parkedCar(props, car, [3, 4, 5, 6][area % 4], paints[area % 4])
    // Park the car and mount the crew on the *same* pitched roadside bay.
    // Some mountain shoulders end at 2 m, much closer than a broad city sidewalk.
    const carY = ground(car.x, car.z) + 0.122
    for (let j = 0; j < props.pos.length; j += 3)
      props.pos[j + 1] += this.deckHeight({ x: props.pos[j], z: props.pos[j + 2], yaw: p.yaw }) - carY
    props.refreshNormals()
    const foot = (x: number, z: number): Point => {
      const q = offset(p, x, z)
      return [q.x, this.deckHeight(q), q.z]
    }
    const feet = [foot(-1.42, -6.75), foot(1.42, -6.75), foot(1.42, 6.2), foot(-1.42, 6.2)]
    props.quad(feet[0], feet[1], feet[2], feet[3], 0x5c6267, 0, 2.84, 12.95)
    for (let i = 0; i < 4; i++) {
      const l = feet[i],
        r = feet[(i + 1) % 4]
      props.quad(l, r, [r[0], r[1] - 1.55, r[2]], [l[0], l[1] - 1.55, l[2]], 0x48464a)
    }
    // Cooler on the kerb, folded timing board and mugs grouped by the starter.
    const box = (x: number, z: number, y: number, w: number, h: number, d: number, tint: number, key = 0) => {
      const q = offset(p, side * x, z)
      props.box([q.x, this.deckHeight(q) + y, q.z], w, h, d, tint, key, p.yaw)
    }
    box(0.48, 0.64, 0.19, 0.39, 0.38, 0.53, 0x476d79)
    box(0.48, 0.64, 0.397, 0.407, 0.057, 0.546, 0xb1b9ad)
    box(0.51, 0.7, 0.477, 0.078, 0.102, 0.078, 0x995a40)
    if (grade > 2) {
      box(0.72, 2.6, 0.66, 0.52, 0.065, 1.21, 0x9b795b)
      for (const x of [0.58, 0.89])
        for (const z of [2.16, 3.03]) box(x, z, 0.33, 0.041, 0.63, 0.041, 0x737b7c)
      box(0.67, 2.57, 0.73, 0.298, 0.073, 0.404, 0x2d3846)
      box(0.69, 2.32, 0.78, 0.065, 0.18, 0.064, 0xb2cad0)
    }
    const decor = props.mesh('meet · parked car & timing bench', scene, mat, 'static')
    decor.parent = this.root
    for (let i = 0; i < crewSize(grade); i++) {
      const [x, z] = chairs[i],
        rest = offset(p, x * side, z)
      rest.yaw = p.yaw - (side * Math.PI) / 2 + (i % 2 ? 0.24 : -0.28)
      const model = person(i, area),
        base = model.body.mesh('meet · spectator ' + i, scene, mat, 'static')
      base.parent = this.root
      base.scaling.setAll([1, 0.965, 1.07, 1.02, 0.936, 0.98][i])
      const arm = model.arm.mesh('meet · gesture ' + i, scene, mat, 'static')
      arm.parent = base
      arm.position.set(...model.shoulder)
      this.bodies.push({ base, arm, p: { ...rest }, rest, i })
    }
  }
  pose(mood: MeetMood, time: number, eye: Pose, dt: number, reduce: boolean) {
    const k = reduce || dt === 0 ? 1 : 1 - Math.exp(-dt * 6)
    for (const { base, arm, p, rest, i } of this.bodies) {
      const move = mood === 'scatter' ? 0.5 + 0.08 * i : 0,
        side = this.site.side,
        yaw = this.site.p.yaw
      p.x += (rest.x + Math.cos(yaw) * side * move - p.x) * k
      p.z += (rest.z - Math.sin(yaw) * side * move - p.z) * k
      base.position.set(p.x, this.deckHeight(p), p.z)
      base.rotation.y = mood === 'talk' ? rest.yaw + (i % 2 ? 0.44 : -0.39) : readableFacing(rest, eye)
      const goal = armDirection(mood, reduce ? 0.43 : time, i)
      arm.rotation.x += (goal - arm.rotation.x) * k
      base.rotation.x = mood === 'scatter' ? -0.12 : 0
    }
  }
  visible(yes: boolean) {
    this.root.setEnabled(yes)
  }
  dispose() {
    this.root.dispose()
  }
}
