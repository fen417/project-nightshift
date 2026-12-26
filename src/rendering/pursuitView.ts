import { TransformNode } from '@babylonjs/core/Meshes/transformNode'
import type { Scene } from '@babylonjs/core/scene'
import type { ShaderMaterial } from '@babylonjs/core/Materials/shaderMaterial'
import type { Mesh } from '@babylonjs/core/Meshes/mesh'
import type { FreeCamera } from '@babylonjs/core/Cameras/freeCamera'
import { Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector'
import { clamp, distance, ground, offset, random, type Pose } from '../../shared/roads'
import type { Pursuit } from '../../shared/police/pursuit'
import type { RacePolice } from '../../shared/police/racePolice'
import type { RaceFurniture } from '../../shared/raceFurniture'
import { beamPose, structures, type Breakable, type Block, type Structure } from '../../shared/police/sites'
import { policeUnit, type Unit } from '../../shared/police/unit'
import type { Car } from '../../shared/physics'
import type { CarView } from './car'
import { WreckSmoke } from './wreckSmoke'
import { Batch, RGB } from './geometry'
import { damagedDisplay, item, policeKit, roadblock, span, support } from './pursuitProps'

function place(m: TransformNode, p: Pose, h = 0) {
  m.position.set(p.x, ground(p.x, p.z) + h, p.z)
  m.rotation.y = p.yaw
}
const zero = new Vector4(0, 0, 0, 0)
const flash = (u: Unit, t: number) => Math.sin(t * 11 + u.id * 1.74) > 0
function breakableMesh(scene: Scene, city: ShaderMaterial, parent: TransformNode, kind: Breakable['kind'],
  kits?: Map<Breakable['kind'], Mesh>) {
  // Instanced transforms must remain independently breakable. Share immutable
  // vertex and index buffers for each of the three rigid bodies.
  const source=kits?.get(kind)
  const mesh = source ? source.clone('breakable',parent,true) : item(kind).mesh('breakable', scene, city, 'static')
  if(!source) kits?.set(kind,mesh)
  mesh.parent = parent
  return (o: Breakable, now: number, eye: Pose) => {
    const d = distance(o.point, eye)
    const age = o.broken < 0 ? 0 : Math.max(0, now - o.broken)
    mesh.setEnabled(d < 124 && age < 4.4)
    if (!mesh.isEnabled()) return
    const speed = Math.hypot(o.vx ?? 0, o.vz ?? 0)
    const scale = Math.min(1, speed / 18)
    const k = clamp(age / 1.4),
      delta = 1 - (1 - k) ** 2,
      t = age - 0.8
    const up =
      age < 0.8
        ? Math.max(0, 4.7 * age - 6.2 * age ** 2)
        : Math.abs(Math.sin(t * 12)) * Math.exp(-t * 4) * 0.33
    const travel = delta * Math.min(0.7, 8 / Math.max(0.1, speed))
    const p = { x: o.point.x + travel * (o.vx ?? 0), z: o.point.z + travel * (o.vz ?? 0) }
    // Use the rotated support radius at contact, including the narrow
    // edge of a fallen barricade. Rest on a face instead of burying a corner.
    const pitch=delta*o.dir*Math.PI*(kind==='crate'?1:kind==='barrier'?.5:1.5)
    const roll=Math.sin(Math.PI*delta)*.31
    const a=Math.abs(Math.cos(pitch)), z=Math.abs(Math.sin(pitch))
    const x=a*Math.abs(Math.sin(roll)), y=a*Math.abs(Math.cos(roll))
    const contact=kind==='drums' ? .538*y+.46*Math.hypot(x,z) :
      kind==='crate' ? .55*x+.538*y+.606*z : 1.06*x+.5*y+.105*z
    const h=ground(p.x,p.z)+contact
    mesh.position.set(p.x,h+up*scale-clamp(age-3.34)*1.33,p.z)
    mesh.rotation.set(pitch,o.point.yaw+delta*2.69,roll)
  }
}

// Two independent shoulder slots do not instantiate any police meshes,
// flash lights, particle emitters, physics bodies or police AI when cops are off.
export class RaceFurnitureView {
  private readonly root: TransformNode
  private readonly draws: ReturnType<typeof breakableMesh>[]
  constructor(
    scene: Scene,
    city: ShaderMaterial,
    public source: RaceFurniture,
  ) {
    this.root = new TransformNode('race shoulder objects', scene)
    this.draws = source.objects.map((o) => breakableMesh(scene, city, this.root, o.kind))
  }
  update(eye: Pose) {
    this.draws.forEach((fn, i) => fn(this.source.objects[i], this.source.now, eye))
  }
  dispose() {
    this.root.dispose()
  }
}
export class ResponseView {
  private root
  private props: Array<() => void> = []
  private barricade?: Block
  private group?: TransformNode
  private traps: Array<() => void> = []
  private smoke?: WreckSmoke
  private bursts
  // Clones share GPU geometry per division; siren visibility is independent.
  private readonly rubbleKits = new Map<Breakable['kind'], Mesh>()
  private readonly fleetKits = new Map<number, { shell: Mesh; lenses: Mesh[] }>()
  constructor(
    private scene: Scene,
    private city: ShaderMaterial,
    private glow: ShaderMaterial,
    public pursuit: Pursuit | RacePolice,
    views: CarView[],
    cars: Car[],
  ) {
    this.root = new TransformNode('street incidents', scene)
    for (const [i, c] of cars.entries()) {
      const u = policeUnit(c)
      if (u) this.cruiser(u, views[i])
    }
    if ('traffic' in pursuit) for (const q of structures) this.structure(q)
    for (const o of pursuit.objects) this.props.push(this.obstacle(o, this.root))
    this.bursts = 'traffic' in pursuit ? this.fragments() : () => {}
  }
  private cruiser(u: Unit, view: CarView) {
    let shared = this.fleetKits.get(u.tier)
    let lenses: Mesh[]
    if (!shared) {
      const { metal, red, blue, ruby, ice } = policeKit(u)
      const shell = metal.mesh('unit equipment', this.scene, this.city, 'static')
      shell.parent = view.frame
      lenses = [red, blue, ruby, ice].map((a, i) => {
        const mesh = a.mesh('lightbar', this.scene, i > 1 ? this.glow : this.city, 'static')
        mesh.parent = view.frame
        return mesh
      })
      shared = { shell, lenses }
      this.fleetKits.set(u.tier, shared)
    } else {
      shared.shell.clone('unit equipment', view.frame, true)
      lenses = shared.lenses.map((mesh) => mesh.clone('lightbar', view.frame, true))
    }
    this.props.push(() => {
      const t = this.pursuit.now
      const state = this.pursuit.units.find((q) => q.id === u.id) ?? u
      const hot = flash(state, t)
      lenses.forEach((m, i) => m.setEnabled(state.siren && hot === (i % 2 === 0)))
    })
  }
  private structure(q: Structure) {
    const p = q.point
    const frame = new TransformNode('breakable gantry', this.scene)
    frame.parent = this.root
    place(frame, p)
    const feet = q.feet.map((a, i) => {
      const s = i > 0 ? 1 : -1
      const post = support(q, s).mesh('crash support', this.scene, this.city)
      post.parent = frame
      post.position.set(s * q.span, ground(a.x, a.z) - frame.position.y, 0)
      return post
    })
    const beam = span(q).mesh('suspended load', this.scene, this.city)
    beam.parent = frame
    let broken: Mesh | undefined
    let damagedSide=0
    this.props.push(() => {
      const sim = this.pursuit,
        fall = sim.fallen.get(q.id)
      const age = fall ? sim.now - fall.at : 0
      const visible = distance(p, sim.player) < 185 && age < 6.5
      frame.setEnabled(visible)
      if (!visible) return
      const dir = fall?.dir ?? 1,
        side = fall?.side ?? 1
      const {x,y,z,pitch,yaw,roll,settle}=beamPose(q,age,side,dir)
      beam.rotation.set(pitch,yaw,roll)
      beam.position.set(x,y,z)
      if(q.kind==='sign'){
        if(age>=.79 && damagedSide!==side){
          broken?.dispose()
          broken=damagedDisplay(q,side).mesh('damaged light panels',this.scene,this.city,'static')
          broken.parent=beam
          damagedSide=side
        }
        broken?.setEnabled(age>=.79)
      }
      for (const [i, post] of feet.entries()) {
        const hit = (i === 0 ? -1 : 1) === side
        const phase = clamp((age - (hit ? 0 : 0.14)) / (hit ? 0.59 : 0.73))
        post.rotation.x = dir * (hit ? 1 : -1) * phase * phase * 1.54
        post.rotation.z = (i === 0 ? 1 : -1) * 0.27 * phase
        post.position.y = ground(q.feet[i].x, q.feet[i].z) - frame.position.y - 1.34 * settle
      }
    })
  }
  private obstacle(o: Breakable, parent: TransformNode) {
    const draw=breakableMesh(this.scene,this.city,parent,o.kind,parent===this.root ? this.rubbleKits : undefined)
    return () => draw(o,this.pursuit.now,this.pursuit.player)
  }
  private checkpoint(b?: Block) {
    if (b === this.barricade) return
    this.group?.dispose()
    this.traps = []
    this.barricade = b
    if (!b) return
    this.group = new TransformNode('police cordon', this.scene)
    this.group.parent = this.root
    const props = roadblock(b).mesh('spike strip', this.scene, this.city)
    props.parent = this.group
    place(props, b.point)
    // Follow the street crossfall and longitudinal grade along the strip.
    const f = offset(b.point, 0, 1),
      r = offset(b.point, 1)
    props.rotation.x = props.position.y - ground(f.x, f.z)
    props.rotation.z = ground(r.x, r.z) - props.position.y
    for (const o of b.traps) this.traps.push(this.obstacle(o, this.group))
  }
  private fragments() {
    const seed = random(812)
    const fragments = Array.from({ length: 15 }, (_, i) => {
      const b = new Batch()
      const hot = i > 8
      for (let j = 0; j < (hot ? 5 : 1); j++)
        b.box(
          [seed() * 0.73, seed() * 0.53, seed() * 0.69],
          hot ? 0.03 : 0.14,
          hot ? 0.028 : 0.086,
          seed() * (hot ? 0.276 : 1.39) + 0.11,
          hot ? 0xffaa37 : [0xa4774c, 0x748698, 0x302b27][i % 3],
          hot ? 2 : 0,
        )
      const mesh = b.mesh('fragment', this.scene, this.city)
      mesh.parent = this.root
      return { mesh, hot, x: seed() * 2 - 1, z: seed() * 2 - 1, v: seed() * 4 }
    })
    return () => {
      const s = this.pursuit
      const last = s.lastFall
      for (const { mesh, hot, x, z, v } of fragments) {
        const age = last ? s.now - last.at : Infinity
        mesh.setEnabled(!!last && age < (hot ? 1.32 : 4.4))
        if (!last || !mesh.isEnabled()) continue
        const a = clamp(age / 1.45),
          t = a * (2 - a)
        const at = last.site.point,
          span = last.site.span
        const p = offset(at, span * (last.side * (1 - t) * 0.915 + x * t), z * t * 10.74)
        const floor = ground(p.x, p.z)
        const y = Math.max(0.08, 0.32 + (v + 3.2) * age - 5.27 * age ** 2)
        mesh.position.set(p.x, floor + y - clamp(age - 3.68) * 0.62, p.z)
        mesh.rotation.set(t * 3.15, p.yaw + z * t * 8.7, t * 6.28)
        mesh.scaling.setAll(hot ? clamp(1.7 - age * 1.25) : 1)
      }
    }
  }
  cutscene(cam: FreeCamera) {
    const sim = this.pursuit,
      shot = sim.cut
    if (!shot) return
    const { site, side, dir } = shot
    const x = sim.progress
    const h = ground(site.point.x, site.point.z)
    const knock = clamp((x - 0.87) * 8) * Math.sin(72 * x)
    // All three moves stay over the road. The freight shot descends from
    // above, scaffolding is seen from the pursuing cars, boards from ahead.
    const freight = site.kind === 'freight',
      behind = site.kind === 'truss'
    const across = freight ? 0.26 + 0.48 * x : behind ? 0.85 - 0.58 * x : 0.87 - 0.46 * x
    const back = freight ? 13.7 - 3.2 * x : behind ? -15.7 + 4.9 * x : 10.1 + 5.25 * x
    const lift = freight ? 9.15 - 5.42 * x : behind ? 2.34 + 2.2 * x : 1.26 + 3.4 * x
    const eye = offset(site.point, -side * site.span * across, dir * back)
    const center = offset(site.point, side * site.span * (0.47 - 0.41 * x), dir * (2.24 - 4.36 * x))
    cam.position.set(eye.x, ground(eye.x, eye.z) + lift + knock * 0.106, eye.z)
    cam.setTarget(new Vector3(center.x, h + 3.12 - 1.62 * x, center.z))
    cam.rotation.z = side * (0.043 - 0.081 * x) + 0.013 * knock
    cam.fov =
      (freight ? 1.02 : behind ? 0.93 + 0.086 * x : 0.98 - 0.22 * x) +
      Math.max(0, 1.36 - innerWidth / innerHeight) * 0.41
  }
  update(eye: Vector3, particles: number) {
    const sim = this.pursuit
    if (!this.smoke && sim.units.some(u => u.duty !== 'reserve' && u.health < .27))
      this.smoke = new WreckSmoke(this.scene)
    this.smoke?.update(sim.units, sim.now, eye, particles)
    this.checkpoint(sim.block)
    for (const fn of this.props) fn()
    for (const fn of this.traps) fn()
    this.bursts()
    const closest = sim.units
      .filter((u) => u.siren && distance(u.car, sim.player) < 75)
      .sort((a, b) => distance(a.car, sim.player) - distance(b.car, sim.player))
    const beacon = (u?: Unit) =>
      u ? new Vector4(u.car.x, u.car.z, flash(u, sim.now) ? 1 : 0.13, flash(u, sim.now) ? 0.13 : 1) : zero
    return [beacon(closest[0]), beacon(closest[1])]
  }
  dispose() {
    this.smoke?.dispose()
    this.root.dispose()
  }
}
export function responseFinish(c: Car) {
  const u = policeUnit(c)
  const col = u ? RGB(u.spec.stripe) : 0
  return new Vector4((col >> 16) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255, u ? u.tier + 1 : 0)
}
