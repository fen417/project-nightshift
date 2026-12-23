// Transient render history; never feeds dynamics, replay packets, repair costs or saves.
// Inputs are signed speed and tyre longitudinal forces from the completed simulation step.
const unit = (x: number) => Math.max(0, Math.min(1, x))
const relax = (x: number, equilibrium: number, rate: number, dt: number) =>
  x + (equilibrium - x) * -Math.expm1(-rate * dt)
export class DriveFinish {
  water = 0
  soil = 0
  front = 0
  rear = 0
  exhaust = 0
  private serial = -1
  private warmth = 0
  private lastSpeed = 0
  step(
    dt: number,
    serial: number,
    speed: number,
    rpm: number,
    braking: boolean,
    frontFx: number,
    rearFx: number,
    mass: number,
    slip: number,
    wet: number,
    rain: number,
    pool: number,
    grounded: boolean,
    kinematic = false,
  ) {
    if (this.serial !== serial) {
      this.serial = serial
      this.lastSpeed = Math.abs(speed)
      this.front = this.rear = this.soil = this.water = this.warmth = 0
    }
    dt = Math.min(0.25, Math.max(0, dt))
    const v = Math.abs(speed),
      roll = grounded ? unit(v / 24) : 0,
      gust = unit(v / 60)
    // Network replicas and lightweight traffic send speed/stop-lamp state, not pad
    // pressure or tyre forces. Use only observed speed loss while the brake is on.
    if (kinematic && dt > 0 && braking) {
      const decel = Math.max(0, Math.min(11, (this.lastSpeed - v) / dt))
      frontFx = -Math.sign(speed) * mass * decel * 0.64
      rearFx = -Math.sign(speed) * mass * decel * 0.36
    }
    this.lastSpeed = v
    const spray = roll * (0.36 * wet + 0.64 * pool)
    const incoming = 0.44 * rain + 0.115 * spray
    const dry = 0.014 + 0.039 * gust
    this.water = relax(this.water, incoming / (incoming + dry), incoming + dry, dt)
    // Airborne road dust / road spray is deposited low on the car. Rain washes
    // progressively; entering a tunnel neither cleans nor dries it in one frame.
    const deposit = roll * (0.0032 + 0.01 * wet + 0.015 * unit(slip)) * (1 - 0.46 * rain)
    const wash = 0.046 * rain + 0.004 * spray
    if (deposit + wash > 0) this.soil = relax(this.soil, deposit / (deposit + wash), deposit + wash, dt)
    const cooling = 0.014 + 0.021 * gust + 0.025 * spray
    const dissipate = (heat: number, force: number, frac: number) => {
      // Kinetic power removed by the actual loaded tyres / axle capacity.
      // No emission at rest with a held pedal, or on an impact without braking.
      const decel = braking && grounded ? Math.max(0, -Math.sign(speed) * force) / Math.max(1, mass) : 0
      const power = unit((decel * v) / (400 * frac)) * 0.3
      return relax(heat, power / (power + cooling), power + cooling, dt)
    }
    this.front = dissipate(this.front, frontFx, 0.64)
    this.rear = dissipate(this.rear, rearFx, 0.36)
    this.warmth = relax(this.warmth, 1, 0.022, dt)
    const rev = unit((rpm - 800) / 6000),
      humidity = 0.42 + 0.58 * Math.max(wet, rain)
    this.exhaust = ((0.18 + 0.42 * (1 - this.warmth) + 0.34 * rev) * humidity) / (1 + v * 0.042)
  }
}

export const drivePractical = `
#ifdef LITE_STREET
const vec4 areaPractical=vec4(0.);
#else
uniform vec4 areaPractical;
#endif
 // smoothly interpolated lamp spill RGB, enabled outdoors
uniform vec4 tailActivity; // player, nearest, next nearest brake state
// Reflection of a real car's rear lamps: finite source positions, roughness
// broadening, backwards-facing lamps and bounded power. Never reflects through
// its own body. Probes still supply static buildings; no scene recapture.
vec3 reflectedTails(vec4 pose,vec4 mount,float pedal,vec3 p,vec3 ray,float rough){
 if(mount.w<=0.)return vec3(0.);
 vec2 heading=pose.zw, side=vec2(heading.y,-heading.x);
 vec2 toCar=pose.xy-p.xz;
 float aft=dot(toCar,heading)-mount.z;
 if(aft<.28 || dot(toCar,toCar)>625.)return vec3(0.);
 vec3 a=vec3(toCar.x,mount.x-p.y,toCar.y)-vec3(heading.x,0.,heading.y)*mount.z;
 vec3 tangent=vec3(side.x,0.,side.y)*mount.w;
 float acc=0.;
 for(int i=0;i<2;i++){
   vec3 delta=a+(i==0?tangent:-tangent);
   float depth=max(0.,dot(ray,delta));
   vec3 error=delta-depth*ray;
   float w=.16+depth*(.018+.085*rough);
   float lobe=w*w/(w*w+dot(error,error));
   acc+=lobe*lobe/(1.+.055*dot(delta,delta));
 }
 return vec3(1.,.037,.012)*acc*(.33+pedal*.97)*smoothstep(.28,1.1,aft);
}
vec3 localTailMirrors(vec3 p,vec3 ray,float rough){
 return reflectedTails(driver,beamMount,tailActivity.x,p,ray,rough)+
        reflectedTails(beamPeerA,mountPeerA,tailActivity.y,p,ray,rough)+
        reflectedTails(beamPeerB,mountPeerB,tailActivity.z,p,ray,rough);
}
`
