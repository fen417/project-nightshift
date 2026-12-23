import R from '#rapier'

interface Candidate {
  x: number
  y: number
  z: number
  vx: number
  vz: number
}
type Target = { body: R.RigidBody; position: R.Vector; orientation: R.Rotation }

const searchRange = { x: 7, y: 1.5, z: 7 }
// The bounding circles select solver precision, never apply an impulse.
function closing(a: Candidate, bx: number, by: number, bz: number, bvx: number, bvz: number, dt: number) {
  const x = bx - a.x,
    z = bz - a.z,
    vx = a.vx - bvx,
    vz = a.vz - bvz,
    v2 = vx * vx + vz * vz
  if (Math.abs(a.y - by) > 1.35 || v2 * dt * dt < 0.6 * 0.6 || x * vx + z * vz <= 0) return false
  return x * x + z * z <= (5.5 + Math.sqrt(v2) * dt) ** 2
}

// The game/controller stays at 100 Hz. Use a finer Rapier contact step only if
// two locally simulated vehicles can close a substantial fraction of a chassis'
// thickness in the same tick. A remote replica is not a second contact authority.
export class CityContactWorld extends R.World {
  private cars: Candidate[] = []
  private count = 0
  private fast = false
  noteDriver(x: number, y: number, z: number, vx: number, vz: number) {
    const c = this.cars[this.count] ?? (this.cars[this.count] = { x: 0, y: 0, z: 0, vx: 0, vz: 0 })
    this.count++
    c.x = x
    c.y = y
    c.z = z
    c.vx = vx
    c.vz = vz
    if (vx * vx + vz * vz > 30 * 30) this.fast = true
  }
  private needsHalfStep(dt: number) {
    if (!this.fast) return false
    for (let i = 0; i < this.count; i++) {
      const a = this.cars[i]
      for (let j = 0; j < i; j++) {
        const b = this.cars[j]
        if (closing(a, b.x, b.y, b.z, b.vx, b.vz, dt)) return true
      }
      // The AI's road traffic does not run the dynamic controller. At high
      // speed, ask the spatial index only about neighbouring moving hulls;
      // do not scan the city or predict a contact against a network proxy.
      if (a.vx * a.vx + a.vz * a.vz < 60 * 60) continue
      let found = false
      this.collidersWithAabbIntersectingAabb(a, searchRange, (q) => {
        const body = q.parent()
        if (
          !body ||
          !body.isEnabled() ||
          q.collisionGroups() === 0 ||
          body.bodyType() !== R.RigidBodyType.KinematicPositionBased
        )
          return true
        const p = body.translation(),
          n = body.nextTranslation()
        found = closing(a, p.x, p.y, p.z, (n.x - p.x) / dt, (n.z - p.z) / dt, dt)
        return !found
      })
      if (found) return true
    }
    return false
  }
  override step(events?: R.EventQueue, hooks?: R.PhysicsHooks) {
    const dt = this.timestep
    const refine = this.needsHalfStep(dt)
    this.count = 0
    this.fast = false
    // The game uses the default pipeline. A caller supplying event queues or hooks
    // keeps the normal single-step callback/drain contract.
    if (!refine || events || hooks) {
      super.step(events, hooks)
      return
    }
    // Rapier's position-based traffic follows a target for the *next* step.
    // Subdivide its travel as well: no double-speed civilian on the first half.
    const targets: Target[] = []
    try {
      this.timestep = dt / 2
      try {
        this.forEachRigidBody((body) => {
          if (!body.isEnabled() || body.bodyType() !== R.RigidBodyType.KinematicPositionBased) return
          const p = body.translation(),
            q = body.rotation(),
            n = body.nextTranslation(),
            r = body.nextRotation()
          if (
            p.x === n.x &&
            p.y === n.y &&
            p.z === n.z &&
            q.x === r.x &&
            q.y === r.y &&
            q.z === r.z &&
            q.w === r.w
          )
            return
          targets.push({ body, position: n, orientation: r })
          body.setNextKinematicTranslation({ x: (p.x + n.x) / 2, y: (p.y + n.y) / 2, z: (p.z + n.z) / 2 })
          const sign = q.x * r.x + q.y * r.y + q.z * r.z + q.w * r.w < 0 ? -1 : 1
          const x = q.x + sign * r.x,
            y = q.y + sign * r.y,
            z = q.z + sign * r.z,
            w = q.w + sign * r.w
          const inv = 1 / Math.hypot(x, y, z, w)
          body.setNextKinematicRotation({ x: x * inv, y: y * inv, z: z * inv, w: w * inv })
        })
        super.step()
      } finally {
        for (const t of targets) {
          t.body.setNextKinematicTranslation(t.position)
          t.body.setNextKinematicRotation(t.orientation)
        }
      }
      super.step()
    } finally {
      this.timestep = dt
    }
  }
}
