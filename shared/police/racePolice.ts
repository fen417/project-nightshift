import { racePoliceTiers, type CivilianState } from '../network'
import type { Car } from '../physics'
import type { Event, Run } from '../race'
import { angle, clamp, crossing, distance, offset, random, roads } from '../roads'
import { closest } from '../roadGraph'
import { Unit } from './unit'
import { reserved, type Breakable, type Block, type Collapse } from './sites'

// Ordinary road competitions only. Hot contracts, time/score disciplines and
// district boss matches keep their own authored rules and fair timing lanes.
// Online circuits use only the primary route, so a career-only narrow fork must not disable them.
export const racePoliceEligible = (event: Event, online = false) =>
  !event.crown && (!event.fork?.narrow || (online && event.kind === 'circuit')) &&
  ['sprint', 'circuit', 'highway', 'duel', 'knockout'].includes(event.kind)

export function racePolicePlan(event: Event, seed: number, forced = false, online = false) {
  if (!racePoliceEligible(event, online)) return
  const roll = random(Math.imul(seed ^ 0x5e9a31d, 0x9e3779b1))
  if (roll() >= 0.26 && !forced) return
  return { at: forced ? 3.5 + roll() * 4 : 12 + roll() * 10, extra: roll() < 0.65, forced, side: roll()<.5?-1:1 }
}
type Plan = NonNullable<ReturnType<typeof racePolicePlan>>
const blockStart = 2
const braking = { gas:0, brake:1, hand:true, steer:0 }
const empty = { gas:0, brake:0, hand:true, steer:0 }

/** Race-only incident. Four fixed slots are never entrants. Authority is the
 * sole caller of the AI and placement code. Guests take the same fixed slots
 * from compact snapshots; a reserved block cannot be simulated on a guest. */
export class RacePolice {
  readonly units: Unit[]
  readonly cars: Car[]
  readonly objects: Breakable[] = []
  readonly fallen = new Map<number, Collapse>()
  block?: Block
  readonly cut?: Collapse
  readonly lastFall?: Collapse
  readonly progress = 0
  now = 0
  private legStart = 0
  private nextAttempt = 0
  private nextBlock = 0
  private blockProgress = 0
  private stopped = false
  private dispatched = new Set<Unit>()
  private target = -1
  constructor(
    public player: Car,
    readonly event: Event,
    private readonly plan?: Plan,
  ) {
    this.units = racePoliceTiers.map((tier, i) => new Unit(player.world, player, i, tier))
    this.cars = this.units.map((u) => u.car)
  }
  get active() { return this.units.some((u) => u.siren) }
  get unitCount() { return this.units.filter((u) => u.siren).length }
  get leader() { return this.target }
  get blockActive() { return this.units.slice(blockStart).some(u=>u.siren) }

  private available(runs: readonly Run[], racers: readonly Car[]) {
    return runs.map((r, i) => ({ r, i })).filter(({ r, i }) =>
      !r.done && !r.failed && racers[i]?.body.isEnabled())
      .sort((a,b)=>b.r.progress-a.r.progress || b.r.gate-a.r.gate || a.i-b.i)
  }
  private spawn(unit: Unit, runs: readonly Run[], cars: Car[]) {
    const active = this.available(runs, cars)
    for (const { r,i } of active) {
      const target = cars[i], station=r.event.start+r.progress
      if (!this.plan?.forced && (r.progress < 115 || r.progress > r.event.length - 95 || target.groundSpeed < 9)) continue
      const moving=target.groundSpeed>7 && r.progress>45 && r.progress<r.event.length-170
      // One moving unit enters well ahead on the road; the other can pursue
      // from behind. Never place an active collider close to any entrant.
      const candidates=moving?(unit.id%2===0?[145,125,105,-92,-74,-58]:[-84,-105,-65,135,115]):[-58,-74,-90,-44]
      for (const delta of candidates) {
        const at=station+delta
        if (!r.route.loop && (at < 4 || at > r.route.length-5)) continue
        if(delta>0 && r.progress+delta>r.event.length-55)continue
        for (const lane of [unit.id%2 ? -2.4 : 2.4, 0, unit.id%2 ? 2.4 : -2.4]) {
          const p = r.route.at(at,lane)
          if (crossing(p,5) || distance(p,target)<(delta>0?92:37) || distance(p,target)>180 ||
              cars.some(c=>c.body.isEnabled()&&distance(c,p)<(delta>0?72:20)))continue
          if(delta>0)p.yaw=angle(p.yaw+Math.PI)
          unit.place(p,delta>0?clamp(target.groundSpeed*.45,12,22):clamp(target.groundSpeed+9,18,unit.spec.pace*.92),this.now,'chase')
          this.dispatched.add(unit)
          return true
        }
      }
      if (!this.plan?.forced)continue
      // Safe fallback for an opted-in field which is still stationary or
      // starts near a route boundary. Keep the previous guaranteed dispatch.
      const q=closest(target),road=roads[q.ri],dir=Math.cos(target.yaw-road.at(q.s).yaw)>=0?1:-1
      for(const delta of [58,74,90,44,-68,-88,-108]){
        const at=q.s-dir*delta
        if(!road.loop&&(at<5||at>road.length-5))continue
        for(const lane of [dir*2,0,-dir*2]){
          const p=road.at(at,lane)
          if(dir<0)p.yaw=angle(p.yaw+Math.PI)
          if(delta<0)p.yaw=angle(p.yaw+Math.PI)
          if(crossing(p,5)||distance(p,target)<37||distance(p,target)>145||cars.some(c=>c.body.isEnabled()&&distance(c,p)<18))continue
          unit.place(p,clamp(target.groundSpeed+7,12,unit.spec.pace*.84),this.now,'chase')
          this.dispatched.add(unit)
          return true
        }
      }
    }
    return false
  }
  private deployBlock(runs:readonly Run[],cars:Car[]){
    const head=this.available(runs,cars)[0]
    if(!head||head.r.progress<65||head.r.event.length-head.r.progress<345||cars[head.i].groundSpeed<9)return false
    const {r}=head
    const side=this.plan!.side
    for(const lead of [225,260,300,190,340]){
      const progress=r.progress+lead
      if(progress>r.event.length-115)continue
      // Avoid every start/finish plane, including later circuit laps.
      const laps=r.event.laps??1,lap=r.event.length/laps
      if(laps>1 && Math.min(progress%lap,lap-progress%lap)<95)continue
      const at=r.event.start+progress,point=r.route.at(at)
      const q=closest(point),road=roads[q.ri],width=road.halfWidth
      if(q.d>1.8||width<6.3||reserved(q.ri,q.s,22)||crossing(point,18)||
         Math.abs(angle(r.route.at(at+14).yaw-r.route.at(at-14).yaw))>.21)continue
      if(cars.some(c=>c.body.isEnabled()&&distance(c,point)<125))continue
      const dir=Math.cos(point.yaw-road.at(q.s).yaw)>=0?1:-1
      // A pair of angled cruisers, with clear central lane on wide roads;
      // narrower layouts keep both cars to one side with a full open lane.
      // A block occupies actual car collision hulls, not invisible walls.
      const wide=width>=8
      const lane=wide?width-2.85:width-2.2
      const gap=wide?0:-side*2.05
      const poses=[
        offset(point,side*lane,-3.2),
        offset(point,(wide?-side:side)*lane,wide?3.2:7.5),
      ]
      for(let i=0;i<poses.length;i++)poses[i].yaw=angle(point.yaw+(i&&wide?-side:side)*(wide?1.04:.36))
      if(poses.some(p=>cars.some(c=>c.body.isEnabled()&&distance(c,p)<118)))continue
      for(let i=0;i<poses.length;i++)this.units[blockStart+i].place(poses[i],0,this.now,'block')
      this.blockProgress=progress
      this.block={point,ri:q.ri,s:q.s,dir,gap,width,traps:[],at:this.now}
      return true
    }
    return false
  }
  before(now: number, wet: number, runs: readonly Run[], cars: Car[]) {
    if (!this.plan || this.stopped) return
    this.now=now
    const active=this.available(runs,cars)
    if(!active.length)return this.stop(now)
    const leader=active[0].i
    this.target=leader
    const arrival=this.legStart+this.plan.at
    if(now>=this.nextAttempt&&now>=arrival&&(this.plan.forced||now<arrival+22||this.dispatched.size)){
      this.nextAttempt=now+.45
      const slot=this.units.slice(0,blockStart).find(u=>!u.siren&&(!u.id||now>=arrival+3.25))
      if(slot)this.spawn(slot,runs,cars)
    }
    if(now>=this.nextBlock&&now>=arrival+16&&!this.blockActive&&this.dispatched.size){
      this.nextBlock=now+1
      this.deployBlock(runs,cars)
    }
    const entrants=cars.slice(0,runs.length)
    for(const u of this.units.slice(0,blockStart)){
      if(!u.siren)continue
      const c=cars[leader]
      // Retarget the actual leader on each tick; reclaim only when every
      // entrant is far away, never teleport in front of a nearby pilot.
      if(now-u.since>12&&distance(c,u.car)>240&&entrants.every(a=>!a.body.isEnabled()||distance(a,u.car)>145)){
        u.set('reserve',now);continue
      }
      const obstacles=cars.filter(other=>other.body.isEnabled()&&(other!==c||c.groundSpeed<4))
      u.car.before(u.steer(now,c,Math.max(0,c.speed),obstacles,u.id,false,true),wet)
    }
    if(this.blockActive){
      const point=this.block?.point
      const clear=point&&active.every(({r,i})=>r.progress>this.blockProgress+105&&distance(cars[i],point)>125)
      if(clear){
        for(const u of this.units.slice(blockStart))u.set('reserve',now)
        this.block=undefined;this.nextBlock=now+32
      }else for(const u of this.units.slice(blockStart))if(u.siren)u.car.before(Math.abs(u.car.speed)>.25?braking:empty,wet)
    }
  }
  after(now: number) {
    this.now=now
    for(const u of this.units)if(u.siren)u.car.after()
  }
  stop(now: number) {
    this.now=now;this.stopped=true;this.target=-1;this.block=undefined
    for(const u of this.units)if(u.duty!=='reserve')u.set('reserve',now)
  }
  restart(now: number) {
    this.stop(now);this.legStart=now;this.stopped=false
    this.nextAttempt=this.nextBlock=now;this.blockProgress=0;this.dispatched.clear()
  }
  snapshot(): CivilianState[] {
    return this.cars.map(c=>{
      const v=c.body.linvel(),enabled=c.body.isEnabled()
      return {model:c.build.id,x:c.x,y:c.y,z:c.z,yaw:c.yaw,speed:c.speed,vx:enabled?v.x:0,vz:enabled?v.z:0,brake:c.braking,enabled}
    })
  }
  /** The slot identity encodes the role. Replicas retain cruiser poses and
   * sirens from authority snapshots; only the host runs collisions and AI. */
  sync(now: number) {
    this.now=now
    for(const u of this.units){
      const active=u.car.body.isEnabled()
      if(active!==u.siren)u.set(active?(u.id>=blockStart?'block':'chase'):'reserve',now)
    }
    if(!this.blockActive){this.block=undefined;return}
    // Physical cruisers are sufficient visual barriers. Reconstruct only a
    // stable map marker from authoritative position, no guest-side placement.
    if(!this.block){
      const a=this.units[blockStart].car,b=this.units[blockStart+1].car
      const point={x:(a.x+b.x)/2,z:(a.z+b.z)/2,yaw:a.yaw}
      const q=closest(point),road=roads[q.ri]
      const dir=Math.cos(a.yaw-road.at(q.s).yaw)>=0?1:-1
      const center=road.at(q.s);if(dir<0)center.yaw=angle(center.yaw+Math.PI)
      const width=road.halfWidth
      this.block={...q,point:center,dir,gap:width>=8?0:-Math.sign(q.lane)*2.05,width,traps:[],at:now}
    }
  }
}
