import R from '#rapier'
import { hullSize } from './hull'
import type { Car } from '../physics'

interface Candidate {
  car: Car
  x: number
  y: number
  z: number
  vx: number
  vz: number
}
type Target = { body:R.RigidBody; p:R.Vector; q:R.Rotation; n:R.Vector; r:R.Rotation }
const searchRange={x:7,y:3.5,z:7}

// Refine only closing pairs whose swept envelopes can touch this tick.
// Separation along the road can include >1.35 m of height on the Cape.
function travel(a:Candidate,bx:number,by:number,bz:number,bvx:number,bvz:number,dt:number){
  const x=bx-a.x,z=bz-a.z,vx=a.vx-bvx,vz=a.vz-bvz
  const d2=x*x+z*z,dv=Math.hypot(vx,vz)*dt
  if(Math.abs(a.y-by)>3.5||dv<.085||x*vx+z*vz<=0||d2>(5.5+dv)**2)return 0
  return dv
}
export class CityContactWorld extends R.World {
  // Rapier 0.21 reconciles every JS handle after each substep to discover
  // pieces torn off soft bodies. The city only creates/removes rigid bodies
  // and colliders explicitly, which already updates the corresponding sets.
  // Keep the normal reconciliation if a deformable object is ever present.
  override mapNewSoftBodies() {
    if (this.softBodies.len()) super.mapNewSoftBodies()
  }
  readonly sidewalkFixtures = new Set<number>()
  private cars:Candidate[]=[]
  private count=0
  noteDriver(car:Car,x:number,y:number,z:number,vx:number,vz:number){
    const c=this.cars[this.count]??(this.cars[this.count]={car,x,y,z,vx,vz})
    this.count++
    c.car=car;c.x=x;c.y=y;c.z=z;c.vx=vx;c.vz=vz
  }
  private subdivisions(dt:number) {
    let distance=0
    for(let i=0;i<this.count;i++){
      const a=this.cars[i]
      for(let j=0;j<i;j++){
        const b=this.cars[j]
        const sweep=travel(a,b.x,b.y,b.z,b.vx,b.vz,dt)
        if(sweep<=distance)continue
        // Project the hulls across the relative path to reject parallel
        // close passes without subdividing the entire traffic field.
        const dx=b.x-a.x,dz=b.z-a.z
        const span=(c:Candidate,nx:number,nz:number)=>{
          const h=hullSize(c.car.spec.shape),s=Math.sin(c.car.yaw),co=Math.cos(c.car.yaw)
          return h.width*Math.abs(nx*co-nz*s)+Math.max(h.front,h.rear)*Math.abs(nx*s+nz*co)
        }
        const nx=(a.vz-b.vz)*dt/sweep,nz=(b.vx-a.vx)*dt/sweep
        if(Math.abs(dx*nx+dz*nz)>=span(a,nx,nz)+span(b,nx,nz)+.23)continue
        // Even on the same line, bumpers may be beyond one tick of
        // relative travel. Keep the same rounding and yaw allowance.
        if(Math.abs(dx*nz-dz*nx)<=span(a,nz,-nx)+span(b,nz,-nx)+.23+sweep)distance=sweep
      }
      if(a.vx*a.vx+a.vz*a.vz<10*10)continue
      this.collidersWithAabbIntersectingAabb(a,searchRange,(q)=>{
        const b=q.parent()
        if(b?.isEnabled()&&q.collisionGroups()!==0&&b.bodyType()===R.RigidBodyType.KinematicPositionBased){
          const p=b.translation(),n=b.nextTranslation()
          distance=Math.max(distance,travel(a,p.x,p.y,p.z,(n.x-p.x)/dt,(n.z-p.z)/dt,dt))
        }
        return true
      })
    }
    return Math.max(1, Math.min(20,Math.ceil(distance/.087)))
  }
  override step(events?:R.EventQueue,hooks?:R.PhysicsHooks) {
    const dt=this.timestep,count=this.count,n=events||hooks?1:this.subdivisions(dt)
    this.count=0
    if(n===1){super.step(events,hooks);return}
    // Interpolate from immutable endpoints. Kinematics must not cover the
    // entire tick in the first microstep or stop at a partial target.
    const targets:Target[]=[]
    this.forEachRigidBody(body=>{
      if(!body.isEnabled()||body.bodyType()!==R.RigidBodyType.KinematicPositionBased)return
      const p=body.translation(),q=body.rotation(),n=body.nextTranslation(),r=body.nextRotation()
      if(p.x!==n.x||p.y!==n.y||p.z!==n.z||q.x!==r.x||q.y!==r.y||q.z!==r.z||q.w!==r.w)targets.push({body,p,q,n,r})
    })
    try {
      this.timestep=dt/n
      for(let k=1;k<=n;k++){
        const t=k/n,u=1-t
        for(const {body,p,q,n:end,r} of targets){
          body.setNextKinematicTranslation({x:p.x*u+end.x*t,y:p.y*u+end.y*t,z:p.z*u+end.z*t})
          const sign=q.x*r.x+q.y*r.y+q.z*r.z+q.w*r.w<0?-t:t
          const x=q.x*u+sign*r.x,y=q.y*u+sign*r.y,z=q.z*u+sign*r.z,w=q.w*u+sign*r.w
          const inv=1/Math.hypot(x,y,z,w)
          body.setNextKinematicRotation({x:x*inv,y:y*inv,z:z*inv,w:w*inv})
        }
        super.step()
        // A contact may have separated again before the 100 Hz controller reads it.
        if(k<n)for(let i=0;i<count;i++)this.cars[i].car.captureContact()
      }
    } finally {
      this.timestep=dt
      // Restore velocity from the full displacement. Dividing a final
      // float32 millimetre step by a sub-ms dt amplifies position rounding.
      for(const {body,p,n:end} of targets)
        body.setLinvel({x:(end.x-p.x)/dt,y:(end.y-p.y)/dt,z:(end.z-p.z)/dt},true)
    }
  }
}
